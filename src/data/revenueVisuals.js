// Display geometry only. Each leaf keeps its source amount; areas share one scale.
export function revenueTreemap(rows, width=100, height=78) {
  if(rows.some(r=>!Number.isFinite(r.amount)||r.amount<0))return [];
  const positive=rows.filter(r=>r.amount>0);
  const split=(items,x,y,w,h)=>{
    if(!items.length)return [];
    if(items.length===1)return [{...items[0],x,y,w,h}];
    const total=items.reduce((s,r)=>s+r.amount,0);
    let at=1,sum=items[0].amount,best=Math.abs(total/2-sum);
    for(let i=1,part=sum;i<items.length-1;i++){
      part+=items[i].amount;
      if(Math.abs(total/2-part)<best){at=i+1;sum=part;best=Math.abs(total/2-part);}
    }
    const fraction=sum/total,a=items.slice(0,at),b=items.slice(at);
    return w>=h?[...split(a,x,y,w*fraction,h),...split(b,x+w*fraction,y,w*(1-fraction),h)]:[...split(a,x,y,w,h*fraction),...split(b,x,y+h*fraction,w,h*(1-fraction))];
  };
  return split(positive,0,0,width,height);
}
