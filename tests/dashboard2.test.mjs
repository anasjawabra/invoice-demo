import {revenuePace,revenueConcentration,revenueMatrix,revenueEntityRows} from '../src/data/revenueOpportunities.js';
import { HQ_KEY, HQ_LABEL } from '../src/data/appropriations.js';
import { ALL_SCOPE, geoScopeFromAmanahKeys } from '../src/data/geoScope.js';
import { permittedAmanahOptions } from '../src/components/filters/filterLogic.js';
import { buildScopeDefs } from '../src/components/filters/filterConfig.js';
import { buildRegionalDataset } from '../src/data/regional/regionalPerformance.js';
import { revenueTrendRows, revenueTrendScale } from '../src/data/revenueTrend.js';
import { revenueTreemap } from '../src/data/revenueVisuals.js';
import assert from 'node:assert/strict';
import { loadStore } from '../server/store.js';
import { snapshot, series } from '../server/engine.js';
import { DEFAULT_CONFIG } from '../src/data/revenueMetrics.js';
import { loadComparison } from '../src/data/comparison.js';
import { canOpenRoute, filterNav } from '../src/data/accessModel.js';
import { dashboard2Model, timelineMode, ratioValue, forecastMonths, buildDashboardOutlook, loadDashboardOutlook, millionNumber, formatDashboardAmount, dashboardChartX, dashboardMapEncoding } from '../src/data/dashboard2.js';
import { dashboardBillingPerformance, targetScopeIssue, dashboardPeriodPerformance, buildDashboardContributions, loadDashboardContributionPair, contributionRows } from '../src/data/dashboard2Performance.js';

const cutoff = '2026-12-07';
const store = loadStore(cutoff, { size: 'compact' });
const cfg = { ...DEFAULT_CONFIG, cutoff };
const full = { from: '2026-01-01', to: cutoff, amanah: 'all', source: 'all', muni: 'all', scopeType: 'all', status: 'all', product: [], mainClass: 'all' };
const data = {
  snapshot: async (scope, extra = {}) => snapshot(store, { scope, cfg, ...extra }),
  series: async (scope, extra = {}) => series(store, { scope, cfg: { ...cfg, cutoff: extra.asOf || cutoff }, ...extra }),
};
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .01, `${actual} != ${expected}`);
let passed = 0;
async function test(name, run) { try { await run(); passed++; } catch (e) { e.message = `${name}: ${e.message}`; throw e; } }

for (const selection of [{}, { amanah: 'Jeddah Amanah' }, { source: 'fines' }, { from: '2026-09-15', to: '2026-11-18' }, { org: { amanahKeys: ['Riyadh Amanah'] } }]) {
  await test(`Reconcile source service ${JSON.stringify(selection)}`, async () => {
    const scope = { ...full, ...selection };
    const snap = await data.snapshot(scope);
    const comparison = await loadComparison(data, scope, cfg, snap);
    const model = dashboard2Model(snap, comparison.prev, comparison.comparison);
    assert.equal(model.totals, snap.totals);
    assert.ok(snap.totals.count > 0);
    near(model.sources.reduce((sum, r) => sum + r.net, 0), snap.totals.net);
    near(model.exclusions.reduce((sum, r) => sum + r.amount, 0), snap.totals.exclusions);
    near(model.statuses.reduce((sum, r) => sum + r.count, 0), snap.totals.count);
    const end = timelineMode(model.timeline, true).at(-1);
    near(end.net, snap.totals.net);
    near(end.collected, snap.totals.collected);
    near(model.rate, snap.totals.collected / snap.totals.net);
    near(snap.totals.gross - snap.totals.exclusions, snap.totals.net);
    const outlook = await loadDashboardOutlook({ scopeEff: scope, cfg, data });
    assert.ok(outlook.ready);
    near(outlook.expectedYear, outlook.actual + outlook.remaining);
    assert.equal(outlook.cutoff, scope.to);
  });
}

await test('Unavailable ratios and comparisons stay unavailable', async () => {
  assert.equal(ratioValue(0, 0), null);
  assert.equal(ratioValue(undefined, 50), null);
  assert.equal(ratioValue(0, 50), 0);
  const snap = await data.snapshot(full);
  const model = dashboard2Model(snap, null, null);
  assert.equal(model.change, null);
  assert.equal(model.rateChange, null);
  assert.ok(timelineMode(model.timeline, true).every(r => r.previous === null));
});

await test('Monthly comparisons distinguish covered zero receipts from an unmatched month', async () => {
  const snap = await data.snapshot(full);
  const previous = {scope:{from:'2025-01-01',to:'2025-01-31'},cutoff:'2025-01-31',byMonth:[]};
  const { timeline } = dashboard2Model(snap, previous, { comparable:true });
  assert.equal(timeline[0].previous, 0);
  assert.equal(timeline[1].previous, null);
  assert.equal(timelineMode(timeline,true)[1].previous, null);
});

await test('Missing months do not become a complete cumulative amount', () => {
  const rows = [{ month: '2026-01', net: 10, collected: 3, previous: 2 }, { month: '2026-02', net: null, collected: null, previous: null }, { month: '2026-03', net: 15, collected: 7, previous: 4 }];
  assert.equal(timelineMode(rows), rows);
  assert.equal(timelineMode(rows, true).at(-1).collected, null);
});

await test('Calendar forecast handles leap years and year boundaries', () => {
  near(forecastMonths('2028-02-01', '2028-02-29', 300), 300);
  near(forecastMonths('2026-12-08', '2026-12-31', 310), 240);
  near(forecastMonths('2027-01-01', '2026-12-31', 310), 0);
  assert.equal(forecastMonths('2026-12-08', '2026-12-31', null), null);
  const values = { months: ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03'], values: [300, 300, 300, 300, 300, 150] };
  const result = buildDashboardOutlook(values, '2026-03-15');
  near(result.monthlyRate, 300);
  near(result.actual, 750);
  near(result.remaining, 300 * (16 / 31 + 9));
  near(result.expected90, 300 * (16 / 31 + 1 + 1 + 13 / 30));
  assert.equal(result.through, '2026-06-13');
});

await test('Unavailable history is not zero; observed zero is valid', () => {
  const absent = buildDashboardOutlook({ months: ['2026-01'], values: [300] }, '2026-01-20');
  assert.equal(absent.ready, false);
  assert.equal(absent.expectedYear, null);
  assert.equal(absent.expected90, null);
  const zero = buildDashboardOutlook({ months: ['2026-01', '2026-02', '2026-03', '2026-04'], values: [0, 0, 0, 0] }, '2026-04-15');
  assert.equal(zero.ready, true);
  assert.equal(zero.expectedYear, 0);
});

await test('Revenue Management retains dashboard authorisation and replaces the old navigation entry', () => {
  for (const route of ['/insights-2']) {
    assert.equal(canOpenRoute(route, []), false);
    assert.equal(canOpenRoute(route, ['invoices_collected']), false);
    assert.equal(canOpenRoute(route, ['dashboard']), true);
  }
  const nav = filterNav(['dashboard']).flatMap(g => g.items).map(i => i.to);
  assert.ok(!nav.includes('/insights') && nav.includes('/insights-2'));
});

await test('Display unit is always millions, including zero and small amounts', () => {
  assert.equal(millionNumber(9304006169), '9,304.0');
  assert.equal(millionNumber(250000), '0.3');
  assert.equal(millionNumber(0), '0.0');
  assert.equal(millionNumber(null), '—');
  assert.equal(formatDashboardAmount(250000, 'en'), '0.3 M SAR');
});

await test('Arabic months run from right to left, English from left to right', () => {
  assert.ok(dashboardChartX(0, 12, true) > dashboardChartX(11, 12, true));
  assert.ok(dashboardChartX(0, 12, false) < dashboardChartX(11, 12, false));
  near(dashboardChartX(0, 12, true), dashboardChartX(11, 12, false));
});

await test('Amounts never colour polygons; circle area encodes magnitude', () => {
  const small = dashboardMapEncoding('collected', 25, 100);
  const large = dashboardMapEncoding('collected', 100, 100);
  assert.equal(small.fill, large.fill);
  near(large.radius ** 2 / small.radius ** 2, 4);
  assert.equal(dashboardMapEncoding('uncollected', null, 100).radius, 0);
  assert.equal(dashboardMapEncoding('uncollected', -25, 100).negative, true);
  assert.equal(dashboardMapEncoding('rate', .8, 1).radius, 0);
  assert.notEqual(dashboardMapEncoding('rate', .8, 1).fill, dashboardMapEncoding('rate', .2, 1).fill);
});

const targetFixture = {
  reference: { state:'ok', targetState:'ok', period:{start:'2026-01-01',end:'2026-12-31'} },
  scopeKind:'ministry', collectionAmountAnnual:{value:12000000}, monthlyCurve:{weights:Array(12).fill(1/12)}
};
await test('Billing compares net invoicing to its own saved amount, weighted for the selected period',()=>{
  const scope={...full,from:'2026-04-01',to:'2026-04-15'};
  const targets={...targetFixture,reference:{...targetFixture.reference,planId:'A',versionId:'2'}};
  const plan={referenceState:'ok',planId:'A',versionId:'2',scope:{kind:'ministry'},content:{advanced:{billingTarget:24000000}}};
  const period=dashboardPeriodPerformance({targets,scope,cutoff,series:{months:['2026-04'],values:[150000]}});
  const input={targets,plan,scope,period,net:800000};
  const billed=dashboardBillingPerformance(input);
  near(period.target,500000);near(period.gap,-350000);
  near(billed.target,1000000);near(billed.achievement,.8);near(billed.gap,-200000);
  near(dashboardBillingPerformance({...input,net:1200000}).gap,200000);
  near(dashboardBillingPerformance({...input,net:0}).achievement,0);
  for (const override of [
    {net:null},{plan:{...plan,versionId:'1'}},{plan:{...plan,masked:true}},
    {plan:{...plan,content:{advanced:{collectionRate:.6}}}},
    {plan:{...plan,content:{advanced:{billingTarget:0}}}},
    {targets:{...targets,scopeKind:'available'}},{targets:{...targets,scopeKind:'plan_entities'}},
    {scope:{...scope,amanah:'Jeddah Amanah'}},{scope:{...scope,source:'fines'}},{scope:{...scope,muni:'municipality'}}
  ]) assert.equal(dashboardBillingPerformance({...input,...override}),null);
});
await test('Target uses the selected payment period, its monthly curve and signed differences', () => {
  const scope={...full,from:'2026-09-16',to:'2026-10-15'};
  const p=dashboardPeriodPerformance({targets:targetFixture,scope,cutoff,series:{months:['2026-09','2026-10'],values:[400000,500000]},outlook:{year:'2026',cutoff:scope.to,expectedYear:11000000}});
  near(p.target,1000000*(15/30+15/31)); near(p.actual,900000); near(p.gap,p.actual-p.target); near(p.achievement,p.actual/p.target); near(p.expectedGap,-1000000);
  const q=dashboardPeriodPerformance({targets:targetFixture,scope:{...full,from:'2026-01-01',to:'2026-01-31'},cutoff,series:{months:['2026-01'],values:[2000000]}});
  near(q.achievement,2); near(q.gap,1000000); assert.equal(q.expectedGap,null);
});
await test('Missing, zero, incompatible filters and stale outlook never fabricate target performance', () => {
  const scope={...full,from:'2026-01-01',to:'2026-01-31'};
  const compute=values=>dashboardPeriodPerformance({targets:targetFixture,scope,cutoff,series:{months:['2026-01'],values},outlook:{year:'2026',cutoff:'2026-12-07',expectedYear:1}});
  assert.equal(compute([0]).achievement,0); near(compute([0]).gap,-1000000);
  assert.equal(compute([null]).actual,null); assert.equal(compute([]).gap,null); assert.equal(compute([0]).expectedGap,null);
  for(const patch of [{source:'fines'},{status:'collected'},{product:['p1']},{scopeType:'municipality'},{mainClass:'a'}]) assert.equal(targetScopeIssue(targetFixture,{...scope,...patch},cutoff),'unallocated_filter');
  assert.equal(targetScopeIssue(targetFixture,{...scope,from:'2025-12-01'},cutoff),'period');
  assert.equal(targetScopeIssue({...targetFixture,scopeKind:'plan_entities'},scope,cutoff),'entities');
  assert.equal(targetScopeIssue({...targetFixture,collectionAmountAnnual:{value:null}},scope,cutoff),'target');
  assert.equal(targetScopeIssue({...targetFixture,monthlyCurve:{weights:[1]}},scope,cutoff),'distribution');
  const zeroMonth={...targetFixture,monthlyCurve:{weights:[0,...Array(11).fill(1/11)]}};
  const p=dashboardPeriodPerformance({targets:zeroMonth,scope,cutoff,series:{months:['2026-01'],values:[0]}}); near(p.target,0); near(p.gap,0); assert.equal(p.achievement,null);
});
for(const selection of [{},{amanah:'Riyadh Amanah'},{source:'fines'},{from:'2026-09-15',to:'2026-11-18'}]) {
  await test(`Contribution reconciliation at matched measurement dates ${JSON.stringify(selection)}`,async()=>{
    const scope={...full,...selection};const snap=await data.snapshot(scope);const cmp=await loadComparison(data,scope,cfg,snap);
    const pair=await loadDashboardContributionPair({data,cfg,scopeEff:scope,snapshot:snap,prevSnapshot:cmp.prev,comparison:cmp.comparison});
    for(const dimension of ['amanah','source']) {
      const result=buildDashboardContributions(pair.current,pair.previous,pair.comparison,dimension);
      assert.equal(result.available,true);near(result.total,cmp.curr.totals.collected-cmp.prev.totals.collected);near(result.increases+result.decreases,result.total);
      near(contributionRows(result.rows).reduce((s,r)=>s+r.change,0),result.total);
    }
  });
}
await test('Contributions preserve new and vanished entities, prior zero, negative and unavailable data',()=>{
  const snap=rows=>({totals:{collected:rows.reduce((s,r)=>s+r.collected,0)},matrix:{amanahSource:rows}});
  const cur=snap([{amanah:'new',source:'fees',collected:50}]);const old=snap([{amanah:'old',source:'fees',collected:80}]);
  const p=buildDashboardContributions(cur,old,{comparable:true});near(p.total,-30);near(p.increases,50);near(p.decreases,-80);
  assert.equal(p.rows.find(r=>r.key==='new').previous,0);assert.equal(p.rows.find(r=>r.key==='old').current,0);
  assert.equal(buildDashboardContributions(cur,old,{comparable:false}).total,null);
  assert.equal(buildDashboardContributions({...cur,totals:{collected:70}},old,{comparable:true}).available,false);
});
await test('Merged trend keeps issue-date collections separate from payment-date receipts and aligns months',()=>{
  const rows=revenueTrendRows([{month:'2026-02',net:20,collected:8,previous:6},{month:'2026-01',net:10,collected:0,previous:null}],[{month:'2026-01',actual:3,target:5},{month:'2026-02',actual:12,target:7}]);
  assert.deepEqual(rows.map(r=>r.month),['2026-01','2026-02']);assert.equal(rows[0].collected,0);assert.equal(rows[1].collected,8);assert.equal(rows[1].actual,12);
  const cumulative=revenueTrendRows(rows,rows,true);assert.equal(cumulative[1].net,30);assert.equal(cumulative[1].collected,8);assert.equal(cumulative[1].actual,15);assert.equal(cumulative[1].target,12);assert.equal(cumulative[1].previous,null);
});
await test('Missing cash or target observations remain gaps, including in the cumulative reading',()=>{
  const input=[{month:'2026-01',net:1,collected:1},{month:'2026-02',net:2,collected:2}];
  const rows=revenueTrendRows(input,[{month:'2026-02',actual:0,target:0}],true);
  assert.equal(rows[0].actual,null);assert.equal(rows[1].actual,null);assert.equal(rows[1].target,null);assert.equal(rows[1].collected,3);
});
await test('Headquarters selects the central revenue group without duplicating its Housing breakdown',async()=>{
  const hq=await data.snapshot({...full,amanah:HQ_KEY}),housing=await data.snapshot({...full,amanah:'Housing Sector'});
  near(hq.totals.collected,housing.totals.collected);assert.ok(hq.totals.count>0);
  const both=await data.snapshot({...full,amanah:[HQ_KEY,'Housing Sector']});near(both.totals.net,hq.totals.net);
  const national=await data.snapshot(full),regional=buildRegionalDataset({snapshot:national});
  assert.equal(regional.unattributed.label.ar,HQ_LABEL.ar);assert.equal(regional.unattributed.central,true);
  near(regional.unattributed.cur.collected,hq.totals.collected);
  near(regional.regions.reduce((sum,r)=>sum+r.cur.collected,0)+hq.totals.collected,national.totals.collected);
});
await test('Headquarters filter respects geographic access and has no municipality choices',()=>{
  assert.ok(permittedAmanahOptions(ALL_SCOPE).some(x=>x.key===HQ_KEY));
  assert.ok(!permittedAmanahOptions(geoScopeFromAmanahKeys(['Riyadh Amanah'])).some(x=>x.key===HQ_KEY));
  const defs=buildScopeDefs(['amanah','municipality'],{access:ALL_SCOPE,today:cutoff});
  const muni=defs.find(d=>d.key==='municipality');assert.equal(muni.disabled({amanah:HQ_KEY}),true);
  assert.equal(muni.options({amanah:HQ_KEY})[0].label.ar,'لا بلديات لهذه الجهة');
  assert.equal(muni.disabled({amanah:'Riyadh Amanah'}),false);
});
await test('Year-end cash projection may be below net billing and reconciles to actual cash plus remaining inflows',async()=>{
  const snap=await data.snapshot(full),outlook=await loadDashboardOutlook({scopeEff:full,cfg,data});
  near(outlook.expectedYear,outlook.actual+outlook.remaining);
  assert.ok(outlook.expectedYear>=outlook.actual);assert.ok(outlook.expectedYear<snap.totals.net);
  assert.notEqual(outlook.actual,snap.totals.collected,'Cash by receipt date and collections on issued invoices are distinct');
});
await test('Readable chart ticks cover the original values and do not alter their precision',()=>{
  const values=[2607100,1411800,null],scale=revenueTrendScale(values);
  assert.equal(scale.max,3000000);assert.deepEqual(scale.ticks,[0,1000000,2000000,3000000]);
  assert.deepEqual(values,[2607100,1411800,null]);assert.ok(revenueTrendScale([null,0]).max>0);
});
await test('Exclusion mosaic preserves monetary proportions and tiles the available area without overlaps',()=>{
  for(const values of [[891.5,718.3,614.3,350.3,745.8],[99,1],[0,20,0,10],[1],[.001,1000000,9]]){
    const source=values.map((amount,i)=>({key:String(i),amount})),saved=JSON.stringify(source);
    const tiles=revenueTreemap(source),total=values.reduce((s,v)=>s+v,0);
    near(tiles.reduce((s,r)=>s+r.w*r.h,0),7800);
    for(const t of tiles){near(t.w*t.h/7800,t.amount/total);assert.ok(t.x>=0&&t.y>=0&&t.x+t.w<=100.00001&&t.y+t.h<=78.00001);}
    for(let i=0;i<tiles.length;i++)for(let j=i+1;j<tiles.length;j++){
      const a=tiles[i],b=tiles[j];const overlapW=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),overlapH=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
      assert.ok(overlapW<1e-8||overlapH<1e-8);
    }
    assert.equal(JSON.stringify(source),saved);
  }
});
await test('Exclusion mosaic keeps zero, missing and signed amounts out of positive area encoding',()=>{
  assert.deepEqual(revenueTreemap([]),[]);assert.deepEqual(revenueTreemap([{amount:0}]),[]);
  assert.deepEqual(revenueTreemap([{amount:10},{amount:-1}]),[]);
  assert.deepEqual(revenueTreemap([{amount:null}]),[]);
});
await test('Required pace uses year-to-date cash, actual calendar days and complete history',()=>{
  const target={annualTarget:1000,through:'2028-03-01',year:'2028'};
  const outlook={cutoff:target.through,year:'2028',actual:100,expectedYear:500,window:[{month:'2027-12',value:310},{month:'2028-01',value:310},{month:'2028-02',value:290}]};
  const pace=revenuePace({target,cash:999},outlook);
  assert.equal(pace.daysLeft,305);assert.equal(pace.historyDays,91);near(pace.recentDaily,10);
  near(pace.requiredDaily,900/305);near(pace.expectedGap,-500);near(pace.multiplier,90/305);
  assert.deepEqual(pace.months,['2027-12','2028-01','2028-02']);
});
await test('Pace never fabricates rates for unavailable targets, stale periods or missing receipts',()=>{
  const target={annualTarget:1000,through:cutoff,year:'2026'},o={cutoff,year:'2026',actual:200,expectedYear:null,window:[]};
  for(const targetIssue of ['no_access','unallocated_filter','period'])assert.equal(revenuePace({target,targetIssue},o).available,false);
  assert.equal(revenuePace({target},{...o,cutoff:'2026-11-30'}).available,false);
  assert.equal(revenuePace({target},{...o,actual:null}).available,false);
  const p=revenuePace({target},o);assert.equal(p.recentDaily,null);assert.equal(p.multiplier,null);assert.equal(p.expectedGap,null);assert.ok(p.requiredDaily>0);
});
await test('Year-end, exceeded targets and zero recent receipts are separate states',()=>{
  const target={annualTarget:1000,through:'2026-12-31',year:'2026'},o={cutoff:target.through,year:'2026',actual:900,expectedYear:900,window:['09','10','11'].map(m=>({month:`2026-${m}`,value:0}))};
  const ended=revenuePace({target},o);assert.equal(ended.daysLeft,0);assert.equal(ended.requiredDaily,null);assert.equal(ended.recentDaily,0);assert.equal(ended.multiplier,null);near(ended.expectedGap,-100);
  const exceeded=revenuePace({target},{...o,actual:1100,expectedYear:1100});assert.equal(exceeded.requiredDaily,0);near(exceeded.expectedGap,100);
  const zeroHistory=revenuePace({target:{...target,through:cutoff}},{...o,cutoff});assert.ok(zeroHistory.requiredDaily>0);assert.equal(zeroHistory.multiplier,null);
});
await test('Concentration and matrix reconcile central revenue exactly once and retain source cells',async()=>{
  const snap=await data.snapshot(full),dataset=buildRegionalDataset({snapshot:snap}),c=revenueConcentration(dataset),matrix=revenueMatrix(dataset);
  assert.equal(c.available,true);near(c.total,snap.totals.outstanding);near(c.amount+c.remainder,c.total);near(c.share,c.amount/c.total);
  assert.equal(revenueEntityRows(dataset).filter(r=>r.key===HQ_KEY).length,1);
  assert.ok(!revenueEntityRows(dataset).some(r=>r.key==='Housing Sector'));
  near(matrix.rows.reduce((sum,row)=>sum+row.cur.uncollected,0),c.total);
  for(const row of matrix.rows){near(row.sources.reduce((sum,s)=>sum+s.cur.uncollected,0),row.cur.uncollected);near(row.sources.reduce((sum,s)=>sum+s.cur.net,0),row.cur.net);}
  assert.equal(new Set(matrix.columns.map(c=>c.key)).size,matrix.columns.length);
});
await test('Concentration and matrix retain source filters and authorisation',async()=>{
  const snap=await data.snapshot(full),dataset=buildRegionalDataset({snapshot:snap,authorisedKeys:['Riyadh Amanah']});
  const c=revenueConcentration(dataset),matrix=revenueMatrix(dataset);
  assert.equal(matrix.rows.length,1);assert.equal(matrix.rows[0].key,'Riyadh Amanah');near(c.share,1);
  const filtered=buildRegionalDataset({snapshot:await data.snapshot({...full,source:'fines'})});
  assert.deepEqual(revenueMatrix(filtered).columns.map(c=>c.key),['fines']);
  near(revenueConcentration(filtered).total,filtered.total.cur.uncollected);
});
await test('Zero, missing, negative and unreconciled concentration are never misleading percentages',()=>{
  const ds={entities:[],total:{cur:{uncollected:0}},reconciliation:{ok:true}};
  assert.equal(revenueConcentration(ds).available,true);assert.equal(revenueConcentration(ds).share,null);assert.deepEqual(revenueMatrix(ds).rows,[]);
  assert.equal(revenueConcentration({...ds,total:{cur:{uncollected:null}}}).available,false);
  assert.equal(revenueConcentration({...ds,total:{cur:{uncollected:10}}}).available,false);
  assert.equal(revenueConcentration({...ds,reconciliation:{ok:false}}).available,false);
  assert.equal(revenueConcentration({...ds,entities:[{cur:{uncollected:-10}}],total:{cur:{uncollected:-10}}}).available,false);
});
console.log(`Dashboard 2: ${passed} tests passed (reconciliation, forecasts, targets, contributions, access, units, RTL and map semantics).`);
