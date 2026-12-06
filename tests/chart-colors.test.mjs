import assert from 'node:assert/strict';
import { CHART_COLORS as C, seriesColor, withChartSemantics } from '../src/utils/chartColors.js';
import { chartRender, drawKit } from '../src/utils/chartKinds.js';
const block=(key,values=[10,5])=>({type:'chart',kind:'hbar',title:'Amounts',labels:['A','B'],dim:{measures:[{key,kind:'amount'}]},series:[{label:'Value',values}]});
for(const key of ['collected','uncollected','overdue','excluded','net','received','rate']) {
 const b=block(key); const before=JSON.stringify(b); const colored=withChartSemantics(b); const expected=C[key] || C.collected;
 assert.equal(seriesColor(colored.series[0]),expected);
 for(const lang of ['en','ar']) for(const kind of ['bar','hbar','line','stacked_col','area','pareto']) {
  const svg=chartRender({...b,kind},{lang}).svg;
  assert.ok(svg.includes(expected),`${key}/${kind}/${lang}`);
  assert.ok(!svg.includes('#194185'),'legacy default blue is removed');
 }
 assert.equal(JSON.stringify(b),before,'colour resolution cannot mutate financial data');
}
const plan=withChartSemantics({...block('amount',[-10,0,5]),id:'plan:deviation',labels:['A','B','C']});
assert.deepEqual(plan.series[0].values,[-10,0,5]);
assert.deepEqual([0,1,2].map(i=>seriesColor(plan.series[0],0,i)),[C.decrease,C.neutral,C.increase]);
const deviation=chartRender(plan,{lang:'en'}).svg;
assert.ok(deviation.includes(C.decrease)&&deviation.includes(C.increase));
assert.ok(deviation.includes('Below plan')&&deviation.includes('Above plan'),'legend explains the two colours');
for(const [kind,role] of Object.entries({actual:'collected',planned:'planned',planned_to_date:'planned',target:'target',forecast:'forecast'})) {
 const s=withChartSemantics({...block('amount'),id:'plan:cumulative',series:[{kind,values:[1,2]}]}).series[0];
 assert.equal(seriesColor(s),C[role]);
}
const generic=withChartSemantics({...block('amount'),series:[{label:'A',values:[1,2]},{label:'B',values:[3,4]}],dim:null});
assert.notEqual(seriesColor(generic.series[0],0),seriesColor(generic.series[1],1),'unknown categories remain distinguishable');
const screen=chartRender(block('collected'),{responsive:true}).svg;
assert.ok(screen.includes('var(--txt,')&&screen.includes('var(--line,'),'screen axes and labels follow theme');
assert.ok(!chartRender(block('collected'),{}).svg.includes('var(--'),'export has standalone literal colours');
const lum=h=>{const a=h.replace('#','').match(/../g).map(x=>{const s=parseInt(x,16)/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4});return a[0]*.2126+a[1]*.7152+a[2]*.0722;};
for(const bg of Object.values(C)) { const fg=drawKit.onColor(bg); const l=[lum(bg),lum(fg==='#fff'?'#FFFFFF':fg)].sort((a,b)=>b-a); assert.ok((l[0]+.05)/(l[1]+.05)>=4.5,`${bg} text contrast`); }
console.log('Semantic chart colours passed: measures, renderers, RTL, deviation, theme, data integrity and label contrast.');
import { applyChartConfig } from '../src/data/chartConfig.js';
import { sankeyAlt } from '../src/data/chartAlts.js';
const share={type:'chart',kind:'stacked_hbar',title:'Share',labels:['Net'],dim:{dimension:'status',measures:[{key:'collected',kind:'amount'},{key:'uncollected',kind:'amount'}],additive:true,whole:{label:'Net',value:100}},series:[{label:'Collected',values:[70]},{label:'Uncollected',values:[30]}]};
const pie=applyChartConfig(share,{kind:'pie'},{lang:'en'}); const pieBlock=pie.block || pie;
assert.deepEqual(pieBlock.series[0].pointRoles,['collected','uncollected']);
const pieSvg=chartRender(pieBlock,{lang:'en'}).svg;
assert.ok(pieSvg.includes(C.collected)&&pieSvg.includes(C.uncollected),'transposed pie retains the role of each part');
const flow=sankeyAlt({gross:120,net:100,exclusions:20,collected:70,outstanding:30,overdueOutstanding:20,notDueOutstanding:10},{lang:'en'});
const flowSvg=chartRender(flow,{lang:'en'}).svg;
assert.ok(flowSvg.includes(C.collected)&&flowSvg.includes(C.uncollected)&&flowSvg.includes(C.overdue),'flow nodes retain their meanings');
console.log('Chart type switches retain semantic colours for financial parts and flow nodes.');
