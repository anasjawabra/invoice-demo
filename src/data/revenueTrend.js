// Display-only alignment: invoice issue months and cash receipt months remain
// separate series. Missing observations are never converted to zero.
export function revenueTrendRows(invoices=[],cash=[],cumulative=false) {
  const issued=new Map(invoices.map(r=>[r.month,r]));
  const received=new Map(cash.map(r=>[r.month,r]));
  const months=[...new Set([...issued.keys(),...received.keys()])].sort();
  const sums={net:0,collected:0,previous:0,actual:0,target:0},missing={};
  return months.map(month=>{
    const a=issued.get(month),b=received.get(month);
    const row={month,net:a?.net??null,collected:a?.collected??null,previous:a?.previous??null,actual:b?.actual??null,target:b?.target??null};
    if(cumulative)for(const key of Object.keys(sums)) {
      if(!Number.isFinite(row[key]))missing[key]=true;else sums[key]+=row[key];
      row[key]=missing[key]?null:sums[key];
    }
    return row;
  });
}

// Rounded ticks shared by both plots; source amounts are never rounded here.
export function revenueTrendScale(values) {
  const highest=Math.max(0,...values.filter(Number.isFinite));
  if(highest===0)return {max:1e6,step:1e6,ticks:[0,1e6]};
  const desired=Math.max(1,highest*1.05)/4;
  const power=10**Math.floor(Math.log10(desired));
  const step=[1,2,2.5,5,10].find(n=>n*power>=desired)*power;
  const count=Math.max(1,Math.ceil(highest/step));
  return {max:count*step,step,ticks:Array.from({length:count+1},(_,i)=>i*step)};
}
