import { HQ_KEY } from './appropriations';
import { daysBetweenIso, endOfMonth } from './clock';

const finite=Number.isFinite;

// Use the authorised regional read model. Central revenue is represented once.
export function revenueEntityRows(dataset) {
  const central=dataset?.unattributed?.central?dataset.unattributed:null;
  return central?[...dataset.entities.filter(row=>row.regionIso),{...central,key:HQ_KEY}]:[...(dataset?.entities||[])];
}

export function revenuePace(performance,outlook) {
  const unavailable={available:false,requiredDaily:null,recentDaily:null,expectedGap:null};
  const target=performance?.target;
  if(performance?.targetIssue||!target||target.issue||!finite(target.annualTarget)||target.annualTarget<=0)return {...unavailable,reason:'target'};
  if(!outlook||target.through!==outlook.cutoff||String(target.year)!==outlook.year||!finite(outlook.actual))return {...unavailable,reason:'actual'};
  const daysLeft=Math.max(0,daysBetweenIso(outlook.cutoff,`${outlook.year}-12-31`));
  const remaining=Math.max(0,target.annualTarget-outlook.actual);
  const months=Array.from({length:3},(_,i)=>new Date(Date.UTC(Number(outlook.year),Number(outlook.cutoff.slice(5,7))-4+i,1)).toISOString().slice(0,7));
  const history=months.map(month=>outlook.window?.find(row=>row.month===month));
  const historyDays=months.reduce((sum,month)=>sum+Number(endOfMonth(`${month}-01`).slice(-2)),0);
  const recentDaily=history.every(row=>row&&finite(row.value)&&row.value>=0)?history.reduce((sum,row)=>sum+row.value,0)/historyDays:null;
  const requiredDaily=remaining===0?0:daysLeft>0?remaining/daysLeft:null;
  return {available:true,daysLeft,remaining,requiredDaily,recentDaily,historyDays,months,year:outlook.year,cutoff:outlook.cutoff,
    actual:outlook.actual,annualTarget:target.annualTarget,expected:outlook.expectedYear,
    expectedGap:finite(outlook.expectedYear)?outlook.expectedYear-target.annualTarget:null,
    multiplier:recentDaily>0&&requiredDaily!=null?requiredDaily/recentDaily:null};
}

export function revenueConcentration(dataset) {
  const entities=revenueEntityRows(dataset),total=dataset?.total?.cur?.uncollected;
  const sum=entities.reduce((s,row)=>s+row.cur.uncollected,0);
  if(!dataset?.reconciliation?.ok||!finite(total)||total<0||entities.some(row=>!finite(row.cur.uncollected)||row.cur.uncollected<0)||Math.abs(sum-total)>Math.max(.01,Math.abs(total)*1e-9))return {available:false,total:null,top:[],share:null};
  const rows=entities.filter(row=>row.cur.uncollected>0).sort((a,b)=>b.cur.uncollected-a.cur.uncollected||a.key.localeCompare(b.key));
  const top=rows.slice(0,3),amount=top.reduce((s,row)=>s+row.cur.uncollected,0);
  return {available:true,total,top,amount,share:total>0?amount/total:null,remainder:total-amount,entityCount:rows.length};
}

export function revenueMatrix(dataset) {
  const rows=revenueEntityRows(dataset).filter(row=>row.hasInvoices).sort((a,b)=>b.cur.uncollected-a.cur.uncollected||b.cur.net-a.cur.net);
  const columns=new Map();
  for(const row of rows)for(const source of row.sources||[]){
    if(!(source.cur.count>0))continue;
    const col=columns.get(source.key)||{key:source.key,label:source.label,net:0};
    col.net+=source.cur.net;columns.set(col.key,col);
  }
  return {rows,columns:[...columns.values()].sort((a,b)=>b.net-a.net||a.key.localeCompare(b.key))};
}
