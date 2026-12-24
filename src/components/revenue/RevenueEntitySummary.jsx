import React from 'react';
import {useAr} from '../../utils/useAr';
import {HQ_KEY} from '../../data/appropriations';
import {millionNumber} from '../../data/dashboard2';

export default function RevenueEntitySummary({dataset,Panel,onEntity}) {
  const {L,lang}=useAr();
  const central=dataset.unattributed?.central?dataset.unattributed:null;
  const entities=central?[...dataset.entities.filter(r=>r.regionIso),{...central,key:HQ_KEY}]:dataset.entities;
  const rows=[...entities].sort((a,b)=>b.cur.net-a.cur.net).slice(0,6);
  const max=Math.max(1,...rows.map(r=>r.cur.net));
  return <Panel className="rm-entity-summary" title={L('الجهات: المفوتر ونسبة التحصيل','Entities: billing and collection rate')} subtitle={L('الجهات الأعلى من حيث صافي المفوتر · مليون ريال','Largest entities by net billed · M SAR')} icon="building">
    <div className="rm-entity-legend"><span><i className="is-collected"/>{L('المحصّل','Collected')}</span><span><i className="is-open"/>{L('غير المحصّل','Uncollected')}</span><small>{L('طول الشريط = صافي المفوتر','Bar length = net billed')}</small></div>
    <div className="rm-entity-comparison">{rows.map((r,index)=>{
      const c=r.cur,valid=c.net>0&&c.collected>=0&&c.uncollected>=0&&Math.abs(c.net-c.collected-c.uncollected)<.1;
      return <button className="rm-entity-comparison-row" type="button" key={r.key} onClick={()=>onEntity(r.key)}><span className="rm-entity-comparison-name"><span className="rm-entity-rank" aria-hidden="true">{String(index+1).padStart(2,'0')}</span><strong>{r.label[lang]}</strong><bdi className="rm-entity-rate-badge">{Number.isFinite(c.rate)?`${(c.rate*100).toFixed(1)}%`:'—'}</bdi></span><span className="rm-entity-bar-track" aria-hidden="true"><span className="rm-entity-stacked-bar" style={{width:`${Math.max(0,c.net/max)*100}%`,background:valid?undefined:'var(--line-strong)'}}>{valid&&<i style={{width:`${c.collected/c.net*100}%`}}/>}</span></span><span className="rm-entity-figures"><span>{L('الصافي','Net')} <bdi>{millionNumber(c.net)}</bdi></span><span>{L('المحصّل','Collected')} <bdi>{millionNumber(c.collected)}</bdi></span><span>{L('المتبقي','Remaining')} <bdi>{millionNumber(c.uncollected)}</bdi></span></span></button>;
    })}</div>
    <a className="d2-footer-link" href="#rm-drivers">{L(`عرض أداء جميع الجهات (${entities.length})`,`Explore all entities (${entities.length})`)} ↙</a>
  </Panel>;
}
