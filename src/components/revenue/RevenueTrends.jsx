import React,{useEffect,useId,useMemo,useRef,useState} from 'react';
import {useAr} from '../../utils/useAr';
import {millionNumber,dashboardChartX,ratioValue} from '../../data/dashboard2';
import {revenueTrendRows,revenueTrendScale} from '../../data/revenueTrend';
import {MonthlyTargetSummary} from './RevenueExecutive';
import Select from '../ui/Select';
import AppIcon from '../AppIcon';
import {relChange} from '../../data/revenueMetrics';

function TrendPlot({rows,series,scale,active,onSelect,label,lang,overview=false}) {
  const host=useRef(null),[width,setWidth]=useState(640),gradientId=useId().replace(/:/g,'');
  useEffect(()=>{const observer=new ResizeObserver(([entry])=>setWidth(Math.max(overview?(entry.contentRect.width<380?560:480):520,entry.contentRect.width)));if(host.current)observer.observe(host.current);return()=>observer.disconnect()},[overview]);
  const stagger=!overview&&width<740;
  const max=scale.max,W=width,H=overview?158:296,left=overview?52:54,right=W-(overview?16:25),top=18,bottom=stagger?52:34;
  const x=i=>dashboardChartX(i,rows.length,lang==='ar',left,right),y=v=>top+(H-top-bottom)*(1-v/max);
  const path=key=>{let connected=false;return rows.map((r,i)=>{if(!Number.isFinite(r[key])){connected=false;return '';}const p=`${connected?'L':'M'}${x(i)},${y(r[key])}`;connected=true;return p;}).join(' ')};
  const bars=series.filter(s=>s.bar),barWidth=overview?Math.min(26,400/rows.length):Math.min(32,(right-left)/Math.max(1,rows.length)*.55);
  const peak=rows.reduce((best,r,i)=>Number.isFinite(r.net)&&(best<0||r.net>rows[best].net)?i:best,-1);
  const showLabel=i=>i===active||(i===peak&&Math.abs(x(i)-x(active))>80);
  return <div ref={host} className="rm-trend-scroll" role="region" aria-label={label} tabIndex="0"><svg className="rm-trend-plot" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
    <defs>{bars.map(s=><linearGradient key={s.key} id={`${gradientId}-${s.key}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={s.color}/><stop offset="100%" stopColor={s.color} stopOpacity=".6"/></linearGradient>)}</defs>
    {active>=0&&<rect x={x(active)-Math.min(23,(right-left)/rows.length/2)} y={top} width={Math.min(46,(right-left)/rows.length)} height={H-bottom-top} rx="5" fill="var(--rm-chart-focus)"/>}
    {scale.ticks.map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} className="d2-gridline"/><text x={left-10} y={y(v)+4} textAnchor="end">{(v/1e6).toLocaleString('en-US',{maximumFractionDigits:scale.step>=1e6?0:3})}</text></g>)}
    {series.filter(s=>s.marker).map(s=>rows.map((r,i)=>Number.isFinite(r[s.key])&&<g key={`${s.key}-${r.month}`}><rect x={x(i)-15} y={y(r[s.key])} width="30" height={Math.max(0,y(0)-y(r[s.key]))} rx="4" fill={s.color} opacity=".08"/><line x1={x(i)-17} x2={x(i)+17} y1={y(r[s.key])} y2={y(r[s.key])} stroke={s.color} strokeWidth="3" strokeLinecap="round"/></g>))}
    {bars.map((s,si)=>rows.map((r,i)=>Number.isFinite(r[s.key])&&<rect key={`${s.key}-${r.month}`} x={x(i)-(bars.length*(barWidth+3)-3)/2+si*(barWidth+3)} y={y(r[s.key])} width={barWidth} height={Math.max(0,y(0)-y(r[s.key]))} rx="4" fill={overview?s.color:`url(#${gradientId}-${s.key})`} opacity={active===i?1:overview ? .65 : .85}/>))}
    {series.filter(s=>!s.bar&&!s.marker).map(s=><path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed?'5 4':undefined}/>)}
    {rows.map((r,i)=><g key={r.month}>
      {active===i&&<line x1={x(i)} x2={x(i)} y1={top} y2={y(0)} stroke="var(--line-strong)" strokeDasharray="3 4"/>}
      {showLabel(i)&&r.net>0&&<text className="rm-bar-label" aria-hidden="true" x={Math.max(left+28,Math.min(W-32,x(i)))} y={Math.max(13,y(r.net)-8)} textAnchor="middle">{millionNumber(r.net)}</text>}
      {series.filter(s=>!s.bar&&!s.marker&&!s.dashed&&Number.isFinite(r[s.key])).map(s=><circle key={s.key} cx={x(i)} cy={y(r[s.key])} r={active===i?4:2.5} fill="var(--panel)" stroke={s.color} strokeWidth="2"/>)}
      {(overview&&width<620?(i%2===0&&i<rows.length-2)||i===rows.length-1:i%Math.ceil(rows.length/12)===0)&&<text x={x(i)} y={H-8-(stagger&&i%2===0?19:0)} textAnchor="middle">{new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'short',calendar:'gregory',timeZone:'UTC'}).format(new Date(`${r.month}-15T12:00:00Z`))}{rows.length>12?` ${r.month.slice(2,4)}`:''}</text>}
      <rect x={x(i)-(right-left)/rows.length/2} y={top} width={(right-left)/rows.length} height={H-bottom-top} fill="transparent" role="button" tabIndex="0" aria-pressed={active===i} aria-label={`${r.month}: ${series.map(s=>`${s.label} ${millionNumber(r[s.key])}`).join('، ')}`} onFocus={()=>onSelect(i)} onClick={()=>onSelect(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(i);return;}const step=e.key==='ArrowRight'?(lang==='ar'?-1:1):e.key==='ArrowLeft'?(lang==='ar'?1:-1):0;if(step){e.preventDefault();const next=Math.max(0,Math.min(rows.length-1,i+step));onSelect(next);e.currentTarget.parentElement.parentElement.querySelectorAll('[role=button]')[next]?.focus();}}}><title>{`${r.month}: ${series.map(s=>`${s.label} ${millionNumber(r[s.key])}`).join('، ')}`}</title></rect>
    </g>)}
  </svg></div>;
}

// Every month uses the same monetary scale. The marker is the source target;
// receipt bars can extend beyond it, without capping overachievement at 100%.
function MonthlyTargetBullets({rows,active,onSelect,lang,L}) {
  const max=Math.max(1,...rows.flatMap(row=>[row.actual,row.target]).filter(Number.isFinite));
  return <div className="rm-target-months" aria-label={L('التحصيل النقدي والمستهدف لكل شهر','Cash receipts and target by month')}>
    {rows.map((row,i)=>{
      const rate=ratioValue(row.actual,row.target);
      const month=new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'short',calendar:'gregory',timeZone:'UTC'}).format(new Date(`${row.month}-15T12:00:00Z`));
      return <button type="button" className={`rm-target-month${i===active?' is-active':''}`} key={row.month} data-signal={rate==null?undefined:rate>=1?'good':'bad'} aria-pressed={i===active} onClick={()=>onSelect(i)} aria-label={`${row.month}: ${L('التحصيل النقدي','Cash receipts')} ${millionNumber(row.actual)}، ${L('المستهدف','Target')} ${millionNumber(row.target)}`}>
        <span className="rm-target-month-name">{month}{rows.length>12&&<small>{row.month.slice(0,4)}</small>}</span>
        <span className="rm-target-month-amounts"><bdi title={L('التحصيل النقدي','Cash receipts')}>{millionNumber(row.actual)}</bdi><span>/</span><bdi title={L('المستهدف','Target')}>{millionNumber(row.target)}</bdi></span>
        <bdi className={`rm-target-month-rate${rate!=null&&rate>=1?' is-met':''}`}>{rate==null?'—':`${(rate*100).toFixed(1)}%`}</bdi>
        <span className="rm-target-bullet" aria-hidden="true">{Number.isFinite(row.actual)&&row.actual>=0&&<i style={{width:`${row.actual/max*100}%`}}/>}{Number.isFinite(row.target)&&row.target>=0&&<em style={{insetInlineStart:`${row.target/max*100}%`}}/>}</span>
      </button>;
    })}
  </div>;
}

// A compact first-screen reading reuses the same invoice series and chart as
// the full-width analysis below. No independent forecast or totals are created.
export function RevenueTrendOverview({rows,previousLabel,Panel,Money,comparisonYear,annualComparison}) {
  const {L,lang}=useAr();const [selected,setSelected]=useState(null);
  const active=selected==null?rows.length-1:Math.min(selected,rows.length-1),row=rows[active];
  const series=[{key:'net',label:L('صافي المفوتر','Net billed'),color:'var(--d2-billed-active)',bar:true},{key:'collected',label:L('المحصّل','Collected'),color:'var(--rm-invoice)'},...(rows.some(r=>r.previous!=null)?[{key:'previous',label:previousLabel,color:'var(--d2-reference)',dashed:true}]:[])];
  const scale=revenueTrendScale(rows.flatMap(r=>series.map(s=>r[s.key])));
  const change=annualComparison?relChange(row?.collected,row?.previous).value:null;
  return <Panel className="rm-trend-overview" title={L('المفوتر والمحصّل شهريًا','Monthly billing and collections')} icon="chart" actions={<a className="d2-text-button" href="#rm-performance">{L('التفاصيل','Details')} ↙</a>}>
    <div className="rm-legend">{series.map(s=><span key={s.key}><i style={{'--series-color':s.color}} className={s.bar?'is-bar':s.dashed?'is-dashed':'is-line'}/>{s.label}</span>)}</div>
    <TrendPlot rows={rows} series={series} scale={scale} active={active} onSelect={setSelected} label={L('ملخص الفوترة والتحصيل الشهري','Monthly billing and collections overview')} lang={lang} overview/>
    {Number.isFinite(change)&&<div className="rm-month-comparison" data-signal={change>0?'good':change<0?'bad':'watch'} aria-live="polite">
      <span>{change>0?L('زاد المحصل','Collections rose'):change<0?L('انخفض المحصل','Collections fell'):L('استقر المحصل','Collections unchanged')}
        {change!==0&&<> <bdi>{Math.abs(change).toFixed(1)}%</bdi></>}
        {' '}{L('عن نفس الفترة','vs the same period')}</span>
      <span>{L('المحصل في','Collected in')} <bdi>{comparisonYear||Number(row.month.slice(0,4))-1}</bdi> · <bdi>{millionNumber(row.previous)}</bdi></span>
    </div>}
    {row&&<div className="rm-overview-reading"><div className="rm-overview-month"><button type="button" aria-label={L('الشهر السابق في الملخص','Previous overview month')} disabled={active<=0} onClick={()=>setSelected(active-1)}><AppIcon name={lang==='ar'?'right':'left'} size={14}/></button><strong>{new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'long',calendar:'gregory',timeZone:'UTC'}).format(new Date(`${row.month}-15T12:00:00Z`))}<small><bdi>{row.month.slice(0,4)}</bdi></small></strong><button type="button" aria-label={L('الشهر التالي في الملخص','Next overview month')} disabled={active>=rows.length-1} onClick={()=>setSelected(active+1)}><AppIcon name={lang==='ar'?'left':'right'} size={14}/></button></div><span>{L('صافي المفوتر','Net billed')}<Money value={row.net}/></span><span>{L('المحصّل','Collected')}<Money value={row.collected}/></span><span>{L('نسبة التحصيل','Collection rate')}<bdi>{ratioValue(row.collected,row.net)==null?'—':`${(row.collected/row.net*100).toFixed(1)}%`}</bdi></span></div>}
  </Panel>;
}

export default function RevenueTrends({invoiceRows,performance,previousLabel,Panel,Money,Segments}) {
  const {L,lang}=useAr();const [mode,setMode]=useState('monthly'),[selected,setSelected]=useState(null);
  const rows=useMemo(()=>revenueTrendRows(invoiceRows,performance.monthly,mode==='cumulative'),[invoiceRows,performance.monthly,mode]);
  const active=selected==null?rows.length-1:Math.min(selected,rows.length-1),r=rows[active];
  const scale=revenueTrendScale(rows.flatMap(row=>[row.net,row.collected,row.previous]));
  const monthLabel=month=>new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'long',year:'numeric',calendar:'gregory',timeZone:'UTC'}).format(new Date(`${month}-15T12:00:00Z`));
  const cash=[{key:'actual',label:L('التحصيل النقدي','Cash receipts'),color:'var(--rm-invoice)'},{key:'target',label:L('المستهدف','Target'),color:'var(--rm-pace-target)'}];
  const invoice=[{key:'net',label:L('صافي المفوتر','Net billed'),color:'var(--d2-billed-active)',bar:true},{key:'collected',label:L('المحصّل','Collected'),color:'var(--rm-invoice)'},...(rows.some(row=>row.previous!=null)?[{key:'previous',label:previousLabel,color:'var(--d2-reference)',dashed:true}]:[])];
  return <Panel id="rm-performance" className="rm-trends" title={L('الفوترة والتحصيل مقابل المستهدف','Billing, collections and target')} subtitle={L('الفواتير حسب الإصدار · النقدي حسب السداد · مليون ريال','Invoices by issue date · receipts by payment date · M SAR')} icon="chart" actions={<div className="rm-trend-controls"><Select aria-label={L('شهر قراءة الرسم','Chart reading month')} value={active} onChange={e=>setSelected(Number(e.target.value))}>{rows.map((row,i)=><option value={i} key={row.month}>{monthLabel(row.month)}</option>)}</Select><Segments label={L('أساس العرض الزمني','Timeline basis')} value={mode} onChange={setMode} options={[["monthly",L('شهري','Monthly')],["cumulative",L('تراكمي','Cumulative')]]}/></div>}>
    <div className="rm-trend-pair">
      <div className="rm-trend-part rm-trend-part--invoice">
        <div className="rm-trend-title"><h3>{L('الفوترة والتحصيل','Billing and collections')}</h3><small>{L('حسب شهر إصدار الفاتورة','By invoice issue month')}</small></div>
        <div className="rm-legend">{invoice.map(s=><span key={s.key}><i style={{'--series-color':s.color}} className={s.bar?'is-bar':s.dashed?'is-dashed':'is-line'}/>{s.label}</span>)}</div>
        <TrendPlot rows={rows} series={invoice} scale={scale} active={active} onSelect={setSelected} label={L('الفوترة والتحصيل','Billing and collections')} lang={lang}/>
        {r&&<div className="rm-invoice-reading" aria-live="polite">{invoice.map(s=><span key={s.key}><small>{s.label}</small><Money value={r[s.key]}/></span>)}<span><small>{L('نسبة التحصيل','Collection rate')}</small><bdi>{ratioValue(r.collected,r.net)==null?'—':`${(r.collected/r.net*100).toFixed(1)}%`}</bdi></span></div>}
      </div>
      <div className="rm-trend-part rm-trend-part--cash">
        <div className="rm-trend-title"><h3>{L('التحصيل مقابل المستهدف','Receipts against target')}</h3><small>{L('حسب تاريخ السداد','By payment date')}</small></div>
        <div className="rm-target-key"><span><i/>{L('النقدي','Cash')}<span>/</span><em/>{L('المستهدف','Target')}</span><small>{mode==='cumulative'?L('نسبة الإنجاز التراكمية','Cumulative attainment'):L('نسبة الإنجاز الشهرية','Monthly attainment')}</small></div>
        <MonthlyTargetBullets rows={rows} active={active} onSelect={setSelected} lang={lang} L={L}/>
      </div>
    </div>
    <p className="rm-trend-hint">{L('اسحب الرسم أفقياً لاستعراض الأشهر، واختر الشهر لقراءة أرقامه.','Scroll horizontally to explore months; select a month to read its figures.')}</p>
    {performance.targetIssue&&<p className="d2-footnote">{L('المستهدف غير متاح لهذا الاختيار؛ تظل بيانات الفوترة والتحصيل ظاهرة.','The target is unavailable for this selection; billing and receipt data remain visible.')}</p>}
    <details className="rm-trend-details"><summary>{L('جدول الأرقام لكل الشهور','Monthly figures table')}</summary><div className="rm-trend-table-wrap" role="region" aria-label={L('تفاصيل أرقام الشهور','Monthly figures')} tabIndex="0"><table className="rm-trend-table"><caption>{mode==='cumulative'?L('قيم تراكمية حتى نهاية كل شهر · مليون ريال','Cumulative through each month · M SAR'):L('قيم شهرية · مليون ريال','Monthly values · M SAR')}</caption><thead><tr><th scope="col">{L('الشهر','Month')}</th>{[...invoice,...cash].map(s=><th scope="col" key={s.key}>{s.label}</th>)}<th scope="col">{L('نسبة التحصيل','Collection rate')}</th></tr></thead><tbody>{rows.map((row,i)=><tr key={row.month} className={i===active?'is-selected':''}><th scope="row"><button type="button" onClick={()=>setSelected(i)}>{monthLabel(row.month)}</button></th>{[...invoice,...cash].map(s=><td key={s.key}><bdi title={Number.isFinite(row[s.key])?`${row[s.key].toLocaleString('en-US')} ${L('ريال','SAR')}`:undefined}>{millionNumber(row[s.key])}</bdi></td>)}<td><bdi>{ratioValue(row.collected,row.net)==null?'—':`${(row.collected/row.net*100).toFixed(1)}%`}</bdi></td></tr>)}</tbody></table></div></details>
    <details className="rm-trend-details"><summary>{L('تفاصيل المستهدف السنوي','Annual target details')}</summary><MonthlyTargetSummary performance={performance} Money={Money}/></details>
  </Panel>;
}
