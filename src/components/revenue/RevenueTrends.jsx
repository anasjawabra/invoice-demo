import React,{useEffect,useMemo,useRef,useState} from 'react';
import {useAr} from '../../utils/useAr';
import {millionNumber,dashboardChartX,ratioValue} from '../../data/dashboard2';
import {revenueTrendRows,revenueTrendScale} from '../../data/revenueTrend';
import {MonthlyTargetSummary} from './RevenueExecutive';
import Select from '../ui/Select';

function TrendPlot({rows,series,scale,active,onSelect,label,lang}) {
  const host=useRef(null),[width,setWidth]=useState(600);
  useEffect(()=>{const observer=new ResizeObserver(([entry])=>setWidth(Math.max(480,entry.contentRect.width)));if(host.current)observer.observe(host.current);return()=>observer.disconnect()},[]);
  const max=scale.max,W=width,H=226,left=72,right=W-16,top=14,bottom=32;
  const x=i=>dashboardChartX(i,rows.length,lang==='ar',left,right),y=v=>top+(H-top-bottom)*(1-v/max);
  const path=key=>{let connected=false;return rows.map((r,i)=>{if(!Number.isFinite(r[key])){connected=false;return '';}const p=`${connected?'L':'M'}${x(i)},${y(r[key])}`;connected=true;return p;}).join(' ')};
  return <div ref={host} className="rm-trend-scroll" role="region" aria-label={label} tabIndex="0"><svg className="rm-trend-plot" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
    {scale.ticks.map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} className="d2-gridline"/><text x={left-10} y={y(v)+4} textAnchor="end">{(v/1e6).toLocaleString('en-US',{maximumFractionDigits:scale.step>=1e6?0:3})}</text></g>)}
    {series.filter(s=>s.bar).map(s=>rows.map((r,i)=>Number.isFinite(r[s.key])&&<rect key={`${s.key}-${r.month}`} x={x(i)-Math.min(13,200/rows.length)} y={y(r[s.key])} width={Math.min(26,400/rows.length)} height={Math.max(0,y(0)-y(r[s.key]))} rx="3" fill={s.color} opacity={active===i?1:.65}/>))}
    {series.filter(s=>!s.bar).map(s=><path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed?'5 4':undefined}/>)}
    {rows.map((r,i)=><g key={r.month}>
      {active===i&&<line x1={x(i)} x2={x(i)} y1={top} y2={y(0)} stroke="var(--line-strong)" strokeDasharray="3 4"/>}
      {series.filter(s=>!s.bar&&!s.dashed&&Number.isFinite(r[s.key])).map(s=><circle key={s.key} cx={x(i)} cy={y(r[s.key])} r={active===i?4:2.5} fill="var(--panel)" stroke={s.color} strokeWidth="2"/>)}
      {i%Math.ceil(rows.length/12)===0&&<text x={x(i)} y={H-8} textAnchor="middle">{new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'short',calendar:'gregory',timeZone:'UTC'}).format(new Date(`${r.month}-15T12:00:00Z`))}{rows.length>12?` ${r.month.slice(2,4)}`:''}</text>}
      <rect x={x(i)-(right-left)/rows.length/2} y={top} width={(right-left)/rows.length} height={H-bottom-top} fill="transparent" role="button" tabIndex="0" aria-label={`${r.month}: ${series.map(s=>`${s.label} ${millionNumber(r[s.key])}`).join('، ')}`} onMouseEnter={()=>onSelect(i)} onFocus={()=>onSelect(i)} onClick={()=>onSelect(i)} onKeyDown={e=>{const step=e.key==='ArrowRight'?(lang==='ar'?-1:1):e.key==='ArrowLeft'?(lang==='ar'?1:-1):0;if(step){e.preventDefault();const next=Math.max(0,Math.min(rows.length-1,i+step));onSelect(next);e.currentTarget.parentElement.parentElement.querySelectorAll('[role=button]')[next]?.focus();}}}/>
    </g>)}
  </svg></div>;
}

export default function RevenueTrends({invoiceRows,performance,previousLabel,Panel,Money,Segments}) {
  const {L,lang}=useAr();const [mode,setMode]=useState('monthly'),[selected,setSelected]=useState(null);
  const rows=useMemo(()=>revenueTrendRows(invoiceRows,performance.monthly,mode==='cumulative'),[invoiceRows,performance.monthly,mode]);
  const active=selected==null?rows.length-1:Math.min(selected,rows.length-1),r=rows[active];
  const scale=revenueTrendScale(rows.flatMap(row=>[row.net,row.collected,row.previous,row.actual,row.target]));
  const monthLabel=month=>new Intl.DateTimeFormat(lang==='ar'?'ar-SA':'en-GB',{month:'long',year:'numeric',calendar:'gregory',timeZone:'UTC'}).format(new Date(`${month}-15T12:00:00Z`));
  const cash=[{key:'actual',label:L('التحصيل النقدي','Cash receipts'),color:'var(--rm-actual)'},{key:'target',label:L('المستهدف','Target'),color:'var(--d2-collected)',dashed:true}];
  const invoice=[{key:'net',label:L('صافي المفوتر','Net billed'),color:'var(--d2-billed-active)',bar:true},{key:'collected',label:L('المحصّل','Collected'),color:'var(--rm-invoice)'},...(rows.some(row=>row.previous!=null)?[{key:'previous',label:previousLabel,color:'var(--d2-reference)',dashed:true}]:[])];
  const plots=[{key:'cash',title:L('التحصيل مقابل المستهدف','Receipts against target'),basis:L('حسب تاريخ السداد','By payment date'),series:cash},{key:'invoice',title:L('الفوترة والتحصيل','Billing and collections'),basis:L('حسب شهر إصدار الفاتورة','By invoice issue month'),series:invoice}];
  return <Panel id="rm-performance" className="rm-trends" title={L('الفوترة والتحصيل مقابل المستهدف','Billing, collections and target')} subtitle={L('الفواتير حسب الإصدار · النقدي حسب السداد','Invoices by issue date · receipts by payment date')} icon="chart" actions={<Segments label={L('أساس العرض الزمني','Timeline basis')} value={mode} onChange={setMode} options={[["monthly",L('شهري','Monthly')],["cumulative",L('تراكمي','Cumulative')]]}/>}>
    <div className="rm-trend-context"><span>{L('المبالغ بمليون ريال','Amounts in M SAR')}</span><label>{L('قراءة شهر','Month')} <Select aria-label={L('شهر قراءة الرسم','Chart reading month')} value={active} onChange={e=>setSelected(Number(e.target.value))}>{rows.map((row,i)=><option value={i} key={row.month}>{monthLabel(row.month)}</option>)}</Select></label></div>
    <div className="rm-trend-pair">{[plots[1],plots[0]].map(p=><div className={`rm-trend-part rm-trend-part--${p.key}`} key={p.key}><div className="rm-trend-title"><h3>{p.title}</h3><small>{p.basis}</small></div><div className="rm-legend">{p.series.map(s=><span key={s.key}><i style={{'--series-color':s.color}} className={s.bar?'is-bar':s.dashed?'is-dashed':'is-line'}/>{s.label}</span>)}</div><TrendPlot rows={rows} series={p.series} scale={scale} active={active} onSelect={setSelected} label={p.title} lang={lang}/></div>)}</div>
    <p className="rm-trend-hint">{L('اسحب الرسم أفقياً لاستعراض الأشهر، واختر الشهر لتحديث القراءتين.','Scroll horizontally to explore months; select a month to update both readings.')}</p>
    {r&&<div className="rm-trend-reading" aria-live="polite"><strong>{monthLabel(r.month)}<small>{mode==='cumulative'?L('تراكمي حتى الشهر','Cumulative through month'):L('الشهر المختار','Selected month')}</small></strong>{[...invoice,...cash].map(s=><span key={s.key}><small><i style={{background:s.color}}/>{s.label}</small><Money value={r[s.key]}/></span>)}<span><small>{L('نسبة التحصيل من الفوترة','Invoice collection rate')}</small><bdi>{ratioValue(r.collected,r.net)==null?'—':`${(r.collected/r.net*100).toFixed(1)}%`}</bdi></span></div>}
    {performance.targetIssue&&<p className="d2-footnote">{L('المستهدف غير متاح لهذا الاختيار؛ تظل بيانات الفوترة والتحصيل ظاهرة.','The target is unavailable for this selection; billing and receipt data remain visible.')}</p>}
    <details className="rm-trend-details"><summary>{L('جدول الأرقام لكل الشهور','Monthly figures table')}</summary><div className="rm-trend-table-wrap" role="region" aria-label={L('تفاصيل أرقام الشهور','Monthly figures')} tabIndex="0"><table className="rm-trend-table"><caption>{mode==='cumulative'?L('قيم تراكمية حتى نهاية كل شهر · مليون ريال','Cumulative through each month · M SAR'):L('قيم شهرية · مليون ريال','Monthly values · M SAR')}</caption><thead><tr><th scope="col">{L('الشهر','Month')}</th>{[...invoice,...cash].map(s=><th scope="col" key={s.key}>{s.label}</th>)}<th scope="col">{L('نسبة التحصيل','Collection rate')}</th></tr></thead><tbody>{rows.map((row,i)=><tr key={row.month} className={i===active?'is-selected':''}><th scope="row"><button type="button" onClick={()=>setSelected(i)}>{monthLabel(row.month)}</button></th>{[...invoice,...cash].map(s=><td key={s.key}><bdi title={Number.isFinite(row[s.key])?`${row[s.key].toLocaleString('en-US')} ${L('ريال','SAR')}`:undefined}>{millionNumber(row[s.key])}</bdi></td>)}<td><bdi>{ratioValue(row.collected,row.net)==null?'—':`${(row.collected/row.net*100).toFixed(1)}%`}</bdi></td></tr>)}</tbody></table></div></details>
    <details className="rm-trend-details"><summary>{L('تفاصيل المستهدف السنوي','Annual target details')}</summary><MonthlyTargetSummary performance={performance} Money={Money}/></details>
  </Panel>;
}
