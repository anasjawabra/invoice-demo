import React,{useState} from 'react';
import {useAr} from '../../utils/useAr';
import {millionNumber} from '../../data/dashboard2';
import {revenueConcentration,revenueMatrix,revenuePace} from '../../data/revenueOpportunities';
import AppIcon from '../AppIcon';

const pct=v=>Number.isFinite(v)?`${(v*100).toFixed(1)}%`:'—';
const pick=(label,lang)=>label?.[lang]||label?.ar||'';

function ConcentrationTiles({parts}) {
  let through=0;
  const bands=parts.map(part=>{const from=through;through+=part.share*100;return {...part,from,to:through};});
  return <div className="rm-concentration-tiles" aria-hidden="true">{Array.from({length:100},(_,i)=>{
    const stops=bands.filter(b=>b.to>i&&b.from<i+1).map(b=>`${b.color} ${Math.max(0,b.from-i)*100}% ${Math.min(1,b.to-i)*100}%`);
    return <i key={i} style={{background:stops.length===1?bands.find(b=>b.to>i&&b.from<i+1).color:`linear-gradient(to left,${stops.join(',')})`}}/>;
  })}</div>;
}

function CashContext({outlook,Money,reason}) {
  const {L,lang}=useAr();
  const months=outlook?.window||[];
  const max=Math.max(1,...months.map(row=>row.value).filter(Number.isFinite));
  const monthLabel=new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'long',year:'numeric',calendar:'gregory',timeZone:'UTC'});
  return <>
    {outlook&&<div className="rm-pace-body rm-cash-context">
      <div className="rm-year-gap">
        <span>{L('التحصيل النقدي منذ بداية السنة','Year-to-date cash receipts')}</span>
        <Money value={outlook.actual}/>
        <div className="rm-year-reference">
          <span>{L('المتوقع لبقية السنة','Forecast for the rest of the year')}<bdi>{millionNumber(outlook.remaining)}</bdi></span>
          <span>{L('المتوقع بنهاية السنة','Year-end forecast')}<bdi>{millionNumber(outlook.expectedYear)}</bdi></span>
        </div>
      </div>
      <div className="rm-cash-history">
        <strong>{L('التحصيل في آخر 3 أشهر مكتملة','Receipts in the last 3 complete months')}</strong>
        {months.map(row=><div key={row.month}>
          <span>{monthLabel.format(new Date(row.month+'-15T12:00:00Z'))}</span>
          <bdi>{millionNumber(row.value)}</bdi>
          {Number.isFinite(row.value)&&row.value>=0&&<span className="rm-annual-track" aria-hidden="true"><i style={{width:`${row.value/max*100}%`}}/></span>}
        </div>)}
      </div>
    </div>}
    <p className="rm-conclusion">{reason}</p>
  </>;
}

export function RevenuePace({performance,outlook,Panel,Money}) {
  const {L}=useAr(),p=revenuePace(performance,outlook);
  const max=Math.max(1,p.requiredDaily||0,p.recentDaily||0);
  const step=10**Math.floor(Math.log10(max)),ceiling=Math.ceil(max/step)*step;
  const position=value=>Math.max(0,value)/ceiling*100;
  const hasPair=Number.isFinite(p.requiredDaily)&&Number.isFinite(p.recentDaily);
  const surplus=p.expectedGap>0,met=p.available&&p.remaining===0;
  const forecastShare=p.expectedGap==null?null:p.expected/p.annualTarget;
  const paceTone=met?'good':p.daysLeft===0?'bad':!hasPair?undefined:p.requiredDaily>p.recentDaily?'bad':'good';
  return <Panel className="rm-pace" title={!p.available&&outlook?L('التحصيل النقدي والتوقع السنوي','Cash receipts and annual forecast'):L('فجوة نهاية السنة والوتيرة المطلوبة','Year-end gap and collection pace')} icon="decision-room" actions={p.available&&<span className="rm-days-left"><AppIcon name="calendar" size={14}/>{p.daysLeft>0?<><bdi>{p.daysLeft}</bdi> {L('يوما متبقيا','days left')}</>:L('انتهت السنة','Year ended')}</span>}>
    {!p.available?<CashContext outlook={outlook} Money={Money} reason={performance.loading?L('جار تحميل التحصيل…','Loading receipts…'):
      p.reason==='target'?L('لا يمكن حساب الفجوة والوتيرة المطلوبة من دون مستهدف مطابق لهذا النطاق.','A target for this scope is required to calculate the gap and the collection pace needed.'):
      L('يتطلب حساب الوتيرة تحصيلا نقديا مكتملا منذ بداية السنة.','Complete year-to-date cash receipts are required to calculate the collection pace.')}/>:<>
      <div className="rm-pace-body"><div className="rm-year-gap" data-signal={forecastShare==null?undefined:forecastShare>=1?'good':'bad'}>
        <span>{surplus?L('الفائض المتوقع بنهاية السنة','Expected year-end surplus'):p.expectedGap===0?L('الفرق المتوقع بنهاية السنة','Expected year-end difference'):L('فجوة التحصيل المتوقعة','Forecast cash shortfall')}</span>
        <Money value={p.expectedGap==null?null:Math.abs(p.expectedGap)}/>
        {forecastShare!=null&&<div className="rm-annual-track" aria-hidden="true">
          <i style={{width:`${Math.min(100,Math.max(0,forecastShare*100))}%`}}/>
        </div>}
        <div className="rm-year-reference"><span>{L('التحصيل المتوقع','Forecast receipts')}<bdi>{millionNumber(p.expected)}</bdi></span><span>{L('المستهدف السنوي','Annual target')}<bdi>{millionNumber(p.annualTarget)}</bdi></span></div>
        {forecastShare==null?<small>{L('سجل التحصيل غير كاف للتوقع.','Insufficient collection history to forecast.')}</small>:
          <div className="rm-conclusion">{forecastShare===1?L('التوقع يطابق المستهدف','Forecast meets the target'):<>
            {surplus?L('تجاوز متوقع','Projected surplus'):L('عجز متوقع','Projected shortfall')} <bdi>{pct(Math.abs(1-forecastShare))}</bdi> {L('من المستهدف','of target')}
          </>}</div>}
      </div>
      <div className="rm-pace-comparison" data-signal={paceTone}><div className="rm-pace-heading"><strong>{L('وتيرة التحصيل','Collection pace')}</strong><span>{L('مليون ريال / يوم','SAR million per day')}</span></div>
        <div className="rm-pace-figures" dir="ltr">{[[L('متوسط 3 أشهر','3-month average'),p.recentDaily,'recent'],[L('المطلوب','Required'),p.requiredDaily,'required']].map(([label,value,key])=><div key={key} className={`rm-pace-figure is-${key}`}><span dir="auto"><i aria-hidden="true"/>{label}</span><strong><bdi>{millionNumber(value)}</bdi></strong></div>)}</div>
        <div className="rm-pace-axis" dir="ltr" aria-hidden="true"><div className="rm-pace-axis-line"/>{[0,.5,1].map(tick=><span className={`rm-pace-tick${tick===0?' is-start':tick===1?' is-end':''}`} key={tick} style={{left:`${tick*100}%`}}><i/><bdi>{millionNumber(ceiling*tick)}</bdi></span>)}{hasPair&&<span className="rm-pace-connector" style={{left:`${position(Math.min(p.requiredDaily,p.recentDaily))}%`,width:`${position(Math.abs(p.requiredDaily-p.recentDaily))}%`}}/>}{Number.isFinite(p.requiredDaily)&&<i className="rm-pace-point is-required" style={{left:`${position(p.requiredDaily)}%`}}/>}{Number.isFinite(p.recentDaily)&&<i className="rm-pace-point is-recent" style={{left:`${position(p.recentDaily)}%`}}/>}</div>
        <p className="rm-pace-caption rm-conclusion">{met?L('المستهدف السنوي محقق','Annual target achieved'):p.daysLeft===0?L('لا توجد أيام متبقية لتحقيق المستهدف.','No days remain to meet the target.'):p.multiplier!=null&&p.multiplier>1?<>{L('المطلوب','Required pace is')} <bdi>{p.multiplier.toFixed(1)}×</bdi> {L('متوسط آخر 3 أشهر مكتملة','the 3-month average')}</>:p.recentDaily===0?L('لا تحصيل في الأشهر المرجعية','No receipts in the reference months'):p.multiplier!=null?L('المتوسط الأخير يغطي الوتيرة المطلوبة','Recent average covers the required pace'):L('لا يتوفر متوسط حديث مكتمل','Insufficient data for a recent average')}</p>
      </div></div>
      <details className="rm-opportunity-method"><summary>{L('أساس الوتيرة والتوقع','Pace and forecast basis')}</summary><p>{L('الوتيرة المطلوبة = المتبقي من المستهدف السنوي بعد التحصيل النقدي منذ بداية السنة ÷ الأيام التقويمية المتبقية بعد تاريخ القياس. الوتيرة الأخيرة = تحصيل آخر ثلاثة أشهر مكتملة ÷ أيامها الفعلية.','Required daily pace = (annual target − year-to-date cash receipts) ÷ calendar days remaining after the measurement date. Recent daily pace = cash receipts in the last three complete months ÷ calendar days in those months.')}</p><p>{L('المقارنة السنوية لنفس الجهة وخيارات التصفية حتى تاريخ القياس، ولو كانت الفترة المعروضة أقصر. التوقع يستخدم منهجية متوسط الأشهر الحالية، وليس تعهدا بالتحصيل.','The annual comparison uses the same entity and filters through the measurement date, even if the displayed period is shorter. The forecast uses monthly averages and does not guarantee collection.')}</p><span>{L('التحصيل النقدي منذ بداية السنة','Year-to-date cash receipts')} <Money value={p.actual}/></span></details>
    </>}
  </Panel>;
}

export function RevenueConcentration({dataset,Panel,Money,onEntity}) {
  const {L,lang}=useAr(),c=revenueConcentration(dataset);
  const colors=['var(--rm-invoice)','var(--rm-history)','var(--rm-chart-collected)'];
  const topLabel=c.top.length===3?L('لدى أكبر ثلاث جهات','in the top three entities'):c.top.length===2?L('لدى أكبر جهتين','in the top two entities'):L('لدى الجهة المختارة','in the selected entity');
  const parts=c.total>0?[...c.top.map((row,i)=>({share:row.cur.uncollected/c.total,color:colors[i]})),{share:c.remainder/c.total,color:'var(--rm-concentration-rest)'}]:[];
  return <Panel className="rm-concentration" title={L('تركيز غير المحصل','Concentration of uncollected amounts')} icon="building">
    {!c.available?<p className="d2-note">{L('التوزيع غير متاح لعدم اكتمال المطابقة.','Distribution unavailable until reconciliation is complete.')}</p>:c.total===0?<p className="d2-note">{L('لا يوجد رصيد غير محصل في النطاق المختار.','There is no uncollected balance in the selected scope.')}</p>:<>
      <div className="rm-concentration-body"><figure className="rm-concentration-figure"><ConcentrationTiles parts={parts}/><figcaption>{L('كل مربع = 1% من الرصيد','Each tile = 1% of balance')}</figcaption></figure>
      <div className="rm-concentration-summary"><strong><bdi>{pct(c.share)}</bdi></strong><div><span>{topLabel}</span><Money value={c.amount}/></div></div>
      <div className="rm-concentration-ranks">{c.top.map((row,i)=><button type="button" key={row.key} onClick={()=>onEntity(row.key)} style={{'--rm-entity-tone':colors[i]}}><i aria-hidden="true"/><span>{pick(row.label,lang)}</span><bdi>{millionNumber(row.cur.uncollected)}</bdi><small><bdi>{pct(row.cur.uncollected/c.total)}</bdi></small><AppIcon name={lang==='ar'?'left':'right'} size={13}/></button>)}{c.remainder>0&&<div className="rm-concentration-remainder"><i aria-hidden="true"/><span>{L('باقي الجهات','Other entities')}</span><bdi>{millionNumber(c.remainder)}</bdi><small><bdi>{pct(c.remainder/c.total)}</bdi></small></div>}</div>
      </div><div className="rm-concentration-basis"><span>{L('إجمالي غير المحصل من فواتير الفترة','Total uncollected on period invoices')}</span><Money value={c.total}/></div>
    </>}
  </Panel>;
}

export function RevenueMatrix({dataset,Panel,Money,onFilter}) {
  const {L,lang}=useAr(),[all,setAll]=useState(false),[selected,setSelected]=useState(null);
  const matrix=revenueMatrix(dataset),rows=all?matrix.rows:matrix.rows.slice(0,8);
  const chosenRow=matrix.rows.find(row=>row.key===selected?.entity),chosen=chosenRow?.sources.find(source=>source.key===selected?.source);
  return <Panel id="rm-matrix" className="rm-matrix" title={L('مصفوفة الجهات ومصادر الإيراد','Entities × revenue sources')} icon="layers" actions={<span className="rm-matrix-key"><span>{L('نسبة التحصيل','Collection rate')}</span><bdi>0%</bdi><i aria-hidden="true"/><bdi>100%</bdi></span>}>
    <div className="rm-matrix-context"><span>{L('كل خلية: نسبة التحصيل، ثم غير المحصل بالمليون','Each cell shows the collection rate followed by the uncollected amount in millions of SAR')}</span><span>{L('الجهات مرتبة تنازليا حسب المبلغ غير المحصل','Entities ranked by uncollected balance')}</span></div>
    {!!rows.length&&<p className="rm-matrix-scroll-hint">{L('اسحب أفقيا لاستعراض المصادر؛ يبقى اسم الجهة ثابتا.','Scroll horizontally to explore sources; entity names stay visible.')}</p>}
    {!rows.length?<p className="d2-note">{L('لا توجد فواتير في النطاق المختار.','No invoices in the selected scope.')}</p>:<div className="rm-matrix-scroll" tabIndex={0} role="region" aria-label={L('مصفوفة التحصيل القابلة للتمرير','Scrollable collection matrix')}><table data-no-stack="" style={{minWidth:170+matrix.columns.length*110}}><thead><tr><th scope="col">{L('الجهة','Entity')}</th>{matrix.columns.map(column=><th scope="col" key={column.key}>{pick(column.label,lang)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.key}><th scope="row">{pick(row.label,lang)}</th>{matrix.columns.map(column=>{
      const source=row.sources.find(s=>s.key===column.key&&s.cur.count>0),v=source?.cur,rate=v?.rate;
      const band=Number.isFinite(rate)&&rate>=0&&rate<=1?Math.min(4,Math.floor(rate*5)):null;
      return <td key={column.key}>{source?<button type="button" className={`rm-matrix-cell ${band!=null?`rm-heat-${band}`:'is-unavailable'}`} aria-pressed={selected?.entity===row.key&&selected?.source===column.key} aria-label={`${pick(row.label,lang)} · ${pick(column.label,lang)}: ${L('نسبة التحصيل','Collection rate')} ${pct(rate)}, ${L('غير المحصل','Uncollected')} ${millionNumber(v.uncollected)} ${L('مليون ريال','M SAR')}`} onClick={()=>setSelected({entity:row.key,source:column.key})}><strong><bdi>{pct(rate)}</bdi></strong><span><bdi>{millionNumber(v.uncollected)}</bdi></span></button>:<span className="rm-matrix-absent" aria-label={L('لا توجد فواتير في هذا التقاطع','No invoices in this combination')}>—</span>}</td>;
    })}</tr>)}</tbody></table></div>}
    {chosen&&<div className="rm-matrix-reading" aria-live="polite"><strong>{pick(chosenRow.label,lang)}<small>{pick(chosen.label,lang)}</small></strong>{[[L('صافي المفوتر','Net billed'),chosen.cur.net],[L('المحصل','Collected'),chosen.cur.collected],[L('غير المحصل','Uncollected'),chosen.cur.uncollected]].map(([label,value])=><span key={label}>{label}<Money value={value}/></span>)}<button type="button" className="d2-text-button" onClick={()=>onFilter(chosenRow.key,chosen.key)}>{L('تصفية اللوحة بهذا الاختيار','Filter dashboard to this selection')} <AppIcon name="filter" size={15}/></button></div>}
    <div className="rm-matrix-footer"><small>{L('— تعني عدم وجود فواتير أو عدم إمكانية حساب النسبة.','— indicates no invoices or a non-calculable rate.')}</small>{matrix.rows.length>8&&<button type="button" className="d2-text-button" aria-expanded={all} onClick={()=>setAll(v=>!v)}>{all?L('عرض أهم الجهات','Show leading entities'):L(`عرض جميع الجهات (${matrix.rows.length})`,`Show all entities (${matrix.rows.length})`)}</button>}</div>
  </Panel>;
}
