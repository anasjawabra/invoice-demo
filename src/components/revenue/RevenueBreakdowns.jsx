import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {useAr} from '../../utils/useAr';
import {millionNumber,ratioValue} from '../../data/dashboard2';
import AppIcon from '../AppIcon';

const pct=v=>Number.isFinite(v)?`${(v*100).toFixed(1)}%`:'—';
const label=(r,lang)=>typeof r.label==='string'?r.label:r.label?.[lang]||r.label?.ar||'';

export function RevenueExclusions({rows,total,rate,canOpenRegister,Panel,Money}) {
  const {L,lang}=useAr();const [expanded,setExpanded]=useState(false),[selected,setSelected]=useState(null);
  const sorted=[...rows].sort((a,b)=>b.amount-a.amount);
  const top=sorted.slice(0,4).map((r,i)=>({...r,tone:i+1}));
  if(sorted.length>4)top.push({key:'__other__',label:{ar:'باقي الأسباب',en:'Other reasons'},amount:sorted.slice(4).reduce((s,r)=>s+r.amount,0),tone:5});
  const drawable=total>0&&rows.every(r=>Number.isFinite(r.amount)&&r.amount>=0)&&Math.abs(rows.reduce((sum,r)=>sum+r.amount,0)-total)<.01;
  const active=top.find(r=>r.key===selected);let offset=0;
  const circum=2*Math.PI*62;
  return <Panel id="rm-exclusions" className="rm-exclusion-visual" title={L('الاستبعادات حسب السبب','Exclusions by reason')} subtitle={L('توزيع المبلغ المستبعد · مليون ريال','Excluded amount distribution · M SAR')} icon="risk">
    <div className="d2-section-total"><Money value={total}/><span className="rm-exclusion-share">{pct(rate)} {L('من المفوتر','of billed')}</span></div>
    {drawable?<div className="rm-exclusion-ring-layout"><div className="rm-exclusion-ring"><svg viewBox="0 0 160 160" role="img" aria-label={L('توزيع الاستبعادات حسب السبب','Exclusion share by reason')}><circle cx="80" cy="80" r="62" fill="none" stroke="var(--line)" strokeWidth="22"/>{top.map(r=>{const share=r.amount/total,start=offset;offset+=share;return <circle key={r.key} cx="80" cy="80" r="62" className={`rm-tile-${r.tone}`} fill="none" stroke="var(--tile-fill)" strokeWidth={active?.key===r.key?26:22} strokeDasharray={`${share*circum} ${circum}`} strokeDashoffset={-start*circum} transform="rotate(-90 80 80)"><title>{label(r,lang)}: {millionNumber(r.amount)} · {pct(share)}</title></circle>})}</svg><div><strong><bdi>{active?pct(active.amount/total):rows.length}</bdi></strong><span>{active?L('من المستبعد','of excluded'):L('أسباب الاستبعاد','Exclusion reasons')}</span></div></div><div className="rm-exclusion-legend">{top.map(r=><button type="button" key={r.key} aria-pressed={active?.key===r.key} onClick={()=>{setSelected(selected===r.key?null:r.key);if(r.key==='__other__')setExpanded(true)}}><i className={`rm-tile-${r.tone}`}/><span>{label(r,lang)}</span><strong><bdi>{millionNumber(r.amount)}</bdi></strong><small><bdi>{pct(r.amount/total)}</bdi></small></button>)}</div></div>:<p className="d2-note">{total===0?L('لا توجد مبالغ مستبعدة في النطاق المختار.','No excluded amounts in this scope.'):L('تفاصيل المبالغ موضحة أدناه.','Amounts are detailed below.')}</p>}
    <button type="button" className="d2-text-button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?L('إخفاء تفاصيل الأسباب','Hide reason details'):L(`عرض جميع الأسباب (${rows.length})`,`All reasons (${rows.length})`)} <AppIcon name={expanded?'up':'down'} size={14}/></button>
    {(expanded||(!drawable&&rows.length>0))&&<div className="rm-reason-details">{sorted.map(r=><div key={r.key}><span>{label(r,lang)}</span><strong><bdi>{millionNumber(r.amount)}</bdi></strong><small><bdi>{pct(ratioValue(r.amount,total))}</bdi></small></div>)}</div>}
    {canOpenRegister&&<Link to="/exclusions" className="d2-footer-link">{L('سجل الاستبعادات','Exclusion register')} <AppIcon name="left" size={16}/></Link>}
  </Panel>;
}

export function RevenueAging({rows,total,cutoff,Panel,Money}) {
  const {L,lang}=useAr();const max=Math.max(1,...rows.map(r=>Number.isFinite(r.amount)?r.amount:0));
  const aged=rows.find(r=>r.key==='180+');
  return <Panel className="rm-aging rm-aging-visual" title={L('أعمار الرصيد القائم','Outstanding balance aging')} subtitle={L('حسب التأخر عن الاستحقاق · جميع سنوات الإصدار','By days past due · all issue years')} icon="clock">
    <div className="d2-section-total"><Money value={total}/><span>{L('حتى','As of')} <bdi>{cutoff}</bdi></span></div>
    {aged?.amount>0&&total>0&&<div className="rm-aging-focus"><AppIcon name="clock" size={17}/><strong><bdi>{pct(ratioValue(aged.amount,total))}</bdi></strong><span>{L('متأخر أكثر من 180 يومًا','overdue more than 180 days')}</span></div>}
    <div className="rm-age-dot-plot" role="list" aria-label={L('توزيع أعمار الرصيد بالمليون','Balance aging distribution in M SAR')}>{rows.map((r,i)=><div className="rm-age-dot-row" role="listitem" key={r.key} style={{'--age-color':`var(--d2-aging-${i+1})`}}><span>{/^\d+-\d+$/.test(r.key)?<><bdi>{r.key.replace('-','–')}</bdi> {L('يومًا','days')}</>:label(r,lang)}</span><strong><bdi>{millionNumber(r.amount)}</bdi></strong><small><bdi>{pct(ratioValue(r.amount,total))}</bdi></small><div className="rm-age-dot-track" aria-hidden="true">{Number.isFinite(r.amount)&&r.amount>=0&&<><i style={{width:`${r.amount/max*100}%`}}/><b style={{insetInlineStart:`${r.amount/max*100}%`}}/></>}</div></div>)}</div><div className="rm-age-dot-axis" aria-hidden="true"><bdi>0</bdi><span>{L('مليون ريال','M SAR')}</span><bdi>{millionNumber(max)}</bdi></div>
    <p className="d2-footnote">{L('يشمل الرصيد فواتير السنوات السابقة، وقد يختلف عن غير المحصّل لفواتير الفترة.','Includes prior-year invoices, so it may differ from uncollected invoices of the selected period.')}</p>
  </Panel>;
}
