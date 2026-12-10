import React,{useState} from 'react';
import {useAr} from '../../utils/useAr';
import {REVENUE_SOURCES} from '../../data/revenueLedger';
import {millionNumber,ratioValue} from '../../data/dashboard2';

const keys=Object.keys(REVENUE_SOURCES);
const color=key=>`var(--rm-source-${Math.max(0,keys.indexOf(key))%8+1})`;
export default function RevenueSources({model,onSelect,Panel,Money}) {
  const {L,lang}=useAr();const [active,setActive]=useState(null),[reading,setReading]=useState('share');
  const focus=model.sources.find(r=>r.key===active),total=model.totals.net;
  const canDraw=total>0&&model.sources.every(r=>r.net>=0);let offset=0;
  const radius=66,circ=2*Math.PI*radius;
  return <Panel title={L('صافي المفوتر حسب مسار الإيراد','Net billed by revenue stream')} icon="medium" className="rm-sources" actions={<div className="rm-source-toggle" role="group" aria-label={L('قراءة توزيع الإيرادات','Revenue mix reading')}><button type="button" aria-pressed={reading==='share'} onClick={()=>setReading('share')}>{L('النسبة','Share')}</button><button type="button" aria-pressed={reading==='amount'} onClick={()=>setReading('amount')}>{L('المبلغ','Amount')}</button></div>}>
    <div className="rm-source-composition"><div className="rm-source-overview"><div className="rm-donut-wrap"><svg className="rm-source-donut" viewBox="0 0 170 170" role="img" aria-label={L('توزيع صافي المفوتر حسب مسار الإيراد','Net billed by revenue stream')}><circle cx="85" cy="85" r={radius} fill="none" stroke="var(--line)" strokeWidth="18"/>{canDraw&&model.sources.map(r=>{const part=r.net/total,start=offset;offset+=part;return <circle key={r.key} cx="85" cy="85" r={radius} fill="none" stroke={color(r.key)} strokeWidth={active===r.key?22:18} opacity={active&&active!==r.key?0.4:1} strokeDasharray={`${part*circ} ${circ}`} strokeDashoffset={-start*circ} transform="rotate(-90 85 85)"><title>{r.label[lang]}: {millionNumber(r.net)}</title></circle>})}</svg><div className="rm-donut-center"><Money value={focus?.net??total}/><small>{focus?focus.label[lang]:L('صافي المفوتر','Net billed')}</small></div></div><div className="rm-source-caption"><strong>{L('توزيع الإيرادات','Revenue mix')}</strong><span>{model.sources.length} {L('مسارات في النطاق المختار','streams in this scope')}</span><small>{L('اختر مسارًا لتصفية الشاشة','Select a stream to filter the page')}</small></div></div>
    <div className="rm-source-list" aria-live="polite">{model.sources.map(r=>{const share=ratioValue(r.net,total);return <button type="button" key={r.key} className={active===r.key?'is-active':''} onMouseEnter={()=>setActive(r.key)} onMouseLeave={()=>setActive(null)} onFocus={()=>setActive(r.key)} onBlur={()=>setActive(null)} title={`${r.label[lang]}: ${millionNumber(r.net)} ${L('مليون ريال','M SAR')}`} onClick={()=>onSelect(r.key)}><span className="rm-source-name"><i style={{background:color(r.key)}}/>{r.label[lang]}</span><span className="rm-source-share"><bdi>{reading==='amount'?millionNumber(r.net):share==null?'—':`${(share*100).toFixed(1)}%`}</bdi><i style={{'--share':`${Math.max(0,Math.min(1,share||0))*100}%`,'--source-color':color(r.key)}}/></span></button>})}</div>
    </div>
  </Panel>;
}
