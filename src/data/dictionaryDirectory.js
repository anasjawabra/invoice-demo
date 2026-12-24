// «قاموس المقاييس والمصطلحات» — the entries of the directory and their detail pages. Definitions, formulas and caveats come from metricDictionary.js (the approved definitions, unchanged);
// this file adds the short card text and the long-form detail (inputs, steps, aggregation, special cases, where each is used). The schema mappings come from dictionarySchema.js (generated from the
// project's semantic-layer specification). No number is calculated here: the page explains the rules and shows no live KPI value. Wording that no source confirms is not written.
import { metricEntries, categoryOf, PLANNING_CATEGORY } from './metricDictionary';
import { DICTIONARY_SCHEMA } from './dictionarySchema';
import { PLANNING_METRICS } from './planningMetricDocs';

const BI = (ar, en) => ({ ar, en });
const P = {
  dash: { to: '/insights-2', label: BI('قمرة القيادة', 'Leadership cockpit') },
  coll: { to: '/collection', label: BI('قائمة الفواتير غير المحصّلة', 'Uncollected invoices list') },
  inv: { to: '/invoices', label: BI('قائمة الفواتير المحصّلة', 'Collected invoices list') },
  plan: { to: '/planning', label: BI('تخطيط إيرادات التحصيل', 'Collection Revenue Planning') },
  smart: { to: '/smart-reports', label: BI('التقارير الذكية', 'Smart reports') },
  excl: { to: '/exclusions', label: BI('إدارة الاستبعادات', 'Exclusions management') }
};
// the role of each source system for a metric (what it contributes) — generic roles; the schema table below lists the columns
export const SOURCE_ROLE = {
  tahseel: BI('الفواتير والمبالغ وحالات الدفع والإلغاء', 'Invoices, amounts, payment and cancellation status'),
  sadad: BI('أرقام السداد وتأكيد الدفع', 'SADAD bill numbers and payment confirmation'),
  efaa: BI('حالة الغرامات والإحالة للتنفيذ', 'Fines status and enforcement referral'),
  'cr-view': BI('حالة السجل التجاري (المشطوب)', 'Commercial register status (struck off)'),
  furas: BI('عقود الاستثمار والدفعات', 'Investment contracts and installments')
};

// per metric: brief card text, inputs, steps, aggregation, date basis, inclusions / exclusions, special cases, where it is used
const D = {
  gross: { brief: BI('قيمة الفواتير الصادرة في الفترة قبل أي استبعاد.', 'Value of the invoices issued in the period, before any exclusion.'),
    inputs: [[BI('بند تحصيل', 'Tahseel charge'), BI('حصة الوزارة بعد فصل الجهات الخارجية والضريبة', 'Ministry allocation excluding external shares and VAT')]],
    steps: [BI('حدد تاريخ الإنشاء ثم راجع مجموع البنود مقابل الفاتورة.', 'Select the creation period and reconcile lines to the header.'), BI('اجمع حصص الوزارة مع إيراد الإسكان تحت الديوان.', 'Sum ministry shares including housing under Diwan.')],
    aggregation: BI('على مستوى الفاتورة، ثم تُجمع حسب الفترة والأمانة والمصدر. قابل للجمع عبر الفترات والجهات.', 'Per invoice, then summed by period, Amanah and source. Additive across periods and entities.'),
    notes: [BI('تدخل التسويات المعتمدة داخل الإجمالي ولا تُخصم مرة ثانية.', 'Approved adjustments are inside the total and never deducted again.'), BI('الفاتورة تُحسب مرة واحدة مهما تعددت أسطرها أو أسباب استبعادها.', 'An invoice counts once however many lines or exclusion reasons it has.')],
    used: [P.dash, P.smart], schemaNote: null },
  adjustments: { brief: BI('إشعارات دائنة وتخفيضات معتمدة، مشمولة أصلاً في إجمالي المفوتر.', 'Approved credit notes and reductions, already inside gross billed.'),
    inputs: [[BI('التسوية المعتمدة', 'Approved adjustment'), BI('مبلغ سالب مؤرخ حتى تاريخ القطع', 'A negative amount dated up to the cutoff')]],
    steps: [BI('اجمع التسويات المعتمدة المؤرخة حتى تاريخ القطع.', 'Sum the approved adjustments dated up to the cutoff.'), BI('لا تخصمها مرة ثانية من أي مقياس آخر.', 'Do not deduct them again from any other metric.')],
    aggregation: BI('مبلغ مجمّع لكل فترة؛ يُعرض للتوضيح فقط لأنه داخل إجمالي المفوتر.', 'An amount per period, shown for explanation only because it is inside gross billed.'),
    notes: [BI('تعريف «التسوية المعتمدة» في مواصفات المصدر غير موثّق بعد.', 'The specification records no source definition of «approved adjustment» yet.')], used: [P.dash], schemaNote: null },
  cancelled: { brief: BI('فواتير حالتها «ملغاة» في المصدر؛ تُخصم مرة واحدة وتأخذ الأسبقية على الاستبعاد.', 'Invoices cancelled in the source; deducted once and ahead of any exclusion.'),
    inputs: [[BI('حالة الفاتورة', 'Invoice status'), BI('ملغاة في المصدر', 'Cancelled in the source')], [BI('المتبقي بعد المحصّل', 'Remaining after receipts'), BI('ما بقي من قيمة الفاتورة الملغاة', 'What is left of the cancelled invoice')], [BI('تاريخ الإلغاء', 'Cancellation date'), BI('يجب أن يكون ≤ تاريخ القطع', 'Must be ≤ the cutoff')]],
    steps: [BI('حدّد الفواتير الملغاة بتاريخ إلغاء ≤ تاريخ القطع.', 'Select invoices cancelled on or before the cutoff.'), BI('خذ المتبقي على كل فاتورة بعد المبلغ المحصل.', 'Take the remaining amount of each after receipts.'), BI('اجمع.', 'Sum.')],
    aggregation: BI('على مستوى الفاتورة، قابل للجمع.', 'Per invoice; additive.'), notes: [BI('الفاتورة الملغاة تبقى ملغاة ولو أُحيلت للتنفيذ، ويُعلَّم التعارض للمراجعة.', 'A cancelled invoice stays cancelled even if referred to enforcement; the disagreement is flagged.'), BI('الملغاة التي لها سبب استبعاد تُخصم مرة واحدة.', 'A cancelled invoice that also has an exclusion reason is deducted once.')],
    used: [P.dash], schemaNote: null },
  exclusions: { brief: BI('الجزء من إجمالي المفوتر المخصوم مرة واحدة: الملغاة + المستبعدة بقاعدة معتمدة.', 'The part of gross billed removed once: cancelled + rule-excluded invoices.'),
    inputs: [[BI('الفواتير الملغاة', 'Cancelled invoices'), BI('تُخصم أولاً', 'Deducted first')], [BI('سبب الاستبعاد المعتمد', 'Approved exclusion reason'), BI('سبب رئيسي واحد لكل فاتورة بحسب أسبقية المحرك', 'One primary reason per invoice, by engine precedence')]],
    steps: [BI('اخصم الفواتير الملغاة.', 'Deduct the cancelled invoices.'), BI('لكل فاتورة غير ملغاة، طبّق قواعد الاستبعاد المعتمدة واختر سببها الرئيسي الواحد.', 'For each other invoice, apply the approved exclusion rules and keep its one primary reason.'), BI('اجمع المبلغ المستبعد دون تكرار.', 'Sum the excluded amount without repeats.')],
    aggregation: BI('على مستوى الفاتورة × السبب الرئيسي؛ المجموع = إجمالي المفوتر − صافي المفوتر.', 'Per invoice × primary reason; the total equals gross billed − net billed.'),
    notes: [BI('الاستبعاد لا يعني أن المبلغ غير قابل للتحصيل.', 'Exclusion never means uncollectible.'), BI('لا تُخصم الاستبعادات مجدداً من صافي المفوتر أو غير المحصّل.', 'Exclusions are never deducted again from net billed or uncollected.'), BI('تنطبق الاستبعادات على الفواتير غير المحصّلة، والمحصّل على فاتورة لا يُستبعد.', 'Exclusions apply to uncollected amounts; a collected invoice is never excluded.')],
    used: [P.excl, P.coll, P.dash], rules: true, schemaNote: null },
  net: { brief: BI('إجمالي المفوتر بعد خصم الاستبعادات مرة واحدة — أساس نسبة التحصيل.', 'Gross billed less exclusions, once — the base of the collection rate.'),
    inputs: [[BI('إجمالي المفوتر', 'Gross billed'), BI('المقياس الأول', 'The first metric')], [BI('الاستبعادات', 'Exclusions'), BI('تُخصم مرة واحدة', 'Deducted once')]],
    steps: [BI('احسب إجمالي المفوتر للفترة.', 'Compute gross billed for the period.'), BI('اخصم الاستبعادات (الملغاة + المستبعدة).', 'Subtract exclusions (cancelled + rule-excluded).'), BI('تحقق: الصافي = المحصّل + غير المحصّل.', 'Check: net = collected + uncollected.')],
    aggregation: BI('قابل للجمع عبر الفترات والجهات؛ لا يُتوسَّط.', 'Additive across periods and entities; never averaged.'),
    notes: [BI('صافي المفوتر ليس الرصيد القائم: الأول تدفق لفترة إصدار والثاني رصيد قائم في تاريخ القطع.', 'Net billed is not the standing balance: the first is a flow for an issue period, the second a balance at the cutoff.')], used: [P.dash, P.smart], schemaNote: null },
  collected: { brief: BI('المبلغ المحصّل ضمن صافي المفوتر على فواتير الفترة حتى التاريخ المرجعي.', 'Amount collected within net billed on the period\'s invoices up to the reference date.'),
    inputs: [[BI('تاريخ التسوية','Reconciliation date'),BI('المبلغ المسوى للوزارة','Settled ministry share')]],
    steps: [BI('احسب المبالغ المسواة حتى تاريخ القطع على فواتير الفترة.', 'Count reconciled amounts through the cutoff on the issue cohort.')],
    aggregation: BI('حسب بند الإيراد والجهة المستفيدة.', 'By charge and beneficiary.'), notes: [BI('تبقى الدفعات المؤكدة قبل التسوية منفصلة.', 'Keep confirmed payments in transit separate.')],
    used: [P.dash, P.inv, P.smart], schemaNote: null },
  uncollected: { brief: BI('الجزء من صافي المفوتر الذي لم يُحصَّل حتى التاريخ المرجعي، لفواتير الفترة.', 'The part of net billed not collected at the reference date, for the period\'s invoices.'),
    inputs: [[BI('صافي المفوتر', 'Net billed'), BI('أساس الفترة', 'The period base')], [BI('المحصّل', 'Collected'), BI('ضمن صافي المفوتر', 'Within net billed')]],
    steps: [BI('اطرح المحصل والمدفوع بانتظار التسوية من صافي المفوتر.', 'Subtract receipts and confirmed pending payments from net billed.')], aggregation: BI('حسب فترة الإصدار.', 'By issue period.'),
    notes: [BI('هو تدفق لفترة الإصدار، وليس الرصيد القائم.', 'A flow for the issue period, not the standing balance.')], used: [P.coll, P.dash, P.smart], schemaNote: null },
  netUncollected: { brief: BI('رصيد الفواتير الصادرة حتى تاريخ القطع ولم تُسدَّد، بعد استبعاد الملغاة والمستبعدة.', 'Balance of invoices issued up to the cutoff and still unpaid, after removing cancelled and excluded ones.'),
    inputs: [[BI('الفواتير القائمة','Active invoices'),BI('حصص الوزارة غير المسددة','Unpaid ministry shares')]],
    steps: [BI('احسب المتبقي بعد سداد المستفيد والإلغاءات والاستبعادات السارية دون تكرار.', 'Deduct confirmed payer credits, cancellations and effective exclusions once.')],
    aggregation: BI('رصيد في تاريخ القطع: لا يُجمع عبر تواريخ مختلفة.', 'A balance at the cutoff: never summed across dates.'), notes: [BI('يشمل ما لم يحن استحقاقه ويُفصل عن المتأخر.', 'Includes not-yet-due amounts, shown apart from arrears.'), BI('كل ما صدر حتى تاريخ القطع، بغض النظر عن الفترة المحددة.', 'Everything issued up to the cutoff, whatever period is selected.')], used: [P.dash], schemaNote: null },
  overdue: { brief: BI('جزء الرصيد القائم الذي تجاوز تاريخ استحقاقه (مع فترة السماح).', 'The part of the standing balance past its due date (grace included).'),
    inputs: [[BI('المتبقي', 'Remaining amount'), BI('غير المسدد من الفاتورة', 'The unpaid part of the invoice')], [BI('تاريخ الاستحقاق', 'Due date'), BI('يُقارَن بتاريخ القطع', 'Compared with the cutoff')], [BI('فترة السماح', 'Grace period'), BI('تُضاف إلى الاستحقاق', 'Added to the due date')]],
    steps: [BI('حدّد الفواتير المفتوحة غير المستبعدة.', 'Take open, non-excluded invoices.'), BI('احتفظ بما تاريخ استحقاقه + السماح < تاريخ القطع.', 'Keep those with due date + grace < cutoff.'), BI('اجمع المتبقي.', 'Sum the remaining amount.')],
    aggregation: BI('رصيد في تاريخ القطع: لا يُجمع عبر تواريخ مختلفة.', 'A balance at the cutoff: never summed across dates.'), notes: [BI('الأقساط المستقبلية ليست متأخرات.', 'Future installments are never arrears.'), BI('تعريف فترة السماح غير محسوم في المصادر (انظر مصطلح «فترة السماح»).', 'The grace-period definition is unresolved in the sources (see the «Grace period» term).')], used: [P.dash, P.coll], schemaNote: null },
  notYetDue: { brief: BI('مفوتر ولم يحن استحقاقه؛ جزء من الرصيد القائم وليس متأخراً.', 'Invoiced but not yet due; part of the standing balance but not overdue.'),
    inputs: [[BI('المتبقي', 'Remaining amount'), BI('غير المسدد من الفاتورة', 'The unpaid part of the invoice')], [BI('تاريخ الاستحقاق', 'Due date'), BI('≥ تاريخ القطع', '≥ the cutoff')]],
    steps: [BI('حدّد الفواتير المفتوحة غير المستبعدة.', 'Take open, non-excluded invoices.'), BI('احتفظ بما تاريخ استحقاقه ≥ تاريخ القطع.', 'Keep those with due date ≥ cutoff.'), BI('اجمع المتبقي.', 'Sum the remaining amount.')],
    aggregation: BI('رصيد في تاريخ القطع: لا يُجمع عبر تواريخ مختلفة.', 'A balance at the cutoff: never summed across dates.'), notes: [BI('مع المتأخر يساوي الرصيد القائم.', 'Together with overdue it equals the standing balance.')], used: [P.dash], schemaNote: null },
  collectedOverNet: { brief: BI('المحصّل ÷ صافي المفوتر × 100 ضمن النطاق والفترة نفسيهما.', 'Collected ÷ net billed × 100 for the same scope and period.'),
    inputs: [[BI('المحصّل', 'Collected'), BI('البسط', 'Numerator')], [BI('صافي المفوتر', 'Net billed'), BI('المقام — بعد الاستبعاد', 'Denominator — after exclusions')]],
    steps: [BI('احسب المحصّل وصافي المفوتر لنفس النطاق والفترة.', 'Compute collected and net billed for the same scope and period.'), BI('اقسم المحصّل على الصافي واضرب في 100.', 'Divide collected by net and multiply by 100.')],
    aggregation: BI('النسبة الإجمالية = مجموع المحصّل ÷ مجموع الصافي، لا متوسط نسب الجهات. تُحسب من المجاميع على أي مستوى.', 'The overall rate is Σ collected ÷ Σ net, never an average of entity rates; it is recomputed from sums at any level.'),
    notes: [BI('إذا كان الصافي صفراً: «غير متاحة» ولا تُعرض صفراً.', 'If net billed is zero: «Not available», never shown as 0.'), BI('المقام هو صافي المفوتر. أي نسبة أخرى تُبنى على إجمالي المفوتر يجب أن تُعنوَن بمقامها صراحة.', 'The denominator is net billed. Any rate built on gross billed must say so in its label.'), BI('أساس التاريخ: فواتير صادرة في الفترة، والمحصّل حتى تاريخ القطع.', 'Date basis: invoices issued in the period, collected up to the cutoff.')], used: [P.dash, P.inv, P.smart], schemaNote: null },
  revenueAppropriation: { brief: BI('المبلغ المفترض تحصيله في العام المالي مقابل نفقات الأبواب 1–3، بعد التعديل.', 'The amount expected to be collected in the fiscal year against chapters 1–3, after adjustment.'),
    inputs: [[BI('الاعتماد بعد التعديل', 'Appropriation after adjustment'), BI('مُدخل من وزارة المالية، لا يُحسب من الفواتير', 'An input from the Ministry of Finance, not calculated from invoices')]],
    steps: [BI('يُدخل المبلغ لكل عام مالي (1 يناير – 31 ديسمبر).', 'The amount is entered per fiscal year (1 January – 31 December).')], aggregation: BI('مبلغ سنوي لكل جهة.', 'An annual amount per entity.'),
    notes: [BI('لا يوجد مستهدف دون اعتماد موجب صالح: لا تُحتسب نسبة ولا يُعدّ التحصيل الصفري نجاحاً.', 'No target exists without a valid positive appropriation: no rate is calculated and zero collection is never success.'), BI('الأرقام في هذا العرض توضيحية.', 'Its figures in this demo are illustrative.')], used: [P.plan], schemaNote: BI('مُدخل من وزارة المالية؛ لا يوجد مخطط موثّق لمحتوى منصة «إرادة» في وثائق المشروع.', 'An input from the Ministry of Finance; the project documents state no schema for the content of the Ministry of Finance platform.') },
  targetCollection: { brief: BI('المحصل بتاريخ السداد ÷ الاعتماد مقابل الإيراد بعد التعديل.', 'Collected by payment date ÷ revenue appropriation after adjustment.'),
    inputs: [[BI('المحصل', 'Collected'), BI('مدفوعات تحصيل بتاريخ السداد على أي فاتورة حتى تاريخ التقرير', 'Tahseel payments by payment date, on any invoice, to the reporting date')], [BI('الاعتماد بعد التعديل', 'Appropriation after adjustment'), BI('المقام', 'Denominator')]],
    steps: [BI('اجمع المدفوعات بتاريخ السداد من بداية العام حتى تاريخ التقرير.', 'Sum payments by payment date from the start of the year to the reporting date.'), BI('اقسمها على الاعتماد بعد التعديل.', 'Divide by the appropriation after adjustment.')],
    aggregation: BI('نسبة لكل جهة؛ تُحسب من المجاميع ولا تُتوسَّط.', 'A ratio per entity, recomputed from sums, never averaged.'),
    notes: [BI('المستهدف موزع بالتساوي على 12 شهرا وفق توجيه الأعمال، والخطة المحفوظة مسودة وليست معتمدة.', 'The target is spread equally over 12 months per business direction; a saved plan is a draft, not approved.'), BI('أساس تاريخ السداد، وهو غير «المحصل» على فواتير الفترة.', 'Payment-date basis, different from «collected on the period\'s invoices».'), BI('لا اعتماد موجب صالح: لا تحتسب نسبة.', 'No valid positive appropriation: no rate is calculated.')], used: [P.plan], schemaNote: null },
  remainingToTarget: { brief: BI('الجزء من الاعتماد الذي لم يُحصَّل بعد؛ يساوي صفراً عند تحقق المستهدف.', 'The part of the appropriation not yet collected; zero once the target is reached.'),
    inputs: [[BI('الاعتماد بعد التعديل', 'Appropriation after adjustment'), BI('المبلغ السنوي', 'The annual amount')], [BI('المحصل', 'Collected'), BI('بتاريخ السداد حتى تاريخ التقرير', 'By payment date to the reporting date')]],
    steps: [BI('اطرح المحصّل من الاعتماد.', 'Subtract collected from the appropriation.'), BI('إن كانت النتيجة سالبة فالمتبقي صفر.', 'If the result is negative the remainder is zero.')], aggregation: BI('قابل للجمع عبر الجهات.', 'Additive across entities.'), notes: [BI('تعذّر الاحتساب عند غياب اعتماد صالح.', 'Not calculable without a valid appropriation.')], used: [P.plan], schemaNote: null },
  coverageRatio: { brief: BI('المحصل بتاريخ السداد ÷ الميزانية المبلغة للأبواب 1–3.', 'Collected by payment date ÷ the communicated budget of chapters 1–3.'),
    inputs: [[BI('المحصل', 'Collected'), BI('مدفوعات تحصيل بتاريخ السداد من بداية العام حتى تاريخ التقرير', 'Tahseel payments by payment date from the start of the year to the reporting date')], [BI('الميزانية المبلغة', 'Communicated budget'), BI('الأبواب 1–3، مدخل من وزارة المالية', 'Chapters 1–3, an input from the Ministry of Finance')]],
    steps: [BI('اجمع المحصّل من بداية العام حتى تاريخ التقرير.', 'Sum collected from the start of the year to the reporting date.'), BI('اقسمه على الميزانية المبلغة.', 'Divide by the communicated budget.')], aggregation: BI('لكل جهة (الوزارة وكل أمانة)؛ لا تُجمع النسب، بل تُحسب من المجاميع.', 'Per entity (the Ministry and each Amanah); ratios are not added but recomputed from sums.'),
    notes: [BI('مستهدف التغطية × الميزانية = المستهدف السنوي للإيراد.', 'Coverage target × budget = the annual revenue target.'), BI('الميزانية صفر أو غائبة: «غير متاحة».', 'Budget zero or missing: «Not available».'), BI('لا تتضمن أي أرقام صرف.', 'Carries no spending figures.')], used: [P.plan, P.dash], schemaNote: null },
  budgetCh13: { brief: BI('الميزانية التي تبلّغها وزارة المالية للأبواب الثلاثة الأولى، لكل جهة.', 'The budget the Ministry of Finance communicates for chapters 1–3, per entity.'),
    inputs: [[BI('الميزانية المبلغة', 'Communicated budget'), BI('مُدخل من وزارة المالية', 'An input from the Ministry of Finance')]], steps: [BI('تُدخل مرة لكل عام مالي ولكل جهة.', 'Entered once per fiscal year and entity.')], aggregation: BI('رقم ثابت للعام لكل جهة.', 'A fixed figure per year and entity.'),
    notes: [BI('ليس محسوباً من الفواتير. أرقامه هنا توضيحية.', 'Not calculated from invoices. Its figures here are illustrative.')], used: [P.plan], schemaNote: BI('مُدخل من وزارة المالية؛ لا مصدر موثّق بمخطط.', 'An input from the Ministry of Finance; no documented source schema.') }
};

// the planning metrics (planningMetricDocs.js): brief, inputs, steps, aggregation, special cases — and the definition fields the detail page prints (unit, source fields, missing / zero handling, owner function)
for (const m of PLANNING_METRICS) D[m.key] = { brief: m.brief, inputs: m.inputs, steps: m.steps, aggregation: m.level, notes: m.notes, used: [P.plan, P.smart], schemaNote: BI('مقياس تخطيط محسوب في الواجهة من المحصَّل ومُدخلات المستهدف؛ لا عمود مصدر مباشر له.', 'A planning measure computed in the application from collected amounts and the target inputs; it has no direct source column.'), unit: m.unit, sourceFields: m.sourceFields, missing: m.missing, owner: m.owner, symbolic: m.f, filters: m.filters, assumptions: m.assumptions, where: m.where };

// glossary terms (no formula): evidenced in the specification; the schema rows are the source fields it records
const TERMS = [
  { key: 'cutoff', name: BI('تاريخ القطع (التاريخ المرجعي)', 'Cutoff date (reference date)'), brief: BI('التاريخ الذي تُحسب حتى نهايته المبالغ والحالات في كل عرض.', 'The date up to which amounts and statuses are counted in every view.'),
    definition: BI('التاريخ الذي تكون البيانات مكتملة حتى نهايته؛ تُحتسب التحصيلات والإلغاءات والتسويات المؤرخة حتى هذا التاريخ، ويُعرض في كل شاشة. في العرض التجريبي يساوي تاريخ التقرير.', 'The date up to which source data is complete: receipts, cancellations and adjustments dated up to it are counted, and every view shows it. In the demo it equals the report date.'),
    notes: [BI('الفاتورة تُنسب إلى فترة بتاريخ إصدارها، أما التحصيل فيُحتسب حتى تاريخ القطع.', 'An invoice belongs to a period by its issue date; collection is counted up to the cutoff.')], used: [P.dash, P.coll, P.inv], sources: [], schema: [] },
  { key: 'grace', name: BI('فترة السماح', 'Grace period'), brief: BI('أيام تُضاف إلى تاريخ الاستحقاق قبل عدّ الفاتورة متأخرة.', 'Days added to the due date before an invoice counts as overdue.'),
    definition: BI('في معادلة المتأخر: تاريخ الاستحقاق + فترة السماح < تاريخ القطع. تصف مصادر المشروع ثلاث آليات مختلفة تحت هذا الاسم (سماح تصاعدي لمقارنة نسبة التحصيل، وسماح نظامي للإحالة للتنفيذ، ومعامل واحد في العرض)، ولم يُحسم التعريف المعتمد.', 'In the overdue formula: due date + grace period < cutoff. The project sources describe three different mechanisms under this name (an escalating grace for the collection-rate comparison, a statutory grace for enforcement referral, and one parameter in the demo); the approved definition is not settled.'),
    notes: [BI('يُعلَّم أي رقم يعتمد عليها بأنه رهن التأكيد.', 'Any figure that depends on it is subject to confirmation.')], used: [P.dash, P.coll], sources: [], schema: [] },
  { key: 'dueDate', name: BI('تاريخ الاستحقاق', 'Due date'), brief: BI('التاريخ الذي يجب السداد قبله؛ أساس المتأخر وما لم يحن استحقاقه.', 'The date by which an invoice must be paid; the basis of overdue and not-yet-due.'),
    definition: BI('التاريخ الذي يجب أن تُسدَّد الفاتورة قبله. يختلف اسم الحقل بين المصادر، ولا يحمل جدول الإيرادات في بنك البيانات تاريخ استحقاق (تاريخ انتهاء صلاحية فقط)، وهذا يمنع توحيد التعريف.', 'The date before which the invoice must be paid. The field name differs between sources, and the revenues table in the data bank carries no due date (only an expiry date), which blocks a uniform definition.'),
    notes: [], used: [P.dash, P.coll], sources: ['tahseel', 'furas'],
    schema: [{ sources: ['Tahseel'], table: 'dbo.TahseelBills (gateway schema file)', column: 'DueDate', meaning: BI('تاريخ استحقاق الفاتورة', 'Invoice due date'), note: BI('لم يُؤكَّد أن هذا المخطط يصف «تحصيل».', 'It is not confirmed that this schema describes Tahseel.') },
      { sources: ['Furas'], table: 'Furas_Schema.Payment', column: 'PAYMENTDUEDATE', meaning: BI('تاريخ استحقاق الدفعة', 'Installment due date'), note: null },
      { sources: ['White Lands Database'], table: 'White_Lands.DS_038_IdleLandInvoices', column: 'DueDate', meaning: BI('تاريخ استحقاق فاتورة الأرض', 'Land-fee invoice due date'), note: null }] },
  { key: 'amanah', name: BI('الأمانة', 'Amanah'), brief: BI('سلطة بلدية إقليمية تملك البلديات وتصدر الإيراد البلدي وتحصّله.', 'A regional municipal authority that owns municipalities and issues and collects municipal revenue.'),
    definition: BI('سلطة بلدية إقليمية (أمانة) تملك البلديات وتصدر الإيراد البلدي وتحصّله. تتكرر أرقام الفواتير بين الأمانات، لذا تُعدّ الأمانة مؤهِّلاً مطلوباً عند رفع قوائم الاستبعاد.', 'A regional municipal authority that owns municipalities and issues and collects municipal revenue. Invoice numbers can repeat across Amanahs, so the Amanah is a required qualifier in the exclusion upload.'),
    notes: [BI('تغطي مجموعة بيانات الإيرادات في بنك البيانات 17 أمانة؛ ولا يحمل جدول دفعات فرص رمز أمانة (رمز البلدية فقط).', 'The revenues dataset in the data bank covers 17 Amanahs; the Furas Payment table carries no Amanah code (only a municipality code).')], used: [P.dash, P.coll, P.inv, P.excl], sources: ['sadad', 'furas'],
    schema: [{ sources: ['Tahseel'], table:'TAHSEEL', column:'Beneficiary Government Entity', meaning:BI('تحديد المالك لكل بند حسب دليل الجهات وFBC. الإسكان يتبع الديوان.', 'Resolve the owner of each charge using FBC. Housing belongs to Diwan.'), note:null }] },
  { key: 'invoiceKey', name: BI('مفتاح الفاتورة المركّب', 'Invoice Composite Key'), brief: BI('رقم الفاتورة + رمز حساب الإيراد (GFS) + معرّف الأمانة؛ لأن رقم الفاتورة قد يتكرر بين الأمانات.', 'Invoice number + GFS code + Amanah id, because an invoice number can repeat across Amanahs.'),
    definition: BI('المفتاح التجاري المقترح لتعريف الفاتورة: رقم الفاتورة + رمز حساب الإيراد (GFS) + معرّف الأمانة، ويُضاف معرّف البلدية اختيارياً حين يتوفر داخل أمانتها. رقم الفاتورة وحده ليس فريداً عالمياً ويتكرر بين الأمانات. رقم السداد ورقم المفوتر حقلان مستقلان ولا يُستخدمان بديلاً عن أي مكوّن دون ربط مصدر مؤكد. البحث برقم الفاتورة وحده يُرجع مرشحين ولا يختار أحدها. التطبيق يحتفظ بمعرّف داخلي (biller-sadad) للروابط القائمة.', 'The proposed business key of an invoice: invoice number + GFS code + Amanah id, with the municipality id added when available inside its Amanah. An invoice number alone is not globally unique and can repeat between Amanahs. The SADAD number and the biller number are separate fields and never stand in for a component without a verified source mapping. A search by invoice number alone returns candidates and never picks one. The application keeps an internal id (biller-sadad) for existing links.'),
    notes: [BI('تفحص المراجع المكررة برمز المفوتر ومعرف الإصدار. تظهر النتائج الملتبسة للمراجعة.', 'Use biller and issue ID to disambiguate reused references. Review unresolved candidates.')],
    used: [P.inv,P.coll,P.excl],sources:['tahseel'],
    schema: [{sources:['Tahseel'],table:'TAHSEEL',column:'Account Id, Bill Number',meaning:BI('مفتاحان بديلان للربط بالمصادر المساندة.', 'Index both identifiers for enrichment.'), note:null },
      {sources:['Tahseel'],table:'TAHSEEL',column:'Sadad Biller Id',meaning:BI('رقم المفوتر مرتبط بمرجع سداد المؤكد.', 'Pair the biller with the verified SADAD reference.'),note:null }] }
];

const SOURCE_NAME = { tahseel: BI('تحصيل', 'Tahseel'), sadad: BI('سداد', 'SADAD'), efaa: BI('إيفاء', 'Efaa'), 'cr-view': BI('السجل التجاري (CR View)', 'Commercial Register (CR View)'), furas: BI('فرص', 'Furas') };
// Retain historical schema documentation separately from active financial lineage.
const tahseelColumns = {
  gross:'Bill Amount, Revenue Amount, Creation Date, Gfs Code, Beneficiary Government Entity',
  cancelled:'Bill State, Bill Cancelation Date', net:'Revenue Amount, Bill State',
  collected:'Revenue Amount, Collected Amount, Reconciliation Date',
  uncollected:'Revenue Amount, Payment State, Payment Date, Collected Amount',
  netUncollected:'Revenue Amount, Payment State, Payment Date, Bill State',
  exclusions:'Bill State, Payment State', overdue:'Payment State, Payment Date'
};
const entryFromMetric = (e) => {
  const d = D[e.key]; const sc = tahseelColumns[e.key] ? { state:'available',total:1,rows:[{
    attribute:e.key, sources:['NCGR Tahseel'], dataset:'Tahseel', table:'TAHSEEL', column:tahseelColumns[e.key],
    meaning:e.definition, transformation:'', join:'Account Id / Bill Number', schema:true, verified:false, note:null
  }]} : DICTIONARY_SCHEMA[e.key] || { state: 'none', total: 0, rows: [] };
  return { id: e.key, type: 'metric', kind: e.kind, name: e.label, brief: d.brief, definition: e.definition, formula: e.formula, caveat: e.caveat || null, period: e.period, dateBasis: e.dateBasis,
    sources: e.sources, sourceLabels: e.sources.map((x, i) => SOURCE_NAME[x] || e.sourceLabels[i]), inputs: d.inputs, steps: d.steps, aggregation: d.aggregation, notes: d.notes, used: d.used, unit: d.unit || null, sourceFields: d.sourceFields || null, missing: d.missing || null, owner: d.owner || null, symbolic: d.symbolic || null, filters: d.filters || null, assumptions: d.assumptions || [], where: d.where || null, category: categoryOf(e), rules: !!d.rules, schemaNote: d.schemaNote,
    schema: { state: sc.state, total: sc.total, rows: sc.rows } };
};
const entryFromTerm = (t) => ({ id: t.key, type: 'term', name: t.name, brief: t.brief, definition: t.definition, formula: null, caveat: null, sources: t.sources, sourceLabels: t.sources.map((s) => SOURCE_NAME[s]), notes: t.notes, used: t.used, rules: false, schemaNote: null,
  schema: { state: t.schema.length ? 'available' : 'none', total: t.schema.length, rows: t.schema.map((r) => ({ attribute: '', sources: r.sources, dataset: '', table: r.table, column: r.column, meaning: r.meaning, transformation: '', join: '', schema: true, verified: false, note: r.note })) } });

export const DIRECTORY = [...metricEntries().filter((e) => D[e.key] || e.key === 'adjustments').map(entryFromMetric), ...TERMS.map(entryFromTerm)];
export { PLANNING_CATEGORY };
/** the category pages of the dictionary: id → { ar, en, intro } (the planning one is the home of every definition of /planning) */
export const CATEGORIES = {
  [PLANNING_CATEGORY]: { ar: 'تخطيط إيرادات التحصيل', en: 'Collection revenue planning',
    intro: BI('تعريفات كل مقياس في صفحة «تخطيط إيرادات التحصيل»: المعنى والمعادلة والأساس والوحدة وأساس التاريخ وخيارات التصفية ومستوى التجميع وحقول المصدر والافتراضات والقيود ومعالجة القيم المفقودة والقسمة على صفر، ومنهج التوقع (runrate3_v2) والفرق بين نسبة التحقق المتوقعة والاحتمالية.', 'The definition of every metric on the «Collection revenue planning» page: meaning, formula, basis, unit, date basis, filters, aggregation level, source fields, assumptions and limitations, missing-data and zero-denominator handling, the forecast method (runrate3_v2) and the difference between expected achievement and probability.') }
};
export const categoryEntries = (id) => DIRECTORY.filter((e) => e.category === id);
export const entryById = (id) => DIRECTORY.find((e) => e.id === id) || null;
export const SCHEMA_STATES = {
  verified: { ar: 'ربط مؤكد', en: 'Verified mapping', full: BI('المخطط متاح وفيه ربط مؤكد.', 'The schema is available and has a verified mapping.') },
  available: { ar: 'المخطط متاح — الربط غير مؤكد', en: 'Schema available — mapping not confirmed', full: BI('المخطط متاح لكن الربط بالأعمدة لم يُؤكَّد بعد.', 'The schema is available but the mapping to its columns is not yet confirmed.') },
  none: { ar: 'مخطط البيانات غير متاح حالياً', en: 'Data schema is not currently available', full: BI('مخطط البيانات غير متاح حالياً.', 'Data schema is not currently available.') }
};
