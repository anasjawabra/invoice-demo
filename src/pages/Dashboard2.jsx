import { HQ_KEY } from '../data/appropriations';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRevenue } from '../context/RevenueContext';
import { useAccess } from '../context/AuthContext';
import { useAr } from '../utils/useAr';
import { useAsync } from '../utils/useAsync';
import { fmtInt } from '../utils/money';
import { downloadBlob } from '../utils/downloadBlob';
import { fmtRangeText } from '../data/clock';
import { dashboard2Model, loadDashboardOutlook, ratioValue, millionNumber, formatDashboardAmount, dashboardMapEncoding } from '../data/dashboard2';
import { buildRegionalDataset, authorisedEntityKeys } from '../data/regional/regionalPerformance';
import { geoScopeKey } from '../data/geoScope';
import { KSA_PROVINCES, KSA_PROVINCES_VIEWBOX } from '../data/ksaProvinces';
import { useDashboardDecisions } from '../data/useDecisions';
import { buildReviewPriorities } from '../data/regional/reviewPriorities';
import RevenueManagementHeader from '../components/revenue/RevenueManagementHeader';
import { RevenueExecutive, ForecastBasis } from '../components/revenue/RevenueExecutive';
import RevenueAttention from '../components/revenue/RevenueAttention';
import { PRODUCT_CATALOG } from '../data/productCatalog';
import RevenueSources from '../components/revenue/RevenueSources';
import RevenueEntitySummary from '../components/revenue/RevenueEntitySummary';
import {RevenuePace,RevenueConcentration,RevenueMatrix} from '../components/revenue/RevenueOpportunities';
import {revenuePace,revenueConcentration} from '../data/revenueOpportunities';
import {RevenueExclusions,RevenueAging} from '../components/revenue/RevenueBreakdowns';
import RevenueTrends,{RevenueTrendOverview} from '../components/revenue/RevenueTrends';
import { useRevenueManagement } from '../data/useRevenueManagement';
import ProvinceMap from '../components/revenue/ProvinceMap';
import { DataStatus } from '../components/revenue/RevenueUI';
import { ChangeContributions } from '../components/revenue/Dashboard2Performance';
import AppIcon from '../components/AppIcon';
import '../styles/dashboard2-tokens.css';
import '../styles/dashboard2.css';
import '../styles/revenue-management.css';
import '../styles/revenue-management-polish.css';
import '../styles/revenue-management-cockpit.css';
import '../styles/revenue-management-overview.css';
import '../styles/revenue-management-visuals.css';
import '../styles/revenue-opportunities.css';
import '../styles/revenue-leadership.css';

const pct = v => Number.isFinite(v) ? `${(v*100).toFixed(1)}%` : '—';
const pick = (v,lang) => typeof v === 'string' ? v : v?.[lang] || v?.ar || '';
const number = v => Number.isFinite(v) ? fmtInt(v) : '—';

function Money({ value, hero = false }) {
  const { lang } = useAr();
  if (!Number.isFinite(value)) return <span className="d2-money">—</span>;
  return <span className={`d2-money${hero?' d2-money--hero':''}`} title={`${value.toLocaleString('en-US')} ${lang==='ar'?'ريال':'SAR'}`}><bdi>{millionNumber(value)}</bdi><small>{lang==='ar'?'مليون ريال':'million SAR'}</small></span>;
}
function Panel({ title, subtitle, icon, actions, className='', children, id }) {
  return <section className={`d2-panel ${className}`} id={id}><header className="d2-panel-head"><div><h2>{icon&&<AppIcon name={icon} size={20}/>} {title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{actions}</header>{children}</section>;
}
function Segments({ label, value, options, onChange }) {
  return <div className="d2-segments" role="group" aria-label={label}>{options.map(([key,text])=><button type="button" key={key} aria-pressed={key===value} onClick={()=>onChange(key)}>{text}</button>)}</div>;
}
function IconAction({ icon, label, ...props }) {
  return <button type="button" className="d2-icon-action" title={label} aria-label={label} {...props}><AppIcon name={icon} size={20}/></button>;
}
function DeferredReviews({ children }) {
  const ref=useRef(null);const [visible,setVisible]=useState(false);const {L}=useAr();
  useEffect(()=>{if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect()}},{rootMargin:'250px'});if(ref.current)observer.observe(ref.current);return()=>observer.disconnect();},[]);
  return <div ref={ref} className="d2-deferred">{visible?children:<Panel title={L('أولويات المتابعة','Follow-up priorities')} icon="decision-room"><p className="d2-note">{L('تظهر المراجعات عند الوصول إلى هذا القسم.','Reviews appear when you reach this section.')}</p></Panel>}</div>;
}
function Geography({ dataset,onEntity }) {
  const { L,lang }=useAr(); const [metric,setMetric]=useState('rate');const [selected,setSelected]=useState(null);const [hover,setHover]=useState(null); const [all,setAll]=useState(false);
  useEffect(()=>{setSelected(null);setHover(null);},[dataset]);
  const labels={rate:L('نسبة التحصيل','Collection rate'),collected:L('المحصل','Collected'),uncollected:L('غير المحصل','Uncollected')};
  const shades=Array.from({length:5},(_,i)=>`var(--d2-seq-${i+1})`);
  const max=metric==='rate'?1:Math.max(1,...dataset.regions.map(r=>r.cur[metric]||0));
  const byIso=new Map(dataset.regions.map(r=>[r.iso,r]));const selectedRegion=selected==='unattributed'?dataset.unattributed:byIso.get(selected);const shown=byIso.get(hover)||selectedRegion||dataset.total;
  const format=r=>!r?'—':metric==='rate'?pct(r.cur.rate):formatDashboardAmount(r.cur[metric],lang);
  const rows=dataset.entities.filter(e=>!selected||(selected==='unattributed'?!e.regionIso:e.regionIso===selected)).sort((a,b)=>(b.cur[metric]??-1)-(a.cur[metric]??-1));
  const rank=all?rows:rows.slice(0,7);
  const encoding=r=>dashboardMapEncoding(metric,r?.cur[metric],max);
  const markers=metric==='rate'?null:<g aria-hidden="true" pointerEvents="none">{KSA_PROVINCES.map(p=>{const r=byIso.get(p.iso);const e=encoding(r);return e.radius>0?<circle key={p.iso} cx={p.cx} cy={p.cy} r={e.radius} fill={e.negative?'none':'var(--d2-amount-fill)'} stroke={e.negative?'var(--d2-negative)':'var(--d2-amount-stroke)'} strokeWidth="3"/>:null})}</g>;
  return <Panel title={L('أداء الأمانات والمناطق','Amanah and regional performance')} subtitle={L('اختر المؤشر أو المنطقة لاستكشاف الأداء','Choose a metric or region to explore performance')} icon="building" className="d2-geography" actions={<Segments label={L('مؤشر الخريطة','Map metric')} value={metric} onChange={setMetric} options={Object.entries(labels)}/>}>
    <div className="d2-geo-grid"><div className="d2-map-area" onKeyDown={e=>{if(e.key==='Escape'){setSelected(null);setHover(null)}}}><div className="d2-map-reading"><span>{pick(shown.label,lang)}</span><strong>{metric==='rate'?pct(shown.cur.rate):<Money value={shown.cur[metric]}/>}</strong><small>{labels[metric]} · {number(shown.cur.count)} {L('فاتورة','invoices')}</small></div>
      <ProvinceMap provinces={KSA_PROVINCES} viewBox={KSA_PROVINCES_VIEWBOX} height="330px" label={L('خريطة أداء المناطق','Regional performance map')} selectedIso={selected} isInert={p=>!byIso.has(p.iso)} inertFill="url(#d2-map-unavailable)" fillFor={p=>encoding(byIso.get(p.iso)).fill} titleFor={p=>`${pick(byIso.get(p.iso)?.label,lang)}: ${format(byIso.get(p.iso))}`} onSelect={iso=>setSelected(iso===selected?null:iso)} onHover={setHover} overlay={markers} defs={<><pattern id="d2-map-unavailable" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="var(--surface-2)"/><path d="M0 8L8 0" stroke="var(--d2-reference)" strokeWidth="1"/></pattern><pattern id="d2-map-negative" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="var(--surface-2)"/><path d="M0 8L8 0" stroke="var(--d2-negative)" strokeWidth="1"/></pattern></>}/>
      {metric==='rate'?<div className="d2-map-key"><span>0%</span><span className="d2-color-scale">{shades.map(c=><i key={c} style={{background:c}}/>)}</span><span>100%</span><small>{L('نسبة التحصيل','Collection rate')}</small></div>:<div className="d2-circle-key">{[.25,1].map(f=><span key={f}><svg viewBox="0 0 76 76" className="d2-area-key" aria-hidden="true"><circle cx="38" cy="38" r={Math.sqrt(f)*35} fill="var(--d2-amount-fill)" stroke="var(--d2-amount-stroke)" strokeWidth="2"/></svg><bdi>{millionNumber(max*f)}</bdi></span>)}<small>{L('مساحة الدائرة = المبلغ بالمليون','Circle size represents the amount in millions of SAR')}</small></div>}
      <p className="d2-map-note"><i/> {L('التهشير: خارج البيانات المتاحة','Hatched areas indicate unavailable data')}</p>
      {dataset.unattributed&&<button className="d2-unattributed" type="button" aria-pressed={selected==='unattributed'} onClick={()=>{if(dataset.unattributed.central){onEntity(HQ_KEY);return;}setSelected(v=>v==='unattributed'?null:'unattributed');setHover(null);setAll(true)}}>{pick(dataset.unattributed.label,lang)} <Money value={dataset.unattributed.cur.collected}/><small>{L('المحصل · ضمن الإجمالي','Collected · included in total')}</small></button>}
    </div><div className="d2-ranking"><div className="d2-ranking-title"><strong>{selected?pick(selectedRegion?.label,lang):L('الأمانات حسب المؤشر المختار','Amanahs by selected metric')}</strong>{selected&&<button type="button" onClick={()=>setSelected(null)}>{L('جميع المناطق','All regions')}</button>}</div>
      <p className="rm-ranking-caption">{labels[metric]} · {L('الأعلى أولا','Highest first')}</p>
      {rank.map((r,i)=><button type="button" key={r.key} className="d2-rank-row rm-geographic-rank" onClick={()=>onEntity(r.key)}><span><small>{String(i+1).padStart(2,'0')}</small>{pick(r.label,lang)}</span><bdi>{format(r)}</bdi><span className="rm-rank-track" aria-hidden="true"><i style={{width:`${Math.max(0,Math.min(1,(r.cur[metric]||0)/(metric==='rate'?1:Math.max(1,...rows.map(x=>x.cur[metric]||0)))))*100}%`}}/></span><span className="rm-rank-net">{L('الصافي','Net')} <Money value={r.cur.net}/></span></button>)}
      {rows.length>7&&<button className="d2-text-button" type="button" onClick={()=>setAll(v=>!v)}>{all?L('عرض أقل','Show less'):L(`عرض جميع الجهات (${rows.length})`,`Show all entities (${rows.length})`)}</button>}
    </div></div>
  </Panel>;
}

function ReviewFeed() {
  const D=useDashboardDecisions();const {L,lang}=useAr();
  const review=useMemo(()=>buildReviewPriorities({items:D.items,canSeeDecisions:true}),[D.items]);
  return <Panel title={L('أولويات اتخاذ القرار','Decision priorities')} icon="decision-room" className="rm-reviews" actions={<Link to="/decisions" className="d2-text-button">{L('غرفة القرارات','Decision room')} <AppIcon name="left" size={16}/></Link>}>
    {!D.ready?<p className="d2-note" role="status">{D.error?L('تعذر تحميل المراجعات','Reviews could not be loaded'):L('جار تجهيز المراجعات…','Loading reviews…')}</p>:<div className="rm-priority-list">
      {review.cases.map((c,i)=>{
        const proposed=pick(D.items.find(item=>item.key===c.key)?.proposed?.[0],lang);
        const overdue=c.measure.kind==='overdue';
        const subject=overdue&&c.entity.key?pick(c.entity.name,lang):pick(c.title,lang);
        const action=!overdue||!proposed?proposed:c.entity.level==='source'
          ?L('ابدأ بالجهات التي لديها أكبر مبالغ متأخرة في هذا المسار.','Start with the entities that have the largest overdue balances in this revenue stream.')
          :L('راجع الفواتير المتأخرة الأعلى قيمة لدى الجهة.','Review this entity’s overdue invoices, starting with the largest amounts.');
        const severity=c.priority==='high'?L('أولوية عالية','High priority'):c.priority==='medium'?L('أولوية متوسطة','Medium priority'):L('أولوية منخفضة','Low priority');
        return <Link key={c.key} to={c.inspectTarget.to} className="rm-priority" data-signal={c.priority==='high'?'bad':c.priority==='medium'?'watch':undefined}>
          <span className="rm-priority-name"><bdi>{String(i+1).padStart(2,'0')}</bdi><strong>{subject}</strong>{c.priority&&<small>{severity}</small>}</span>
          <span className="rm-priority-amount">{pick(c.measure.label,lang)} {c.measure.amount!=null?<Money value={c.measure.amount}/>:<bdi>{number(c.measure.count)}</bdi>}</span>
          {action&&<span className="rm-proposal" title={proposed}>{action}</span>}
        </Link>;
      })}
      {!review.cases.length&&<p className="d2-note">{L('لا توجد مراجعات معلقة في هذا النطاق.','No pending reviews in this scope.')}</p>}
    </div>}
  </Panel>;
}

class ReviewBoundary extends React.Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(e){console.error('[dashboard2] review feed',e);}
  render(){return this.state.failed?<div className="d2-panel">{this.props.fallback}</div>:this.props.children;}
}

function Outlook({ state,retry }) {
  const { L,lang }=useAr();const o=state.data;
  return <Panel title={L('توقعات التحصيل','Collection forecast')} subtitle={L('تقدير توضيحي للتدفقات النقدية حسب تاريخ السداد','Illustrative cash flow forecast by payment date')} icon="what-if" id="d2-outlook">
    {state.loading?<p role="status" className="d2-note">{L('جار حساب التوقع…','Calculating forecast…')}</p>:state.error?<p role="alert">{L('تعذر حساب التوقع.','Unable to calculate the forecast.')} <button type="button" onClick={retry}>{L('إعادة المحاولة','Retry')}</button></p>:o&&<>
      <div className="d2-outlook-grid"><div className="d2-outlook-total"><span>{L(`المتوقع لنهاية ${o.year}`,`Expected by end of ${o.year}`)}</span><Money value={o.expectedYear} hero/><small>{L('التحصيل النقدي منذ بداية السنة + التدفقات المتوقعة لبقيتها','Year-to-date cash receipts + forecast receipts for the rest of the year')}</small>{o.expectedYear>0&&<div className="rm-forecast-track" role="img" aria-label={L('التحصيل النقدي منذ بداية السنة والتدفقات المتوقعة لبقيتها','Year-to-date cash receipts and forecast inflows for the rest of the year')}><i style={{width:`${Math.max(0,o.actual/o.expectedYear)*100}%`}}/><i style={{width:`${Math.max(0,o.remaining/o.expectedYear)*100}%`}}/></div>}<div className="d2-outlook-split"><span>{L('التحصيل النقدي','Cash receipts')}<Money value={o.actual}/></span><span>{L('المتوقع لبقية السنة','Expected receipts for the rest of the year')}<Money value={o.remaining}/></span></div></div><div className="d2-outlook-90"><span className="d2-badge">{L('الأفق القادم','Forecast period')}</span><h3>{L('المتوقع خلال 90 يوما','Expected in the next 90 days')}</h3><Money value={o.expected90} hero/><p><bdi>{o.cutoff}</bdi> ← <bdi>{o.through}</bdi></p><small>{L('تقدير التدفقات القادمة؛ لا يمثل احتمال تحصيل الرصيد القائم.','This estimate covers future cash receipts. It does not predict the likelihood of collecting the outstanding balance.')}</small></div><ForecastBasis outlook={o} Money={Money}/></div>
      <details className="d2-method-details"><summary>{L('المنهجية والافتراضات','Method and assumptions')}</summary><p>{L('يستخدم التوقع متوسط آخر ثلاثة أشهر مكتملة مع توزيع نسبي على الأيام المتبقية. لا يفترض موسمية أو عائدا من إجراءات التحصيل، ويستخدم بيانات العرض التجريبية.','The forecast uses the average cash receipts for the last three complete months, prorated over the remaining days. It uses demo data and assumes no seasonal effects or additional receipts from collection efforts.')}</p></details>
    </>}
  </Panel>;
}

export default function Dashboard2() {
  const rev=useRevenue(); const access=useAccess();const {L,lang}=useAr();const navigate=useNavigate();
  const [detail,setDetail]=useState(null);const [retry,setRetry]=useState(0);const [statusDetail,setStatusDetail]=useState(null);const [presentation,setPresentation]=useState(false);
  useEffect(()=>{const exit=e=>{if(e.key==='Escape')setPresentation(false)};document.addEventListener('keydown',exit);return()=>document.removeEventListener('keydown',exit)},[]);
  const authKey=geoScopeKey(access.effectiveScope('dashboard'));
  const model=useMemo(()=>rev.snapshot?dashboard2Model(rev.snapshot,rev.prevSnapshot,rev.comparison):null,[rev.snapshot,rev.prevSnapshot,rev.comparison]);
  const dataset=useMemo(()=>buildRegionalDataset({snapshot:rev.snapshot,prevSnapshot:rev.prevSnapshot,comparison:rev.comparison,authorisedKeys:authorisedEntityKeys({geoScope:access.effectiveScope('dashboard')})}),[rev.snapshot,rev.prevSnapshot,rev.comparison,authKey]);
  const outlookKey=`${rev.currentScopeKey}|${rev.dataVersion}|${rev.cfg.cutoff}|${retry}`;
  const outlookLoad=useAsync(async()=>({key:outlookKey,value:await loadDashboardOutlook(rev)}),[rev.data,outlookKey]);
  const outlook={...outlookLoad,data:outlookLoad.data?.key===outlookKey?outlookLoad.data.value:null,loading:outlookLoad.loading||(!outlookLoad.error&&outlookLoad.data?.key!==outlookKey)};
  const o=outlook.loading||outlook.error?null:outlook.data;
  const performance=useRevenueManagement(o,retry);
  const T=model?.totals;const snap=rev.snapshot;const period=fmtRangeText(rev.scopeEff.from,rev.scopeEff.to,lang);
  const selectedStatus=model?.statuses.find(s=>s.key===statusDetail);
  const comparisonYear=rev.prevSnapshot?.scope?.from?.slice(0,4)===rev.prevSnapshot?.scope?.to?.slice(0,4)?rev.prevSnapshot?.scope?.to?.slice(0,4):null;
  const previousLabel=rev.comparison?.basis==='same_period_last_year'?(comparisonYear?L(`المحصل · ${comparisonYear}`,`Collected · ${comparisonYear}`):L('المحصل · العام السابق','Collected · prior year')):L('المحصل · الفترة السابقة','Collected · prior period');
  const statusPresentation={collected:['invoice-paid',L('محصلة بالكامل','Fully collected')],partial:['medium',L('محصلة جزئيا','Partially collected')],overdue:['clock',L('مستحقة ومتأخرة','Due and overdue')],not_due:['calendar',L('ضمن المهلة','Not yet due')],objection:['enforcement',L('قيد الاعتراض','Under objection')],linkage_unresolved:['layers',L('ربط غير محسوم','Unresolved linkage')],ineligible_referral:['alert',L('بيانات ناقصة','Incomplete data')],excluded:['filter',L('مستبعدة','Excluded')],cancelled:['ban',L('ملغاة في المصدر','Cancelled in the source')]};
  const statusOrder=Object.keys(statusPresentation);
  const displayStatuses=model?[...model.statuses].sort((a,b)=>statusOrder.indexOf(a.key)-statusOrder.indexOf(b.key)):[];
  const openList=(path,status)=>{if(status)rev.setStatus(status);navigate(path);};
  const toggle=key=>setDetail(v=>v===key?null:key);
  const exportCsv=()=>{
    const rows=[[L('قمرة القيادة','Executive dashboard'),period],[L('الأمانة','Amanah'),String(rev.scopeEff.amanah)],[L('المسار','Revenue stream'),String(rev.scopeEff.source)],[L('البلدية','Municipality'),String(rev.scopeEff.muni)],[L('الحالة','Status'),String(rev.scopeEff.status)],[L('بيانات توضيحية','Illustrative data'),snap.cutoff],[],[L('المؤشر','Indicator'),L('القيمة','Value'),L('الوحدة','Unit')],...[[L('إجمالي المفوتر','Gross billed'),T.gross],[L('الاستبعادات','Exclusions'),T.exclusions],[L('صافي المفوتر','Net billed'),T.net],[L('المحصل','Collected'),T.collected],[L('غير المحصل','Uncollected'),T.outstanding],[L('نسبة التحصيل %','Collection rate (%)'),model.rate==null?'':model.rate*100,'%'],[L('التحصيل النقدي المتوقع لنهاية السنة','Expected year-end cash receipts'),o?.expectedYear],[L('المتوقع خلال 90 يوما','Expected in the next 90 days'),o?.expected90]].map(([name,value,unit])=>[name,value,unit||'SAR']),[],[L('الجهة','Entity'),L('صافي المفوتر','Net billed'),L('المحصل','Collected'),L('غير المحصل','Uncollected')],...dataset.entities.map(e=>[pick(e.label,lang),e.cur.net,e.cur.collected,e.cur.uncollected]),[],[L('الشهر','Month'),L('صافي المفوتر','Net billed'),L('المحصل','Collected')],...model.timeline.map(r=>[r.month,r.net,r.collected])];
    rows.push([], [L('مؤشرات قمرة القيادة','Executive dashboard indicators'),L('القيمة','Value'),L('الوحدة','Unit')],
      [L('التحصيل النقدي خلال الفترة','Cash receipts for the period'),performance.cash,'SAR'],
      [L('اعتماد الإيراد السنوي','Annual revenue-backed appropriation'),performance.appropriation.amount,'SAR'],
      [L('التحصيل مقابل الاعتماد السنوي','Collections / annual appropriation'),performance.appropriation.rate==null?null:performance.appropriation.rate*100,'%'],
      ...(performance.billing?[
        [L('مستهدف صافي الفوترة للفترة حسب الخطة','Planned net billing for the period'),performance.billing.target,'SAR'],
        [L('صافي المفوتر ناقص مستهدف الفوترة','Net billed less billing target'),performance.billing.gap,'SAR'],
        [L('تحقيق مستهدف الفوترة','Billing attainment'),performance.billing.achievement*100,'%']
      ]:[]),
      [L('مستهدف التحصيل للفترة','Collection target for the period'),performance.target?.target,'SAR'],
      [L('تحقيق مستهدف الفترة','Period target attainment'),performance.target?.achievement==null?null:performance.target.achievement*100,'%'],
      [L('الفرق عن مستهدف الفترة','Difference from period target'),performance.target?.gap,'SAR'],
      [L('تغطية ميزانية الأبواب 1–3 من التحصيل — المالية','Chapters 1–3 budget coverage — FBC'),performance.finance?.status==='ready'?performance.finance.metrics.budgetCoverage?.valuePercent:null,'%'],
      [L('تغطية مصروفات الأبواب 1–3 من التحصيل — المالية','Chapters 1–3 expense coverage — FBC'),performance.finance?.status==='ready'?performance.finance.metrics.expenseCoverage?.valuePercent:null,'%'],
      [L('حالة الربط بالمالية','Finance connection status'),performance.financeLoading?'loading':performance.finance?.status||'unavailable',''],
      [L('آخر تحديث من المالية','Finance source updated'),performance.finance?.source?.updatedAt||'','']);
    const pace=revenuePace(performance,o),concentration=revenueConcentration(dataset);
    rows.push([], [L('مؤشرات الوتيرة والتركيز','Pace and concentration indicators'),L('القيمة','Value'),L('الوحدة','Unit')],
      [L('فجوة نهاية السنة المتوقعة: المتوقع ناقص المستهدف','Expected year-end gap: forecast minus target'),pace.expectedGap,'SAR'],
      [L('الوتيرة اليومية المطلوبة','Required daily pace'),pace.requiredDaily,'SAR/day'],
      [L('الوتيرة اليومية لآخر ثلاثة أشهر مكتملة','Daily pace of last three complete months'),pace.recentDaily,'SAR/day'],
      [L('الأيام المتبقية بعد القياس','Days remaining after measurement'),pace.daysLeft,'days'],
      [L('غير المحصل لدى أكبر ثلاث جهات','Uncollected in top three entities'),concentration.amount,'SAR'],
      [L('حصة أكبر ثلاث جهات من غير المحصل','Top-three share of uncollected'),concentration.share==null?null:concentration.share*100,'%']);
    const cell=v=>`"${String(v??'').replaceAll('"','""')}"`;
    downloadBlob(`IIM-revenue-management-${snap.cutoff}.csv`,new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  };
  const detailName={gross:L('إجمالي المفوتر','Gross billed'),exclusions:L('الاستبعادات','Exclusions'),net:L('صافي المفوتر','Net billed'),collected:L('المحصل','Collected'),rate:L('نسبة التحصيل','Collection rate'),outstanding:L('غير المحصل','Uncollected'),forecast:L('التحصيل النقدي المتوقع لنهاية السنة','Expected year-end cash receipts')};
  const explanations={gross:L('قيمة الفواتير الصادرة خلال الفترة، قبل الاستبعادات وبعد التسويات المسجلة.','Invoices issued in the period before exclusions and after recorded adjustments.'),exclusions:L('استبعادات احتساب المؤشر من الجزء غير المحصل فقط، وفق القواعد المطبقة.','KPI exclusions from the uncollected portion only, under the applied rules.'),net:L('إجمالي المفوتر ناقص الاستبعادات، وهو المقام المستخدم لحساب نسبة التحصيل.','Gross billed minus exclusions: the denominator of the collection rate.'),collected:L('المبالغ المحصلة حتى تاريخ القياس من الفواتير الصادرة في الفترة المختارة.','Collections attributed to selected-period invoices through the measurement date.'),rate:L('نسبة المحصل إلى صافي المفوتر. المقارنة قبل الاستبعادات توضح أثرها على النسبة.','Collections divided by net billed. The pre-exclusion rate shows the effect of exclusions.'),outstanding:L('صافي المفوتر ناقص المحصل؛ يشمل ما لم يحن موعد استحقاقه والمبالغ المستحقة.','Net billed minus collected, including both not-yet-due and overdue amounts.'),forecast:L('التحصيل النقدي الفعلي منذ بداية السنة + التدفقات المتوقعة للأيام المتبقية، باستخدام متوسط آخر ثلاثة أشهر مكتملة. هذا توقع للتحصيل وليس للفوترة؛ وقد يبقى جزء من الفواتير غير مسدد بنهاية السنة.','Year-to-date cash receipts + expected inflows for the remaining days, using the last three complete months’ average. This forecasts collections, not billing; some invoices may remain unpaid at year end.')};
  return <div className={`d2-page rm-cockpit${presentation?' d2-presentation':''}`}>
    <RevenueManagementHeader context={model&&!rev.loading&&<div className="d2-scope-line"><span><AppIcon name="calendar" size={16}/>{period}</span><span><bdi>{number(T.count)}</bdi> {L('فاتورة','invoices')} <i/> {L('القياس حتى','Measured through')} <bdi>{snap.basis?.collectionsAsOf||snap.cutoff}</bdi></span></div>} actions={<><IconAction icon={presentation?'close':'eye'} label={presentation?L('إنهاء وضع العرض','Exit presentation mode'):L('وضع العرض','Presentation mode')} aria-pressed={presentation} onClick={()=>setPresentation(v=>!v)}/><IconAction icon="print" label={L('طباعة المؤشرات','Print indicators')} onClick={()=>window.print()}/><IconAction icon="refresh" label={L('تحديث المؤشرات','Refresh indicators')} disabled={rev.loading} onClick={()=>{rev.retryLoad();setRetry(v=>v+1)}}/><IconAction icon="down" label={L('تصدير المؤشرات','Export indicators')} disabled={!rev.ready||rev.loading||!access.gates['export.dashboard']?.allowed} onClick={exportCsv}/></>}/><DataStatus/>
    {!model?<p role="status">{L('جار تحميل المؤشرات…','Loading indicators…')}</p>:rev.loading?<div className="d2-loading" role="status">{L('جار تحديث المؤشرات للتصفية المختارة…','Updating indicators for the selected filters…')}</div>:<>
      <RevenueExecutive section="headlines" model={model} performance={performance} outlook={o} Money={Money} selected={detail} onDetail={toggle}/>
      {detail&&<section className="d2-detail" id="d2-kpi-detail" aria-label={detailName[detail]}><div><h2>{detailName[detail]}</h2><p>{explanations[detail]}</p>{detail==='net'&&<p>{performance.billing?
        L('مستهدف الفوترة للفترة محسوب من مستهدف الفوترة السنوي المحفوظ وحصة الفترة من الخطة.','The period billing target uses the saved annual billing target and the period share of the plan.'):
        L('لا يتوفر مستهدف فوترة مستقل لهذا النطاق والفترة.','No separate billing target is available for this scope and period.')}</p>}</div><button type="button" className="d2-close" aria-label={L('إغلاق تفاصيل المؤشر','Close indicator details')} onClick={()=>setDetail(null)}><AppIcon name="close" size={20}/></button><div className="d2-detail-values">{detail==='forecast'?<><span>{L('التحصيل النقدي منذ بداية السنة','Year-to-date cash receipts')}<Money value={o?.actual}/></span><span>{L('المتوقع لبقية السنة','Expected receipts for the rest of the year')}<Money value={o?.remaining}/></span><span>{L('إجمالي التحصيل المتوقع بنهاية السنة','Expected year-end cash receipts')}<Money value={o?.expectedYear}/></span></>:detail==='net'&&performance.billing?<><span>{L('صافي المفوتر','Net billed')}<Money value={T.net}/></span><span>{L('مستهدف الفوترة للفترة','Period billing target')}<Money value={performance.billing.target}/></span><span>{performance.billing.gap>0?L('فوق المستهدف','Above target'):L('فجوة الفوترة','Billing shortfall')}<Money value={Math.abs(performance.billing.gap)}/></span></>:detail==='rate'?<><span>{L('قبل الاستبعادات','Before exclusions')}<bdi>{pct(model.beforeRate)}</bdi></span><span>{L('بعد الاستبعادات','After exclusions')}<bdi>{pct(model.rate)}</bdi></span><span>{L('التغير عن فترة المقارنة','Change from comparison period')}<bdi>{model.rateChange==null?'—':`${model.rateChange>0?'+':''}${model.rateChange.toFixed(1)} ${L('نقطة','pp')}`}</bdi></span></>:['gross','exclusions','net'].includes(detail)?<><span>{L('إجمالي المفوتر','Gross billed')}<Money value={T.gross}/></span><span>{L('المستبعد','Excluded')}<Money value={T.exclusions}/></span><span>{L('صافي المفوتر','Net billed')}<Money value={T.net}/></span></>:<><span>{L('صافي المفوتر','Net billed')}<Money value={T.net}/></span><span>{L('المحصل','Collected')}<Money value={T.collected}/></span><span>{L('غير المحصل','Uncollected')}<Money value={T.outstanding}/></span></>}</div>{detail==='forecast'&&<a href="#d2-outlook" className="d2-text-button">{L('استكشاف التوقع','Explore outlook')}</a>}{['collected','outstanding'].includes(detail)&&access.can(detail==='collected'?'invoices_collected':'invoices_uncollected')&&<button type="button" className="d2-text-button" onClick={()=>openList(detail==='collected'?'/invoices':'/collection',detail==='collected'?'collected':'open')}>{L('عرض الفواتير','View invoices')} <AppIcon name="left" size={16}/></button>}</section>}
      <div className="rm-opportunities"><RevenuePace performance={performance} outlook={o} Panel={Panel} Money={Money}/><RevenueConcentration dataset={dataset} Panel={Panel} Money={Money} onEntity={rev.setAmanah}/></div>
      <RevenueExecutive section="finance" model={model} performance={performance} outlook={o} Money={Money} onDetail={setDetail}/>
      <div className="rm-overview-grid">
        <RevenueSources model={model} onSelect={rev.setSource} Panel={Panel} Money={Money}/>
        <RevenueTrendOverview rows={model.timeline} comparisonYear={comparisonYear} annualComparison={rev.comparison?.basis==='same_period_last_year'} previousLabel={previousLabel} Panel={Panel} Money={Money}/>
        <div className="rm-hero-reviews">      {access.can('decisions')?<DeferredReviews><ReviewBoundary fallback={L('تعذر عرض المراجعات. يمكن فتح غرفة القرارات من القائمة.','Reviews unavailable. Open the Decision room from navigation.')}><ReviewFeed key={rev.currentScopeKey+rev.dataVersion+retry}/></ReviewBoundary></DeferredReviews>:<Panel title={L('قراءة الأداء','Performance reading')} icon="chart"><div className="d2-section-total"><span>{L('التحصيل قبل الاستبعادات','Collection before exclusions')}</span><bdi>{pct(model.beforeRate)}</bdi></div><div className="d2-section-total"><span>{L('التحصيل بعد الاستبعادات','Collection after exclusions')}</span><bdi>{pct(model.rate)}</bdi></div><p className="d2-note">{L('توضح المقارنة أثر الاستبعادات في مقام نسبة التحصيل.','The comparison shows the effect of exclusions on the collection-rate denominator.')}</p></Panel>}</div>
      </div>
      <Panel className="rm-lifecycle" title={L('حالة الفواتير','Invoice status')} subtitle={L('توزيع فواتير الفترة حسب حالتها الحالية','Period invoices by current status')} icon="layers"><div className="d2-status-grid">{displayStatuses.map(s=><button type="button" key={s.key} style={{'--rm-status-bg':s.key==='collected'?'var(--rm-positive-bg)':s.key==='overdue'?'var(--rm-negative-bg)':['objection','linkage_unresolved','ineligible_referral'].includes(s.key)?'var(--rm-amber-bg)':s.key==='excluded'||s.key==='cancelled'?'var(--surface-2)':s.key==='not_due'?'var(--info-bg)':'var(--rm-blue-bg)','--rm-status-color':s.key==='collected'?'var(--d2-collected)':s.key==='overdue'?'var(--d2-negative)':s.key==='excluded'||s.key==='cancelled'?'var(--txt-mute)':'var(--heading)'}} aria-expanded={statusDetail===s.key} onClick={()=>setStatusDetail(v=>v===s.key?null:s.key)}><AppIcon name={statusPresentation[s.key]?.[0]||'invoices'} size={22}/><span title={pick(s.label,lang)}>{statusPresentation[s.key]?.[1]||pick(s.label,lang)}</span><strong><bdi>{number(s.count)}</bdi></strong><small>{pct(ratioValue(s.count,T.count))} {L('من الفواتير','of invoices')}</small></button>)}</div>{selectedStatus&&<div className="d2-status-detail"><strong>{pick(selectedStatus.label,lang)}</strong><span>{L('صافي المفوتر','Net billed')} <Money value={selectedStatus.net}/></span><span>{L('المحصل','Collected')} <Money value={selectedStatus.collected}/></span><span>{L('غير المحصل','Uncollected')} <Money value={selectedStatus.outstanding}/></span><button type="button" className="d2-text-button" onClick={()=>setStatusDetail(null)}>{L('إغلاق التفاصيل','Close details')}</button></div>}</Panel>
      <div className="rm-analysis-heading"><div><h2>{L('تحليل الإيرادات والمتابعة','Revenue analysis and follow-up')}</h2><p>{L('تفاصيل الأداء الشهري، الجهات، الاستبعادات وأعمار الرصيد','Monthly performance, entities, exclusions and outstanding balances')}</p></div><a href="#rm-followup">{L('الاستبعادات وأعمار الرصيد','Exclusions and aging')} ↓</a></div>
      <div className="rm-detail-grid rm-secondary-overview" id="rm-followup"><RevenueExclusions rows={model.exclusions} total={T.exclusions} rate={model.exclusionRate} canOpenRegister={access.can('exclusions')} Panel={Panel} Money={Money}/>
      <RevenueEntitySummary dataset={dataset} Panel={Panel} onEntity={rev.setAmanah}/>
      <RevenueAging rows={snap.stock?.aging||[]} total={snap.stock?.netUncollected} cutoff={snap.cutoff} Panel={Panel} Money={Money}/>
      </div>
      <RevenueTrends invoiceRows={model.timeline} performance={performance} previousLabel={previousLabel} Panel={Panel} Money={Money} Segments={Segments}/>
      <RevenueMatrix key={`${rev.currentScopeKey}|${rev.dataVersion}`} dataset={dataset} Panel={Panel} Money={Money} onFilter={(entity,source)=>{if(rev.scopeEff.amanah!==entity)rev.setAmanah(entity);rev.setSource(source)}}/>
      <div className="rm-analysis-grid" id="rm-drivers"><ChangeContributions key={`${rev.currentScopeKey}|${rev.dataVersion}|${retry}`} Panel={Panel} Money={Money} Segments={Segments}/>
      <Geography dataset={dataset} onEntity={rev.setAmanah}/>
      </div>
      <RevenueAttention model={model} dataset={dataset} snapshot={snap} Money={Money} Panel={Panel} onEntity={rev.setAmanah} onSource={rev.setSource}/>
      {T.count===0&&<p className="d2-note">{L('لا توجد فواتير صادرة خلال الفترة المختارة. قد يشمل التحصيل النقدي سداد فواتير أقدم.','No invoices were issued in the selected period. Cash receipts may include older invoices.')}</p>}
      <div className="d2-reconciliation" id="rm-billing">{[['gross',T.gross,'invoices'],['exclusions',T.exclusions,'risk'],['net',T.net,'check']].map(([key,value,icon],i)=><React.Fragment key={key}>{i>0&&<span className="d2-equation-symbol" aria-hidden="true">{i===1?'−':'='}</span>}<button type="button" onClick={()=>toggle(key)} aria-expanded={detail===key}><span><AppIcon name={icon} size={19}/>{detailName[key]}</span><Money value={value}/><small>{key==='exclusions'?`${pct(model.exclusionRate)} ${L('من المفوتر','of billed')}`:key==='net'?L('أساس احتساب نسبة التحصيل','Collection-rate denominator'):L('قبل الاستبعادات','Before exclusions')}<AppIcon name="down" size={14}/></small></button></React.Fragment>)}</div>


      <Outlook state={outlook} retry={()=>setRetry(v=>v+1)}/>
      <details className="d2-provenance"><summary><AppIcon name="data-sources" size={18}/>{L('مصادر المؤشرات وتعريفاتها','Indicator sources and definitions')}</summary><div><p>{L('تعتمد هذه اللوحة على نفس بيانات الفواتير وقواعد الاحتساب المستخدمة في قمرة القيادة الحالية. جميع أرقام بيئة العرض توضيحية.','These indicators use the same invoice data and calculation rules as the executive dashboard. All figures are illustrative.')}</p><dl><div><dt>{L('نسبة التحصيل','Collection rate')}</dt><dd>{L('المحصل ÷ صافي المفوتر','Collected ÷ net billed')}</dd></div><div><dt>{L('الاستبعادات','Exclusions')}</dt><dd>{L('تطبق على الجزء غير المحصل وفق القواعد الفعالة','Applied to the uncollected amount under the rules in effect')}</dd></div><div><dt>{L('تاريخ القياس','Measurement date')}</dt><dd><bdi>{snap.basis?.collectionsAsOf||snap.cutoff}</bdi></dd></div></dl>{access.can('data_sources')&&<div className="rm-data-sources"><h3>{L('مصادر البيانات ومساراتها','Data sources and routes')}</h3><p>{L('تستند هذه الأوصاف إلى دليل مصادر البيانات، ولا تعكس حالة الاتصال الفعلية.','These descriptions come from the data source catalog. They do not reflect the current connection status.')}</p><div>{PRODUCT_CATALOG.map(source=><span key={source.id} title={source.status?.text?.[lang]||L('مسار مسجل في دليل المصادر','Listed in the source catalog')}>{source.name[lang]}<small>{source.status?.text?.[lang]||L('مسار مسجل في دليل المصادر','Listed in the source catalog')}</small></span>)}</div></div>}{access.can('data_sources')&&<Link className="d2-text-button" to="/products">{L('استعراض مصادر البيانات','Explore data sources')}</Link>}</div></details>
    </>}
  </div>;
}
