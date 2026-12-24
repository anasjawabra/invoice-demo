import Select from '../components/ui/Select';
import GlyphIcon from '../components/GlyphIcon';
import React, { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAsync } from '../utils/useAsync';
import { useRevenue } from '../context/RevenueContext';
import { useL } from '../utils/bi';
import { shownActor } from '../utils/actor';
import { fmtRiyadh } from '../data/clock';
import { RecordHeader, StatusGroup, Figures, Facts, Section, RecordState } from '../components/record/RecordPage';
import OrderDocuments, { METHOD_NOTE } from '../components/revenue/OrderDocuments';
import OrderJourney, { LinkEvidence } from '../components/revenue/OrderJourney';
import SanadDocumentPanel from '../components/revenue/SanadDocumentPanel';
import { METHODS } from '../data/ingestion/reports';
import { SIM_LABEL } from '../data/ocrSimulation';
import { locLabel } from '../data/docxText';
import { analyzeNotation, SOURCE_FIELDS } from '../data/sanadSource';
import { ORIGIN_AR, ORIGIN_EN } from '../data/iim';
const INVOICE_KIND_AR = { occupancy: 'إشغالات (إفصاح من المكلف)', differences: 'فروقات (ناتجة عن التدقيق)' }; // as the invoice list names them
import { nextActionOf, matchCriteria, confidenceOf, CONFIDENCE_LABEL, rowState, reviewStatusOf, REVIEW_LABEL } from '../data/orderSummary';
import { SHOW_INTERNAL_NOTES } from '../data/uiFlags';
import { amanahName } from '../data/catalog';
import { OrderStatusChip, PayStatusChip, Chip, LINK_STATUS_LABEL, KIND_LABEL, SOURCE_LABEL, IntegrationNotice } from '../components/revenue/EnforcementUI';
import { RecordLink, useReturnTarget } from '../utils/returnContext';
import { invoicePath, contractPath, ordersListPath } from '../utils/paths';
import { enforcementOf, CLOSE_REASON_LABEL } from '../data/relations';
import { collectReferences, contractMentions, buildRows, orderCompleteness, orderExceptions, otherOrdersByInvoice, isInvoiceKind, ORIGIN_LABEL, isHardConflict } from '../data/orderMatching';
import { FORMAT_LABEL } from '../data/docText';
import { orderStatusOf } from '../data/relations';
import { useDocFiles } from '../components/record/PdfPreview';
import SectionNav, { Info } from '../components/revenue/SectionNav';
import * as ES from '../components/revenue/EnforcementSources';
import { STATE_LABEL } from '../data/sanadDocs/labels';
import '../styles/enforcement-details.css';

const ERR = {
  no_permission: { en: 'This role is read-only: it cannot change links.', ar: 'هذا الدور للقراءة فقط: لا يمكنه تغيير الروابط.' },
  note_required: { en: 'A reason is required to withdraw a confirmed link.', ar: 'يلزم سبب لسحب رابط مؤكد.' },
  not_accessible: { en: 'Your organization does not have access to this order.', ar: 'هذا الأمر خارج صلاحيات جهتك.' },
  contract_not_found: { en: 'That contract number does not exist in the system, so the mention cannot be confirmed.', ar: 'رقم العقد غير موجود في النظام فلا يمكن تأكيد الذكر.' },
  contract_ambiguous: { en: 'That contract number matches more than one contract record, so it does not identify a contract and the mention cannot be confirmed.', ar: 'رقم العقد يطابق أكثر من سجل عقد، فلا يحدد عقدا بعينه ولا يمكن تأكيد الذكر.' },
  evidence_required: { en: 'To confirm the link, provide a document that identifies the contract.', ar: 'التأكيد يتطلب دليلا داعما: مستندا يذكر العقد.' },
  explicit_statement_required: { en: 'To confirm a direct referral, provide a document that explicitly states that the contract itself was referred. Record the relevant statement.', ar: 'التأكيد يتطلب مستندا ينص صراحة على إحالة العقد نفسه مع تسجيل النص.' },
  use_remove: { en: 'A confirmed link is withdrawn (with a reason), not rejected.', ar: 'الرابط المؤكد يسحب (مع سبب) ولا يرفض.' },
  amount_ack_required: { en: 'Acknowledge the difference between the invoice total and the order amount and provide a reason.', ar: 'أقر بالفرق بين مجموع مبالغ الفواتير ومبلغ الأمر، ووضح سببه.' },
  reason_required: { en: 'A recorded explanation is required.', ar: 'يلزم تسجيل شرح.' },
  unresolved_conflict: { en: 'The available evidence does not resolve this conflict. A reason alone is insufficient. Leave the link unresolved or reject it.', ar: 'في هذا الرابط تعارض لا يحسمه دليل. والسبب لا يحسمه — أبقه غير محسوم أو ارفضه.' }
};
const ACTION_LABEL = {
  proposed: { en: 'Link proposed (no effect yet)', ar: 'اقترح رابط (بلا أثر بعد)' }, confirmed: { en: 'Link confirmed — the order status is reflected on the invoice', ar: 'أكد الرابط — عكست حالة الأمر على الفاتورة' },
  rejected: { en: 'Link rejected', ar: 'رفض الرابط' }, removed: { en: 'Confirmed link withdrawn — effect removed from the invoice', ar: 'سحب رابط مؤكد — أزيل أثره عن الفاتورة' },
  document_added: { en: 'Document added', ar: 'أضيف مستند' }, extraction_updated: { en: 'Document re-read', ar: 'أعيدت قراءة المستند' }, supplemental_extraction: { en: 'Text supplied for unread pages', ar: 'زود نص للصفحات غير المقروءة' },
  document_file_restored: { en: 'Original file added again (identity checked)', ar: 'أعيدت إضافة الملف الأصلي (بعد التحقق من هويته)' },
  manual_references_added: { en: 'References typed by a person', ar: 'مراجع أدخلها شخص' }, contract_reference_confirmed: { en: 'Contract mention confirmed as a direct referral (reviewed)', ar: 'أكد ذكر العقد كإحالة مباشرة (بعد مراجعة)' }, contract_reference_rejected: { en: 'Contract mention recorded as not a referral', ar: 'سجل ذكر العقد على أنه ليس إحالة' },
  reference_dismissed: { en: 'Reference set aside (not an invoice of this order)', ar: 'استبعد مرجع (ليس فاتورة لهذا الأمر)' }, order_status_changed: { en: 'Order status changed in Sanad', ar: 'تغيرت حالة الأمر في سند' },
  candidates_proposed: { en: 'Candidates proposed (earlier version)', ar: 'اقترح مرشحون (إصدار سابق)' }
};

// The fields the order detail shows, in this order (read in the 21 Oct review; pending Abu Sultan's written review). One list: add, remove or re-order here.
// `get(c, ctx)` returns the value or nothing — a field with no value in the data is not shown (never invented). ctx = { links }.
const dateOnly = (v) => (v ? String(v).slice(0, 10) : '');
const ORDER_FIELDS = [
  { key: 'amount', ar: 'المبلغ', en: 'Amount', get: (c, x) => (c.amount ? x.sar(c.amount) : '') },
  { key: 'sanadStatus', ar: 'حالة الطلب في سند', en: 'Sanad request status', get: (c) => c.source?.statusText },
  { key: 'debtorType', ar: 'نوع المنفذ ضده', en: 'Debtor type', get: (c) => c.source?.debtorType },
  { key: 'requestNo', ar: 'رقم الطلب', en: 'Request number', get: (c) => c.source?.requestNo },
  { key: 'executionDate', ar: 'تاريخ التنفيذ', en: 'Enforcement date', get: (c) => dateOnly(c.source?.executionDate) }, // the demo's Sanad extract has no execution date: hidden until the source carries it
  { key: 'enforcementNo', ar: 'رقم الإنفاذ', en: 'Enforcement number', get: (c) => c.source?.enforcementNoRaw || c.source?.enforcementNo },
  { key: 'linkedInvoices', ar: 'الفواتير المرتبطة', en: 'Linked invoices', get: (c, x) => String(x.links.filter((l) => l.status === 'confirmed').length) },
  { key: 'claimNo', ar: 'رقم المطالبة', en: 'Claim number', get: (c) => c.source?.claimNoRaw || c.source?.claimNo },
  { key: 'claimDate', ar: 'تاريخ المطالبة', en: 'Claim date', get: (c) => dateOnly(c.source?.claimDate) },
  { key: 'raiseAt', ar: 'تاريخ الرفع للتنفيذ', en: 'Enforcement referral date', get: (c) => dateOnly(c.source?.raiseAt || c.openedDate) },
  { key: 'origin', ar: 'منشأ الطلب', en: 'Request created by', get: (c) => c.source?.employeeName } // the creating employee: the only "origin" the source carries
];
const TONE = { ok: 'rv-tag--ok', warn: 'rv-tag--warn', muted: '', bad: 'rv-tag--bad' };
const originOf = (row) => (row.origins.find((o) => o.type === 'sanad_structured') || row.origins[0])?.type || 'manual_selection';

export default function EnforcementOrderPage() {
  const { enforceNum = '' } = useParams();
  const rev = useRevenue();
  const { L, B, ar, sar } = useL();
  const ret = useReturnTarget({ path: ordersListPath, label: L('Enforcement order management', 'إدارة أوامر التنفيذ') });
  const c = rev.cases.find((x) => x.enforceNum === enforceNum);
  const [msg, setMsg] = useState(null); const [notes, setNotes] = useState({}); const [debtor, setDebtor] = useState(null); const [cf, setCf] = useState({}); const [tick, setTick] = useState(0); const [focus, setFocus] = useState(null); const [docState, setDocState] = useState(null);
  const docs = c?.docs || []; const links = c?.links || [];
  const refs = useMemo(() => (c ? collectReferences(c, docs) : []), [c, docs]);
  const cmentions = useMemo(() => (c ? contractMentions(c, docs) : []), [c, docs]);
  const asked = useMemo(() => {
    const out = refs.filter((r) => isInvoiceKind(r.kind)).map((r) => ({ kind: r.kind, value: r.value }));
    const have = new Set(out.filter((r) => r.kind === 'invoice_no').map((r) => r.value.toUpperCase()));
    for (const l of links) if (!have.has(l.invoiceId.toUpperCase())) out.push({ kind: 'invoice_id_exact', value: l.invoiceId });
    for (const m of cmentions) if (!m.structured) out.push({ kind: 'contract_no', value: m.contractNo }); // does the mentioned contract exist? (a mention alone is not a referral)
    return out;
  }, [refs, links, cmentions]);
  const askKey = asked.map((r) => `${r.kind}:${r.value}`).join('|');
  const { data: resolved, loading, error } = useAsync(() => (asked.length ? rev.enforcement.resolve(asked) : Promise.resolve({ results: [] })), [askKey, rev.dataVersion, tick]);
  const others = useMemo(() => otherOrdersByInvoice(rev.cases, enforceNum), [rev.cases, enforceNum]);
  const mismatched = useMemo(() => new Set(docs.filter((d) => d.extraction?.orderNumberMismatch).map((d) => d.id)), [docs]);
  const rows = useMemo(() => (c && resolved ? buildRows(c, refs.filter((r) => isInvoiceKind(r.kind)), resolved.results, links, others, mismatched, docs) : []), [c, resolved, refs, links, others, mismatched, docs]);
  const byInvoice = useMemo(() => { const m = new Map(); for (const r of resolved?.results || []) for (const k of r.candidates) if (!m.has(k.invoiceId)) m.set(k.invoiceId, k); return m; }, [resolved]);
  const files = useDocFiles(docs.map((d) => d.id), tick);

  const crumbs = [{ label: L('Executive dashboard', 'قمرة القيادة'), to: '/insights-2' }, { label: L('Enforcement order management', 'إدارة أوامر التنفيذ'), to: '/enforcement' }, { label: c?.source?.requestNo || enforceNum, ltr: true }];
  if (!c) return <div className="rp ed"><RecordHeader crumbs={crumbs} title={enforceNum} ret={ret} /><RecordState notFound kind={L('Enforcement order', 'أمر التنفيذ')} backTo={{ path: ordersListPath, label: L('Back to enforcement management', 'العودة إلى إدارة أوامر التنفيذ') }} /></div>;

  const status = orderStatusOf(c); const comp = orderCompleteness(c); const rec = comp.reconciliation;
  const say = (res, okEn, okAr) => setMsg(res.ok ? { ok: true, text: L(okEn, okAr) } : { ok: false, text: ERR[res.error] ? B(ERR[res.error]) : L('Could not record the change.', 'تعذر تسجيل التغيير.') });
  const inputFor = (row, cand) => {
    const also = rows.filter((r) => r.duplicateOf === row.value && r !== row); // weak / duplicate references that point to the same invoice keep their evidence on the one link
    return {
      invoiceId: cand.invoiceId, origin: row.status === 'ambiguous' ? 'manual_selection' : originOf(row), gross: cand.grossAmount,
      snapshot: { source: cand.source, payerName: cand.payerName, payerId: cand.payerId, issueDate: cand.issueDate, amanahEn: cand.amanahEn, compositeKey: cand.compositeKey || null, invoiceNo: cand.invoiceNo || null, gfsCode: cand.gfsCode || null, amanahId: cand.amanahId || null, municipalityId: cand.municipalityId || null }, // the composite identity travels with the link
      evidence: [row, ...also].flatMap((r) => r.origins.map((o) => ({ refKind: r.kind, refValue: r.value, origin: o.type, docId: o.docId || null, docName: o.docName || null, pages: o.pages || null, snippet: o.snippet || null }))),
      conflicts: row.conflicts[cand.invoiceId] || [], resolvedConflicts: row.resolved[cand.invoiceId] || []
    };
  };
  const confirm = (row, cand) => say(rev.enforcement.confirm(c.enforceNum, cand.invoiceId, { note: notes[cand.invoiceId] || '', input: inputFor(row, cand) }), 'Link confirmed. The invoice now shows the order status. Its payment status has not changed.', 'أكد الرابط. تظهر حالة الأمر الآن على الفاتورة؛ وحالة السداد لم تتغير.');
  const propose = (row, cand) => say(rev.enforcement.propose(c.enforceNum, inputFor(row, cand)), 'Saved as a proposal. It has no effect on the invoice until you confirm it.', 'حفظ كاقتراح. لا أثر له على الفاتورة حتى تؤكده.');
  const reject = (row, cand) => say(rev.enforcement.reject(c.enforceNum, cand.invoiceId, { note: notes[cand.invoiceId] || '', input: inputFor(row, cand) }), 'Link rejected (kept in the history).', 'رفض الرابط (محفوظ في السجل).');
  const withdraw = (invoiceId) => say(rev.enforcement.remove(c.enforceNum, invoiceId, { note: notes[`rm-${invoiceId}`] || '', base: links.find((x) => x.invoiceId === invoiceId && x.ledgerStatus == null) || null }), 'Link removed. This order is no longer linked to the invoice. Other confirmed links are unchanged.', 'سحب الرابط المؤكد؛ لم تعد الفاتورة تحمل هذا الأمر (ولا تتأثر أوامرها المؤكدة الأخرى).');
  const clean = (r) => r.status === 'matched' && !r.link && !r.rejected && !(r.unresolved[r.candidates[0]?.invoiceId] || []).length;
  const proposeAll = () => { let n = 0; for (const row of rows) if (clean(row) && rev.enforcement.propose(c.enforceNum, inputFor(row, row.candidates[0])).ok) n += 1; setMsg({ ok: true, text: L(`Proposals saved: ${n}. Only confirmed proposals affect invoices.`, `حفظ ${n} اقتراح. لا أثر له على أي فاتورة حتى يؤكد.`) }); };
  const loadDebtor = async () => { const r = await rev.enforcement.debtorInvoices(c.debtorIdx, links.filter((l) => l.status !== 'rejected').map((l) => l.invoiceId)); setDebtor(r.invoices); };
  const dismiss = (row) => say(rev.enforcement.dismiss(c.enforceNum, row.key, { note: notes[row.key] || '' }), 'Reference set aside (kept in the history).', 'استبعد المرجع (محفوظ في السجل).');
  const noteInput = (id, ph) => <input key={id} className="input" style={{ width: '100%', padding: "4px 8px", margin: '4px 0' }} aria-label={L('Reason', 'السبب')} placeholder={ph} value={notes[id] || ''} onChange={(e) => setNotes({ ...notes, [id]: e.target.value })} disabled={!rev.canDo.enforcementReview} />;
  // درجة اليقين of a linked invoice = the same score the review table shows (number found · Amanah agrees · amount agrees), taken from the review row that names the invoice
  const orderTotal = (() => { const ids = new Map(); for (const r of rows) { const st = rowState(r); if (st.candidate && st.kind !== 'duplicate' && st.kind !== 'needs_evidence' && st.kind !== 'ambiguous') ids.set(st.candidate.invoiceId, st.candidate.grossAmount || 0); } return [...ids.values()].reduce((t, x) => t + x, 0); })();
  const confOf = (invoiceId) => {
    const row = rows.find((r) => rowState(r).candidate?.invoiceId === invoiceId); const cr = row ? matchCriteria(c, row, orderTotal) : null; const cf_ = cr ? confidenceOf(c, row, cr) : null;
    return cf_ ? <span><b dir="ltr">{cf_.score}%</b> <span className="muted">{B(CONFIDENCE_LABEL[cf_.level])}</span></span> : <span className="muted">—</span>;
  };
  const clauses = rows.filter(clean).length;
  const contracts = [...new Set([c.contractNo, ...[...byInvoice.values()].filter((k) => links.some((l) => l.invoiceId === k.invoiceId && l.status === 'confirmed')).map((k) => k.contractNo)].filter(Boolean))];
  const otherRefs = [...docs.flatMap((d) => (d.extraction?.others || []).map((o) => ({ ...o, docName: d.name }))), ...refs.filter((r) => !isInvoiceKind(r.kind)).map((r) => ({ kind: r.kind, value: r.value, pages: [], docName: null }))];
  const stateWord = (s) => B({ complete: { en: 'Complete', ar: 'مكتملة' }, incomplete: { en: 'Incomplete', ar: 'غير مكتملة' }, none: { en: 'Not identified — review required', ar: 'لم تحدد أرقام الفواتير. يلزم إجراء مراجعة' }, no_document: { en: 'No document', ar: 'لا مستند' }, reconciled: { en: 'Reconciled', ar: 'متطابقة' }, short: { en: 'Difference', ar: 'فرق' }, over: { en: 'Difference', ar: 'فرق' }, no_links: { en: 'Not checkable', ar: 'غير قابلة للفحص' }, no_confirmed: { en: 'Not checkable', ar: 'غير قابلة للفحص' }, not_checkable: { en: 'Not checkable', ar: 'غير قابلة للفحص' } }[s]);
  const tone = (ok) => (ok ? 'rp-ok' : 'rp-warn');
  const srcs = comp.references.sources;
  const contractExists = (no) => (resolved?.results || []).some((r) => r.ref.kind === 'contract_no' && String(r.ref.value).toUpperCase() === no && r.status === 'contract_found');
  const contractAmbiguous = (no) => (resolved?.results || []).some((r) => r.ref.kind === 'contract_no' && String(r.ref.value).toUpperCase() === no && r.status === 'contract_ambiguous');
  const reviewContract = (m, decision, evidence, exists) => say(rev.enforcement.reviewContract(c.enforceNum, m.contractNo, { decision, note: notes[`ct-${m.contractNo}`] || '', exists, unique: !contractAmbiguous(m.contractNo), evidence }),
    decision === 'confirmed' ? 'Direct referral of the contract confirmed on the recorded evidence (kept in the history). This does not say which invoices are referred.' : 'Mention recorded as not a referral (kept in the history).',
    decision === 'confirmed' ? 'أكدت الإحالة المباشرة للعقد بالدليل المسجل (محفوظ في السجل). وهذا لا يحدد أي فواتير محالة.' : 'سجل الذكر على أنه ليس إحالة (محفوظ في السجل).');
  const hist = c.history || [];
  const ex = orderExceptions(c); const next = nextActionOf(comp, c, ex); const legacy = !!rev.legacyRecords?.[enforceNum];
  const descRefs = refs.filter((r) => isInvoiceKind(r.kind) && r.origins.some((o) => o.type === 'sanad_description' || o.type === 'sanad_notes')); const descRaws = descRefs.flatMap((r) => r.origins.filter((o) => o.type === 'sanad_description' || o.type === 'sanad_notes').map((o) => o.raw)).filter(Boolean); const descHasRefs = descRaws.length > 0;

  const review = reviewStatusOf(comp, c, ex);
  const docDef = (ES.DOC_STATE_LABEL && ES.DOC_STATE_LABEL[docState]) || STATE_LABEL[docState] || STATE_LABEL.missing;
  const docLabel = docDef; const docTone = docState === 'missing' ? 'warn' : docDef.tone || ({ 'rv-tag--ok': 'ok', 'rv-tag--warn': 'warn', 'rv-tag--bad': 'bad' }[docDef.cls] || 'muted'); // a missing document needs attention (amber); red stays for conflicts and failures
  const KEY_FIELDS = ORDER_FIELDS.filter((f) => ['amount', 'sanadStatus', 'linkedInvoices', 'raiseAt'].includes(f.key));
  const fieldItem = (f) => ({ label: L(f.en, f.ar), value: f.get(c, { links, sar }) ? <span dir="auto">{f.get(c, { links, sar })}</span> : '—', note: f.key === 'sanadStatus' && status === 'closed' ? L('closing does not mean payment', 'الإغلاق لا يعني السداد') : null });
  const srcv = c.source || {};
  const emptyV = <span className="muted">{L('Empty in the source', 'فارغ في المصدر')}</span>;
  const requestValue = (f) => {
    const k = f.key; let v = srcv[k];
    if (k === 'amanah') v = c.amanahEn ? amanahName(c.amanahEn, ar) : srcv.amanahAr;
    if ((k === 'claimNo' && srcv.claimNoRaw) || (k === 'enforcementNo' && srcv.enforcementNoRaw)) return <><span dir="ltr">{k === 'claimNo' ? srcv.claimNoRaw : srcv.enforcementNoRaw}</span> <span className="rv-tag rv-tag--warn" title={L('Written in scientific notation in the source: digits are lost and the number is never matched', 'مكتوب بالصيغة العلمية في المصدر: فقدت أرقامه ولا يطابق')}>{L('unreliable number', 'رقم غير موثوق')}</span></>;
    if (k === 'amount') return v == null || v === '' ? emptyV : <span dir="ltr">{sar(v)}</span>;
    if (k === 'claimDate') v = v ? String(v).slice(0, 10) : v;
    if (v == null || v === '') return emptyV;
    return <span dir={['statusText', 'debtorType', 'executionType', 'municipality', 'amanah', 'amountWords', 'employeeName'].includes(k) ? 'auto' : 'ltr'}>{String(v)}</span>;
  };
  const navItems = [
    { id: 'summary', label: L('Summary', 'الملخص') },
    { id: 'request', label: L('Request data', 'بيانات الطلب') },
    { id: 'invoices', label: L('Linked invoices', 'الفواتير المرتبطة'), count: links.filter((l) => l.status === 'confirmed' || l.status === 'candidate').length },
    { id: 'flow', label: L('From document to link', 'من المستند إلى الربط') },
    cmentions.length > 0 && { id: 'contract-refs', label: L('Contract references', 'مراجع العقود'), count: cmentions.length },
    docs.length > 0 && { id: 'documents', label: L('Documents', 'المستندات'), count: docs.length }
  ].filter(Boolean);

  return (
    <div className="rp ed">
      <RecordHeader crumbs={crumbs} ret={ret} kind={L('Enforcement request', 'طلب التنفيذ')} title={c.source?.requestNo || c.enforceNum} id={c.enforceNum}
        statuses={<>
          <StatusGroup label={L('Sanad request status', 'حالة الطلب في سند')}><OrderStatusChip status={status} /></StatusGroup>
          <StatusGroup label={L('Link review', 'مراجعة الروابط')}><span className={`rv-tag ${TONE[REVIEW_LABEL[review].tone]}`}>{B(REVIEW_LABEL[review])}</span></StatusGroup>
          {docState && docState !== 'loading' && <StatusGroup label={L('Sanad document', 'مستند سند')}><span className={`rv-tag ${TONE[docTone]}`}>{B(docLabel)}</span></StatusGroup>}
        </>} />
      {legacy && <div className="rp-limit rp-limit--warn" role="status">{L('A record saved under this order number before the numbers were fixed was NOT applied to this request. Review it in Enforcement order management.', 'يوجد سجل محفوظ بهذا الرقم قبل تثبيت أرقام الأوامر لم يطبق على هذا الطلب. راجعه في إدارة أوامر التنفيذ.')}</div>}
      <div id="summary" className="ed-summary ed-anchor">
        <Figures label={L('Request summary', 'ملخص الطلب')} items={KEY_FIELDS.map((f) => fieldItem(f))} />
      </div>
      <SectionNav items={navItems} />
      {msg && <div className={`rv-callout ed-msg ${msg.ok ? '' : 'rv-callout--bad'}`} role="status" aria-live="polite">{msg.text}</div>}

      <Section id="request" title={L('Request data (Sanad)', 'بيانات طلب التنفيذ (سند)')} count={SOURCE_FIELDS.length}>
        <div className="muted" style={{ fontSize: 12, marginBlockEnd: 8 }}>{L('Every field of the Sanad enforcement-request record, under its source column name. An empty field is empty in the source.', 'كل حقول سجل طلب التنفيذ في سند، بأسماء أعمدتها المصدرية. والحقل الفارغ فارغ في المصدر.')}</div>
        <dl className="ed-req">{SOURCE_FIELDS.filter((f) => f.key !== 'description').map((f) => (
          <div key={f.key} className="ed-req__i"><dt title={`${f.en} — ${L(f.note?.en || '', f.note?.ar || '')}`}>{f.col}</dt><dd>{requestValue(f)}{(f.key === 'employeeId' || f.key === 'employeeName') && <span className="rv-tag" style={{ marginInlineStart: 8 }}>{L('staff data', 'بيانات موظف')}</span>}</dd></div>
        ))}</dl>
        <div className="ed-desc"><div className="rp-status__k" style={{ fontWeight: 700, marginBlockEnd: 4 }}>{SOURCE_FIELDS.find((f) => f.key === 'description').col}</div>{c.description || c.notes ? <div className="oj-desc" dir="auto">{highlight([c.description, c.notes].filter(Boolean).join('\n'), descRaws)}</div> : <span className="muted">{L('Empty in the source', 'فارغ في المصدر')}</span>}</div>
      </Section>

      <Section id="invoices" title={L('Linked invoices', 'الفواتير المرتبطة')} count={links.filter((l) => l.status === 'confirmed' || l.status === 'candidate').length}>
        {links.filter((l) => l.status !== 'rejected').length ? (
          <div className="rp-tablewrap" tabIndex={0}><table className="ed-inv" aria-label={L('Linked invoices', 'الفواتير المرتبطة')}>
            <thead><tr><th>{L('Invoice', 'الفاتورة')}</th><th>{L('Issuing entity · Amanah', 'الجهة المصدرة · الأمانة')}</th><th>{L('Invoice type · revenue source', 'نوع الفاتورة · مصدر الإيراد')}</th><th>{L('Dates', 'التواريخ')}</th><th className="num">{L('Amounts', 'المبالغ')}</th><th>{L('Status', 'الحالة')}</th><th>{L('Link', 'الرابط')}</th><th style={{ minWidth: 190 }}>{L('Action', 'إجراء')}</th></tr></thead>
            <tbody>{links.filter((l) => l.status !== 'rejected').map((l) => {
              const k = byInvoice.get(l.invoiceId); const snap = l.snapshot || {}; const am = k?.amanahEn || snap.amanahEn; const muni = ar ? k?.municipalityAr : k?.municipalityEn;
              const scope = k?.scopeType ? (ar ? ORIGIN_AR[k.scopeType] : ORIGIN_EN[k.scopeType]) : null;
              return (
                <tr key={l.invoiceId}>
                  <td><RecordLink to={invoicePath(l.invoiceId)} dir="ltr"><b>{l.invoiceId}</b></RecordLink> <RecordLink className="rv-link" to={invoicePath(l.invoiceId)}>{L('View the invoice', 'عرض الفاتورة')}</RecordLink>
                    {k?.sadadNo && <div className="muted" style={{ fontSize: 12 }}>{L('Sadad', 'سداد')} <span dir="ltr">{k.sadadNo}</span></div>}
                    <div className="muted" style={{ fontSize: 12 }}><span dir="auto">{B(k?.payerName || snap.payerName)}</span></div></td>
                  <td>{k?.billerAr ? <div><b>{ar ? k.billerAr : k.billerEn}</b> <span className="muted" dir="ltr">({k.billerId})</span></div> : <span className="muted">—</span>}
                    <div className="muted" style={{ fontSize: 12 }}>{am ? amanahName(am, ar) : '—'}{muni ? ` · ${muni}` : ''}</div></td>
                  <td>{scope && <span className="rv-tag">{scope}</span>}{k?.invoiceKind && <span className="rv-tag" style={{ marginInlineStart: 4 }}>{ar ? INVOICE_KIND_AR[k.invoiceKind] : k.invoiceKind}</span>}
                    <div style={{ fontSize: 13 }}>{B(SOURCE_LABEL[k?.source || snap.source] || { en: k?.source || snap.source || '', ar: k?.source || snap.source || '' })}{k?.itemAr ? <span className="muted"> · {ar ? k.itemAr : k.itemEn}</span> : null}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{k?.productAr ? `${L('Product', 'المنتج')}: ${ar ? k.productAr : k.productEn}` : ''}{k?.gfsCode ? ` · ${L('Revenue account', 'حساب الإيراد')} ${k.gfsCode}` : ''}{k?.platform ? ` · ${k.platform}` : ''}</div></td>
                  <td dir="ltr" style={{ fontSize: 12 }}>{k?.issueDate ? <div>{L('Issued', 'الإصدار')} {k.issueDate}</div> : null}{k?.dueDate ? <div>{L('Due', 'الاستحقاق')} {k.dueDate}</div> : null}{k?.daysOverdue > 0 && k?.outstanding > 0 ? <div className="muted">{k.daysOverdue} {L('days overdue', 'يوم تأخير')}</div> : null}</td>
                  <td className="num" dir="ltr">{sar(k?.grossAmount ?? l.gross ?? 0)}{k && <div className="muted" style={{ fontSize: 12 }}>{L('collected', 'محصل')} {sar(k.collected || 0)}<br />{L('remaining', 'المتبقي')} {sar(k.outstanding || 0)}</div>}</td>
                  <td>{k ? <><PayStatusChip status={k.paymentStatus} />{k.excluded && !k.cancelled && <div style={{ marginBlockStart: 4 }}><span className="rv-tag rv-tag--ok">{L('Excluded: linked to a confirmed enforcement order', 'مستبعدة: مرتبطة بأمر تنفيذ مؤكد')}</span></div>}{(k.sourceCancelled || k.cancelled) && <div style={{ marginBlockStart: 4 }}><span className="rv-tag rv-tag--bad">{L('cancelled in the source', 'ملغاة في المصدر')}</span></div>}{k.enfConflict && <div style={{ marginBlockStart: 4 }}><span className="rv-tag rv-tag--bad">{L('Source/enforcement conflict — review required', 'تعارض بين المصدر والتنفيذ — يحتاج إلى مراجعة')}</span></div>}</> : <span className="muted">—</span>}</td>
                  <td>{confOf(l.invoiceId)}<div style={{ marginBlockStart: 4 }}><Chip def={LINK_STATUS_LABEL[l.status] || LINK_STATUS_LABEL.rejected} /></div><div className="muted" style={{ fontSize: 11 }}>{B(ORIGIN_LABEL[l.origin] || ORIGIN_LABEL.sanad_structured)}</div><LinkEvidence link={l} /></td>
                  <td>{l.status === 'confirmed' ? (<>{noteInput(`rm-${l.invoiceId}`, L('Reason to withdraw (required)', 'سبب السحب (مطلوب)'))}<button type="button" className="btn btn-sm" disabled={!rev.canDo.enforcementReview} onClick={() => withdraw(l.invoiceId)}>{L('Withdraw link…', 'سحب الرابط…')}</button></>) : <span className="muted">{L('awaiting confirmation', 'بانتظار التأكيد')}</span>}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        ) : <div className="muted">{L('No invoice is linked yet. Use the steps below.', 'لم تربط أي فاتورة بعد. استخدم الخطوات أدناه.')}</div>}
        {SHOW_INTERNAL_NOTES && <div className="rp-limit">{L('Only confirmed links count. Closing an order does not indicate payment or remove the link.', 'تحتسب الروابط المؤكدة فقط. حالة السداد منفصلة؛ وإغلاق الطلب لا يعني السداد ولا يزيل رابطا.')}</div>}
              {(rec.state === 'short' || rec.state === 'over') && rec.confirmedCount > 0 && (
          <div className="rp-limit rp-limit--warn ed-gap" role="status">
            <span><b>{L('Financial gap', 'فرق مالي')}: <span dir="ltr">{sar(Math.abs(rec.difference))}</span></b> {rec.state === 'short' ? L('of the request amount is not covered by the linked invoices.', 'من مبلغ الطلب غير مغطى بالفواتير المرتبطة.') : L('more than the request amount is covered.', 'أكثر من مبلغ الطلب مغطى.')}</span>
            <Info>{L('This calls for a search; it does not prove another invoice exists, and it does not prevent confirming valid links.', 'راجع سبب الفرق. وجود فرق لا يثبت وجود فاتورة أخرى ولا يمنع تأكيد الروابط الصحيحة.')}</Info>
          </div>
        )}
        <div className={`oj-next${next.key === 'done' ? ' oj-next--done' : ''}`} role="group" aria-label={L('Next action', 'الإجراء التالي')}>
          <span className="oj-next__t">{next.key === 'done' ? <GlyphIcon glyph="✓" /> : <GlyphIcon glyph="!" />}{B(next)}</span>
          {next.cta && <a className="btn btn-primary" href="#flow">{B(next.cta)}</a>}
        </div>
      </Section>

      <Section id="flow" title={L('From the document to the link', 'من المستند إلى الربط')}>
        <OrderJourney c={c} rev={rev} rows={rows} results={resolved?.results || []} loading={loading} error={error} onRetry={() => setTick((x) => x + 1)} comp={comp} inputFor={inputFor} others={others} onMessage={setMsg} setTick={setTick} docState={docState}
          docSlot={<SanadDocumentPanel order={c} onState={setDocState} />} />
      </Section>

      {SHOW_INTERNAL_NOTES && (
      <Section id="details-complete" secondary title={L('Completeness details (three separate states)', 'تفاصيل الاكتمال (ثلاث حالات منفصلة)')}>
        <div className="rp-compl" role="group" aria-label={L('Three completeness states — kept separate', 'ثلاث حالات اكتمال — منفصلة')}>
          <div>
            <h3>{L('1 · Reference matching', '1 · مطابقة المراجع')}</h3>
            <div className={`rp-compl__v ${tone(comp.references.state === 'complete')}`}>{comp.references.state === 'complete' ? <GlyphIcon glyph="✓" /> : <GlyphIcon glyph="!" />}{stateWord(comp.references.state)}</div>
            <div className="rp-compl__d">{comp.references.state === 'none' ? L('Invoice numbers not identified — needs review. This is not “no related invoices”.', 'لم تحدد أرقام الفواتير. يلزم إجراء مراجعة. وهذا لا يعني «لا فواتير مرتبطة».') : L(`References found: ${comp.references.total} · Confirmed links: ${comp.references.confirmedLinks}${comp.references.unresolved ? ` · ${comp.references.unresolved} unresolved` : ''}${comp.references.proposed ? ` · Proposals awaiting confirmation: ${comp.references.proposed}` : ''}.`, `${comp.references.total} مرجع · ${comp.references.confirmedLinks} رابط مؤكد${comp.references.unresolved ? ` · ${comp.references.unresolved} غير محسوم` : ''}${comp.references.proposed ? ` · ${comp.references.proposed} اقتراح للتأكيد` : ''}.`)}</div>
            <div className="rp-compl__d">{L('“Complete” means all identified references have been reviewed. It does not guarantee that all invoices were found. This status is independent of the amount.', '«مكتملة» تعني أن كل مرجع وجد قد حسم؛ ولا تثبت أن كل فاتورة مشمولة وجدت. ولا تعتمد على المبلغ.')}</div>
          </div>
          <div>
            <h3>{L('2 · Document extraction', '2 · استخراج المستند')}</h3>
            <div className={`rp-compl__v ${tone(comp.extraction.state === 'complete')}`}>{comp.extraction.state === 'complete' ? <GlyphIcon glyph="✓" /> : <GlyphIcon glyph="!" />}{stateWord(comp.extraction.state)}</div>
            <div className="rp-compl__d">{comp.extraction.state === 'no_document' ? L('No order document attached.', 'لا مستند مرفق بالأمر.') : comp.extraction.state === 'incomplete' ? (comp.extraction.unreadPages ? L(`Unread pages: ${comp.extraction.unreadPages}.`, `${comp.extraction.unreadPages} صفحة لم تقرأ.`) : L(`Listed attachments still to add: ${comp.extraction.attachmentsPending}.`, `${comp.extraction.attachmentsPending} مرفق مدرج لم يضف.`)) : L(`All pages contain text. Documents checked: ${comp.extraction.documents}.`, `لكل صفحات ${comp.extraction.documents} مستند نص.`)}</div>
            {comp.extraction.suppliedPages > 0 && <div className="rp-compl__d rp-warn">{L(`Pages using text from external OCR or manual entry: ${comp.extraction.suppliedPages}. The system does not verify the quality of this text.`, `${comp.extraction.suppliedPages} صفحة تعتمد على نص مزود (OCR خارجي مستورد أو مدخل يدويا) — ولا يتحقق هذا النظام من جودته.`)}</div>}
          </div>
          <div>
            <h3>{L('3 · Financial reconciliation', '3 · التسوية المالية')}</h3>
            <div className={`rp-compl__v ${tone(comp.finance.state === 'reconciled')}`}>{comp.finance.state === 'reconciled' ? <GlyphIcon glyph="✓" /> : <GlyphIcon glyph="!" />}{stateWord(comp.finance.state)}</div>
            <div className="rp-compl__d">{comp.finance.state === 'reconciled' ? L('The linked invoice total matches the order amount.', 'يتطابق مجموع مبالغ الفواتير المرتبطة مع مبلغ الأمر.') : comp.finance.difference != null && (comp.finance.state === 'short' || comp.finance.state === 'over') ? L(`${sar(Math.abs(comp.finance.difference))} ${comp.finance.state === 'short' ? 'of the order is not covered by a linked invoice' : 'more than the order is covered'} — reported, never forced to match.`, `${sar(Math.abs(comp.finance.difference))} ${comp.finance.state === 'short' ? 'من الأمر غير مغطى بفاتورة مرتبطة' : 'أكثر من الأمر مغطى'} — يعرض ولا يفرض تطابقه.`) : L('No linked invoice to compare yet.', 'لا توجد فواتير مرتبطة لإجراء المقارنة.')}</div>
            {rec.proposedCount > 0 && <div className="rp-compl__d">{L('Difference if every proposal were confirmed', 'الفرق لو أكدت كل الاقتراحات')}: <span dir="ltr">{rec.differenceIfProposedConfirmed == null ? '—' : sar(rec.differenceIfProposedConfirmed)}</span></div>}
          </div>
        </div>
        {(rec.state === 'short' || rec.state === 'over') && <div className="rp-limit rp-limit--warn">{rec.state === 'short' ? L('The linked invoice total is below the order amount. Check the documents or Sanad for more references. Do not force a match to make the totals agree.', 'الفواتير المرتبطة تغطي أقل من الأمر: ابحث عن مراجع إضافية في المستندات أو في سند — ولا تفرض مطابقة لجعل المجاميع تتفق.') : L('The linked invoice total exceeds the order amount. Check for incorrect or duplicate links.', 'الفواتير المرتبطة تغطي أكثر من الأمر: افحص رابطا خاطئا أو مكررا.')}</div>}
        {rec.state === 'short' && c.debtorIdx != null && (
          <div><button type="button" className="btn btn-sm" onClick={loadDebtor}>{L('Show other open invoices of this debtor (investigation only)', 'عرض فواتير مفتوحة أخرى لهذا المدين (للتحقق فقط)')}</button>
            {debtor && (<div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
              <div className="rp-limit">{L('These invoices are shown for reference only. Matching amounts alone cannot establish a link.', 'هذه ليست مطابقات مقترحة. فالمبلغ وحده لا يربط فاتورة.')}</div>
              <div className="rp-tablewrap" tabIndex={0}><table><thead><tr><th>{L('Invoice', 'الفاتورة')}</th><th>{L('Type', 'النوع')}</th><th className="num">{L('Invoice amount', 'مبلغ الفاتورة')}</th><th className="num">{L('Remaining', 'المتبقي')}</th><th>{L('Payment status', 'حالة السداد')}</th></tr></thead>
                <tbody>{debtor.map((d) => <tr key={d.invoiceId}><td dir="ltr"><RecordLink to={invoicePath(d.invoiceId)}>{d.invoiceId}</RecordLink></td><td>{B(SOURCE_LABEL[d.source] || { en: d.source, ar: d.source })}</td><td className="num" dir="ltr">{sar(d.grossAmount)}</td><td className="num" dir="ltr">{sar(d.outstanding)}</td><td><PayStatusChip status={d.paymentStatus} /></td></tr>)}{!debtor.length && <tr><td colSpan={5} className="muted">{L('No other open invoices.', 'لا توجد فواتير مفتوحة أخرى.')}</td></tr>}</tbody></table></div>
            </div>)}
          </div>
        )}
        {otherRefs.length > 0 && (
          <Section id="others" secondary title={L('Other numbers found — not invoice references, never matched', 'أرقام أخرى وجدت — ليست مراجع فواتير ولا تطابق')} count={otherRefs.length}>
            <div className="rp-tablewrap" tabIndex={0}><table>
              <thead><tr><th>{L('Number', 'الرقم')}</th><th>{L('Read as', 'قرئ على أنه')}</th><th>{L('Where', 'أين')}</th></tr></thead>
              <tbody>{otherRefs.map((o, i) => <tr key={i}><td dir="ltr">{o.value}</td><td>{B(KIND_LABEL[o.kind] || { en: o.kind, ar: o.kind })}{o.label && o.label !== 'pattern' && o.label !== 'unlabelled' ? <span className="muted"> · {o.label}</span> : null}</td><td style={{ fontSize: 12 }} dir="ltr">{o.docName ? `${o.docName}${(o.locs || []).length ? ` · ${o.locs.map((x) => locLabel(x, ar)).join(', ')}` : (o.pages || []).length ? ` · p.${o.pages.join(',')}` : ''}` : ''}{o.snippet ? <div className="muted">“{o.snippet}”</div> : null}</td></tr>)}</tbody>
            </table></div>
          </Section>
        )}
      </Section>
      )}

      {cmentions.length > 0 && (
        <Section id="contract-refs" secondary title={L('Contract references', 'مراجع العقود')} count={cmentions.length}
          note={SHOW_INTERNAL_NOTES ? <div className="rp-limit">{L('Three different facts are kept apart: a contract MENTIONED in the order, a contract DIRECTLY referred (Sanad’s structured field, or a document that EXPLICITLY states the contract itself is referred and that a reviewer confirmed), and a contract some of whose INVOICES are referred (on the contract page). A mention — even in a document, even of an existing contract — is never a direct referral, and a directly referred contract never makes all its invoices referred.', 'ثلاث حقائق مختلفة تفصل: عقد «مذكور» في الأمر، وعقد «محال مباشرة» (حقل سند المهيكل، أو مستند ينص صراحة على إحالة العقد نفسه وأكده مراجع)، وعقد «بعض فواتيره محالة» (في صفحة العقد). والذكر — ولو في مستند ولو لعقد موجود — ليس إحالة مباشرة، والعقد المحال مباشرة لا يجعل كل فواتيره محالة.')}</div> : null}>
          <div className="rp-tablewrap" tabIndex={0}><table aria-label={L('Contract references', 'مراجع العقود')}>
            <thead><tr><th>{L('Contract', 'العقد')}</th><th>{L('Found in', 'وجد في')}</th><th>{L('Status', 'الحالة')}</th><th style={{ minWidth: 260 }}>{L('Evidence of a direct referral', 'دليل الإحالة المباشرة')}</th></tr></thead>
            <tbody>{cmentions.map((m) => { const exists = m.structured || contractExists(m.contractNo); const docOrigins = m.origins.filter((o) => o.docId); const f = cf[m.contractNo] || {}; const picked = docOrigins[f.at ?? 0]; return (
              <tr key={m.contractNo}>
                <td>{exists ? <RecordLink to={contractPath(m.contractNo)} dir="ltr"><b>{m.contractNo}</b></RecordLink> : <b dir="ltr">{m.contractNo}</b>}{!exists && resolved && !contractAmbiguous(m.contractNo) && <div className="rv-tag rv-tag--bad">{L('no such contract in the system', 'لا عقد بهذا الرقم في النظام')}</div>}{contractAmbiguous(m.contractNo) && <div className="rv-tag rv-tag--warn">{L('this number matches several contract records — it identifies none of them', 'الرقم يطابق عدة سجلات عقود — فلا يحدد أيا منها')}</div>}{exists && !m.structured && <div className="muted" style={{ fontSize: 11 }}>{L('Found by number: a contract with this number exists. That is not a check that it is one unique record, not a referral and not an approved link.', 'وجد بالرقم: يوجد عقد بهذا الرقم. وهذا ليس تحققا من أنه سجل واحد فريد، وليس إحالة ولا رابطا معتمدا.')}</div>}</td>
                <td style={{ fontSize: 12 }}>{m.origins.map((o, i) => <div key={i}>{B(ORIGIN_LABEL[o.type] || { en: o.type, ar: o.type })}{o.docName ? <span dir="ltr"> · {o.docName}</span> : null}{o.locs?.length ? <> · {o.locs.map((x) => locLabel(x, ar)).join('، ')}</> : o.pages?.length ? <> · {L('page', 'صفحة')} {o.pages.join(', ')}</> : null}{o.snippet ? <div className="muted" dir="ltr">“{o.snippet}”</div> : null}</div>)}</td>
                <td>{m.status === 'supported_by_source' && <span className="rv-tag rv-tag--ok">{L('Directly referred — Sanad structured field', 'محال مباشرة — حقل سند المهيكل')}</span>}{m.status === 'confirmed_by_review' && <span className="rv-tag rv-tag--ok">{L('Directly referred — explicit statement confirmed by review', 'محال مباشرة — نص صريح أكدته المراجعة')}</span>}{m.status === 'mentioned' && <span className="rv-tag rv-tag--warn">{L('Mentioned only — not a direct referral', 'مذكور فقط — ليس إحالة مباشرة')}</span>}{m.status === 'rejected' && <span className="rv-tag">{L('Mention rejected by review', 'رفضت المراجعة هذا الذكر')}</span>}{m.review && <div className="muted" style={{ fontSize: 11 }}>{shownActor(m.review.by)} · {fmtRiyadh(m.review.at)}{m.review.note ? ` · “${m.review.note}”` : ''}</div>}</td>
                <td style={{ fontSize: 12 }}>
                  {m.status === 'confirmed_by_review' && m.review?.evidence && <div>{L('Evidence', 'الدليل')}: <span dir="ltr">{m.review.evidence.docName}</span>{m.review.evidence.location ? ` · ${m.review.evidence.location}` : ''}<div className="muted" dir="auto">“{m.review.evidence.quote}”</div></div>}
                  {m.status === 'mentioned' && rev.canDo.enforcementReview ? (docOrigins.length && exists ? (<div style={{ display: 'grid', gap: 4 }}>
                    <label>{L('Document location', 'موضع المستند')}<Select className="input" value={f.at ?? 0} onChange={(e) => setCf((x) => ({ ...x, [m.contractNo]: { ...f, at: Number(e.target.value) } }))}>{docOrigins.map((o, i) => <option key={i} value={i}>{o.docName}{o.locs?.length ? ` — ${o.locs.map((x) => locLabel(x, ar)).join(', ')}` : o.pages?.length ? ` — ${L('page', 'صفحة')} ${o.pages.join(',')}` : ''}</option>)}</Select></label>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><input type="checkbox" checked={!!f.explicit} onChange={(e) => setCf((x) => ({ ...x, [m.contractNo]: { ...f, explicit: e.target.checked } }))} /> <span>{L('The document EXPLICITLY states that the contract itself is referred to enforcement (it does not merely mention it)', 'المستند ينص صراحة على أن العقد نفسه محال إلى التنفيذ (وليس مجرد ذكره)')}</span></label>
                    <label>{L('The statement, as written in the document', 'النص كما ورد في المستند')}<input className="input" dir="auto" value={f.quote || ''} onChange={(e) => setCf((x) => ({ ...x, [m.contractNo]: { ...f, quote: e.target.value } }))} /></label>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-sm btn-primary" disabled={!f.explicit || String(f.quote || '').trim().length < 5} onClick={() => reviewContract(m, 'confirmed', { type: picked.type, docId: picked.docId, docName: picked.docName, location: picked.locs?.length ? picked.locs.map((x) => locLabel(x, ar)).join(', ') : picked.pages?.length ? `${L('page', 'صفحة')} ${picked.pages.join(',')}` : null, statedExplicitly: !!f.explicit, quote: String(f.quote || '').trim() }, exists)}>{L('Confirm direct referral', 'تأكيد الإحالة المباشرة')}</button>
                      <button type="button" className="btn btn-sm" onClick={() => reviewContract(m, 'rejected', null, exists)}>{L('Not a referral', 'ليست إحالة')}</button>
                    </div></div>) : (<div style={{ display: 'grid', gap: 4 }}><span className="muted">{contractAmbiguous(m.contractNo) ? L('The number matches more than one contract record, so it cannot be confirmed as a referral of one contract.', 'الرقم يطابق أكثر من سجل عقد فلا يمكن تأكيده إحالة لعقد بعينه.') : !exists ? L('The contract does not exist in the system, so it cannot be confirmed.', 'العقد غير موجود في النظام فلا يمكن تأكيده.') : L('Needs explicit evidence: a mention in the description cannot be confirmed; a document that explicitly states the contract itself is referred is required.', 'يلزم دليل صريح: لا يمكن تأكيد ذكر في الوصف؛ ويلزم مستند ينص صراحة على إحالة العقد نفسه.')}</span>
                    <div><button type="button" className="btn btn-sm" onClick={() => reviewContract(m, 'rejected', null, exists)}>{L('Not a referral', 'ليست إحالة')}</button></div></div>)) : null}
                </td>
              </tr>); })}</tbody>
          </table></div>
        </Section>
      )}

      {SHOW_INTERNAL_NOTES && (
      <Section id="facts" secondary title={L('Source data', 'بيانات المصدر')}>
        <div className="rp-tablewrap" tabIndex={0}><table aria-label={L('Source data', 'بيانات المصدر')}>
          <tbody>
            {[
              ['claimNo', L('Claim request number', 'رقم طلب المطالبة'), c.source?.claimNo, c.source?.claimNoRaw],
              ['enforcementNo', L('Enforcement number', 'رقم الإنفاذ'), c.source?.enforcementNo, c.source?.enforcementNoRaw],
              ['invoiceNo', L('Invoice number (field)', 'رقم الفاتورة (الحقل)'), c.source?.invoiceNo, null],
              ['claimDate', L('Claim date', 'تاريخ المطالبة'), c.source?.claimDate],
              ['createdAt', L('Request created', 'إنشاء الطلب'), c.source?.createdAt],
              ['raiseAt', L('Referred to enforcement', 'الرفع للتنفيذ'), c.source?.raiseAt],
              ['employeeName', L('Created by', 'منشئ الطلب'), c.source?.employeeName],
              ['executionType', L('Execution type', 'نوع التنفيذ'), c.source?.executionType],
              ['amountWords', L('Amount in words', 'المبلغ كتابة'), c.source?.amountWords]
            ].map(([k, label, v, raw]) => { const n = analyzeNotation(raw || (k === 'invoiceNo' ? v : '')); return (
              <tr key={k}><th scope="row" style={{ width: '34%', textAlign: 'start' }}>{label}</th>
                <td dir={['employeeName', 'executionType', 'amountWords'].includes(k) ? 'auto' : 'ltr'}>
                  {n.notation ? <><span dir="ltr">{raw || v}</span> <span className={`rv-tag ${n.exact ? 'rv-tag--ok' : 'rv-tag--bad'}`}>{n.exact ? L('scientific notation — all digits present', 'صيغة علمية — الأرقام كاملة') : L('scientific notation — digits missing, not relied on', 'صيغة علمية — أرقام ناقصة، لا يعتمد')}</span></>
                    : v ? String(v) : <span className="muted">—</span>}</td></tr>); })}
            <tr><th scope="row" style={{ textAlign: 'start' }}>{L('Debtor name', 'اسم المنفذ ضده')}</th><td>{B(c.debtorName) || '—'}{c.debtorId ? <span className="muted" dir="ltr"> · {c.debtorId}</span> : null} <span className="rv-tag">{L('demo value — the source gives only the type', 'قيمة تجريبية — المصدر لا يذكر إلا النوع')}</span></td></tr>
            <tr><th scope="row" style={{ textAlign: 'start' }}>{L('Contract', 'العقد')}</th><td>{contracts.length ? contracts.map((no, i) => <span key={no}>{i ? ' · ' : ''}<RecordLink to={contractPath(no)} dir="ltr">{no}</RecordLink></span>) : <span className="muted">{L('none', 'لا عقد')}</span>}</td></tr>
          </tbody>
        </table></div>
      </Section>
      )}

      {docs.length > 0 && (
      <Section id="documents" secondary title={L('Documents', 'المستندات')} count={docs.length}>
        <OrderDocuments order={c} rev={rev} onMessage={setMsg} focus={null} tick={tick} onChanged={() => setTick((x) => x + 1)} />
        {docs.some((d) => files[d.id] === false) && <div className="rp-limit rp-limit--warn" role="status">{L('Some original files are unavailable in this browser (for example after restoring a backup: backups keep the extracted evidence, provenance and link history but NOT the document files). Only extracted evidence remains for them; add the file again to view it — its identity (SHA-256) is checked first.', 'بعض الملفات الأصلية غير متاحة في هذا المتصفح (مثلا بعد استعادة نسخة احتياطية: تحتفظ النسخ بالأدلة المستخرجة والمصدر وسجل الروابط ولا تتضمن ملفات المستندات). لم يبق لها إلا الدليل المستخرج؛ أضف الملف مرة أخرى لعرضه — وتفحص بصمته (SHA-256) أولا.')}</div>}
      </Section>
      )}

    </div>
  );
}

function histDetail(h, L, B) {
  const d = h.detail || {}; const bits = [];
  if (h.note) bits.push(h.note);
  if (d.note) bits.push(`“${d.note}”`);
  if (d.appliedOrderStatus) bits.push(`${L('status applied', 'الحالة المعكوسة')}: ${B({ open: { en: 'Enforcement in progress', ar: 'قيد التنفيذ' }, suspended: { en: 'Suspended', ar: 'موقوف' }, closed: { en: 'Closed', ar: 'مغلق' } }[d.appliedOrderStatus] || { en: d.appliedOrderStatus, ar: d.appliedOrderStatus })}`);
  if (d.wasAppliedStatus) bits.push(`${L('status removed', 'الحالة المزالة')}: ${d.wasAppliedStatus}`);
  if (d.from && d.to) bits.push(`${d.from} → ${d.to}${d.invoices?.length ? ` (${d.invoices.length} ${L(d.invoices.length === 1 ? 'confirmed invoice follows this change' : 'confirmed invoices follow this change', 'فاتورة مؤكدة تتبعه')})` : ''}`);
  if (d.name) bits.push(d.name);
  if (Array.isArray(d.pages)) bits.push(`${L('pages', 'الصفحات')} ${d.pages.join(', ')}`); else if (typeof d.pages === 'number') bits.push(`${d.pages} ${L('page(s)', 'صفحة')}`);
  if (d.invoiceReferences != null) bits.push(`${d.invoiceReferences} ${L(d.invoiceReferences === 1 ? 'invoice reference' : 'invoice references', 'مرجع فاتورة')}`);
  if (d.origin) bits.push(B(ORIGIN_LABEL[d.origin] || { en: d.origin, ar: d.origin }));
  if (Array.isArray(d.conflicts) && d.conflicts.length) bits.push(`${L('conflicts', 'تعارضات')}: ${d.conflicts.join(', ')}`);
  if (Array.isArray(d.resolvedConflicts) && d.resolvedConflicts.length) bits.push(`${L('resolved by evidence', 'حسمت بدليل')}: ${d.resolvedConflicts.map((r) => r.conflict).join(', ')}`);
  return bits.join(' · ') || '—';
}

// the description with the numbers that were read as references highlighted
function highlight(text, raws) {
  if (!raws.length) return text;
  const esc = [...new Set(raws)].sort((a, b) => b.length - a.length).map((r) => r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = String(text).split(new RegExp(`(${esc.join('|')})`, 'gi'));
  return parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p));
}
