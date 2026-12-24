import ListPanel from '../components/ListPanel';
import Select from '../components/ui/Select';
import React, { useMemo, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Pager from '../components/Pager';
import { useAsync } from '../utils/useAsync';
import { useRevenue } from '../context/RevenueContext';
import { useL } from '../utils/bi';
import { RecordLink, readListMemory, writeListMemory, useShouldRestore, useRestoreScroll } from '../utils/returnContext';
import { invoicePath, orderPath, contractPath } from '../utils/paths';
import { IntegrationNotice, PayStatusChip, OrderStatusChip, EnforcementChips, SOURCE_LABEL, CompletenessMarks } from '../components/revenue/EnforcementUI';
import { buildIndex } from '../data/relations';
import { orderExceptions, orderCompleteness, EXCEPTION_TYPES } from '../data/orderMatching';
import { reviewStatusOf, statusGroupCounts } from '../data/orderSummary';
import { useDocFiles } from '../components/record/PdfPreview';
import { amanahName } from '../data/catalog';
import OrdersView from './EnforcementOrders';
import { SourceKpis, AllView, EefaaView, DataSourceNote, ListToolbar, useListFilters } from '../components/revenue/EnforcementSources';
import { ScopeFilters } from '../components/filters';
import { referredFields, referredMatches } from '../components/filters/localPages';
import { useSourceRecords } from '../context/SourceRecordsContext';
import { Section } from '../components/record/RecordPage';
import { loadPreparedSamples, SIM_LABEL } from '../data/ocrSimulation';
import { SHOW_INTERNAL_NOTES } from '../data/uiFlags';
import '../styles/enforcement-lists.css';

const VIEWS = ['all', 'sanad', 'eefaa', 'eligible', 'invoices', 'contracts']; // (the old ?view=imports falls back to «الكل»: there is no upload any more)
const EXC_LABEL = {
  no_references: { en: 'Invoice numbers not identified — needs review', ar: 'لم تحدد أرقام الفواتير. يلزم إجراء مراجعة', def: { en: 'No invoice reference in the structured fields, the description, the notes or any document added. This is NOT «no related invoices».', ar: 'لا مرجع فاتورة في الحقول المهيكلة ولا الوصف ولا الملاحظات ولا أي مستند مضاف. وهذا ليس «لا فواتير مرتبطة».' } },
  corrupted_reference: { en: 'Corrupted invoice number (scientific notation)', ar: 'رقم فاتورة مشوه (صيغة علمية)', def: { en: 'The structured invoice number arrived as scientific notation (digits lost): it cannot be matched. The description or a document may carry the full number.', ar: 'وصل رقم الفاتورة المهيكل بصيغة علمية (ضاعت أرقامه): لا يمكن مطابقته. وقد يحمل الوصف أو مستند الرقم الكامل.' } },
  unresolved_references: { en: 'References not yet accounted for', ar: 'مراجع لم تحسم', def: { en: 'A reference was found (Sanad or document) that no link or decision accounts for.', ar: 'وجد مرجع (من سند أو مستند) لا يحسمه رابط أو قرار.' } },
  proposals_pending: { en: 'Proposals awaiting confirmation', ar: 'اقتراحات بانتظار التأكيد', def: { en: 'A proposed link has no effect until a person confirms it.', ar: 'الرابط المقترح بلا أثر حتى يؤكده شخص.' } },
  conflicts: { en: 'Conflicts unresolved by the evidence', ar: 'تعارضات لا يحسمها دليل', def: { en: 'The proposed link conflicts with the data. The debtor or Amanah may differ, or the invoice may have been issued after the order. No evidence resolves the conflict.', ar: 'رابط مقترح يتعارض مع البيانات (مدين آخر، أمانة أخرى، صدر بعد الأمر…) ولا دليل يحسمه.' } },
  unread_pages: { en: 'Document pages not read', ar: 'صفحات مستند لم تقرأ', def: { en: 'A document page has no text layer and no text was supplied for it (this system performs no OCR).', ar: 'صفحة مستند بلا طبقة نص ولم يزود نص لها (لا يجري هذا النظام OCR).' } },
  attachments_not_retrieved: { en: 'Attachments listed but not added', ar: 'مرفقات مدرجة لم تضف', def: { en: 'Sanad lists attachments that this system cannot retrieve (not connected). The invoices they name are not identified until the files are added by hand.', ar: 'تدرج سند مرفقات لا يستطيع هذا النظام جلبها (غير متصل). وتبقى الفواتير التي تذكرها غير محددة حتى تضاف الملفات يدويا.' } },
  contract_mention_unreviewed: { en: 'Contract mentioned, not reviewed', ar: 'عقد مذكور دون مراجعة', def: { en: 'A contract number appears in the description or a document. Confirm a direct referral only if you have supporting evidence.', ar: 'يظهر رقم عقد في الوصف أو مستند. والذكر وحده ليس إحالة مباشرة: يؤكد فقط بدليل داعم.' } },
  amount_difference: { en: 'Amount difference', ar: 'فرق في المبلغ', def: { en: 'The confirmed invoice total differs from the order amount. The system displays the difference without forcing a match.', ar: 'يختلف مجموع مبالغ الفواتير المؤكدة عن مبلغ الأمر. يعرض النظام الفرق دون فرض التطابق.' } },
  contract_level_only: { en: 'Contract-level request, invoices not identified', ar: 'طلب على مستوى العقد، فواتيره غير محددة', def: { en: 'Sanad names a contract number but no invoice; it is not spread over the contract’s invoices.', ar: 'تذكر سند رقم عقد دون فاتورة؛ ولا يوزع على فواتير العقد.' } }
};

// «إدارة أوامر التنفيذ» — the landing of enforcement management: clearly defined counts, then four views over the SAME relationships used everywhere else
// (orders · referred invoices · related contracts · matching-review exceptions). It owns no data of its own.
export default function EnforcementHome() {
  const rev = useRevenue();
  const { L, B, ar, sar, count: fmt } = useL();
  const [sp, setSp] = useSearchParams();
  const rawView = sp.get('view'); const view = rawView === 'orders' ? 'sanad' : VIEWS.includes(rawView) ? rawView : 'all'; // «orders» (older links) is the Sanad list
  const sr = useSourceRecords();
  const cases = rev.cases;
  const idx = useMemo(() => buildIndex(cases), [cases]);
  const comps = useMemo(() => cases.map((c) => { const comp = orderCompleteness(c); const ex = orderExceptions(c); return { c, ex, comp, review: reviewStatusOf(comp, c, ex) }; }), [cases]);
  const grp = useMemo(() => statusGroupCounts(cases), [cases]); const closedN = grp.closed;
  const inv = useMemo(() => { const r = { notClosed: 0, closedOnly: 0, ever: 0 }; for (const e of idx.values()) { if (e.current !== 'none') r.notClosed += 1; else if (e.closedOnly) r.closedOnly += 1; if (e.referredEver) r.ever += 1; } return r; }, [idx]);
  const scopeReq = useMemo(() => ({ amanah: rev.scopeEff.amanah, source: 'investment', from: '2000-01-01', to: rev.cfg.cutoff }), [rev.scopeEff.amanah, rev.cfg.cutoff]);
  const { data: cd } = useAsync(() => rev.data.contracts(scopeReq), [rev.data, scopeReq]);
  const contracts = useMemo(() => {
    const out = [];
    for (const k of cd?.cards || []) {
      const fact = (c) => (c.contractFacts || []).find((f) => f.contractNo === k.contractNo);
      const direct = cases.filter((c) => c.contractNo === k.contractNo || fact(c)?.direct);
      const mentioned = cases.filter((c) => !direct.includes(c) && fact(c)?.status === 'mentioned');
      const ids = k.invoiceIds || []; const referred = ids.filter((id) => idx.get(id)?.referredEver); const open = ids.filter((id) => idx.get(id)?.current && idx.get(id).current !== 'none');
      if (direct.length || mentioned.length || referred.length) out.push({ k, direct, mentioned, ids, referred, open });
    }
    return out;
  }, [cd, cases, idx]);
  const contractsMentioned = contracts.filter((x) => x.mentioned.length).length;
  // الفواتير القابلة للإحالة (D21): the count and the list come from the data service (overdue, uncollected, not excluded, complete data, no order yet)
  const eligReq = useMemo(() => ({ ...rev.scopeEff, from: '2000-01-01', to: rev.cfg.cutoff }), [rev.scopeEff, rev.cfg.cutoff]);
  const { data: eligRes } = useAsync(() => rev.data.list(eligReq, { filters: { eligible: true, allPeriods: true }, page: 0, pageSize: 1 }), [rev.data, eligReq, rev.dataVersion, cases]);
  const eligibleN = eligRes?.total ?? null;
  const contractsDirect = contracts.filter((x) => x.direct.length).length; const contractsWithInv = contracts.filter((x) => x.referred.length).length;
  const excCount = (t) => comps.filter((x) => x.ex.includes(t)).length;
  const needing = comps.filter((x) => x.review !== 'complete').length;
  const allDocs = useMemo(() => cases.flatMap((c) => c.docs || []), [cases]); const files = useDocFiles(allDocs.map((d) => d.id));
  const missing = allDocs.filter((d) => files[d.id] === false).length;
  const [samples, setSamples] = useState([]);
  useEffect(() => { let off = false; loadPreparedSamples().then((x) => { if (!off) setSamples(x); }); return () => { off = true; }; }, []);

  const go = (v, extra = {}) => setSp({ view: v, ...extra });
  const SOURCES_NAV = [['all', L('All enforcement orders', 'جميع أوامر التنفيذ'), null], ['sanad', L('Sanad requests', 'طلبات سند'), cases.length], ['eefaa', L('Efaa violations', 'مخالفات إيفاء'), sr.groups.length]]; // «الكل» carries NO number: Sanad requests and Eefaa violations are different units
  const RELATED_NAV = [['eligible', L('Invoices eligible for referral', 'الفواتير القابلة للإحالة'), eligibleN ?? 0], ['invoices', L('Referred invoices', 'الفواتير المحالة'), inv.ever], ['contracts', L('Related contracts', 'العقود ذات الصلة'), contracts.length]];
  const referral = RELATED_NAV.some(([key]) => key === view);
  const title = (referral ? RELATED_NAV : SOURCES_NAV).find(([key]) => key === view)[1];
  return (
    <div className="rp">
      <header className="rp-head"><div className="rp-titlebar"><div className="rp-title"><h1 className="page-title">{title}</h1>
        <div className="page-sub">{L('Sanad enforcement requests and Efaa violations, the invoices they refer to and what needs your review.', 'طلبات التنفيذ في سند ومخالفات إيفاء، والفواتير التي تشير إليها، وما يحتاج إلى مراجعتك.')}</div></div>
        <div className="ef-head-actions">
          <IntegrationNotice />
        </div></div></header>
      <DataSourceNote />
      {missing > 0 && <details className="ef-note ef-note--warn"><summary>{L(`Documents missing original files in this browser: ${missing}.`, `${missing} مستند بلا ملف أصلي في هذا المتصفح.`)} <b>{L('Details', 'تفاصيل')}</b></summary><div className="ef-note__body"><p role="status">{L(`Documents missing original files in this browser: ${missing}. Backups keep the extracted evidence only. Open the order to add the files again.`, `${missing} مستند بلا ملف أصلي في هذا المتصفح (تحتفظ النسخ الاحتياطية بالأدلة المستخرجة دون الملفات). افتح الأمر لإضافة الملف من جديد.`)}</p></div></details>}
      <LegacyRecords />

      <section aria-label={L('Summary', 'الملخص')}>
        <SourceKpis onGo={(v, extra) => go(v, extra)} />
        {SHOW_INTERNAL_NOTES && <div className="muted" style={{ fontSize: 12, marginBlockStart: 8 }}>{L('Requests and invoices are different units: the counts are not added together.', 'الطلبات والفواتير وحدتا عد مختلفتان: لا تجمع الأعداد معا.')}</div>}
        {SHOW_INTERNAL_NOTES && (<details className="oj-more" style={{ marginBlockStart: 8 }}>
          <summary>{L('Breakdown of the counts', 'تفاصيل الأعداد')}</summary>
          <div className="rp-tablewrap" tabIndex={0} style={{ marginBlockStart: 8 }}>
            <table aria-label={L('Counts', 'الأعداد')}>
              <thead><tr><th>{L('Unit', 'الوحدة')}</th><th>{L('Count', 'العدد')}</th><th className="num">{L('Number', 'العدد')}</th></tr></thead>
              <tbody>
                <tr><td>{L('Requests', 'طلبات')}</td><td>{L('Closed (the source text says «مغلق»)', 'مغلقة (نص الحالة في سند «مغلق»)')}</td><td className="num">{fmt(closedN)}</td></tr>
                <tr><td>{L('Requests', 'طلبات')}</td><td>{L('Not classified (the meaning of the other statuses is not confirmed)', 'غير مصنفة (معنى بقية الحالات غير مؤكد)')}</td><td className="num">{fmt(cases.length - closedN)}</td></tr>
                <tr><td>{L('Invoices', 'فواتير')}</td><td>{L('Referred with an open order', 'محالة ولها طلب غير مغلق')}</td><td className="num">{fmt(inv.notClosed)}</td></tr>
                <tr><td>{L('Invoices', 'فواتير')}</td><td>{L('Referred with all orders closed. The referral remains on record and payment status is assessed separately.', 'محالة وكل طلباتها مغلقة (تبقى الإحالة؛ والسداد يحكم عليه منفصلا)')}</td><td className="num">{fmt(inv.closedOnly)}</td></tr>
                <tr><td>{L('Contracts', 'عقود')}</td><td>{L('Directly referred / mentioned only / with referred invoices (overlapping groups)', 'محالة مباشرة / مذكورة فقط / بفواتير محالة (مجموعات متداخلة)')}</td><td className="num" dir="ltr">{contractsDirect} / {contractsMentioned} / {contractsWithInv}</td></tr>
                <tr><td colSpan={3} className="muted" style={{ fontSize: 12 }}>{L('A request can have several reasons for review, so the reasons below are not added together either.', 'قد يحمل الطلب الواحد أكثر من سبب للمراجعة، فلا تجمع الأسباب أدناه أيضا.')}</td></tr>
                {EXCEPTION_TYPES.map((k) => <tr key={k}><td>{L('Requests', 'طلبات')}</td><td>{B(EXC_LABEL[k])}</td><td className="num">{fmt(excCount(k))}</td></tr>)}
              </tbody>
            </table>
          </div>
        </details>)}
      </section>

      {(<div className="ef-nav">
          {referral ? <div className="ef-seg" role="group" aria-label={L('Enforcement orders', 'أوامر التنفيذ')}>
            {SOURCES_NAV.map(([k, label, n]) => <button key={k} type="button" className="ef-seg__b" aria-pressed={view === k} onClick={() => go(k)}>{label}{n != null && <span className="ef-seg__n" dir="ltr">{fmt(n)}</span>}</button>)}
          </div> : <nav className="ef-related" aria-label={L('Enforcement referrals', 'إحالات التنفيذ')}>
            <span className="ef-related__t">{L('Enforcement referrals', 'إحالات التنفيذ')}</span>
            {RELATED_NAV.map(([k, label, n]) => <button key={k} type="button" className="ef-rtab" aria-current={view === k ? 'page' : undefined} onClick={() => go(k)}>{label} <span className="rp-count" dir="ltr">{fmt(n)}</span></button>)}
          </nav>}
        </div>)}
      {view === 'all' && <AllView />}
      {view === 'sanad' && <OrdersView />}
      {view === 'eefaa' && <EefaaView />}
      {view === 'eligible' && <EligibleInvoices />}
      {view === 'invoices' && <ReferredInvoices idx={idx} />}
      {view === 'contracts' && <RelatedContracts items={contracts} />}

      {SHOW_INTERNAL_NOTES && (<Section id="samples" secondary title={L('Prepared demo samples', 'عينات العرض المعدة')} count={samples.length}
        note={<div className="rp-limit"><span className="rv-tag rv-tag--warn">{B(SIM_LABEL)}</span> {L('Each sample is a scanned-style document prepared for one demo request: open it, choose the sample in step 1, then analyse. A labelled simulation — not real OCR.', 'كل عينة مستند ممسوح معد لطلب واحد في العرض: افتحه واختر العينة في الخطوة 1 ثم حلل. محاكاة معلمة — وليست OCR حقيقيا.')}</div>}>
        <div className="rp-tablewrap" tabIndex={0}><table aria-label={L('Prepared samples', 'العينات المعدة')}>
          <thead><tr><th>{L('Scenario', 'السيناريو')}</th><th>{L('Request', 'الطلب')}</th><th>{L('What it shows', 'ما تظهره')}</th></tr></thead>
          <tbody>{samples.map((x) => { const c = cases.find((k) => k.enforceNum === x.orderNo); return <tr key={x.id}><td><b>{B(x.title)}</b></td><td><RecordLink to={orderPath(x.orderNo)} dir="ltr">{c?.source?.requestNo || x.orderNo}</RecordLink></td><td style={{ fontSize: 12 }}>{B(x.what)}</td></tr>; })}{!samples.length && <tr><td colSpan={3} className="muted">{L('No prepared samples are available.', 'لا توجد عينات معدة.')}</td></tr>}</tbody>
        </table></div>
      </Section>)}
    </div>
  );
}

// Records stored by an earlier build under a generated order id that was later renumbered are AMBIGUOUS: they were set aside (never applied). The person may restore one to an order they choose.
function LegacyRecords() {
  const rev = useRevenue(); const { L } = useL();
  const [target, setTarget] = useState({}); const [msg, setMsg] = useState(null);
  const ids = Object.keys(rev.legacyRecords || {}); if (!ids.length) return null;
  const targets = rev.cases.filter((c) => /^EN-6[0-2]\d{2}$/.test(c.enforceNum) && !c.hasUserWork);
  return (
    <details className="rp-limit rp-limit--warn" open>
      <summary><b>{L(`Saved records skipped because they use an old order number: ${ids.length}`, `${ids.length} سجل محفوظ بأرقام أوامر قديمة لم يطبق على أي أمر`)}</b></summary>
      <div style={{ fontSize: 13 }}>{L('Order numbers of the demo samples were renumbered after these were saved, so they cannot be matched to an order safely. Nothing was deleted. Restore a record only to the order you know it belongs to.', 'أعيد ترقيم بعض أوامر العرض بعد حفظ هذه السجلات، فلا يمكن ربطها بأمر بأمان. لم يحذف شيء. استعد السجل فقط إلى الأمر الذي تعرف أنه يخصه.')}</div>
      {msg && <div role="status" className={msg.ok ? 'rp-ok' : 'rp-bad'}>{msg.t}</div>}
      <ul style={{ margin: "8px 0 0", paddingInlineStart: 20 }}>{ids.map((id) => { const r = rev.legacyRecords[id]; const docs = Object.values(r.docs || {}); const links = Object.values(r.links || {}); return (
        <li key={id} style={{ marginBlockEnd: 8 }}><b dir="ltr">{id}</b> · {L(`Documents: ${docs.length} · Links: ${links.length}`, `${docs.length} مستند، ${links.length} رابط`)}{docs[0] ? <span dir="ltr" className="muted"> · {docs[0].name}</span> : null}
          <div className="oj-row" style={{ marginBlockStart: 4 }}><label style={{ fontSize: 12 }}>{L('Restore to', 'استعادة إلى')} <Select className="input" value={target[id] || ''} onChange={(e) => setTarget((m) => ({ ...m, [id]: e.target.value }))}><option value="">—</option>{targets.map((c) => <option key={c.enforceNum} value={c.enforceNum}>{c.source?.requestNo || ''} · {c.enforceNum}</option>)}</Select></label>
            <button type="button" className="btn btn-sm" disabled={!target[id] || !rev.canDo.enforcementReview} onClick={() => { const r = rev.enforcement.restoreLegacy(id, target[id]); setMsg(r.ok ? { ok: true, t: L('Restored.', 'تمت الاستعادة.') } : { ok: false, t: L('Could not restore (the order already has its own record).', 'تعذرت الاستعادة (للأمر سجل خاص به بالفعل).') }); }}>{L('Restore', 'استعادة')}</button></div></li>); })}</ul>
    </details>
  );
}

// «الفواتير القابلة للإحالة» — very important for the business: overdue invoices that can be referred to execution now.
function EligibleInvoices() {
  const rev = useRevenue(); const { L, ar, sar } = useL();
  const [page, setPage] = useState(0);
  const req = useMemo(() => ({ ...rev.scopeEff, from: '2000-01-01', to: rev.cfg.cutoff }), [rev.scopeEff, rev.cfg.cutoff]);
  const { data } = useAsync(() => rev.data.list(req, { filters: { eligible: true, allPeriods: true }, page, pageSize: 25, sort: { key: 'outstanding', dir: 'desc' } }), [rev.data, req, page, rev.dataVersion]);
  const rows = data?.rows || [];
  useRestoreScroll(rows.length > 0);
  return (
    <section className="rp-section ef-data-list" aria-label={L('Invoices eligible for referral', 'الفواتير القابلة للإحالة')}>
      {/* this list follows the SHARED revenue scope (Amanah, source, …) across all dates up to the cutoff: it is shown here so nothing narrows it invisibly */}
      <ScopeFilters primary={['amanah', 'source']} secondary={['municipality', 'invoiceOrigin', 'product', 'mainClass']} dateBasis="issue" onChange={() => setPage(0)} resultCount={<><b>{data?.total ?? '…'}</b> {L('invoices', 'فاتورة')}</>} />
      {SHOW_INTERNAL_NOTES && <div className="rp-limit">{L('Overdue, uncollected invoices that are not excluded or cancelled, have complete data and no enforcement order yet. They can be referred now.', 'فواتير متأخرة وغير محصلة، غير مستبعدة ولا ملغاة، بياناتها مكتملة، وليس لها أمر تنفيذ بعد. يمكن إحالتها الآن.')}</div>}
      <ListPanel>
      <div className="rp-tablewrap" tabIndex={0}><table aria-label={L('Invoices eligible for referral', 'الفواتير القابلة للإحالة')}>
        <thead><tr><th>{L('Invoice number', 'رقم الفاتورة')}</th><th>{L('Amanah / entity', 'الأمانة / الجهة')}</th><th>{L('Product', 'اسم المنتج')}</th><th className="num">{L('Amount', 'المبلغ')}</th><th>{L('Due date', 'تاريخ الاستحقاق')}</th><th className="num">{L('Days overdue', 'أيام التأخر')}</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}><td><RecordLink to={invoicePath(r.id)} dir="ltr"><b>{r.id}</b></RecordLink></td><td>{ar ? r.amanahAr : r.amanahEn}</td><td>{ar ? r.productAr : r.productEn}</td><td className="num" dir="ltr">{sar(r.outstanding)}</td><td dir="ltr">{r.dueDate}</td><td className="num">{r.daysOverdue}</td></tr>
        ))}
        {!rows.length && <tr><td colSpan={6} className="muted">{L('No invoice is eligible for referral in this scope.', 'لا فواتير قابلة للإحالة في هذا النطاق.')}</td></tr>}</tbody>
      </table></div>
      <Pager page={page} total={data?.total ?? 0} size={25} onPage={setPage} />
      </ListPanel>
    </section>
  );
}

function ReferredInvoices({ idx }) {
  const rev = useRevenue(); const { L, B, sar } = useL();
  const restore = useShouldRestore(); const mem = useMemo(() => readListMemory('enf-invoices', restore) || {}, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [page, setPage] = useState(mem.page ?? 0);
  useEffect(() => { writeListMemory('enf-invoices', { page }); }, [page]);
  const fields = useMemo(() => referredFields(), []);
  const F = useListFilters('invoices', fields, () => setPage(0)); const fv = F.values;
  const all = useMemo(() => [...idx.entries()].filter(([, e]) => e.referredEver).map(([id, e]) => ({ id, e })).filter((x) => referredMatches(x.id, x.e, fv)).sort((a, b) => a.id.localeCompare(b.id)), [idx, fv]);
  const view = all.slice(page * 25, (page + 1) * 25); const key = view.map((x) => x.id).join('|');
  const { data } = useAsync(() => (view.length ? rev.enforcement.resolve(view.map((x) => ({ kind: 'invoice_id_exact', value: x.id }))) : Promise.resolve({ results: [] })), [key, rev.dataVersion]);
  const by = useMemo(() => new Map((data?.results || []).map((r) => [r.ref.value, r.candidates[0]])), [data]);
  useRestoreScroll(view.length > 0);
  return (
    <section className="rp-section ef-data-list" aria-label={L('Referred invoices', 'الفواتير المحالة')}>
      {SHOW_INTERNAL_NOTES && <div className="rp-limit">{L('Invoices with at least one CONFIRMED order. Payment status and remaining balance are the invoice’s own; the enforcement columns are separate.', 'فواتير عليها أمر مؤكد واحد على الأقل. حالة السداد والمتبقي من الفاتورة نفسها؛ وأعمدة التنفيذ منفصلة.')}</div>}
      <ListToolbar fields={fields} values={fv} onChange={F.set} onClear={F.clear} onQ={(x) => F.set({ q: x })} qPlaceholder="177-2200000123" count={<><b>{all.length}</b> {L('invoices', 'فاتورة')}</>} />
      <ListPanel>
      <div className="rp-tablewrap" tabIndex={0}><table aria-label={L('Referred invoices', 'الفواتير المحالة')}>
        <thead><tr><th>{L('Invoice', 'الفاتورة')}</th><th>{L('Payer', 'الدافع')}</th><th>{L('Payment status', 'حالة السداد')}</th><th className="num">{L('Remaining', 'المتبقي')}</th><th>{L('Enforcement status', 'حالة التنفيذ')}</th><th>{L('Orders', 'الأوامر')}</th></tr></thead>
        <tbody>{view.map(({ id, e }) => { const k = by.get(id); return (
          <tr key={id}>
            <td><RecordLink to={invoicePath(id)} dir="ltr"><b>{id}</b></RecordLink><div className="muted" style={{ fontSize: 12 }}>{k ? B(SOURCE_LABEL[k.source] || { en: k.source, ar: k.source }) : ''}</div></td>
            <td dir="auto">{k ? B(k.payerName) : '…'}</td>
            <td>{k ? <PayStatusChip status={k.paymentStatus} /> : '…'}</td><td className="num" dir="ltr">{k ? sar(k.outstanding) : ''}</td>
            <td><EnforcementChips enf={e} /></td>
            <td style={{ fontSize: 12 }}>{e.confirmed.map((o) => <div key={o.enforceNum}><RecordLink to={orderPath(o.enforceNum)} dir="ltr">{o.enforceNum}</RecordLink> <OrderStatusChip status={o.orderStatus} /></div>)}</td>
          </tr>); })}
          {!view.length && <tr><td colSpan={6} className="muted">{L('No invoice matches.', 'لا فاتورة مطابقة.')} {idx.size > 0 && <button type="button" className="rv-link" onClick={F.clear}>{L('Clear filters', 'مسح التصفية')}</button>}</td></tr>}</tbody>
      </table></div>
      <Pager page={page} total={all.length} size={25} onPage={setPage} />
      </ListPanel>
    </section>
  );
}

function RelatedContracts({ items }) {
  const rev = useRevenue(); const { L, B, ar, sar, short } = useL();
  const am = rev.scopeEff.amanah; const amLabel = Array.isArray(am) ? am.map((k) => amanahName(k, ar)).join(', ') : am !== 'all' ? amanahName(am, ar) : '';
  const [page, setPage] = useState(0);
  const view = items.slice(page * 25, (page + 1) * 25);
  return (
    <section className="rp-section ef-data-list" aria-label={L('Related contracts', 'العقود ذات الصلة')}>
      {amLabel && <div className="ft-notice" role="status">{L(`Limited to the Amanah selected in the platform scope: ${amLabel}.`, `مقيدة بالأمانة المختارة في نطاق المنصة: ${amLabel}.`)} <button type="button" className="rv-link" onClick={() => rev.setAmanah('all')}>{L('Clear filters', 'مسح التصفية')}</button></div>}
      {SHOW_INTERNAL_NOTES && <div className="rp-limit">{L('Three different facts, never merged: «mentioned» (an order’s text or a document names the contract, unreviewed); «directly referred» (Sanad’s structured field, or a mention a reviewer confirmed from a document); «invoices referred» (the contract’s own invoices that carry a confirmed order). None implies another, and a contract is never linked by an amount or a payer name.', 'ثلاث حقائق مختلفة لا تدمج: «مذكورة» (نص أمر أو مستند يذكر العقد دون مراجعة)؛ و«محالة مباشرة» (حقل سند المهيكل أو ذكر أكده مراجع من مستند)؛ و«فواتير محالة» (فواتير العقد نفسه التي عليها أمر مؤكد). لا تدل إحداها على أخرى، ولا يربط عقد بمبلغ أو اسم دافع.')}</div>}
      <ListPanel>
      <div className="rp-tablewrap" tabIndex={0}><table aria-label={L('Related contracts', 'العقود ذات الصلة')}>
        <thead><tr><th>{L('Contract', 'العقد')}</th><th>{L('Tenant', 'المستأجر')}</th><th>{L('Order and contract', 'الأمر والعقد')}</th><th>{L('Invoices referred', 'فواتير محالة')}</th></tr></thead>
        <tbody>{view.map(({ k, direct, mentioned, ids, referred, open }) => (
          <tr key={k.contractNo}>
            <td><RecordLink to={contractPath(k.contractNo)} dir="ltr"><b>{k.contractNo}</b></RecordLink><div className="muted" style={{ fontSize: 12 }}>{amanahName(k.amanahEn, ar)}</div></td>
            <td dir="auto">{ar ? k.tenantAr : k.tenantEn}</td>
            <td style={{ fontSize: 12 }}>{direct.length ? direct.map((c) => <div key={c.enforceNum}><RecordLink to={orderPath(c.enforceNum)} dir="ltr">{c.enforceNum}</RecordLink> <OrderStatusChip status={c.orderStatus} /> <span className="rv-tag rv-tag--ok">{L('directly referred', 'محال مباشرة')}</span></div>) : <span className="muted">{L('no direct referral', 'لا إحالة مباشرة')}</span>}{mentioned.map((c) => <div key={c.enforceNum}><RecordLink to={orderPath(c.enforceNum)} dir="ltr">{c.enforceNum}</RecordLink> <OrderStatusChip status={c.orderStatus} /> <span className="rv-tag rv-tag--warn">{L('mentioned only — review', 'مذكور فقط — مراجعة')}</span></div>)}</td>
            <td style={{ fontSize: 12 }}>{referred.length ? <><b>{referred.length}</b> {L('of', 'من')} {ids.length} {L('invoiced installments', 'دفعات مفوترة')}{open.length ? <> · {open.length} {L('with an open order', 'بأمر مفتوح')}</> : null}</> : <span className="muted">{L(`none of ${ids.length}`, `لا شيء من ${ids.length}`)}</span>}</td>
          </tr>))}
          {!view.length && <tr><td colSpan={4} className="muted">{L('No contracts have been referred directly or through their invoices.', 'لا عقد محال مباشرة أو عبر فواتيره.')}</td></tr>}</tbody>
      </table></div>
      <Pager page={page} total={items.length} size={25} onPage={setPage} />
      </ListPanel>
    </section>
  );
}

void Link;
