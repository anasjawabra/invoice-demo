// مصادر البيانات — the directory of the data sources the solution will read once each integration is connected. One card per source or Balady product; a card with several services lists them inside it (Balady is split into three cards: licences and others, tobacco fees, accommodation fees).
// Names and data types are the ones in the project's product catalogue (list of 21 Oct 2026, src/data/productCatalog.js) and the schemas received (e.g. the Furas schema: Investor, Contract, Payment). Nothing here says an
// integration is active, and no figure, record or integration status is shown. Tools and technologies (e.g. the data bank, the platform that carries other sources) are not sources and are not listed.
const BI = (ar, en) => ({ ar, en });

export const DATA_SOURCES = [
  { id: 'balady-licences', kind: 'invoices', name: BI('بلدي – الرخص وغيرها', 'Balady – Licences and others'), desc: BI('فواتير الرخص والخدمات البلدية، مع بيانات مساندة عن المكلّف والسجل التجاري.', 'Licence and municipal service invoices, with supporting payer and commercial register data.'),
    services: [BI('الرخص (التجارية والبناء)', 'Licences (commercial and construction)'), BI('الخدمات البلدية', 'Municipal services'), BI('بيانات مساندة: المكلّف والسجل التجاري', 'Supporting data: payer and commercial register')] },
  { id: 'balady-tobacco', kind: 'invoices', name: BI('بلدي – رسوم التبغ', 'Balady – Tobacco fees'), desc: BI('فواتير رسوم التبغ.', 'Tobacco fee invoices.'), services: [] },
  { id: 'balady-accommodation', kind: 'invoices', name: BI('بلدي – رسوم الإيواء', 'Balady – Accommodation fees'), desc: BI('فواتير رسوم الإيواء.', 'Accommodation fee invoices.'), services: [] },
  { id: 'furas', kind: 'invoices', name: BI('فرص', 'Furas'), desc: BI('فواتير الاستثمار وجداول الدفعات المرتبطة بالعقود والمستثمرين.', 'Investment invoices and payment schedules linked to contracts and investors.'), services: [] },
  { id: 'mumtathil', kind: 'invoices', name: BI('ممتثل', 'Mumtathil'), desc: BI('فواتير المخالفات والاعتراضات المرتبطة بها.', 'Violation invoices and their related objections.'), services: [] },
  { id: 'sanad', kind: 'supporting', name: BI('سند', 'Sanad'), desc: BI('أوامر التنفيذ وأرقام المراجع، ومرفقات أوامر التنفيذ.', 'Enforcement orders and reference numbers, and enforcement order attachments.'),
    services: [BI('البيانات المهيكلة', 'Structured data'), BI('المرفقات (ملفات PDF)', 'Attachments (PDF files)')] },
  { id: 'sadad', kind: 'supporting', name: BI('سداد', 'SADAD'), desc: BI('الفواتير المحالة للتنفيذ وأرقام السجلات التجارية المشطوبة.', 'Invoices referred for enforcement and struck-off commercial register numbers.'), services: [] },
  { id: 'tahseel', kind: 'supporting', name: BI('تحصيل', 'Tahseel'), desc: BI('بيانات الفواتير وبنودها ورمز الإيراد والمبلغ وحالة السداد.', 'Invoice and line-item data, revenue code, amount and payment status.'), services: [] },
  { id: 'efaa', kind: 'supporting', name: BI('إيفاء', 'Efaa'), desc: BI('الغرامات والجزاءات والإحالة للتنفيذ وحالته.', 'Fines, penalties, enforcement referral and its status.'), services: [] },
  { id: 'naqd', kind: 'supporting', name: BI('نقد (ساما)', 'Naqd (SAMA)'), desc: BI('المعاملات المالية ونشاط الحسابات.', 'Financial transactions and account activity.'), services: [] },
  { id: 'alshamel', kind: 'invoices', name: BI('تقرير الشامل', 'Alshamel Report'), desc: BI('فواتير رسوم الأراضي البيضاء غير المحصّلة.', 'Uncollected white-land fee invoices.'), services: [] }
];
// Keep invoice sources first; supporting integrations provide context for those invoices.
export const SOURCE_GROUPS = [
  { kind: 'invoices', title: BI('البيانات الأساسية — مصادر الفواتير', 'Primary Data — Invoice Sources'), desc: BI('المصادر الأساسية للفواتير التي تديرها المنصة.', 'The core sources of the invoices managed by IIM.') },
  { kind: 'supporting', title: BI('البيانات المساندة', 'Supporting Data') }
];
export const SOURCE_MESSAGE = BI('سيتم عرض البيانات عند الربط', 'Data will be displayed once the integration is connected.');
export function furasAvailability({ loading = false, error = null, dataset = null, connected = false } = {}) {
  const result = (state, ar, en) => ({ state, mode: dataset?.mode || null, message: BI(ar, en) });
  if (loading) return result('checking', 'جارٍ التحقق من توافر بيانات فرص.', 'Checking Furas data availability.');
  if (error) {
    if (error.status === 401 || error.status === 403) return result('denied', 'بيانات فرص غير متاحة ضمن صلاحياتك الحالية.', 'Furas data is not available within your current access.');
    if (error.body?.error === 'furas_unavailable') return result('unavailable', 'بيانات فرص المحلية غير مهيّأة؛ الربط المباشر غير مفعّل.', 'Local Furas data is not configured; the live integration is not enabled.');
    return result('error', 'تعذّر التحقق من توافر بيانات فرص. أعد المحاولة لاحقاً.', 'Furas data availability could not be checked. Try again later.');
  }
  const live = connected ? BI('الربط المباشر مفعّل.', 'The live integration is enabled.') : BI('الربط المباشر غير مفعّل.', 'The live integration is not enabled.');
  if (dataset?.mode === 'demo') return result('demo', `بيانات عقود فرص التجريبية متاحة محلياً؛ ${live.ar}`, `Local demo Furas contract data is available; ${live.en}`);
  if (dataset?.mode === 'api') return result('service', `بيانات فرص متاحة من خدمة البيانات؛ ${live.ar}`, `Furas data is available from the data service; ${live.en}`);
  if (dataset?.mode === 'local' || dataset?.extract) return result('local', `بيانات فرص متاحة من التصديرات المحلية؛ ${live.ar}`, `Furas data is available from local exports; ${live.en}`);
  return result('unavailable', 'لا تتوفر بيانات فرص في التهيئة الحالية؛ الربط المباشر غير مفعّل.', 'Furas data is not available in the current configuration; the live integration is not enabled.');
}
export const sourceAvailability = (id, state) => id === 'furas' ? furasAvailability(state).message : SOURCE_MESSAGE;
