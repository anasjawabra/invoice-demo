// Offline component/intent checks. These do not open or control a browser and
// do not establish layout, screenshots, Chrome behaviour or customer sign-off.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/context/I18nContext.jsx';
import Pager from '../src/components/Pager.jsx';
import CoreInvoiceTable from '../src/components/invoices/CoreInvoiceTable.jsx';
import InlineAlert from '../src/components/InlineAlert.jsx';
import { interpretInvoiceRequest, INVOICE_LOOKUP_LIMIT } from '../src/data/invoiceQuestion.js';
import { defaultSpec, interpret } from '../src/data/reportIntents.js';
import { EMPTY_SCOPE } from '../src/data/geoScope.js';
import { LANG_KEY } from '../src/data/lang.js';
import { planEntryState, newPlanContent } from '../src/components/plans/planUi.js';
import { furasAvailability, sourceAvailability, SOURCE_MESSAGE } from '../src/data/dataSources.js';
import { investmentContracts } from '../src/api/investmentContractsClient.js';
import { RecordState } from '../src/components/record/RecordPage.jsx';
import { StaticRouter } from 'react-router-dom/server.js';
import { interpretChartRequest } from '../src/data/chartRequests.js';
import { assignChartIds } from '../src/data/chartIds.js';
import { emptyView } from '../src/data/reportView.js';
import { createStore } from '../src/data/reportStore.js';
import { PayStatusChip, OrderStatusChip, EnforcementChips } from '../src/components/revenue/EnforcementUI.jsx';

const TODAY = '2026-12-01';
const results = [];
const test = (name, fn) => { fn(); results.push({ name, result: 'Pass' }); console.log(`PASS ${name}`); };
const render = (lang, element) => {
  globalThis.sessionStorage = { getItem: (key) => key === LANG_KEY ? lang : null, setItem() {} };
  try { return renderToStaticMarkup(<I18nProvider>{element}</I18nProvider>); }
  finally { delete globalThis.sessionStorage; }
};

test('UX08: real Arabic and English interpreter paths give the explicit limitation and Riyadh search', () => {
  for (const q of [
    'ما رقم ومبلغ أعلى فاتورة غير مسددة في أمانة منطقة الرياض؟',
    'What is the number and amount of the highest unpaid invoice in Riyadh?',
    'What is the invoice ID and amount of the largest unpaid invoice in Riyadh Amanah?',
    'Show the largest unpaid invoice',
  ]) {
    const r = interpretInvoiceRequest(q, null, TODAY, {base: defaultSpec(TODAY)});
    assert.equal(r.kind, 'unsupported', q);
    assert.equal(r.question, INVOICE_LOOKUP_LIMIT, q);
    assert.equal(r.invoiceLookup, true, q);
    const u = new URL(r.searchHref, 'http://example.invalid');
    if (q.includes('Riyadh') || q.includes('الرياض')) assert.equal(u.searchParams.get('amanah'), 'Riyadh Amanah');
    assert.equal(u.pathname, '/collection');
    assert.equal(u.searchParams.get('sort'), 'uncollected:desc');
  }
});
test('UX08: a preceding report does not hide a newly named entity or period behind ranking clarification', () => {
  const previous = defaultSpec(TODAY);
  previous.scope = { ...previous.scope, amanah: 'Jeddah Amanah', source: 'investment' };
  const before = JSON.stringify(previous);
  const r = interpretInvoiceRequest('What is the number and amount of the highest unpaid invoice in Riyadh for November 2026?', previous, TODAY, { base: previous });
  assert.equal(r.invoiceLookup, true);
  const params = new URL(r.searchHref, 'http://example.invalid').searchParams;
  assert.equal(params.get('amanah'), 'Riyadh Amanah');
  assert.equal(params.get('from'), '2026-11-01');
  assert.equal(params.get('to'), '2026-11-30');
  assert.equal(params.get('src'), 'investment');
  assert.equal(JSON.stringify(previous), before, 'the saved preceding spec is not mutated');
});
test('UX08: reopening the stored conversation preserves the limitation and scoped search route', () => {
  const memory = new Map();
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k,v) => memory.set(k,v), removeItem: (k) => memory.delete(k) };
  const result = interpretInvoiceRequest('What is the number and amount of the highest unpaid invoice in Riyadh for November 2026?', null, TODAY);
  const message = { id:'answer', role:'assistant', kind:result.kind, question:result.question, searchHref:result.searchHref, status:'done' };
  assert(createStore({storage}).saveConvs('u:audit', [{id:'audit-conversation', messages:[message]}]).ok);
  const reopened = createStore({storage}).listConvs('u:audit')[0].messages[0];
  assert.deepEqual(reopened, message);
  assert.equal(new URL(reopened.searchHref, 'http://example.invalid').searchParams.get('amanah'), 'Riyadh Amanah');
  assert.equal(createStore({storage}).listConvs('u:another-user').length, 0);
});
test('UX08: no-access and unauthorized-entity paths never receive a search shortcut', () => {
  const q = 'ما رقم ومبلغ أعلى فاتورة غير مسددة في أمانة منطقة الرياض؟';
  const denied = interpretInvoiceRequest(q, null, TODAY, { access: EMPTY_SCOPE });
  assert.equal(denied.noAccess, true);
  assert.equal(denied.searchHref, undefined);
  const other = interpretInvoiceRequest(q, null, TODAY, { access: { amanahKeys: ['Jeddah Amanah'] } });
  assert.equal(other.searchHref, undefined);
  assert.notEqual(other.invoiceLookup, true);
  assert(other.noAccess || other.kind === 'clarify');
});
test('UX08: unknown entity, source or qualifier still asks for clarification', () => {
  for (const q of [
    'What is the number and amount of the highest unpaid invoice in Amanah Atlantis?',
    'What is the number and amount of the highest unpaid invoice in Riyadh from source Atlantis?',
    'What is the number and amount of the highest confidential unpaid invoice in Riyadh?',
  ]) {
    const r = interpretInvoiceRequest(q, null, TODAY);
    assert.equal(r.kind, 'clarify', q);
    assert.equal(r.searchHref, undefined, q);
    assert.notEqual(r.invoiceLookup, true, q);
  }
});
test('UX07/08: aggregate reporting keeps normal interpretation and the chosen pre-send scope', () => {
  const base = defaultSpec(TODAY);
  base.scope = { ...base.scope, amanah: 'Housing Sector', source: 'investment' };
  const q = 'Create this month’s revenue report';
  assert.equal(interpretInvoiceRequest(q, null, TODAY, {base}), null);
  const r = interpret(q, null, TODAY, {base});
  assert.equal(r.kind, 'report');
  assert.equal(r.spec.scope.amanah, 'Housing Sector');
  assert.equal(r.spec.scope.source, 'investment');
  assert.equal(r.spec.scope.from, '2026-12-01');
  for (const aggregate of ['How many unpaid invoices are there?', 'Which entity has the highest invoice count?', 'أي أمانة لديها أعلى عدد من الفواتير؟']) {
    assert.equal(interpretInvoiceRequest(aggregate, null, TODAY), null, aggregate);
  }
});
test('UX08: unpaid counts and an existing Top-N chart operation are not intercepted as single-invoice lookup', () => {
  for (const q of ['Which Amanah has the highest number of unpaid invoices?', 'اعرض أعلى 5 أمانات حسب الفواتير غير المحصلة', 'show only the top 5 in the unpaid invoices chart']) {
    assert.equal(interpretInvoiceRequest(q, null, TODAY), null, q);
  }
  const model = assignChartIds({lang:'en',headline:[],sections:[{key:'demo',title:'x',blocks:[{
    type:'chart',kind:'hbar',title:'Unpaid invoices by Amanah',labels:['Riyadh','Jeddah','Makkah','Asir','Taif','Jazan','Tabuk'],
    series:[{label:'Invoices',values:[90,70,60,40,30,20,10]}],
    dim:{dimension:'amanah',ordered:false,measures:[{key:'count',kind:'count'}],additive:false}
  }]}]});
  const result = interpretChartRequest('show only the top 5 in the unpaid invoices chart', {model,base:model,view:emptyView(),lang:'en'});
  assert.equal(result.type, 'apply'); assert.equal(result.patch.topN, 5);
});
test('UX02: direct/refreshed new-plan preview cannot show analysis without valid inputs', () => {
  const empty = newPlanContent({year:2026});
  for (const content of [empty, {...empty,name:'Demo'}, {...empty,name:'Demo',target:{amount:0}}, {...empty,name:'Demo',target:{amount:Infinity}}]) {
    const state = planEntryState({isNew:true,content,previewRequested:true});
    assert.equal(state.showAnalysis, false); assert.equal(state.editing, true); assert.equal(state.resetPreview, true);
  }
  const valid = {...empty,name:'Demo',target:{amount:1e6}};
  assert.equal(planEntryState({isNew:true,content:valid}).showAnalysis, false, 'entering valid inputs does not itself request a preview');
  assert.equal(planEntryState({isNew:true,content:valid,previewRequested:true}).showAnalysis, true);
  assert.equal(planEntryState({isNew:false,content:empty}).showAnalysis, true, 'saved-plan viewing is unchanged');
});
test('UX03: source availability distinguishes actual demo, local, service, unavailable, denied and error states in both languages', () => {
  for (const [input, expected] of [
    [{loading:true},'checking'], [{dataset:{mode:'demo'}},'demo'], [{dataset:{mode:'local'}},'local'],
    [{dataset:{mode:'api'},connected:true},'service'], [{},'unavailable'],
    [{error:{status:404,body:{error:'furas_unavailable'}}},'unavailable'], [{error:{status:403}},'denied'], [{error:new Error('failed')},'error']
  ]) {
    const state = furasAvailability(input); assert.equal(state.state, expected);
    for (const lang of ['ar','en']) assert(state.message[lang]?.trim());
    assert.deepEqual(sourceAvailability('furas', input), state.message);
  }
  assert.equal(sourceAvailability('tahseel'), SOURCE_MESSAGE);
  assert.match(furasAvailability({dataset:{mode:'demo'}}).message.en, /Local demo/);
  assert(!furasAvailability({error:new Error('failed')}).message.en.includes('is available'));
});
const actualContracts = await investmentContracts.filters();
test('UX03: the active contract client is labelled using its actual bundled dataset mode', () => {
  const state = furasAvailability({dataset:actualContracts.dataset,connected:investmentContracts.connected});
  assert.equal(actualContracts.dataset.mode, 'demo'); assert.equal(state.state, 'demo');
  assert.match(state.message.en, /live integration is not enabled/);
});
test('UX09: the existing error surface exposes Retry and the contextual return link when supplied', () => {
  globalThis.sessionStorage = {getItem:()=> 'en',setItem(){}};
  try {
    const markup = renderToStaticMarkup(<I18nProvider><StaticRouter location="/contracts/DEMO-CT-2026-003"><RecordState loading={false} error={new Error('Temporary failure')} onRetry={()=>{}} backTo={{path:'/contracts?q=DEMO-CT-2026-003',label:'Contracts'}} kind="Contract" /></StaticRouter></I18nProvider>);
    assert.match(markup, /role="alert"/); assert.match(markup, />Retry<\/button>/);
    assert.match(markup, /href="\/contracts\?q=DEMO-CT-2026-003"/);
  } finally { delete globalThis.sessionStorage; }
});
test('UI11: numbered pagination exposes one current page and correct boundary availability in AR and EN markup', () => {
  for (const lang of ['ar', 'en']) for (const page of [0, 1, 49, 98, 99]) {
    const markup = render(lang, <Pager page={page} size={25} total={2500} onPage={() => {}} />);
    assert.equal((markup.match(/aria-current="page"/g) || []).length, 1);
    assert.match(markup, new RegExp(`aria-current="page">${page + 1}</button>`));
    const buttons = [...markup.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
    assert.equal(/\bdisabled=""/.test(buttons[0][1]), page === 0);
    assert.equal(/\bdisabled=""/.test(buttons.at(-1)[1]), page === 99);
    assert(markup.includes(lang === 'ar' ? 'الصفحة التالية' : 'Next page'));
    assert.match(markup, /<bdi dir="ltr">/);
  }
  assert.equal(render('en', <Pager page={0} size={25} total={8} onPage={() => {}} />), '');
});
test('UI09: info alert has readable content, optional heading and a note role without a dismiss action', () => {
  const markup = renderToStaticMarkup(<InlineAlert title="Payment explanation">Read the payment breakdown.</InlineAlert>);
  assert.match(markup, /role="note"/);
  assert.match(markup, /<strong>Payment explanation<\/strong>/);
  assert.match(markup, /Read the payment breakdown/);
  assert.match(markup, /aria-hidden="true"/);
  assert(!markup.includes('<button'));
  assert(!renderToStaticMarkup(<InlineAlert>Information only.</InlineAlert>).includes('<strong'));
});
test('UI08: neutral payment, order and referral states use the status variant and retain their labels', () => {
  for (const lang of ['ar','en']) {
    const markup = render(lang, <><PayStatusChip status="cancelled" /><OrderStatusChip status="closed" /><EnforcementChips enf={{current:'none',referredEver:false,proposed:[]}} /></>);
    assert.equal((markup.match(/\brv-status\b/g) || []).length, 4);
    for (const text of lang === 'en' ? ['Cancelled','Closed','No open order','Never referred'] : ['ملغاة','مغلق','لا أمر مفتوح','لم تحل إلى التنفيذ']) assert(markup.includes(text));
    assert(!markup.includes('rv-tag-category'));
  }
});
test('UX05: core invoice rows separate status values, the details dialog and the summary toggle', () => {
  const rows = ['A-1', 'A-2'].map((id) => ({ id, billerId: '177', billerEn: 'Demo', billerAr: 'تجريبي',
    amanahEn: 'Riyadh Amanah', amanahAr: 'أمانة الرياض', productEn: 'Test product', productAr: 'منتج تجريبي',
    payerEn: 'Test party', payerAr: 'جهة تجريبية', outstanding: 600, collected: 400, gross: 1000,
    exclusionAmount: 0, payStatus: 'partial', dueStatus: 'overdue', age: 24 }));
  for (const lang of ['ar', 'en']) for (const mode of ['collected', 'uncollected']) {
    const markup = render(lang, <CoreInvoiceTable mode={mode} rows={rows} loading={false} sort={{key:'id',dir:'asc'}} sortable={{id:'id'}} onSort={() => {}} onOpen={() => {}} />);
    const cells = [...markup.matchAll(/<td class="il-c-stat"[^>]*>([\s\S]*?)<\/td>/g)];
    assert.equal(cells.length, rows.length);
    assert(cells.every((cell) => cell[1].startsWith('<div class="il-status-values">')));
    const actions = [...markup.matchAll(/<td class="row-view il-c-act" data-no-label="true">([\s\S]*?)<\/td>/g)];
    assert.equal(actions.length, rows.length);
    const details = lang === 'en' ? 'View details' : 'عرض التفاصيل';
    const summary = lang === 'en' ? 'Show summary' : 'عرض الملخص';
    for (const [index, cell] of actions.entries()) {
      const buttons = cell[1].match(/<button\b[^>]*>[\s\S]*?<\/button>/g) || [];
      assert.equal(buttons.length, 2);
      const dialog = buttons.filter(button => button.includes('aria-haspopup="dialog"'));
      const toggle = buttons.filter(button => button.includes('aria-expanded="false"'));
      assert.equal(dialog.length, 1);
      assert.equal(toggle.length, 1);
      assert.notEqual(dialog[0], toggle[0]);
      assert(dialog[0].includes(details));
      assert(toggle[0].includes('aria-label="' + summary + ': ' + rows[index].id + '"'));
    }
    assert(actions.every((cell) => !cell[1].includes('row-view__link')));
  }
});

const evidence = { scope: 'Offline React markup and real intent-parser checks; no browser or screenshot verification',
  date: TODAY, passed: results.length, results };
fs.writeFileSync('.test-build/offline-acceptance.json', JSON.stringify(evidence, null, 2));
console.log(`${results.length} offline acceptance groups passed.`);
