import React from 'react';
import {useAr} from '../../utils/useAr';
import AppIcon from '../AppIcon';

export default function RevenueAttention({model,dataset,snapshot,Money,Panel,onEntity,onSource}) {
  const {L,lang}=useAr();
  const top=[...dataset.entities].filter(r=>r.cur.uncollected>0).sort((a,b)=>b.cur.uncollected-a.cur.uncollected)[0];
  const low=[...model.sources].filter(r=>r.net>0&&r.outstanding>0).sort((a,b)=>a.collected/a.net-b.collected/b.net)[0];
  const excluded=model.exclusions.find(r=>r.amount>0),aged=snapshot.stock?.aging?.find(r=>r.key==='180+');
  const quality=snapshot.quality;
  const risks=[
    {label:L('متأخر أكثر من 180 يومًا','Overdue more than 180 days'),value:aged?.amount,money:true,scope:L('الرصيد القائم · جميع سنوات الإصدار','Outstanding stock · all issue years'),tone:'negative',icon:'clock'},
    {label:L('مبالغ قيد الاعتراض','Amounts under objection'),value:snapshot.stock?.objectionOutstanding,money:true,scope:L('الرصيد القائم · جميع سنوات الإصدار','Outstanding stock · all issue years'),tone:'amber',icon:'risk'},
    {label:L('استبعادات بانتظار الاعتماد','Exclusions awaiting approval'),value:quality?.pendingExclusionCount,scope:L('فواتير النطاق المختار','Invoices in the selected scope'),tone:'amber',icon:'invoices'}
  ].filter(r=>Number.isFinite(r.value));
  return <Panel title={L('تنبيهات وفرص المتابعة','Alerts and follow-up opportunities')} subtitle={L('مؤشرات من النطاق المختار لتحديد أولوية المراجعة','Selected-scope indicators to prioritize review')} icon="risk" className="rm-attention">
    <div className="rm-risk-strip">{risks.map(r=><div className={`rm-risk rm-risk--${r.value>0?r.tone:'neutral'}`} key={r.label}><AppIcon name={r.icon} size={19}/><span>{r.label}<small>{r.scope}</small></span><strong>{r.money?<Money value={r.value}/>:<bdi>{r.value.toLocaleString('en-US')}</bdi>}</strong></div>)}</div>
    <div className="rm-recommendations">
      {top&&<button type="button" onClick={()=>onEntity(top.key)}><span className="rm-recommendation-icon"><AppIcon name="building" size={19}/></span><span><strong>{L('أعلى رصيد غير محصّل','Largest uncollected balance')}</strong><span>{top.label[lang]}</span><small>{L('استعرض الفواتير وأولويات المتابعة لدى الجهة.','Review the entity’s invoices and follow-up priorities.')}</small></span><Money value={top.cur.uncollected}/></button>}
      {low&&<button type="button" onClick={()=>onSource(low.key)}><span className="rm-recommendation-icon"><AppIcon name="chart" size={19}/></span><span><strong>{L('أقل نسبة تحصيل بين المسارات','Lowest collection rate by stream')}</strong><span>{low.label[lang]}</span><small>{L('راجع أعمار الرصيد وأسباب عدم التحصيل.','Review balance aging and non-collection reasons.')}</small></span><bdi>{(low.collected/low.net*100).toFixed(1)}%</bdi></button>}
      {excluded&&<a href="#rm-exclusions"><span className="rm-recommendation-icon"><AppIcon name="risk" size={19}/></span><span><strong>{L('أكبر سبب للاستبعاد','Largest exclusion reason')}</strong><span>{excluded.label[lang]}</span><small>{L('استعرض القاعدة والأدلة من سجل الاستبعادات.','Review the rule and evidence in the exclusion register.')}</small></span><Money value={excluded.amount}/></a>}
    </div>
  </Panel>;
}
