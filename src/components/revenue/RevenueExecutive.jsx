import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccess } from '../../context/AuthContext';
import { useAr } from '../../utils/useAr';
import { useRevenue } from '../../context/RevenueContext';
import { referenceNotice, referenceLine } from '../../data/referenceTarget';
import AppIcon from '../AppIcon';
import { millionNumber, ratioValue } from '../../data/dashboard2';
import { relChange } from '../../data/revenueMetrics';

const pct=v=>Number.isFinite(v)?`${(v*100).toFixed(1)}%`:'—';
function RevenueGauge({value}) {
  const max=Number.isFinite(value)?Math.max(1,Math.ceil(value*2)/2):1;
  const filled=Number.isFinite(value)?Math.max(0,value/max*100):0;
  return <span className="rm-revenue-gauge"><svg viewBox="0 0 110 67" aria-hidden="true"><path d="M10 55 A45 45 0 0 1 100 55" pathLength="100"/><path d="M10 55 A45 45 0 0 1 100 55" pathLength="100" strokeDasharray={`${filled} 100`}/></svg><strong><bdi>{pct(value)}</bdi></strong><span className="rm-gauge-scale" aria-hidden="true"><bdi>0%</bdi><bdi>{max*100}%</bdi></span></span>;
}
function Reading({amount, label, tone, change=false, unit='%'}) {
  if (!Number.isFinite(amount)) return null;
  const arrow = change ? (amount>0?'▲':amount<0?'▼':'') : '';
  return <span className="rm-reading" data-signal={tone}>
    <bdi dir="ltr">{arrow && <span aria-hidden="true">{arrow} </span>}{change && amount!==0 && <span className="rm-visually-hidden">{amount<0?'−':'+'}</span>}{(change?Math.abs(amount):amount).toFixed(1)}{unit}</bdi>
    <span>{label}</span>
  </span>;
}

function HeadlineStrip({model, performance, outlook, Money, onDetail, selected, previous, year}) {
  const {L}=useAr();
  const T=model.totals, old=model.comparable?previous?.totals:null;
  const against=year?L(`مقارنة بـ ${year}`,`vs ${year}`):L('مقارنة بالسابق','vs prior period');
  const delta=(value,inverse=false,points=false)=>{
    if (!Number.isFinite(value)) return null;
    const direction=inverse?-value:value;
    return <Reading amount={value} change unit={points?L(' نقطة',' pp'):'%'} label={against}
      tone={direction>0?'good':direction<0?'bad':'watch'}/>;
  };
  const share=(ratio,label,tone='watch')=>Number.isFinite(ratio)?<Reading amount={ratio*100} label={label} tone={tone}/>:null;
  const plan=performance.billing;
  const annual=performance.target;
  const projected=annual?.through===outlook?.cutoff?ratioValue(outlook?.expectedYear,annual?.annualTarget):null;
  const items=[
    ['gross',L('إجمالي المفوتر','Gross billed'),T.gross,L(`${T.count.toLocaleString('en-US')} فاتورة`,`${T.count.toLocaleString('en-US')} invoices`),
      delta(relChange(T.gross,old?.gross).value)],
    ['net',L('صافي المفوتر','Net billed'),T.net,plan?<>{L('مستهدف الفترة','Period target')} <bdi>{millionNumber(plan.target)}</bdi></>:L('بعد الاستبعادات','After exclusions'),
      plan?share(plan.achievement,L('من مستهدف الفوترة','of billing target'),plan.gap>=0?'good':'bad'):delta(relChange(T.net,old?.net).value)],
    ['collected',L('المحصل','Collected'),T.collected,L('من فواتير الفترة','On invoices issued in the period'),delta(model.change)],
    ['rate',L('نسبة التحصيل','Collection rate'),model.rate,L('من صافي المفوتر','Of net billed'),delta(model.rateChange,false,true)],
    ['outstanding',L('غير المحصل','Uncollected'),T.outstanding,
      T.outstanding>0?<><bdi>{pct(model.overdueRate)}</bdi> {L('متأخر','overdue')}</>:L('من فواتير الفترة','On invoices issued in the period'),
      delta(relChange(T.outstanding,old?.outstanding).value,true)],
    ['exclusions',L('المستبعد','Excluded'),T.exclusions,L(model.exclusions.length===1?'سبب واحد للاستبعاد':model.exclusions.length===2?'سببان للاستبعاد':model.exclusions.length>=3&&model.exclusions.length<=10?`${model.exclusions.length} أسباب للاستبعاد`:`${model.exclusions.length} سببا للاستبعاد`,`${model.exclusions.length} exclusion reasons`),
      share(model.exclusionRate,L('من إجمالي المفوتر','of gross billed'))],
    ['forecast',L('التحصيل النقدي المتوقع','Cash forecast'),outlook?.expectedYear,L('بنهاية السنة','At year-end'),
      share(projected,L('من مستهدف السنة','of annual target'),projected>=1?'good':'bad')]
  ];
  return <div className="rm-headline-grid" role="group" aria-label={L('المؤشرات الرئيسية للإيرادات','Core revenue indicators')}>
    {items.map(([key,title,value,reference,signal])=><button type="button" key={key}
      className="rm-exec-kpi" aria-expanded={selected===key} onClick={()=>onDetail(key)}>
      <span className="rm-exec-label">{title}</span>
      {key==='rate'?<strong><bdi>{pct(value)}</bdi></strong>:<Money value={value}/>}
      <span className="rm-exec-reference">{reference}</span>
      {signal||<span className="rm-no-comparison">{key==='forecast'?L('لا تتوفر مقارنة سنوية','No annual comparison'):L('المقارنة غير متاحة','Comparison unavailable')}</span>}
    </button>)}
  </div>;
}

export function RevenueExecutive({model,performance,outlook,Money,onDetail,selected,section='all'}) {
  const {L,lang}=useAr();const rev=useRevenue();const [detail,setDetail]=useState(null);
  const p=performance,a=p.appropriation,t=p.target,cmp=rev.comparison;
  const currentScope=rev.snapshot?.scope,priorScope=rev.prevSnapshot?.scope;
  const periodLabel=(scope,fallback)=>cmp?.basis==='same_period_last_year'&&scope?.from&&scope?.to&&scope.from.slice(0,4)===scope.to.slice(0,4)?scope.to.slice(0,4):fallback;
  const comparisonLabels=[periodLabel(currentScope,L('الحالي','Current')),periodLabel(priorScope,L('السابق','Prior'))];
  const targetReason=p.targetIssue==='unallocated_filter'?L('لا يوجد مستهدف موزع على هذا التصنيف','No target allocated to this classification'):p.targetIssue==='no_access'?L('غير متاح ضمن صلاحياتك','Unavailable with your permissions'):p.targetIssue?L('لا يوجد مستهدف مطابق لهذا الاختيار','No target matches this selection'):p.loading?L('جار تحميل التحصيل النقدي…','Loading receipts…'):null;
  const cards=[
    {key:'target',title:L('التحصيل مقابل المستهدف','Collections / target'),value:pct(t?.achievement),icon:'decision-room',facts:[[L('التحصيل النقدي خلال الفترة','Cash receipts for the period'),p.cash],[L('مستهدف التحصيل للفترة','Collection target for the period'),t?.target]],note:targetReason||L('من الخطة المرجعية المحفوظة','From the saved reference plan'),section:'rm-performance',explain:p.targetIssue?(referenceNotice(p.targets?.reference,lang)||targetReason):L('التحصيل النقدي بتاريخ السداد ÷ مستهدف نفس الفترة من التوزيع الشهري للخطة.','Cash receipts by payment date ÷ the target for the same period, based on the plan’s monthly allocation.')},
    {key:'billing',title:L('التحصيل من الفوترة','Collections / billing'),value:pct(model.rate),icon:'invoices',facts:[[L('المحصل من فواتير الفترة','Collected on period invoices'),model.totals.collected],[L('صافي المفوتر','Net billed'),model.totals.net]],note:model.rateChange==null?L('المحصل ÷ صافي المفوتر','Collected ÷ net billed'):`${model.rateChange>0?'+':''}${model.rateChange.toFixed(1)} ${L('نقطة عن فترة المقارنة','pp vs comparison')}`,section:'rm-billing',explain:L('المحصل المنسوب لفواتير الفترة ÷ صافي المفوتر بعد الاستبعادات. المبالغ المسددة لفواتير أقدم تظهر في التحصيل النقدي.','Collections on invoices issued during the period ÷ net billed after exclusions. Payments on older invoices count toward cash receipts.')},
    {key:'appropriation',title:L('التحصيل مقابل الاعتماد السنوي','Collections / annual appropriation'),value:pct(a.rate),icon:'building',facts:[[L('التحصيل النقدي خلال الفترة','Cash receipts for the period'),p.cash],[L('الاعتماد مقابل الإيراد — سنوي','Revenue-backed appropriation — annual'),a.amount]],note:a.reason?L('لا يوجد اعتماد مطابق لهذا النطاق والسنة','No appropriation matches the selected scope and year'):L('اعتماد الإيراد بعد التعديل','Adjusted revenue-backed appropriation'),section:'rm-performance',explain:L('التحصيل النقدي خلال الفترة ÷ الاعتماد السنوي مقابل الإيراد. الاعتماد لا يجزأ شهريا، ومصدره جدول الاعتمادات التوضيحي الحالي في النظام.','Period receipts / annual revenue-backed appropriation. The annual denominator is not prorated; the source is the system’s current illustrative appropriation table.')},
    {key:'growth',title:cmp?.basis==='same_period_last_year'?L('تغير التحصيل عن العام السابق','Collection change from prior year'):L('تغير التحصيل عن الفترة السابقة','Collection change from prior period'),value:model.change==null?'—':`${model.change>0?'+':''}${model.change.toFixed(1)}%`,icon:'chart',facts:[[L('الفترة الحالية','Current period'),model.totals.collected],[L('فترة المقارنة','Comparison period'),cmp?.comparable?rev.prevSnapshot?.totals.collected:null]],note:cmp?.comparable?L('مقارنة الفترتين عند نهايتهما','Each period measured at its own end'):L('لا توجد فترة مقارنة مكتملة','No complete comparison period'),section:'rm-drivers',explain:L('التغير النسبي في المحصل على فواتير فترتين متقارنتين. إذا كان السابق صفرا تظهر قيمة التغير المطلقة فقط في تحليل المساهمات.','Relative change in collections on comparable invoice periods. When the prior amount is zero, the contribution analysis shows only absolute change.')}
  ];
  const active=cards.find(c=>c.key===detail);
  const finance=p.finance;
  const status=p.financeLoading?L('جار القراءة من المالية…','Loading finance data…'):finance?.status==='not_configured'?L('بانتظار الربط بالمالية','Waiting for a connection to the finance system'):finance?.reason==='unsupported_filter'?L('غير متاح لتصنيف الإيراد المختار','Unavailable for this revenue classification'):finance?.reason==='unsupported_period'?L('اختر فترة داخل سنة واحدة','Choose a period within one year'):L('غير متاح من المالية لهذا الاختيار','Unavailable from Finance for this selection');
  const priorYear=periodLabel(priorScope,null);
  const growth=model.change;
  return <>
    {section!=='finance'&&<HeadlineStrip {...{model,performance,outlook,Money,onDetail,selected}} previous={rev.prevSnapshot} year={priorYear}/>}
    {section!=='headlines'&&<div className="rm-finance-band" aria-label={L('المستهدف وكفاءة التحصيل','Target and collection efficiency')}>
      <button type="button" className="rm-finance-metric rm-target-meter"
        data-signal={t?.gap==null||!(t.target>0)?undefined:t.gap>=0?'good':'bad'}
        onClick={()=>setDetail(v=>v==='target'?null:'target')} aria-expanded={detail==='target'}>
        <span className="rm-finance-label"><AppIcon name="decision-room" size={18}/>{L('تحقيق مستهدف التحصيل للفترة','Period cash target attainment')}</span>
        <div className="rm-finance-value">
          <strong><bdi>{cards[0].value}</bdi></strong>
          {targetReason?<small>{targetReason}</small>:<span className="rm-target-pair">
            <span>{L('النقدي','Receipts')}<Money value={p.cash}/></span>
            <span>{L('المستهدف','Target')}<Money value={t?.target}/></span>
          </span>}
        </div>
        {Number.isFinite(t?.achievement)&&<span className="rm-progress-track"><i style={{width:`${Math.max(0,Math.min(100,t.achievement*100))}%`}}/></span>}
        <span className="rm-finance-caption">{t?.gap==null?
          <>{L('التحصيل النقدي','Cash receipts')} <Money value={p.cash}/></>:
          <>{t.gap>0?L('فوق المستهدف','Above target'):t.gap===0?L('الفرق','Difference'):L('فجوة التحصيل','Cash shortfall')} <Money value={Math.abs(t.gap)}/></>}
          <AppIcon name="down" size={12}/>
        </span>
      </button>
      <button type="button" className="rm-finance-metric rm-appropriation-meter" onClick={()=>setDetail(v=>v==='appropriation'?null:'appropriation')} aria-expanded={detail==='appropriation'}><div><span className="rm-finance-label">{L('التحصيل مقابل الاعتماد السنوي','Collections / annual appropriation')}</span><span className="rm-finance-reference">{L('الاعتماد','Appropriation')}<Money value={a.amount}/></span>{a.reason&&<small>{L('لا يوجد اعتماد مطابق','No matching appropriation')}</small>}</div>{Number.isFinite(a.rate)?<RevenueGauge value={a.rate}/>:<span className="rm-unavailable-gauge">—</span>}</button>
      <button type="button" className="rm-finance-metric rm-growth-meter" onClick={()=>setDetail(v=>v==='growth'?null:'growth')} aria-expanded={detail==='growth'}><div className="rm-growth-heading"><span className="rm-finance-label">{L('تغير المحصل','Collection change')}</span><strong data-signal={growth==null?undefined:growth>0?'good':growth<0?'bad':'watch'}><bdi>{cards[3].value}</bdi></strong></div><span className="rm-growth-comparison">{cards[3].facts.map(([label,value],i)=><span key={label} title={(i===0||cmp?.comparable)&&[currentScope,priorScope][i]?`${[currentScope,priorScope][i].from} — ${[currentScope,priorScope][i].to}`:undefined}><bdi className="rm-comparison-period">{comparisonLabels[i]}</bdi><span className="rm-growth-track" aria-hidden="true"><i style={{width:`${Number.isFinite(value)?Math.max(0,value)/Math.max(1,...cards[3].facts.map(([,v])=>Number.isFinite(v)?v:0))*100:0}%`}}/></span><Money value={value}/></span>)}</span></button>
      <button type="button" className="rm-finance-metric rm-fbc-meter" onClick={()=>setDetail(v=>v==='finance'?null:'finance')} aria-expanded={detail==='finance'}><span className="rm-finance-label"><AppIcon name="building" size={18}/>{<>{L('كفاءة التحصيل · الأبواب','Collection coverage · chapters')} <bdi>1–3</bdi></>}</span><div className="rm-fbc-pair">{[['budgetCoverage',L('تغطية الميزانية','Budget coverage')],['expenseCoverage',L('تغطية المصروفات','Expense coverage')]].map(([key,label])=><span key={key}><small>{label}</small><bdi>{finance?.status==='ready'&&finance.metrics[key]?`${finance.metrics[key].valuePercent.toFixed(1)}%`:'—'}</bdi></span>)}</div><small className="rm-connection-state"><i/>{finance?.status==='ready'?L('من سلوشن المالية','From the finance system'):status}</small></button>
    </div>}
    {active&&<div className="d2-detail rm-definition"><div><h2>{active.title}</h2><p>{active.explain}</p>{active.key==='target' && <TargetSource performance={performance} />}</div><button type="button" className="d2-close" aria-label={L('إغلاق تفاصيل المؤشر','Close indicator details')} onClick={()=>setDetail(null)}><AppIcon name="close" size={18}/></button><div className="d2-detail-values">{active.facts.map(([label,value])=><span key={label}>{label}<Money value={value}/></span>)}</div><a className="d2-text-button" href={`#${active.section}`}>{L('استكشاف التفاصيل','Explore details')}</a></div>}
    {detail==='finance'&&<div className="d2-detail rm-definition"><h2>{L('كفاءة التحصيل من سلوشن المالية','Collection efficiency from Finance')}</h2><p>{L('نسب تغطية ميزانية ومصروفات الأبواب 1 و2 و3، محسوبة في المالية لنفس النطاق والفترة.','Budget and expense coverage for chapters 1, 2 and 3, calculated in Finance for the same scope and period.')}</p><button type="button" className="d2-close" aria-label={L('إغلاق تفاصيل المؤشر','Close indicator details')} onClick={()=>setDetail(null)}><AppIcon name="close" size={18}/></button>{finance?.status==='ready'?<><div className="d2-detail-values">{[['budgetCoverage','budget',L('الميزانية السنوية','Annual budget')],['expenseCoverage','expenses',L('مصروفات الفترة','Period expenses')]].map(([key,denom,label])=><span key={key}>{label}<Money value={finance.metrics[key]?.[denom]}/>{L('المحصل','Collected')}<Money value={finance.metrics[key]?.collected}/></span>)}</div><small>{L('آخر تحديث','Updated')} <bdi>{finance.source.updatedAt}</bdi></small></>:<p>{status}</p>}</div>}
  </>;
}

function TargetSource({ performance }) {
  const { L, lang } = useAr();
  const access = useAccess();
  if (!access.can('planning')) return null;
  const ref = performance.targets?.reference;
  const search = ref?.year ? '?year=' + ref.year : '';
  return <div className="d2-target-source">
    <span>{referenceLine(ref, lang)}</span>
    <Link className="d2-text-button" to={'/planning' + search}>{L('عرض خطة الإيرادات', 'View revenue plan')}</Link>
    {access.gates?.['planning.update']?.allowed && <Link className="d2-text-button" to={'/revenue-settings' + search}>{L('إعدادات الإيرادات', 'Revenue settings')}</Link>}
  </div>;
}

export function MonthlyTargetSummary({performance,Money}) {
  const {L}=useAr();const p=performance.target;
  return <>
    {p&&<div className="rm-target-summary"><div><span>{L('المستهدف السنوي','Annual target')}</span><Money value={p.annualTarget}/></div><div><span>{p.expectedGap>0?L('تجاوز متوقع للمستهدف السنوي','Expected annual surplus'):L('فجوة متوقعة للمستهدف السنوي','Expected annual shortfall')}</span><Money value={p.expectedGap==null?null:Math.abs(p.expectedGap)}/></div><p>{L('مستهدف الفترة من التوزيع الشهري للخطة، مع احتساب الجزء المنقضي من الشهر.','The period target follows the plan’s monthly distribution, prorated for elapsed days.')}</p></div>}
    <TargetSource performance={performance} />
  </>;
}

export function ForecastBasis({outlook,Money}) {
  const {L,lang}=useAr();
  const max=Math.max(1,...outlook.window.map(row=>row.value).filter(Number.isFinite));
  return <div className="d2-outlook-method rm-forecast-basis"><h3>{L('الأشهر التي بني عليها التوقع','Forecast reference months')}</h3><p>{L('آخر ثلاثة أشهر مكتملة · مليون ريال','Last three complete months · SAR million')}</p><div className="rm-forecast-history">{outlook.window.map(row=><div key={row.month}><Money value={row.value}/><span className="rm-history-column" aria-hidden="true"><i style={{height:`${Number.isFinite(row.value)&&row.value>=0?row.value/max*100:0}%`}}/></span><span>{new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'short',calendar:'gregory',timeZone:'UTC'}).format(new Date(`${row.month}-15T12:00:00Z`))}</span></div>)}</div><div className="d2-outlook-average"><span>{L('المتوسط الشهري','Monthly average')}</span><Money value={outlook.monthlyRate}/></div>{!outlook.ready&&<p>{L('يلزم توفر ثلاثة أشهر مكتملة لحساب التوقع.','Three complete months are required.')}</p>}</div>;
}
