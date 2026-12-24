import React from 'react';
import { useRevenue } from '../../context/RevenueContext';
import { useAr } from '../../utils/useAr';
import { DATA_START,amanahFilterOptions } from '../../data/revenueLedger';
import FilterChips from '../strategic/FilterChips';
export default function RevenueManagementHeader({actions,context}) {
  const rev=useRevenue();const {L,lang}=useAr();const currentYear=rev.cfg.cutoff.slice(0,4),year=rev.scopeEff.to.slice(0,4);
  const options=Array.from({length:Number(currentYear)-Number(DATA_START.slice(0,4))+1},(_,i)=>({value:String(Number(currentYear)-i),label:String(Number(currentYear)-i)}));
  const entity=amanahFilterOptions().find(e=>e.key===rev.scopeEff.amanah);
  const scopeLabel=rev.scopeEff.amanah==='all'?L('إجمالي الجهات المتاحة','All available entities'):entity?.[lang]||String(rev.scopeEff.amanah);
  const onYear=patch=>{if(patch.year) rev.setCustomRange(`${patch.year}-01-01`,patch.year===currentYear?rev.cfg.cutoff:`${patch.year}-12-31`)};
  return <header className="rm-header"><div className="rm-title"><h1>{L('قمرة القيادة','Executive dashboard')}</h1><p>{scopeLabel}<i>·</i>{L('المبالغ بمليون ريال','Amounts in millions of SAR')}</p></div><div className="rm-scope d2-filters"><FilterChips compact primary={['extra','amanah','municipality']} secondary={['period','source']} local={{defs:[{key:'year',type:'select',label:{ar:'السنة',en:'Year'},default:currentYear,options}],values:{year},onChange:onYear,primary:['year'],secondary:[]}}/></div><div className="rm-toolbar"><div>{context||L('مؤشرات الفوترة والتحصيل وكفاءة تغطية الإنفاق','Billing, collection and spending-coverage indicators')}</div><div className="d2-heading-actions">{actions}</div></div></header>;
}
