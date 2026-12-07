import assert from 'node:assert/strict';
import { financeContext,normalizeFinancePerformance,FINANCE_SCHEMA_VERSION } from '../src/data/financePerformanceContract.js';
import { readFinancePerformance } from '../server/financePerformance.js';
import { requiredPermissionFor } from '../server/endpointAccess.js';
import { ALL_SCOPE,entireAmanahGrant,normalizeGeoScope } from '../src/data/geoScope.js';
import { dashboardAppropriation,dashboardMonthlyTargets,dashboardPeriodPerformance } from '../src/data/dashboard2Performance.js';
import { appropriationOf, HQ_KEY } from '../src/data/appropriations.js';
import { setPlansForTest } from '../src/data/plans/planStore.js';
import { seedPlanRecord,referenceEntry,SEED_ID } from '../src/data/plans/planFixtures.js';
import { referenceTargets,targetsForScope } from '../src/data/referenceTarget.js';
import { handleApi,setAuthenticator } from '../server/api.js';
import { resetForTests } from '../server/identity/index.js';

let n=0;const test=async(name,fn)=>{try{await fn();n++;}catch(e){e.message=`${name}: ${e.message}`;throw e}};
const today='2026-12-07',scope={from:'2026-01-01',to:today,amanah:'all',source:'all',muni:'all',status:'all',scopeType:'all',mainClass:'all',product:[]};
const context=financeContext(scope,ALL_SCOPE,today);
assert.equal(financeContext({...scope,to:undefined},ALL_SCOPE,today),null);
assert.equal(financeContext({...scope,to:'invalid'},ALL_SCOPE,today),null);
const fixture=()=>({schemaVersion:FINANCE_SCHEMA_VERSION,status:'ready',context,source:{system:'FBC',version:'fixture-1',updatedAt:'2026-12-07T06:00:00Z'},metrics:{
  budgetCoverage:{status:'available',valuePercent:50,collected:100,budget:200,denominatorPeriod:{from:'2026-01-01',to:'2026-12-31'}},
  expenseCoverage:{status:'available',valuePercent:125,collected:100,expenses:80,denominatorPeriod:{from:scope.from,to:scope.to}}
}});
await test('FBC percentages and underlying amounts arrive unchanged, including ratios over 100%',()=>{
  const r=normalizeFinancePerformance(fixture(),context);assert.equal(r.status,'ready');assert.equal(r.metrics.expenseCoverage.valuePercent,125);assert.equal(r.metrics.budgetCoverage.budget,200);
});
await test('Mismatched geography, date, currency, units and chapters withhold all returned figures',()=>{
  for(const patch of [{scopeKey:'other'},{from:'2025-01-01'},{to:'2026-11-30'},{currency:'USD'},{unit:'million'},{chapters:[1,2,3,4]}]) {
    const p=fixture();p.context={...p.context,...patch};const r=normalizeFinancePerformance(p,context);assert.equal(r.status,'unavailable');assert.equal(r.metrics.budgetCoverage,null);
  }
});
await test('Missing and zero denominators are unavailable; a confirmed zero numerator is valid',()=>{
  const p=fixture();p.metrics.expenseCoverage={status:'unavailable'};assert.equal(normalizeFinancePerformance(p,context).metrics.expenseCoverage,null);
  const q=fixture();q.metrics.budgetCoverage.collected=0;q.metrics.budgetCoverage.valuePercent=0;assert.equal(normalizeFinancePerformance(q,context).metrics.budgetCoverage.valuePercent,0);
  q.metrics.budgetCoverage.budget=0;assert.equal(normalizeFinancePerformance(q,context).status,'unavailable');
});
await test('Reject inconsistent calculated values and wrongly prorated annual budget',()=>{
  const p=fixture();p.metrics.budgetCoverage.valuePercent=80;assert.equal(normalizeFinancePerformance(p,context).reason,'inconsistent_metric');
  const q=fixture();q.metrics.budgetCoverage.denominatorPeriod.to=today;assert.equal(normalizeFinancePerformance(q,context).reason,'invalid_metric');
});
await test('Unconfigured connector does not contact any upstream or manufacture demo coverage',async()=>{
  let called=false;const r=await readFinancePerformance({scope,access:ALL_SCOPE,today},{env:{},fetcher:()=>{called=true;throw Error('must not call')}});
  assert.equal(r.status,'not_configured');assert.equal(called,false);assert.equal(r.metrics.expenseCoverage,null);
});
await test('Only server-clamped geography and matching period are forwarded; response is validated',async()=>{
  const access=normalizeGeoScope({all:false,grants:[entireAmanahGrant('Riyadh Amanah')],nonMunicipal:false});let request;
  const r=await readFinancePerformance({scope,access,today},{env:{FBC_PERFORMANCE_URL:'https://finance.example.test/performance',FBC_PERFORMANCE_TOKEN:'fixture-token'},fetcher:async(url,init)=>{
    request=JSON.parse(init.body);assert.equal(init.headers.Authorization,'Bearer fixture-token');assert.equal(init.redirect,'error');const p=fixture();p.context=request.context;return {ok:true,json:async()=>p};
  }});
  assert.equal(r.status,'ready');assert.deepEqual(request.geography,access);assert.equal('owner' in request,false);assert.equal('token' in r,false);
});
await test('Unsupported classifications and multi-year periods never request broader finance totals',async()=>{
  for(const patch of [{source:'fines'},{from:'2025-01-01'},{product:['one']}]) {
    const r=await readFinancePerformance({scope:{...scope,...patch},access:ALL_SCOPE,today},{env:{FBC_PERFORMANCE_URL:'https://finance.example.test'},fetcher:()=>{throw Error('must not call')}});
    assert.equal(r.status,'unavailable');assert.ok(['unsupported_filter','unsupported_period'].includes(r.reason));
  }
  assert.deepEqual(requiredPermissionFor('POST','/finance/performance',{}).anyOf,['dashboard']);
});
await test('Transport failure is isolated and credentials cannot be redirected',async()=>{
  const r=await readFinancePerformance({scope,access:ALL_SCOPE,today},{env:{FBC_PERFORMANCE_URL:'https://finance.example.test'},fetcher:async()=>{throw Error('secret upstream detail')}});
  assert.equal(r.reason,'connection_failed');assert.equal(JSON.stringify(r).includes('secret'),false);
  const q=await readFinancePerformance({scope,access:ALL_SCOPE,today},{env:{FBC_PERFORMANCE_URL:'http://untrusted.example.test'},fetcher:()=>{throw Error('must not call')}});assert.equal(q.reason,'configuration_error');
});
await test('Annual revenue appropriation is not the plan target or a monthly-prorated denominator',()=>{
  const sc={...scope,amanah:'Riyadh Amanah',from:'2026-11-01',to:'2026-11-30'};
  const p=dashboardAppropriation(sc,ALL_SCOPE,1000000);assert.equal(p.amount,appropriationOf('Riyadh Amanah').revAdjusted);assert.equal(p.rate,1000000/p.amount);
  assert.equal(dashboardAppropriation({...sc,muni:'Riyadh Amanah|MREF-1'},ALL_SCOPE,1).amount,null);
  assert.equal(dashboardAppropriation({...sc,from:'2025-01-01'},ALL_SCOPE,1).amount,null);
  const partial={all:false,grants:[{amanah:'Riyadh Amanah',municipalities:[],direct:true,notSpecified:false}],nonMunicipal:false};assert.equal(dashboardAppropriation(sc,partial,1).amount,null);
});
await test('Monthly targets reconcile to the saved reference plan and the selected partial period',()=>{
  setPlansForTest({plans:[seedPlanRecord()],references:{2026:referenceEntry(SEED_ID)}});
  const sc={...scope,amanah:'Riyadh Amanah',from:'2026-09-16',to:'2026-10-15'};
  const targets=targetsForScope(referenceTargets(null,{year:2026}),sc),series={months:['2026-09','2026-10'],values:[1,2]};
  const rows=dashboardMonthlyTargets(targets,sc,today,series),p=dashboardPeriodPerformance({targets,scope:sc,cutoff:today,series});
  assert.ok(Math.abs(rows.reduce((s,r)=>s+r.target,0)-p.target)<.01);assert.equal(rows.reduce((s,r)=>s+r.actual,0),3);
  assert.equal(dashboardMonthlyTargets(null,sc,today,series)[0].target,null);
});
await test('HTTP endpoint requires dashboard access and never forwards client-forged geography',async()=>{
  resetForTests(':memory:');
  const oldUrl=process.env.FBC_PERFORMANCE_URL,oldFetch=globalThis.fetch;
  const restricted=normalizeGeoScope({all:false,nonMunicipal:false,grants:[entireAmanahGrant('Riyadh Amanah')]});
  let forwarded=null;
  const call=()=>new Promise(resolve=>{
    const res={writeHead(code){this.code=code;},end(body){resolve({code:this.code,body:JSON.parse(body)});}};
    handleApi({method:'POST',url:'/api/finance/performance',headers:{},body:{scope:{...scope,to:'2026-11-30'},access:ALL_SCOPE}},res);
  });
  try {
    process.env.FBC_PERFORMANCE_URL='https://finance.example.invalid/performance';
    globalThis.fetch=async(url,options)=>{forwarded=JSON.parse(options.body);const p=fixture();p.context=forwarded.context;p.metrics.expenseCoverage.denominatorPeriod={from:p.context.from,to:p.context.to};return {ok:true,json:async()=>p};};
    setAuthenticator(()=>null);assert.equal((await call()).code,401);assert.equal(forwarded,null);
    setAuthenticator(()=>({user:{id:'finance-test'},access:{permissions:new Set(),scopes:{}},accessVersion:1}));
    assert.equal((await call()).code,403);assert.equal(forwarded,null);
    setAuthenticator(()=>({user:{id:'finance-test'},access:{permissions:new Set(['dashboard']),scopes:{dashboard:restricted},readOnly:true},accessVersion:1}));
    const r=await call();assert.equal(r.code,200);assert.equal(r.body.status,'ready');assert.deepEqual(forwarded.geography,restricted);assert.equal(r.body.context.scopeKey,forwarded.context.scopeKey);
  } finally {setAuthenticator(null);globalThis.fetch=oldFetch;if(oldUrl===undefined)delete process.env.FBC_PERFORMANCE_URL;else process.env.FBC_PERFORMANCE_URL=oldUrl;}
});
await test('Exact entity selection distinguishes headquarters from a Housing-only Finance response',async()=>{
  const access=normalizeGeoScope({all:false,grants:[],nonMunicipal:true});
  const hq=financeContext({...scope,amanah:HQ_KEY},access,today),housing=financeContext({...scope,amanah:'Housing Sector'},access,today);
  assert.equal(hq.scopeKey,housing.scopeKey);assert.deepEqual(hq.entityKeys,['Housing Sector',HQ_KEY].sort());
  const p=fixture();p.context=housing;assert.equal(normalizeFinancePerformance(p,hq).reason,'context_mismatch');
  let sent;const r=await readFinancePerformance({scope:{...scope,amanah:HQ_KEY},access,today},{env:{FBC_PERFORMANCE_URL:'https://finance.example.test'},fetcher:async(url,init)=>{sent=JSON.parse(init.body);const result=fixture();result.context=sent.context;return {ok:true,json:async()=>result};}});
  assert.equal(r.status,'ready');assert.deepEqual(sent.context.entityKeys,hq.entityKeys);
});
console.log(`Revenue Management / FBC integration: ${n} tests passed.`);
