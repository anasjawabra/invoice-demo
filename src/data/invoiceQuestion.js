import { normText } from './textNorm';
import { interpret } from './reportIntents';

// The report builder answers aggregate questions. Do not present a general report
// as the answer to a request for a particular invoice or a ranked single invoice.
export function isIndividualInvoiceRequest(raw) {
  const s = normText(raw || '');
  if (!/(فاتوره|فواتير|\binvoices?\b)/i.test(s)) return false;
  // Counts and chart operations remain with the aggregate/chart interpreters.
  if (/\b(?:number|count|total)\s+of\s+(?:\w+\s+){0,4}invoices\b|\binvoice\s+counts?\b|(?:عدد|اعداد).{0,32}(?:الفواتير|فواتير)/i.test(s)) return false;
  const identity = /\binvoice\s+(?:number|id)\b|رقم الفاتوره|رقم ومبلغ|مبلغ ورقم/i.test(s);
  if (identity) return true;
  if (/\b(?:chart|graph|plot)\b|رسم|مخطط/i.test(s)) return false;
  const singleInvoice = /\binvoice\b|(?:^|\s)(?:ال)?فاتوره(?:\s|$|[؟?.,،])/i.test(s);
  return singleInvoice && /اعلي|اكبر|اقل|اصغر|\b(?:highest|largest|biggest|smallest|lowest|top)\b|which invoice/i.test(s);
}

export function invoiceSearchHref(scope = {}) {
  const query = new URLSearchParams();
  const amanah = Array.isArray(scope.amanah) ? (scope.amanah.length === 1 ? scope.amanah[0] : 'all') : scope.amanah || 'all';
  query.set('amanah', amanah);
  query.set('src', scope.source || 'all');
  if (scope.from && scope.to) { query.set('from', scope.from); query.set('to', scope.to); }
  if (scope.muni && scope.muni !== 'all' && amanah !== 'all') query.set('muni', scope.muni);
  query.set('sort', 'uncollected:desc');
  return `/collection?${query}`;
}

export const INVOICE_LOOKUP_LIMIT = {
  ar: 'لم يُجب هذا الطلب عن رقم الفاتورة أو مبلغها. التقارير الذكية الحالية تلخّص الإيرادات والتحصيل ولا تحدّد فاتورة بعينها. افتح قائمة الفواتير غير المحصّلة، وراجع نطاق التصفية ثم رتّب حسب المبلغ غير المحصّل من الأعلى إلى الأقل. يفتح الرابط أدناه البحث خلال الفترة والمصدر المحددين؛ وتبقى صلاحياتك مطبّقة.',
  en: 'This request has not answered the invoice number or amount. Smart reports currently summarise revenue and collection and cannot identify an individual invoice. Open the uncollected invoices list, check its filters and sort by unpaid amount, highest first. The link below opens the search for the selected period and source; your access permissions still apply.'
};

// Invoice lookup is handled before chart/report follow-ups. Ranking words are
// meaningful here even when the aggregate-report parser does not know them.
// Entity, date, source and access clarifications keep their normal safeguards.
export function interpretInvoiceRequest(text, prev, today, options = {}) {
  if (!isIndividualInvoiceRequest(text)) return null;
  let result = interpret(text, prev, today, options);
  if (result.kind === 'clarify' && result.unknownTerms?.length
      && result.unknownTerms.every((word) => /^(highest|largest|biggest|smallest|lowest|top|id)$/.test(word))) {
    result = interpret(text, prev, today, { ...options, noOffer: true });
  }
  if (result.noAccess || result.problems?.length || result.unapplied?.length
      || !['report', 'question', 'unsupported'].includes(result.kind)) return result;
  return { ...result, kind: 'unsupported', question: INVOICE_LOOKUP_LIMIT,
    searchHref: invoiceSearchHref(result.spec.scope), invoiceLookup: true };
}
