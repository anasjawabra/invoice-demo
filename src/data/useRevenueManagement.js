import { useRevenue } from '../context/RevenueContext';
import { useAccess } from '../context/AuthContext';
import { useAsync } from '../utils/useAsync';
import { usePlans } from './plans/usePlans';
import { referenceFor,referenceTargets,targetsForScope } from './referenceTarget';
import { allowedEntityKeys } from './reportAccess';
import { geoScopeKey } from './geoScope';
import { post } from '../api/client';
import { dashboardBillingPerformance,dashboardCashActual,dashboardAppropriation,dashboardMonthlyTargets,dashboardPeriodPerformance,targetScopeIssue } from './dashboard2Performance';

export function useRevenueManagement(outlook,retry) {
  const rev=useRevenue();const access=useAccess();const plans=usePlans();
  const key=`${rev.currentScopeKey}|${rev.dataVersion}|${retry}`;
  const cashState=useAsync(async()=>({key,series:await rev.data.series(rev.scopeEff,{asOf:rev.scopeEff.to<rev.cfg.cutoff?rev.scopeEff.to:rev.cfg.cutoff})}),[rev.data,key]);
  const financeState=useAsync(async signal=>({key,result:await post('/finance/performance',{scope:rev.scopeEff},{signal,cached:false})}),[rev.data,key]);
  const series=cashState.data?.key===key&&!cashState.loading&&!cashState.error?cashState.data.series:null;
  const cash=dashboardCashActual(series,rev.scopeEff,rev.cfg.cutoff);
  const targets=access.can('planning')?targetsForScope(referenceTargets(allowedEntityKeys(access.effectiveScope('planning')),{year:Number(rev.scopeEff.to.slice(0,4))}),rev.scopeEff):null;
  const targetIssue=!targets?'no_access':geoScopeKey(access.effectiveScope('planning'))!==geoScopeKey(access.effectiveScope('dashboard'))?'access_scope':plans.status==='error'?'stale':targetScopeIssue(targets,rev.scopeEff,rev.cfg.cutoff);
  const target=targetIssue?null:dashboardPeriodPerformance({targets,scope:rev.scopeEff,cutoff:rev.cfg.cutoff,series,outlook});
  const billing=target&&targets.scopeKind==='ministry'&&!rev.loading?dashboardBillingPerformance({
    plan:referenceFor(Number(target.year)),targets,scope:rev.scopeEff,period:target,net:rev.snapshot?.totals.net
  }):null;
  const finance=financeState.data?.key===key&&!financeState.loading&&!financeState.error?financeState.data.result:null;
  return {cash,series,targets,target,billing,targetIssue,appropriation:dashboardAppropriation(rev.scopeEff,access.effectiveScope('dashboard'),cash),
    monthly:dashboardMonthlyTargets(targetIssue?null:targets,rev.scopeEff,rev.cfg.cutoff,series),finance,financeLoading:financeState.loading,financeError:financeState.error,loading:cashState.loading};
}
