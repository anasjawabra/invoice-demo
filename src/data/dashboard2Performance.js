import { selectedRevenueEntities } from './revenueEntityScope';
// Dashboard 2 only. Targets use the saved reference plan and cash receipts;
// change contributions use the platform's matched invoice-period comparison.
import { monthRows, plannedTo, addDays, isCalendarYear } from './plans/planMath';
import { monthsBetween } from './revenueMetrics';
import { DATA_START, REVENUE_SOURCES, amanahFilterOptions } from './revenueLedger';
import { headlineCfg } from './measure';
import { ratioValue } from './dashboard2';
import { appropriationOf, appropriationKeys, APPROPRIATION_YEAR, HQ_KEY } from './appropriations';
import { normalizeGeoScope } from './geoScope';

export function dashboardAppropriation(scope, access, collected) {
  const unavailable=reason=>({amount:null,rate:null,collected,reason});
  if(scope.from?.slice(0,4)!==String(APPROPRIATION_YEAR)||scope.to?.slice(0,4)!==String(APPROPRIATION_YEAR)) return unavailable('year');
  if(['source','status','scopeType','mainClass','muni'].some(k=>scope[k]&&scope[k]!=='all')||(scope.product?.length&&scope.product!=='all')) return unavailable('allocation');
  const auth=normalizeGeoScope(access);let keys=selectedRevenueEntities(scope.amanah)||appropriationKeys();
  if(!auth.all) {
    const permitted=auth.grants.map(g=>g.amanah).concat(auth.nonMunicipal?['Housing Sector',HQ_KEY]:[]);
    keys=keys.filter(k=>permitted.includes(k));
    if(auth.grants.some(g=>keys.includes(g.amanah)&&(g.municipalities!=='all'||!g.direct||!g.notSpecified))) return unavailable('allocation');
  }
  if(!keys.length||keys.some(k=>!appropriationOf(k,APPROPRIATION_YEAR))) return unavailable('scope');
  const amount=keys.reduce((s,k)=>s+appropriationOf(k,APPROPRIATION_YEAR).revAdjusted,0);
  return {amount,rate:ratioValue(collected,amount),collected,reason:null,year:APPROPRIATION_YEAR};
}

export function dashboardCashActual(series,scope,cutoff) {
  const through=scope.to<cutoff?scope.to:cutoff;
  if(scope.from<DATA_START||scope.from>through) return null;
  const observed=new Map((series?.months||[]).map((m,i)=>[m,series.values?.[i]]));
  const values=monthsBetween(scope.from,through).map(m=>observed.get(m));
  return values.length&&values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0):null;
}

export function dashboardMonthlyTargets(targets,scope,cutoff,series) {
  const through=scope.to<cutoff?scope.to:cutoff;
  const observed=new Map((series?.months||[]).map((m,i)=>[m,series.values?.[i]]));
  return monthsBetween(scope.from,through).map(month=>{
    const from=scope.from>`${month}-01`?scope.from:`${month}-01`;
    const row=monthRows({start:from,end:through}).find(r=>r.ym===month);
    const p=dashboardPeriodPerformance({targets,scope:{...scope,from,to:row.end},cutoff,series:{months:[month],values:[observed.get(month)]}});
    return {month,actual:observed.get(month)??null,target:p.target};
  });
}

const finite = Number.isFinite;
const bi = (ar, en) => ({ ar, en });
export function targetScopeIssue(targets, scope, cutoff) {
  if (['source','status','scopeType','mainClass'].some(k => scope[k] && scope[k] !== 'all') || (scope.product?.length && scope.product !== 'all')) return 'unallocated_filter';
  if (!scope.from || !scope.to || scope.from > cutoff) return 'future';
  const period = targets?.reference?.period;
  if (targets?.reference?.state !== 'ok') return 'reference';
  if (!isCalendarYear(period) || scope.from < period.start || scope.to > period.end) return 'period';
  if (targets.scopeKind === 'plan_entities' && scope.amanah === 'all') return 'entities';
  if (!(targets.collectionAmountAnnual?.value > 0) || targets.reference.targetState !== 'ok') return 'target';
  const weights = targets.monthlyCurve?.weights;
  if (!Array.isArray(weights) || weights.length !== 12 || weights.some(v => !finite(v) || v < 0) || Math.abs(weights.reduce((a,b)=>a+b,0)-1) > 1e-6) return 'distribution';
  return null;
}

export function dashboardPeriodPerformance({ targets, scope, cutoff, series, outlook }) {
  const issue = targetScopeIssue(targets, scope, cutoff);
  if (issue) return { issue, actual: null, target: null, achievement: null, gap: null, expectedGap: null };
  const through = scope.to < cutoff ? scope.to : cutoff;
  const annualTarget = targets.collectionAmountAnnual.value;
  const rows = monthRows(targets.reference.period);
  const amounts = targets.monthlyCurve.weights.map(w => w * annualTarget);
  const target = plannedTo(amounts, rows, through) - plannedTo(amounts, rows, addDays(scope.from, -1));
  const observed = new Map((series?.months || []).map((m,i)=>[m,series.values?.[i]]));
  const values = monthsBetween(scope.from, through).map(m=>observed.get(m));
  const actual = scope.from >= DATA_START && values.length && values.every(finite) ? values.reduce((a,b)=>a+b,0) : null;
  const sameOutlook = outlook?.cutoff === through && outlook?.year === through.slice(0,4);
  const expected = sameOutlook && finite(outlook.expectedYear) ? outlook.expectedYear : null;
  return { issue: null, from: scope.from, through, actual, target, annualTarget, achievement: ratioValue(actual,target), gap: finite(actual) ? actual-target : null,
    expected, expectedGap: finite(expected) ? expected-annualTarget : null, year: through.slice(0,4) };
}

// The optional billing assumption is saved for the whole plan. Use the same
// period share as Plan Factors, never a collection target as a billing amount.
export function dashboardBillingPerformance({plan, targets, scope, period, net}) {
  if (!period || period.issue || !finite(net) || !(period.annualTarget > 0) ||
      !finite(period.target) || period.target <= 0 || targets?.scopeKind !== 'ministry' ||
      targets.reference?.masked || targets.reference?.state !== 'ok' ||
      !targets.reference.planId || plan?.planId !== targets.reference.planId ||
      plan.versionId !== targets.reference.versionId || plan.referenceState !== 'ok' ||
      plan.masked || plan.content?.target?.masked || plan.scope?.kind !== 'ministry' ||
      scope.amanah !== 'all' || (scope.muni && scope.muni !== 'all') ||
      targetScopeIssue(targets,scope,period.through)) return null;
  const annual = plan.content?.advanced?.billingTarget;
  if (!finite(annual) || annual <= 0) return null;
  const target = annual * (period.target / period.annualTarget);
  return {annual, target, gap: net - target, achievement: ratioValue(net,target)};
}

export function buildDashboardContributions(current, previous, comparison, dimension = 'amanah') {
  const unavailable = { available: false, rows: [], total: null, increases: null, decreases: null };
  if (!comparison?.comparable || !current?.matrix?.amanahSource || !previous?.matrix?.amanahSource) return unavailable;
  const labels = dimension === 'source' ? REVENUE_SOURCES : Object.fromEntries(amanahFilterOptions().map(e=>[e.key,bi(e.ar,e.en)]));
  const buckets = new Map();
  for (const [snapshot, side] of [[current,'current'],[previous,'previous']]) {
    for (const cell of snapshot.matrix.amanahSource) {
      if (!finite(cell.collected)) return unavailable;
      const key = cell[dimension];
      if (!buckets.has(key)) buckets.set(key,{ key, label: labels[key] || bi(key,key), current: 0, previous: 0 });
      buckets.get(key)[side] += cell.collected;
    }
  }
  const rows = [...buckets.values()].map(r=>({...r,change:r.current-r.previous})).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change));
  const total = rows.reduce((s,r)=>s+r.change,0);
  // An incomplete breakdown must never masquerade as a full explanation.
  if (!finite(current.totals?.collected) || !finite(previous.totals?.collected) || Math.abs(total-(current.totals.collected-previous.totals.collected)) > .01) return unavailable;
  return { available: true, rows, total, increases: rows.reduce((s,r)=>s+Math.max(0,r.change),0), decreases: rows.reduce((s,r)=>s+Math.min(0,r.change),0) };
}

export async function loadDashboardContributionPair(rev) {
  // Historical invoice cohorts must be measured at each period's own end.
  const current = rev.scopeEff.to >= rev.cfg.cutoff ? rev.snapshot : await rev.data.snapshot(rev.scopeEff,{cfg:headlineCfg(rev.cfg)});
  return { current, previous: rev.prevSnapshot, comparison: rev.comparison };
}

export function contributionRows(rows, limit = 6) {
  if (rows.length <= limit) return rows;
  const rest = rows.slice(limit);
  return [...rows.slice(0,limit), { key: '__rest', remainder: true, label: bi(`باقي العناصر (${rest.length})`,`Other items (${rest.length})`),
    current: rest.reduce((s,r)=>s+r.current,0), previous: rest.reduce((s,r)=>s+r.previous,0), change: rest.reduce((s,r)=>s+r.change,0) }];
}
