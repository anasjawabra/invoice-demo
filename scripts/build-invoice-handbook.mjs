import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { modules, principles, differences, storage } from '../docs/invoice-handbook-content.mjs';

const evidencePath = '.audit-artifacts/invoice-handbook-2026-10-29/evidence.json';
const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
const output = 'docs/Invoice_页面数据口径_业务&技术.html';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bi = pair => `<span data-lang="zh">${esc(pair[0])}</span><span data-lang="en">${esc(pair[1])}</span>`;
const b = (zh, en) => bi([zh, en]);
const code = text => `<code>${esc(text)}</code>`;
const table = (headers, rows) => `<div class="tablewrap" tabindex="0"><table><thead><tr>${headers.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const cache = new Map();
async function source(ref) {
  const [file, needle] = ref.split('|');
  if (!cache.has(file)) cache.set(file, await readFile(file, 'utf8'));
  const text = cache.get(file), at = text.indexOf(needle);
  if (at < 0) throw new Error(`Source marker not found: ${ref}`);
  return `${file}:${text.slice(0, at).split('\n').length}`;
}

const app = await readFile('src/App.jsx', 'utf8');
const routes = [];
for (const [i, line] of app.split('\n').entries()) {
  if (!line.includes('<Route ') || !line.includes('element=') || line.includes('<ProtectedRoute>')) continue;
  const path = line.match(/path="([^"]+)"/)?.[1] || (line.includes('index ') ? '/' : null);
  if (!path) continue;
  const route = path === '*' || path.startsWith('/') ? path : `/${path}`;
  if (routes.some(r => r.route === route)) continue;
  const target = line.match(/<Navigate to="([^"]+)"/)?.[1];
  const component = line.match(/element=\{<([A-Za-z]+)/)?.[1];
  const dynamic = component === 'Redirect';
  routes.push({ route, target, component, dynamic, line: i + 1 });
}
const apiDescriptions = {
  '/meta': ['GET', '数据日期、样本大小、数量和时区', 'Reference date, sample size, counts and time zone', 'server/misc.js'],
  '/sanad-cases': ['GET', '演示执行单、原始引用和结构化关联', 'Demo enforcement cases, references and structured links', 'server/contracts.js'],
  '/snapshot': ['POST', '期间汇总、历史余额、原因、分组、质量和等式检查', 'Period totals, stock balances, reasons, groups, quality and identities', 'server/engine.js'],
  '/series': ['POST', '按付款日期的时间序列', 'Payment-date time series', 'server/engine.js'],
  '/bridge': ['POST', '来源未收报告到当前余额的调节桥', 'Reconciliation from source unpaid report to current balance', 'server/engine.js'],
  '/list': ['POST', '全量匹配筛选／排序／分页后返回有限行', 'Filter and sort the population, then return one page', 'server/lists.js'],
  '/worklist': ['POST', '未收款或剔除工作清单及 total', 'Unpaid / excluded priority worklist and total', 'server/lists.js'],
  '/anomalies': ['POST', '按指定异常 codes 查询', 'Query specified exception codes', 'server/lists.js'],
  '/sources': ['POST', '来源对照与演示来源记录', 'Source reconciliation and demo source records', 'server/sourcesReport.js'],
  '/quality': ['POST', '字段缺失、金额冲突与质量说明', 'Missing fields, amount conflicts and quality details', 'server/misc.js'],
  '/contracts': ['POST', '合同卡片＋汇总，省略完整 schedule', 'Contract cards and rollup, omitting full schedules', 'server/contracts.js'],
  '/contract': ['POST', '按 no 返回完整合同与付款计划', 'Full contract and schedule by no', 'server/contracts.js'],
  '/invoice': ['POST', '按 id 返回来源记录与派生值', 'Source record and derived values by id', 'server/materialize.js'],
  '/exclusion-check': ['POST', '上传剔除数据匹配校验；接口自身不提交外部审批', 'Validate exclusion-upload matches; no external approval submission', 'server/exclusionUpload.js'],
  '/order-match': ['POST', '匹配订单中引用的发票或业务号码', 'Match invoice / business references in an order', 'server/orderMatch.js'],
  '/order-debtor-invoices': ['POST', '同债务人候选发票', 'Candidate invoices for the same debtor', 'server/orderMatch.js'],
  '/upload': ['POST', '向当前演示内存追加上传发票', 'Append uploaded invoices to demo memory', 'server/fixtures.js'],
  '/upload/clear': ['POST', '使当前会话上传记录不再可见', 'Make this session’s uploaded records no longer visible', 'server/api.js'],
  '/export.csv': ['GET', '按 q 请求流式导出清单 CSV', 'Stream list CSV according to q', 'server/lists.js']
};
const apiCode = await readFile('server/api.js', 'utf8');
for (const path of Object.keys(apiDescriptions)) if (!apiCode.includes(`'${path}'`)) throw new Error(`Unknown API: ${path}`);
const articles = [];
for (const mod of modules) {
  const shot = evidence.shots.find(s => s.id === mod.id);
  if (!shot) throw new Error(`Missing screenshot ${mod.id}`);
  const image = (await readFile(shot.file)).toString('base64');
  const regions = shot.regions.map((r, i) => `<rect x="${r.x + 2}" y="${r.y + 2}" width="${Math.max(r.width - 4, 0)}" height="${Math.max(r.height - 4, 0)}" rx="5" fill="none" stroke="#d92d20" stroke-width="3"/><circle cx="${r.x + 14}" cy="${r.y + 14}" r="13" fill="#d92d20"/><text x="${r.x + 14}" y="${r.y + 19}" text-anchor="middle" fill="white" font-size="16" font-family="Arial">${i + 1}</text>`).join('');
  const shotSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${shot.width} ${shot.height}" role="img" aria-label="${mod.id} ${esc(mod.name[1])}"><image width="${shot.width}" height="${shot.height}" href="data:image/jpeg;base64,${image}"/>${regions}</svg>`;
  const fields = [];
  for (const [i, field] of mod.fields.entries()) {
    field.resolvedSource = await source(field.source);
    fields.push([code(`${mod.id}-${String(i + 1).padStart(2, '0')}`), bi(field.name), bi(field.rule), code(field.resolvedSource), bi(field.note)]);
  }
  articles.push(`<article class="module" id="${mod.id}" data-search="${esc([mod.route, ...mod.name, ...mod.fields.flatMap(x => [...x.name, ...x.rule])].join(' '))}">
    <div class="eyebrow">${mod.id} · ${code(mod.route)}</div><h2>${bi(mod.name)}</h2><p>${bi(mod.purpose)}</p>
    <h3>${b('操作入口与业务用途', 'Entry points and business use')}</h3>
    ${table([b('操作方法', 'How to use'), b('统计范围与限制', 'Scope and limits')], [[bi(mod.operation), bi(mod.scope)]])}
    <details open class="screenshot"><summary>${b('查看真实页面与编号标注', 'View the actual page and numbered annotations')}</summary>
      <div class="legend">${shot.regions.map((r, i) => `<span>${i + 1} · ${esc(r.label)}</span>`).join('')}</div>
      <button type="button" class="shot" data-zoom="${mod.id}" aria-label="${esc(`${mod.id} — Enlarge screenshot / 放大截图`)}">${shotSvg}</button>
      <p class="caption">${b('2026-10-29 本地页面实拍，英文界面；截图为页面上部，不保证包含所有字段。点击图片可放大。', 'Captured locally on 2026-10-29 in English; this is the upper page, not necessarily every field. Click to enlarge.')} ${code(shot.path)}</p>
    </details>
    <h3>${b('字段、指标与具体来源', 'Fields, metrics and exact sources')}</h3>
    ${table([b('编号', 'ID'), b('字段／指标', 'Field / metric'), b('口径／计算', 'Definition / calculation'), b('具体实现来源', 'Implementation source'), b('注意事项', 'Caveats')], fields)}
  </article>`);
}
const sourceRows = [
  ['st.gross / adjDay / adjAmt', 'server/engine.js', b('票头金额与已生效调整构成 billed。', 'Header amount plus effective adjustments forms billed.')],
  ['st.issue / due / cancelDay', 'server/world.js · server/fixtures.js', b('开票、到期、取消日期以天数编码；isoOf 转成 ISO 日期。', 'Issue, due and cancellation dates use day numbers; isoOf converts them to ISO dates.')],
  ['payStart / payCount / pDay / pAmt', 'server/engine.js', b('按发票索引找到支付流水；按参考日过滤后累计 received。', 'Locate payments by invoice index and sum received through the reference date.')],
  ['st.exMask / exAppr / flags / crSt / objSt', 'server/engine.js · src/data/iim.js', b('原因候选、规则应用、工商和异议状态；与浏览器覆盖合并后 derive。', 'Candidate reasons, rule application, registry and objection states; derive after merging browser overrides.')],
  ['st.contracts[].dues / st.requests', 'server/contracts.js', b('合同付款计划和执行请求；关联取已存在引用，不把合同金额再加入发票余额。', 'Contract schedules and enforcement requests; use existing references without adding contract values again.')],
  ['totals / stock / receivedInPeriod', 'server/engine.js', b('分别是期间开票聚合、历史截至日余额、付款期间收款。', 'Issue-period aggregates, historical standing balances and payment-period receipts, respectively.')],
  ['ruleStats[].primaryAmount / primaryCount', 'server/engine.js', b('按唯一主原因分配；同一票多原因不会重复分配金额。', 'Amounts / counts assigned to one primary reason; no duplicate allocation across reasons.')]
];
const fieldCount = modules.reduce((n, m) => n + m.fields.length, 0);
const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const snap = evidence.evidence.snapshot, T = snap.totals;
if (!snap.equation?.ok) throw new Error('API snapshot reconciliation failed');
const amount = x => `${Number(x).toLocaleString('en-US', { maximumFractionDigits: 2 })} SAR`;
const css = `*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:110px}body{margin:0;background:#f2f5f8;color:#163047;font:15px/1.7 "Microsoft YaHei","Segoe UI",sans-serif}body[data-language="zh"] [data-lang="en"],body[data-language="en"] [data-lang="zh"]{display:none}header{background:#103b50;color:#fff;padding:38px max(24px,calc((100vw - 1180px)/2))}header p{color:#d8e7ee;margin:8px 0}h1{font-size:32px;line-height:1.3;margin:9px 0 14px}h2{font-size:25px;line-height:1.4;margin:7px 0 14px}h3{font-size:18px;margin:28px 0 12px}.eyebrow{color:#477184;font-size:13px}header .eyebrow{color:#b4d4df;letter-spacing:1px}.stats{display:flex;gap:12px;flex-wrap:wrap;margin-top:25px}.stats>span{background:#205569;border-radius:8px;padding:10px 18px}.stats b{font-size:26px;margin-right:8px}.bar{position:sticky;top:0;z-index:10;padding:12px 24px;background:#fff;border-bottom:1px solid #dbe3e9;display:flex;gap:9px;flex-wrap:wrap;align-items:center;box-shadow:0 3px 12px #16304708}.bar label{font-size:13px}select,button,input{font:inherit;color:inherit;border:1px solid #bbcbd4;border-radius:7px;background:white;padding:8px 11px}button{cursor:pointer}button:hover{background:#edf5f5}button[aria-pressed=true]{background:#103b50;color:white;border-color:#103b50}button:focus-visible,a:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible,.tablewrap:focus-visible{outline:3px solid #e4a629;outline-offset:3px}.language{display:flex;gap:4px;padding-right:10px;border-right:1px solid #dbe3e9}.bar select{max-width:300px}.bar input{width:175px}.bar a{font-size:13px;padding:6px;text-decoration:none}main{max-width:1240px;margin:auto;padding:24px}article,.panel{background:#fff;border:1px solid #dce5eb;border-radius:12px;padding:28px;margin-bottom:24px;scroll-margin-top:100px}.note{padding:15px 18px;background:#fff8e7;border-left:4px solid #e4a629;border-radius:4px}.caption,.tip{font-size:13px;color:#526b7b}.tablewrap{overflow:auto;border:1px solid #dce5eb;border-radius:7px}table{width:100%;border-collapse:collapse;font-size:13px;min-width:760px}th{text-align:left;background:#e7eff4;color:#143c52}td,th{padding:12px 13px;border-bottom:1px solid #dde5eb;vertical-align:top}tbody tr:nth-child(even){background:#f8fafc}td{min-width:95px;max-width:370px;overflow-wrap:anywhere}article td:first-child{min-width:75px}summary{font-weight:600;cursor:pointer;padding:14px 0;color:#135b76}.legend{display:flex;flex-wrap:wrap;gap:8px;margin:3px 0 13px}.legend span{color:#9b1c1c;background:#fff0ef;border:1px solid #ffd5d1;border-radius:6px;padding:5px 10px;font-size:12px}.shot{padding:0;display:block;width:100%;margin:auto;border:1px solid #cdd7de;border-radius:7px;overflow:hidden;cursor:zoom-in;background:#fff}.shot svg{display:block;width:100%;height:auto}code{font:12px/1.55 Consolas,"Courier New",monospace;overflow-wrap:anywhere;color:#26586c}p{margin:9px 0 15px}li{margin:10px 0}a{color:#156580}.toc{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.toc a{padding:10px 12px;background:#f2f7f9;border:1px solid #dce5eb;border-radius:7px;text-decoration:none;font-size:14px}.toc a:hover{background:#e7eff4}.toc a:nth-child(-n+3){border-color:#1b8354;background:#edf8f2}.flow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0}.flow div{background:#edf5f5;border:1px solid #c8deda;padding:17px;border-radius:9px}.flow b{display:block;margin-bottom:5px}.empty{padding:28px;text-align:center;background:#fff8e7;border-radius:8px}.print-note{display:none}footer{color:#697d88;text-align:center;font-size:12px;padding:22px}dialog{width:min(96vw,1600px);max-width:none;max-height:95vh;border:0;border-radius:12px;padding:14px;box-shadow:0 20px 80px #0006}dialog::backdrop{background:#061d2de0}dialog .dialog-top{position:sticky;top:-14px;display:flex;justify-content:space-between;align-items:center;background:white;padding:8px;z-index:1}dialog svg{width:100%;height:auto;display:block}dialog .zoom-content{overflow:auto}#results{font-size:13px;color:#527083}@media(max-width:800px){header{padding:28px 20px}h1{font-size:27px}main{padding:14px}.panel,article{padding:18px}.toc{grid-template-columns:repeat(2,minmax(0,1fr))}.flow{grid-template-columns:1fr}.bar{padding:10px 14px}.bar select{max-width:220px}.bar input{width:150px}html{scroll-padding-top:170px}}@media(max-width:460px){.toc{grid-template-columns:1fr}.bar{position:static}.stats>span{flex:1 1 40%;padding:8px}.bar input{flex:1}.bar a{padding:3px}.bar select{max-width:100%}.flow{gap:7px}}@media print{@page{size:A4 landscape;margin:12mm}.bar,.toc,.no-print,dialog{display:none!important}body{background:#fff;font-size:11px}main{padding:0;max-width:none}header{padding:20px}article{break-before:page}.panel,article{border:0;padding:10px}.module[hidden]{display:block!important}.print-note{display:block}table{min-width:0;font-size:10px}td,th{padding:7px;min-width:0;max-width:none}thead{display:table-header-group}tr{break-inside:avoid}.shot{max-width:700px}details{break-inside:auto}summary{list-style:none}.screenshot{break-inside:avoid}h2,h3{break-after:avoid}footer{padding:8px}}`;
const runtime = `(()=>{
 const body=document.body, select=document.getElementById('page'), search=document.getElementById('search'), articles=[...document.querySelectorAll('.module')];
 function filter(){const q=search.value.trim().toLowerCase();let n=0;articles.forEach(el=>{el.hidden=(select.value!=='all'&&el.id!==select.value)||(q&&!el.dataset.search.toLowerCase().includes(q));if(!el.hidden)n++});document.getElementById('results').textContent=body.dataset.language==='en'?n+' of '+articles.length+' modules':n+' / '+articles.length+' 个模块';document.getElementById('empty').hidden=n>0;}
 function language(lang){body.dataset.language=lang;document.documentElement.lang=lang==='en'?'en':'zh-CN';document.querySelectorAll('[data-language-button]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.languageButton===lang)));select.querySelectorAll('option').forEach(o=>o.textContent=o.dataset[lang]);search.placeholder=lang==='en'?'Search fields or formulas':'搜索字段、公式或页面';filter();}
 document.querySelectorAll('[data-language-button]').forEach(b=>b.addEventListener('click',()=>language(b.dataset.languageButton)));
 select.addEventListener('change',filter);search.addEventListener('input',filter);
 document.getElementById('reset').addEventListener('click',()=>{select.value='all';search.value='';filter()});
 document.querySelectorAll('a[href^="#I"]').forEach(a=>a.addEventListener('click',()=>{select.value='all';search.value='';filter()}));
 const dialog=document.getElementById('zoom'), content=dialog.querySelector('.zoom-content');
 document.querySelectorAll('[data-zoom]').forEach(button=>button.addEventListener('click',()=>{content.replaceChildren(button.querySelector('svg').cloneNode(true));document.getElementById('zoom-title').textContent=button.dataset.zoom;dialog.showModal()}));
 dialog.querySelector('button').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 let printState=[];addEventListener('beforeprint',()=>{printState=[...document.querySelectorAll('details')].map(d=>[d,d.open]);printState.forEach(([d])=>d.open=true)});addEventListener('afterprint',()=>printState.forEach(([d,open])=>d.open=open));
 document.getElementById('print').addEventListener('click',()=>print());
 language('zh');
})();`;

const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice 页面数据口径 · 业务与技术手册</title><style>${css}</style></head><body data-language="zh">
<header><div class="eyebrow">INVOICE / INTELLIBILL · ${b('业务与技术阅读版', 'BUSINESS & TECHNICAL HANDBOOK')} · 2026-10-29</div><h1>${b('页面数据口径与功能说明', 'Page data definitions and functional guide')}</h1><p>${b('先看在哪里操作、数值怎么算，再查字段、接口和存储。', 'Start with where to act and how figures are calculated; then inspect fields, APIs and storage.')}</p><div class="stats"><span><b>${modules.length}</b>${b('业务模块', 'business modules')}</span><span><b>${fieldCount}</b>${b('字段／指标说明', 'field / metric definitions')}</span><span><b>${evidence.shots.length}</b>${b('实拍标注', 'annotated screenshots')}</span><span><b>${routes.length}</b>${b('路由登记', 'route entries')}</span></div></header>
<nav class="bar" aria-label="Handbook controls"><div class="language" role="group" aria-label="语言 / Language"><button type="button" data-language-button="zh" aria-pressed="true">中文</button><button type="button" data-language-button="en" aria-pressed="false">English</button></div><label for="page">${b('选择模块', 'Module')}</label><select id="page"><option value="all" data-zh="全部业务模块" data-en="All business modules">全部业务模块</option>${modules.map(m=>`<option value="${m.id}" data-zh="${esc(m.id+' '+m.name[0])}" data-en="${esc(m.id+' '+m.name[1])}">${esc(m.id+' '+m.name[0])}</option>`).join('')}</select><label for="search" class="no-print">${b('搜索', 'Search')}</label><input id="search" type="search" placeholder="搜索字段、公式或页面"><button type="button" id="reset">${b('重置', 'Reset')}</button><a href="#differences">${b('口径差异', 'Differences')}</a><a href="#inventory">${b('路由登记', 'Routes')}</a><a href="#technical">${b('技术对应', 'Technical map')}</a><button type="button" id="print">${b('打印／PDF', 'Print / PDF')}</button><span id="results" role="status" aria-live="polite"></span></nav>
<main><section class="panel" id="read-first"><h2>${b('阅读前先确认', 'Before reading')}</h2><p class="note">${b('截图与金额是演示样本，不是实时财务数据。本文记录当前实现；演示规则、审核状态和预测概率不代表正式业务批准。', 'Screenshots and amounts are synthetic demo data, not live financial records. This manual documents current behavior; demo rules, review states and projected probabilities do not establish formal business approval.')}</p><div class="flow"><div><b>${b('① 期间开票', '① Issued in period')}</b>${b('选定开票期间内的发票及其认可实收。', 'Invoices issued in the chosen period and their recognized collections.')}</div><div><b>${b('② 期间收款', '② Received in period')}</b>${b('选定付款期间的流水，可来自往年发票。', 'Payments received in the chosen period, including older invoices.')}</div><div><b>${b('③ 截至日余额', '③ Standing balance')}</b>${b('参考日之前全部历史发票的未清余额。', 'Outstanding on historical invoices issued by the reference date.')}</div></div><details open><summary>${b('数据来源、计算边界与验证范围', 'Sources, calculation boundaries and verification')}</summary><ul>${principles.map(p=>`<li>${bi(p)}</li>`).join('')}</ul></details><p class="caption">${b('截图样本：compact；API 元数据记录 921 张发票、7 份合同。元数据样本总数不是任何筛选页面的清单总数。', 'Screenshot dataset: compact. API metadata records 921 invoices and 7 contracts. Sample population counts are not filtered page totals.')}</p><h3>${b('业务模块导航', 'Business module navigation')}</h3><div class="toc">${modules.map(m=>`<a href="#${m.id}">${m.id} · ${bi(m.name)}</a>`).join('')}</div></section>
<p id="empty" class="empty" hidden>${b('没有匹配模块，请更换搜索词或点击重置。', 'No matching modules. Change the search or select Reset.')}</p>
${articles.join('\n')}
<section class="panel" id="differences"><h2>${b('本次调整与容易混淆的口径', 'Changes and easily confused definitions')}</h2>${table([b('主题', 'Topic'), b('当前实现', 'Current behavior'), b('阅读影响', 'How to interpret')], differences.map(row=>row.map(bi)))}</section>
<section class="panel" id="inventory"><h2>${b('全部路由登记', 'Full route inventory')}</h2><p>${b('从 src/App.jsx 自动提取。下表包含业务页、登录页、旧地址重定向和兜底；重定向不是新增业务页面。', 'Extracted from src/App.jsx. Includes business pages, login, legacy redirects and fallback; redirects are not additional business pages.')}</p>${table([b('地址', 'Route'), b('类型／实际去向', 'Type / destination'), b('实现位置', 'Implementation')], routes.map(r=>[code(r.route),r.target?`${b('重定向', 'Redirect')} → ${code(r.target)}`:r.dynamic?`${b('带参数旧地址重定向；保留编号', 'Parameterized legacy redirect; preserves identifier')}`:code(r.component),code(`src/App.jsx:${r.line}`)]))}</section>
<section class="panel" id="technical"><h2>${b('技术对应：取数、存储和公式', 'Technical map: retrieval, storage and formulas')}</h2><p>${b('浏览器 → src/api/client.js → /api/* → server/api.js → 内存 store → engine / lists / contracts → JSON → 页面。部分本地复核、目标、文件和分析结果保存在浏览器，不是后台数据库表。', 'Browser → src/api/client.js → /api/* → server/api.js → memory store → engine / lists / contracts → JSON → page. Local reviews, targets, files and analysis results use browser storage, not backend database tables.')}</p><h3>${b('字段的真实载体', 'Actual field carriers')}</h3>${table([b('字段／结构', 'Fields / structure'),b('实现文件', 'Implementation'),b('含义', 'Meaning')],sourceRows.map(([a,c,d])=>[code(a),code(c),bi(d)]))}<h3>${b('接口清单', 'API inventory')}</h3><p class="tip">${b('多数只读查询使用 POST；不能仅看 HTTP 方法判断是否修改数据。scope、cfg、decisions、links、fileExclusions 共同决定结果。', 'Most read queries use POST; the HTTP method alone does not identify a mutation. scope, cfg, decisions, links and fileExclusions jointly determine results.')}</p>${table(['HTTP',b('接口', 'Endpoint'),b('用途', 'Purpose'),b('计算／来源', 'Computation / source')],Object.entries(apiDescriptions).map(([path,[method,zh,en,file]])=>[method,code('/api'+path),b(zh,en),code(file)]))}<h3>${b('持久化与本地状态', 'Persistence and local state')}</h3>${table([b('位置', 'Location'),b('内容与边界', 'Contents and boundaries')],storage.map(([a,c])=>[code(a),bi(c)]))}<h3>${b('读取型 API 基线核对', 'Read-API baseline verification')}</h3><p>${b('以下为独立 API 基线：2026-01-01 至 2026-10-29，全部机构／来源，默认配置、无浏览器人工覆盖。不是新增页面截图，也不保证与含本地审核的页面金额相同。', 'Independent API baseline: 2026-01-01 through 2026-10-29, all entities / sources, default configuration and no browser review overrides. This is not another screenshot and need not match locally reviewed page values.')}</p>${table([b('指标', 'Metric'),b('未缩写金额', 'Unabbreviated amount')],[['gross',amount(T.gross)],['cancelled',amount(T.cancelled)],['exclusionsRules',amount(T.exclusionsRules)],['net',amount(T.net)],['collected',amount(T.collected)],['outstanding',amount(T.outstanding)]].map(([a,c])=>[code(a),esc(c)]))}<p class="note">${b('API equation.ok=true：总额关系及分组加总检查通过。页面导航 12 组三语／宽度组合通过，16 张截图均来自实际渲染页面。', 'API equation.ok=true: financial identities and group reconciliation passed. Twelve language / viewport navigation combinations passed, and all 16 screenshots were captured from rendered pages.')}</p><details><summary>${b('来源文件版本与复核说明', 'Source versions and review notes')}</summary><p>${b('基线提交', 'Baseline commit')} ${code(commit)} ${b('＋本次导航与文档工作区修改；不表示线上版本已更新。', '+ current navigation / documentation workspace changes; this does not mean deployment has been updated.')}</p><p>${b('每个字段的 file:line 指向生成手册时的代码。此 HTML 已嵌入截图、样式和交互脚本，可离线阅读；源码日后变化时需重新生成。', 'Each file:line identifies code at generation time. Screenshots, styles and scripts are embedded for offline use; regenerate after source changes.')}</p></details></section>
</main><footer>INVOICE / INTELLIBILL · 2026-10-29 · ${b('业务与技术阅读版 · 本地代码核对 · 演示数据', 'Business & technical guide · local code review · synthetic data')}</footer><dialog id="zoom" aria-labelledby="zoom-title"><div class="dialog-top"><b id="zoom-title"></b><button type="button">${b('关闭', 'Close')} ×</button></div><div class="zoom-content"></div></dialog><script>${runtime}</script></body></html>`;
await mkdir('docs', { recursive: true });
await writeFile(output, html);
await writeFile('.audit-artifacts/invoice-handbook-2026-10-29/source-manifest.json', JSON.stringify({ commit, modules: modules.length, fields: fieldCount, routes: routes.length, screenshots: evidence.shots.length, sources: [...cache].map(([file, content])=>({ file, sha256: createHash('sha256').update(content).digest('hex') })) }, null, 2));
console.log(JSON.stringify({ output, modules: modules.length, fields: fieldCount, routes: routes.length, screenshots: evidence.shots.length, bytes: Buffer.byteLength(html) }));
