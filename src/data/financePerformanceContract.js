import { selectedRevenueEntities } from './revenueEntityScope';
// FBC owns these two calculated indicators. IIM validates the response and displays
// the supplied percentages; it never substitutes its demo budget or invoice cash.
import { isISODate } from './plans/planMath';
import { geoScopeKey } from './geoScope';

export const FINANCE_CHAPTERS = [1,2,3];
export const FINANCE_SCHEMA_VERSION = 2;
export function financeContext(scope, access, today) {
  if (!isISODate(scope?.to)||!isISODate(today)) return null;
  const from=scope?.from, to=scope?.to < today ? scope.to : today;
  if (!isISODate(from)||!isISODate(to)||from>to||from.slice(0,4)!==to.slice(0,4)) return null;
  const entityKeys=selectedRevenueEntities(scope.amanah)?.sort()||null;
  return { fiscalYear:Number(from.slice(0,4)),from,to,scopeKey:geoScopeKey(access),entityKeys,chapters:[...FINANCE_CHAPTERS],currency:'SAR',unit:'SAR' };
}
export function financeFilterSupported(scope) {
  return ['source','status','scopeType','mainClass'].every(k=>!scope?.[k]||scope[k]==='all') && (!scope?.product?.length||scope.product==='all');
}
export function normalizeFinancePerformance(payload, context) {
  const fail=reason=>({status:'unavailable',reason,context,metrics:{budgetCoverage:null,expenseCoverage:null}});
  if (payload?.status!=='ready') return fail('source_unavailable');
  const c=payload.context;
  if(payload.schemaVersion!==FINANCE_SCHEMA_VERSION||!c||['fiscalYear','from','to','scopeKey','currency','unit'].some(k=>c[k]!==context[k])||JSON.stringify(c.entityKeys)!==JSON.stringify(context.entityKeys)||JSON.stringify(c.chapters)!==JSON.stringify(FINANCE_CHAPTERS)) return fail('context_mismatch');
  const source=payload.source;
  if(source?.system!=='FBC'||typeof source.version!=='string'||!source.version||typeof source.updatedAt!=='string'||!Number.isFinite(Date.parse(source.updatedAt))) return fail('invalid_source');
  const metrics={};
  for (const [key,denom] of [['budgetCoverage','budget'],['expenseCoverage','expenses']]) {
    const m=payload.metrics?.[key];
    if(m?.status==='unavailable') {metrics[key]=null;continue;}
    const period=key==='budgetCoverage'?{from:`${context.fiscalYear}-01-01`,to:`${context.fiscalYear}-12-31`}:{from:context.from,to:context.to};
    if(m?.status!=='available'||![m.valuePercent,m.collected,m[denom]].every(Number.isFinite)||m.valuePercent<0||m.collected<0||!(m[denom]>0)||m.denominatorPeriod?.from!==period.from||m.denominatorPeriod?.to!==period.to) return fail('invalid_metric');
    // A half-tenth tolerance accepts source percentages rounded to one decimal.
    if(Math.abs(m.valuePercent-m.collected/m[denom]*100)>.051) return fail('inconsistent_metric');
    metrics[key]={valuePercent:m.valuePercent,collected:m.collected,[denom]:m[denom],denominatorPeriod:period};
  }
  return {status:'ready',context,source:{system:'FBC',version:source.version,updatedAt:source.updatedAt},metrics};
}
