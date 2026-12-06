import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root='.audit-artifacts/2026-10-25-release';
const read=async(file)=>JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));
const digest=async(file)=>({file,sha256:createHash('sha256').update(await fs.readFile(file)).digest('hex')});
const suites=[];
for(const name of (await fs.readdir(`${root}/ui`)).sort()){
  const file=`${root}/ui/${name}/${name==='previous'?'regressions.json':'results.json'}`; const data=await read(file);
  suites.push({name,...await digest(file),cases:data.results.length,failed:data.results.filter((r)=>r.passed!==true).length,errors:data.errors.length});
}
const matrix=await read(`${root}/matrix/report.json`);const recheck=await read(`${root}/matrix-recheck/report.json`);
const matches=(r)=>r.width===1440&&r.lang==='en'&&(r.path||r.route)==='/settings/data-sources';
if(matrix.results.filter(matches).length!==1||recheck.results.length!==1||!matches(recheck.results[0]))throw new Error('Unexpected recheck scope');
const effective=matrix.results.map((r)=>matches(r)?recheck.results[0]:r);
const bad=(r)=>r.failed||r.overflow?.length||r.unnamed?.length||!r.fontsLoaded;
const exportRoot=`${root}/exports/final`;const inspection=await read(`${exportRoot}/inspection.json`);
const wordRenders=await read(`${exportRoot}/page-review-v3/render-manifest.json`);
const renders=await read(`${exportRoot}/page-review-v2/render-manifest.json`);
const files=[];for(const item of inspection)for(const ext of ['docx','pptx','pdf'])files.push(await digest(`${exportRoot}/${item.id}.${ext}`));
const production=await read(`${root}/production-final-v3.json`);const staticProbe=await read(`${root}/static-final.json`);const smoke=await read(`${root}/production-exports/results.json`);
const summary={capturedAt:new Date().toISOString(),preview:'http://127.0.0.1:4188',suites,interactions:{cases:suites.reduce((n,s)=>n+s.cases,0),failed:suites.reduce((n,s)=>n+s.failed+s.errors,0)},matrix:{configurations:effective.length,rawFailures:matrix.results.filter(bad),rechecked:{width:1440,lang:'en',theme:'light',path:'/settings/data-sources',reason:'Original check overlapped an in-place build. Original failed evidence is retained.'},effectiveProblems:effective.filter(bad),runtimeErrors:[...matrix.errors,...recheck.errors],accessibilityProblems:matrix.accessibility.filter((r)=>r.violations.length),reportsGenerated:matrix.generated},exports:{cases:inspection,files,wordPages:wordRenders.reduce((n,r)=>n+r.pages,0),pptxSlides:inspection.reduce((n,r)=>n+r.slides,0),browserPdfPages:inspection.reduce((n,r)=>n+r.browserPdfPages,0),blankPrintPages:renders.reduce((n,r)=>n+(r.blankTextPages?.length||0),0),review:'All pages rendered and contact sheets reviewed; changed pages reviewed at original size. LibreOffice and Chromium, not Microsoft Office.'},production,staticProbe,productionExportActions:smoke,gutters:await read(`${root}/gutters/results.json`),dependencies:(await read('tmp/release-audit-dependencies.json')).metadata.vulnerabilities,tests:await digest('tmp/release-tests.log'),buildLogs:['tmp/release-build-final-v3.log','tmp/release-api-retry.log'],sourceFiles:[]};
for(const file of ['src/utils/exportReportModel.js','src/styles/pdf-foundation.css','server/standalone.js','static-server.mjs','vite.config.js','package.json','package-lock.json','dist/index.html','dist-server/server.mjs','api/_handler.mjs'])summary.sourceFiles.push(await digest(file));
await fs.writeFile(`${root}/summary.json`,JSON.stringify(summary,null,2));
console.log(JSON.stringify({interactions:summary.interactions,matrix:{configurations:effective.length,initialFailures:summary.matrix.rawFailures.length,effectiveProblems:summary.matrix.effectiveProblems.length},exports:{cases:inspection.length,wordPages:summary.exports.wordPages,pptxSlides:summary.exports.pptxSlides,pdfPages:summary.exports.browserPdfPages},productionReady:production.productionReady},null,2));
if(summary.interactions.cases!==98||summary.interactions.failed||effective.length!==170||effective.some(bad)||summary.matrix.runtimeErrors.length||summary.matrix.accessibilityProblems.length||matrix.generated.some((r)=>!r.shown)||inspection.some((r)=>Object.values(r.missing).some((m)=>m.length)||r.slideBounds.length)||production.traversal.leakedSentinel||staticProbe.traversal.leakedSentinel||smoke.results.length!==3||smoke.errors.length)process.exitCode=1;
