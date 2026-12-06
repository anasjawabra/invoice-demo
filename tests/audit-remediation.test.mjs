import assert from 'node:assert/strict';
import { pageItems } from '../src/components/Pager.jsx';
import { planFactorsFor } from '../src/components/plans/planFactors.js';
import { isIndividualInvoiceRequest, invoiceSearchHref } from '../src/data/invoiceQuestion.js';
import { MAX_EXCLUSION_BYTES, MAX_EXCLUSION_ROWS, EXCLUSION_UPLOAD_GUIDANCE, validateExclusionFile } from '../src/data/exclusionUploadLimits.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`PASS ${name}`); };
test('UI11: pagination offers every small page directly and bounds large ranges', () => {
  assert.deepEqual(pageItems(0, 2), [0, 1]);
  for (const p of [0, 1, 2, 10, 997, 998, 999]) {
    const xs = pageItems(p, 1000); const nums = xs.filter((x) => typeof x === 'number');
    assert(nums.includes(p)); assert(nums.includes(0)); assert(nums.includes(999));
    assert(nums.every((n) => n >= 0 && n < 1000)); assert(xs.length <= 9);
    assert.equal(new Set(nums).size, nums.length);
  }
});
test('UX04: achieved target never gets a target-too-high hypothesis', () => {
  const r = planFactorsFor({ basis: { target: { value: 1e6 }, actualToDate: 1.98e9, plannedToDate: 1e6, flags: { aboveTarget: true } }, inputs: { facts: { net: 1e5 } } });
  assert(!r.hypotheses.some((x) => x.id === 'h_scale' || x.id === 'h_timing'));
  assert.equal(r.mode, 'support');
});
test('UX04: scale hypothesis requires a real billing comparison', () => {
  const basis = { target: { value: 2e6 }, actualToDate: 1e5, plannedToDate: 1e6 };
  assert(!planFactorsFor({ basis }).hypotheses.some((x) => x.id === 'h_scale'));
  assert(!planFactorsFor({ basis, inputs: { facts: { net: 3e6 } } }).hypotheses.some((x) => x.id === 'h_scale'));
  const h = planFactorsFor({ basis, inputs: { facts: { net: 1e6 } } }).hypotheses.find((x) => x.id === 'h_scale');
  assert(h && h.text.en.includes('period to date'));
});
test('UX08: specific invoice questions are distinguished from aggregate reporting in both languages', () => {
  for (const q of ['ما رقم ومبلغ أعلى فاتورة غير مسددة في أمانة منطقة الرياض؟', 'What is the number and amount of the highest unpaid invoice in Riyadh?', 'Show the largest unpaid invoice']) assert(isIndividualInvoiceRequest(q), q);
  for (const q of ['How many unpaid invoices are there?', 'Which entity has the highest number of invoices?', 'Which entity has the highest invoice count?', 'قارن عدد الفواتير بين الأمانات', 'أي أمانة لديها أعلى عدد من الفواتير؟', 'Create this month’s revenue report']) assert(!isIndividualInvoiceRequest(q), q);
});
test('UX08: alternative search keeps the interpreted entity, dates, source and descending unpaid sort', () => {
  const href = invoiceSearchHref({ amanah: 'Riyadh Amanah', source: 'investment', from: '2026-01-01', to: '2026-12-01', muni: 'all' });
  const u = new URL(href, 'http://localhost');
  assert.equal(u.pathname, '/collection'); assert.equal(u.searchParams.get('amanah'), 'Riyadh Amanah');
  assert.equal(u.searchParams.get('src'), 'investment'); assert.equal(u.searchParams.get('sort'), 'uncollected:desc');
  assert.equal(u.searchParams.get('from'), '2026-01-01'); assert.equal(u.searchParams.get('to'), '2026-12-01');
});
test('UI16: guidance reflects the existing row/format limits without inventing a file-byte policy', () => {
  assert.equal(MAX_EXCLUSION_BYTES, null);
  assert.equal(MAX_EXCLUSION_ROWS, 2000);
  assert.equal(validateExclusionFile({ name: 'file.xlsx', size: 15 * 1024 * 1024 + 1 }), null);
  assert.equal(validateExclusionFile({ name: 'file.csv', size: 30 * 1024 * 1024 }), null);
  assert.match(EXCLUSION_UPLOAD_GUIDANCE.en, /2,000 rows/);
  assert.match(EXCLUSION_UPLOAD_GUIDANCE.en, /No separate file-size limit is configured/);
  assert.match(validateExclusionFile({ name: 'file.exe', size: 1 }).en, /xlsx or .csv/);
});
console.log(`${passed} audit remediation regression checks passed.`);
