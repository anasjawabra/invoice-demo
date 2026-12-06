// Offline fault injection at the async-hook boundary. The real contract page
// markup is rendered; this does not run browser navigation or async effects.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';
import { pathToFileURL } from 'node:url';

const out = path.resolve('.test-build/audit-contract-fixture.mjs');
await build({ stdin:{contents:`export { default as List } from './src/pages/furas/FurasContracts.jsx';
export { default as Detail } from './src/pages/furas/FurasContract.jsx';
export { I18nProvider } from './src/context/I18nContext.jsx';
export { LANG_KEY } from './src/data/lang.js';`,resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'esm',outfile:out,logLevel:'error',loader:{'.css':'empty'},
  external:['react','react-dom','react-router','react-router-dom'],plugins:[{
    name:'offline-loader-results',setup(b){
      b.onResolve({filter:/\/useAsync$/},()=>({path:'audit-loader',namespace:'audit-fixture'}));
      b.onLoad({filter:/.*/,namespace:'audit-fixture'},()=>({contents:'export function useAsync(loader,deps){return globalThis.__iimAuditAsync(loader,deps)}',loader:'js'}));
    }
  }] });
const {List, Detail, I18nProvider, LANG_KEY} = await import(pathToFileURL(out));
const metadata = {dataset:{mode:'demo',scope:true},contracts:{byMunicipality:[],byType:[],byRental:[],byStatus:[]}};
const results = [];
try {
  for (const lang of ['ar','en']) {
    globalThis.sessionStorage = {getItem:(k)=> k === LANG_KEY ? lang : null,setItem(){}};
    for (const [name,states] of [
      ['metadata succeeded, list failed',[{data:metadata,error:null},{data:null,loading:false,error:new Error('Temporary list failure')}]],
      ['cached rows retained after list failure',[{data:metadata,error:null},{data:{rows:[],total:0},loading:false,error:new Error('Temporary list failure')}]],
      ['metadata failed',[{data:null,error:new Error('Temporary metadata failure')},{data:null,loading:false,error:null}]],
    ]) {
      const queue = states.slice();
      globalThis.__iimAuditAsync = () => { assert(queue.length, 'unexpected loader'); return queue.shift(); };
      const markup = renderToStaticMarkup(React.createElement(I18nProvider,null,React.createElement(StaticRouter,{location:'/contracts?q=DEMO-CT-2026-003'},React.createElement(List))));
      assert.match(markup,/role="alert"/);
      assert(markup.includes(lang === 'en' ? '>Retry</button>' : '>إعادة المحاولة</button>'));
      assert(markup.includes('DEMO-CT-2026-003'), 'search remains represented in the list form');
      results.push({name:`${lang}: ${name}`,result:'Pass'});
    }
    globalThis.__iimAuditAsync = () => ({data:null,loading:false,error:new Error('Temporary contract failure')});
    const detail = renderToStaticMarkup(React.createElement(I18nProvider,null,React.createElement(StaticRouter,{location:{pathname:'/contracts/DEMO-CT-2026-003',state:{from:{path:'/contracts',search:'?q=DEMO-CT-2026-003',label:'Contracts'}}}},React.createElement(Detail))));
    assert.match(detail,/role="alert"/); assert(detail.includes(lang === 'en' ? '>Retry</button>' : '>إعادة المحاولة</button>'));
    assert(detail.includes('href="/contracts?q=DEMO-CT-2026-003"'));
    results.push({name:`${lang}: detail failure retains retry and search return target`,result:'Pass'});
  }
} finally { delete globalThis.__iimAuditAsync; delete globalThis.sessionStorage; }
const record = {scope:'Offline actual-page React markup with injected loader states. No browser, hook-effect execution, click or screenshot evidence.',passed:results.length,results};
fs.writeFileSync('.test-build/audit-contract-errors.json',JSON.stringify(record,null,2));
console.log(`${results.length} contract error markup cases passed.`);
