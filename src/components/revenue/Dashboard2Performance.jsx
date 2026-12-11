import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useRevenue } from '../../context/RevenueContext';
import { useAccess } from '../../context/AuthContext';
import { useAr } from '../../utils/useAr';
import { useAsync } from '../../utils/useAsync';
import { usePlans } from '../../data/plans/usePlans';
import { referenceTargets, targetsForScope, referenceLine, referenceNotice, targetUnavailableText } from '../../data/referenceTarget';
import { allowedEntityKeys } from '../../data/reportAccess';
import { geoScopeKey } from '../../data/geoScope';
import { fmtRangeText } from '../../data/clock';
import { targetScopeIssue, dashboardPeriodPerformance, buildDashboardContributions, loadDashboardContributionPair, contributionRows } from '../../data/dashboard2Performance';
import AppIcon from '../AppIcon';

const pct = v => Number.isFinite(v) ? `${(v*100).toFixed(1)}%` : '—';
const signed = v => v > 0 ? '+' : '';
function TargetNotice({ issue, targets }) {
  const { L,lang } = useAr();
  const messages = {
    unallocated_filter: L('لم يُوزَّع مستهدف الخطة على مصدر الإيراد أو تصنيف الفواتير المختار. اختر جميع المصادر والتصنيفات لعرض المقارنة.','The plan target is not allocated by the selected revenue stream or invoice classification. Select all streams and classifications to compare.'),
    future: L('الفترة المختارة لم تبدأ بعد؛ لا يوجد أداء فعلي للمقارنة.','The selected period has not started; actual performance is not available.'),
    period: L('لا توجد خطة مرجعية سنوية تغطي الفترة المختارة بالكامل.','No annual reference plan covers the entire selected period.'),
    entities: L('الخطة المرجعية تغطي جهات محددة. اختر أمانة مشمولة بالخطة لعرض مستهدفها.','The reference plan covers specific entities. Select an included Amanah to view its target.'),
    distribution: L('التوزيع الشهري للمستهدف غير مكتمل.','The target’s monthly distribution is incomplete.'),
    access_scope: L('نطاق الخطة المتاح لك يختلف عن نطاق لوحة المعلومات؛ المقارنة غير متاحة لهذا الاختيار.','Your available plan scope differs from the dashboard scope; this selection cannot be compared.'),
    stale: L('تعذر تحديث الخطة المرجعية. أعد تحديث الصفحة لعرض المستهدف.','The reference plan could not be refreshed. Reload the page to view its target.')
  };
  return <p className="d2-note" role="status">{messages[issue] || referenceNotice(targets.reference,lang) || targetUnavailableText(targets,lang) || L('المستهدف غير متاح لهذا الاختيار.','The target is unavailable for this selection.')}</p>;
}

function TargetValues({ targets, outlook, Money }) {
  const rev = useRevenue(); const { L,lang } = useAr();
  const cash = useAsync(()=>rev.data.series(rev.scopeEff,{asOf:rev.scopeEff.to < rev.cfg.cutoff ? rev.scopeEff.to : rev.cfg.cutoff}),[rev.data,rev.currentScopeKey,rev.dataVersion,rev.cfg]);
  if (cash.loading) return <p className="d2-note" role="status">{L('جارٍ مطابقة التحصيل النقدي مع مستهدف الفترة…','Matching receipts to the period target…')}</p>;
  if (cash.error) return <p className="d2-note" role="alert">{L('تعذر تحميل التحصيل النقدي للمقارنة. استخدم تحديث المؤشرات للمحاولة مجددًا.','Receipts could not be loaded. Use Refresh indicators to try again.')}</p>;
  const p = dashboardPeriodPerformance({targets,scope:rev.scopeEff,cutoff:rev.cfg.cutoff,series:cash.data,outlook:outlook.loading||outlook.error?null:outlook.data});
  if (p.issue) return <TargetNotice issue={p.issue} targets={targets}/>;
  const max = Math.max(p.actual||0,p.target||0,1)*1.15;
  return <>
    <div className="d2-target-grid">
      <div className="d2-target-progress"><span>{L('تحقيق مستهدف الفترة','Period target attainment')}</span><strong><bdi>{pct(p.achievement)}</bdi></strong>
        <div className="d2-bullet" role="img" aria-label={`${L('التحصيل النقدي إلى المستهدف','Receipts against target')}: ${pct(p.achievement)}`}><i style={{width:`${Math.max(0,p.actual||0)/max*100}%`}}/><b style={{insetInlineStart:`${p.target/max*100}%`}}/></div>
        <div className="d2-target-pair"><span>{L('التحصيل النقدي','Receipts')} <Money value={p.actual}/></span><span>{L('المستهدف','Target')} <Money value={p.target}/></span></div>
      </div>
      <div className="d2-target-measure"><span>{L('الفرق عن مستهدف الفترة','Difference from period target')}</span><strong className={p.gap==null?'':p.gap<0?'d2-negative':'d2-positive'}><bdi>{signed(p.gap)}</bdi><Money value={p.gap}/></strong><small>{p.gap==null?L('التحصيل النقدي غير مكتمل','Receipts are incomplete'):p.gap<0?L('عجز عن المستهدف','Below target'):p.gap>0?L('تجاوز المستهدف','Above target'):L('مطابق للمستهدف','On target')}</small></div>
      <div className="d2-target-measure"><span>{L(`الفرق المتوقع بنهاية ${p.year}`,`Expected difference at end of ${p.year}`)}</span><strong className={p.expectedGap==null?'':p.expectedGap<0?'d2-negative':'d2-positive'}><bdi>{signed(p.expectedGap)}</bdi><Money value={p.expectedGap}/></strong><small>{p.expectedGap==null?L('التوقع غير متاح لهذا التاريخ','Outlook unavailable at this date'):p.expectedGap<0?L('عجز متوقع','Expected shortfall'):p.expectedGap>0?L('تجاوز متوقع','Expected surplus'):L('مطابق للمستهدف','On target')}</small><small>{L('المستهدف السنوي','Annual target')} <Money value={p.annualTarget}/></small></div>
    </div>
    <p className="d2-footnote">{L('التحصيل النقدي بتاريخ السداد خلال','Receipts by payment date during')} {fmtRangeText(p.from,p.through,lang)}. {L('المستهدف من التوزيع الشهري للخطة، مع احتساب الجزء المنقضي من الشهر.','The target follows the plan’s monthly distribution, prorated for elapsed days.')}</p>
    {p.actual==null&&<p className="d2-note">{L('بيانات التحصيل النقدي لا تغطي الفترة كاملة؛ لم يُحتسب الفرق أو نسبة التحقيق.','Receipts do not cover the full period; attainment and variance are unavailable.')}</p>}
  </>;
}

function AuthorizedTarget({ outlook, Money, retry }) {
  const rev=useRevenue();const access=useAccess();const plans=usePlans();const {L,lang}=useAr();
  const targets=targetsForScope(referenceTargets(allowedEntityKeys(access.effectiveScope('planning')),{year:Number(rev.scopeEff.to.slice(0,4))}),rev.scopeEff);
  const scopeMismatch=geoScopeKey(access.effectiveScope('planning'))!==geoScopeKey(access.effectiveScope('dashboard'));
  const issue=scopeMismatch?'access_scope':plans.status==='error'?'stale':targetScopeIssue(targets,rev.scopeEff,rev.cfg.cutoff);
  return <>
    {issue?<TargetNotice issue={issue} targets={targets}/>:<TargetValues key={`${plans.version}|${rev.currentScopeKey}|${rev.dataVersion}|${retry}`} targets={targets} outlook={outlook} Money={Money}/>}
    <div className="d2-target-source"><span>{targets.reference.state==='ok'?referenceLine(targets.reference,lang):''}{targets.scopeLabel&&targets.scopeKind!=='ministry'?` · ${targets.scopeLabel[lang]}`:''}</span><Link className="d2-text-button" to="/planning">{L('عرض خطة الإيرادات','View revenue plan')}</Link></div>
  </>;
}

export function TargetPerformance({ Panel, Money, outlook, retry }) {
  const access=useAccess();const {L}=useAr();
  return <Panel title={L('الأداء مقابل المستهدف','Performance against target')} subtitle={L('التحصيل النقدي خلال الفترة · حسب تاريخ السداد','Receipts during the period · by payment date')} icon="decision-room">
    {access.can('planning')?<AuthorizedTarget outlook={outlook} Money={Money} retry={retry}/>:<p className="d2-note">{L('المستهدف غير متاح ضمن صلاحياتك الحالية.','The target is not available with your current permissions.')}</p>}
  </Panel>;
}

export function ChangeContributions({ Panel, Money, Segments }) {
  const rev=useRevenue();const {L,lang}=useAr();const [dimension,setDimension]=useState('amanah');const [all,setAll]=useState(false);
  const pair=useAsync(()=>loadDashboardContributionPair(rev),[rev.data,rev.snapshot,rev.prevSnapshot,rev.comparison,rev.cfg]);
  const model=pair.loading||pair.error?null:buildDashboardContributions(pair.data?.current,pair.data?.previous,pair.data?.comparison,dimension);
  const rows=model?.available?(all?model.rows:contributionRows(model.rows)):[];
  const max=Math.max(1,...rows.map(r=>Math.abs(r.change)));
  const largestIncrease=model?.rows?.filter(r=>r.change>0).reduce((best,r)=>!best||r.change>best.change?r:best,null);
  const largestDecrease=model?.rows?.filter(r=>r.change<0).reduce((best,r)=>!best||r.change<best.change?r:best,null);
  const select=r=>{if(r.remainder){setAll(true);return;} if(dimension==='amanah')rev.setAmanah(r.key);else rev.setSource(r.key)};
  const previous=rev.prevSnapshot?.scope;
  return <Panel title={L('المساهمة في تغير التحصيل','Contribution to collection change')} subtitle={L('الزيادة والانخفاض حسب فواتير فترتين متقارنتين','Increases and decreases across comparable invoice periods')} icon="chart" className="rm-contributions" actions={<Segments label={L('تحليل التغير حسب','Break down change by')} value={dimension} options={[["amanah",L('الأمانات والجهات','Amanahs & entities')],["source",L('مصادر الإيراد','Revenue streams')]]} onChange={v=>{setDimension(v);setAll(false)}}/>}>
    {pair.loading?<p className="d2-note" role="status">{L('جارٍ تحليل التغير…','Analysing change…')}</p>:!model?.available?<p className="d2-note">{L('لا تتوفر مقارنة مكتملة لهذه الفترة.','A complete comparison is unavailable for this period.')}</p>:<>
      <div className="rm-change-overview"><div className={`rm-change-net ${model.total<0?'is-negative':''}`}><span>{L('صافي التغير في التحصيل','Net collection change')}</span><strong dir="ltr"><bdi>{signed(model.total)}</bdi><Money value={model.total}/></strong></div><div className="rm-change-components"><span className="d2-positive"><AppIcon name="chart" size={16}/>{L('زيادات','Increases')}<strong dir="ltr"><bdi>+</bdi><Money value={model.increases}/></strong></span><span className="d2-negative"><AppIcon name="down" size={16}/>{L('انخفاضات','Decreases')}<strong dir="ltr"><Money value={model.decreases}/></strong></span></div></div>
      <div className="rm-contribution-axis" dir="ltr"><span>{L('انخفاض','Decrease')}</span><bdi>0</bdi><span>{L('زيادة','Increase')}</span></div>
      <div className="d2-contributions">{rows.map((r,index)=><button key={r.key} type="button" className="d2-contribution" onClick={()=>select(r)} title={`${L('السابق','Previous')}: ${r.previous.toLocaleString('en-US')} · ${L('الحالي','Current')}: ${r.current.toLocaleString('en-US')}`}>
        <span className="d2-contribution-name"><small>{r.remainder?'…':String(index+1).padStart(2,'0')}</small>{r.label[lang]||r.label.ar}{r.key===largestIncrease?.key&&<em>{L('أكبر زيادة','Largest rise')}</em>}{r.key===largestDecrease?.key&&<em className="is-negative">{L('أكبر انخفاض','Largest fall')}</em>}</span><span className="d2-diverging" dir="ltr" aria-hidden="true"><i className={r.change<0?'is-negative':''} style={{left:r.change<0?`${50-Math.abs(r.change)/max*50}%`:'50%',width:`${Math.abs(r.change)/max*50}%`}}/></span><strong className={r.change<0?'d2-negative':'d2-positive'}><bdi>{signed(r.change)}</bdi><Money value={r.change}/></strong>
      </button>)}</div>
      {model.rows.length>6&&<button type="button" className="d2-text-button" onClick={()=>setAll(v=>!v)}>{all?L('عرض أقل','Show less'):L('عرض جميع المساهمات','Show all contributions')}</button>}
      <p className="d2-footnote">{previous&&<>{L('مقارنة مع','Compared with')} {fmtRangeText(previous.from,previous.to,lang)}. </>}{L('القياس عند نهاية كل فترة. مجموع المساهمات يساوي صافي التغير؛ اضغط على عنصر لتصفيته.','Measured at each period end. Contributions sum to the net change; select an item to filter.')}</p>
    </>}
  </Panel>;
}
