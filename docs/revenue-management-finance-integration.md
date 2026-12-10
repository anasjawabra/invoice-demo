# ربط إدارة الإيرادات بسلوشن المالية

الشاشة `/insights-2` اسمها **إدارة الإيرادات**، وتعرض كل المؤشرات والتحليلات في صفحة واحدة متصلة دون تبويبات تفصل المحتوى. تبدأ بتحقيق مستهدف التحصيل، ونسبة التحصيل من الفوترة، والاعتماد السنوي، والتغير عن الفترة المقارنة. يليها غير المحصّل والمتأخرات وفجوة المستهدف والتوقع السنوي، ثم كفاءة تغطية الميزانية والمصروفات. تعرض الصفحة بعدها التحليل الشهري والتوقعات، ومساهمات الجهات والمصادر والخريطة، ثم تفاصيل الفوترة والاستبعادات وأعمار الرصيد والمتابعة. أُلغيت الشاشة القديمة `/insights` كواجهة مستقلة بطلب المستخدم في 9 ديسمبر 2026. أصبحت «إدارة الإيرادات» مدخل لوحة المؤشرات؛ وتحوّل العناوين القديمة إليها مع الاحتفاظ بمعلمات النطاق. لم تُنقل وظائف إضافية من الشاشة القديمة. تبقى صلاحية `dashboard` كما هي، وروابط التقارير الذكية القديمة تتجه إلى المساعد.

المقبوض النقدي يحتسب بتاريخ السداد؛ التحصيل من الفوترة يحتسب على فواتير الفترة بعد الاستبعادات. اعتماد الإيراد السنوي منفصل عن مستهدف الخطة ولا يُجزَّأ شهريًا. اعتمادات IIM الحالية توضيحية؛ لم يتم نسخ بيانات DS022 أو ربطها بالفعل.

## مراجعة الشكل مقابل نموذج الاستشاري — 7 ديسمبر 2026

تم فتح [نموذج Claude الأصلي](https://claude.ai/artifact/NJG4fTJyWwZCsAb6iL7MTQ) ومراجعة الشاشة كاملة وأشكال العرض. تظل إدارة الإيرادات شاشة واحدة، مع الحفاظ على تعريفات الحساب في IIM وFBC.

| عنصر المرجع | موضعه وشكله في الشاشة الحالية |
|---|---|
| إجمالي وصافي المفوتر، المحصّل، النسبة، غير المحصّل، المستبعد، المتوقع السنوي | كروت الأولوية، ملخص الفجوات، ومعادلة الفوترة القابلة للاستكشاف؛ دمج التكرار بدل سبعة كروت متكررة |
| توزيع صافي المفوتر حسب المسار | دائرة صغيرة وألوان زرقاء ثابتة لكل مسار، بجوار قائمة المبلغ والنسبة؛ التحديد يصفّي الشاشة |
| الفوترة والتحصيل الشهري | أعمدة وخطوط، داخل لوحة مدمجة مع التحصيل النقدي والمستهدف؛ رسمان متجاوران لهما نفس الأشهر والمقياس واختيار الشهر. اختلاف تاريخ الإصدار عن السداد ظاهر |
| المقارنة والتراكمي | خط المقارنة موجود، والتراكمي يعمل على كل سلسلة مستقلة؛ القيم المفقودة لا تتحول لصفر |
| دورة الفاتورة | بطاقات حالات بألوان ذات معنى، وتفصيل المبالغ عند الاختيار. لا توحي الأسهم بأن الحالات المتداخلة مسار تحوّل حتمي |
| استبعادات حسب السبب | أشرطة أفقية وإجمالي ونسبة، مع عرض بقية الأسباب والوصول للسجل |
| ترتيب الجهات | الخريطة والترتيب المرتبط بها، مع اختيار النسبة أو التحصيل أو غير المحصّل |
| التنبيهات والمخاطر | تنبيهات من لقطة النظام: الرصيد الأقدم من 180 يومًا، الاعتراضات، والاستبعادات بانتظار الاعتماد. الصفر ظاهر بحالة محايدة |
| أبرز التوصيات | فرص متابعة محسوبة من النطاق: أعلى غير محصّل، أقل نسبة تحصيل بين المسارات، وأكبر سبب استبعاد؛ روابطها تستكشف المصدر |
| القرارات المطلوبة | نفس قارئ غرفة القرارات وصلاحياته، دون نسخ حالات المرجع أو أعدادها |
| توقع السنة وطريقة حسابه | إجمالي وتفصيل الفعلي والمتبقي وشريط نسبي، ونافذة الأشهر الثلاثة والمنهجية الفعلية |
| توقع 90 يومًا | موجود كتوقع تدفقات نقدية من نموذج النظام، وليس احتمال استرداد الرصيد الحالي |
| مصادر البيانات ومساراتها | ضمن تعريفات المؤشرات، من دليل مصادر النظام مع توضيح أنه وصف مرجعي وليس فحص اتصال حي |

**فروق لم تُختلق لها قيم:** جدول احتمال التحصيل خلال 90 يومًا حسب عمر الفاتورة غير متاح في القارئ الحالي؛ كذلك المستهدفات المنشورة للسنتين الأولى والثانية. لا يوجد تقسيم 181–365/أكثر من سنة في لقطة أعمار الرصيد (المتاح آخره 180+). أعداد أوامر سند غير المرتبطة، والتكرارات المشتبه بها، ودفعات فرص بلا فاتورة لا تُنسخ من النموذج؛ تعرض غرفة القرارات الحالات التي يستطيع قارئها الحالي إثباتها. خط توقع ديسمبر في المرجع لا يُخلط مع المحصّل على فواتير الإصدار؛ التوقع الفعلي هنا يعرض في قسم توقع التدفقات.

## تعريف مؤشري التغطية وربطهما

تأتي **النسب ومكوناتها جاهزة من FBC** للأبواب 1 و2 و3 فقط:

| المؤشر | البسط | المقام |
|---|---|---|
| تغطية الميزانية من التحصيل | تحصيل الفترة من المالية | ميزانية السنة للأبواب الثلاثة الأولى، دون توزيع شهري افتراضي |
| تغطية المصروفات من التحصيل | تحصيل الفترة من المالية | المصروفات الفعلية لنفس الفترة والجهة والأبواب الثلاثة الأولى |

لا تستخدم الشاشة اعتمادات المصروفات بدل المصروفات الفعلية. لا تستبدل مكونات النسبة القادمة من FBC بأرقام فواتير IIM. القيم المفقودة ليست صفرًا؛ النسبة فوق 100% مسموحة.

## الواجهة الجاهزة داخل IIM

`POST /api/finance/performance` يقبل `{ "scope": { "from": "2026-01-01", "to": "2026-12-07", "amanah": "all", "muni": "all", "source": "all" } }`.

تتطلب الواجهة جلسة المستخدم وصلاحية `dashboard`. الخادم يحسب النطاق الجغرافي المصرح به ويتقاطع مع الفلاتر؛ لا يثق في صلاحيات مرسلة من المتصفح. التصنيفات التي لا يمكن تطبيقها على ميزانية المالية تظهر غير متاحة.

التفعيل لاحقًا من بيئة **الخادم فقط**:

```dotenv
FBC_PERFORMANCE_URL=https://<finance-service>/<agreed-read-endpoint>
FBC_PERFORMANCE_TOKEN=<service-token>
```

العنوان النهائي والاعتماد على الخدمة لم يُحدَّدا بعد. لا يُضبط عنوان افتراضي، ولا يخرج طلب خارجي قبل تهيئة الربط. العنوان HTTPS؛ HTTP مسموح فقط للاختبار المحلي. إعادة التوجيه مرفوضة، والمهلة 8 ثوان. لا تظهر مفاتيح الخدمة أو أخطاؤها التفصيلية في المتصفح.

## الطلب إلى FBC

```json
{
  "schemaVersion": 2,
  "context": {
    "fiscalYear": 2026,
    "from": "2026-01-01",
    "to": "2026-12-07",
    "scopeKey": "<server-generated geographic scope key>",
    "entityKeys": null,
    "chapters": [1, 2, 3],
    "currency": "SAR",
    "unit": "SAR"
  },
  "geography": { "all": true }
}
```

للنطاق المقيد، `geography` يحتوي `all:false` و`grants` (الأمانة، قائمة البلديات أو `all`، السجلات المباشرة وغير المحددة) و`nonMunicipal`. يجب أن يترجم موصل FBC أسماء الأمانات ومعرفات بلديات MREF إلى مفاتيحه المعتمدة ويطبق النطاق كاملًا. إذا تعذر تمثيل النطاق، يعيد عدم الإتاحة؛ لا يعيد إجمالي أمانة أو وزارة أوسع. قيمة `scopeKey` ترجع كما استُلمت بعد تطبيق النطاق، وليست تصريحًا كافيًا بمفردها.

## صيغة الاستجابة المطلوبة من محوّل المالية

الأرقام التالية **مثال اختبار للعقد فقط**؛ لا تُعرض كبيانات تشغيلية:

```json
{
  "schemaVersion": 2,
  "status": "ready",
  "context": { "fiscalYear": 2026, "from": "2026-01-01", "to": "2026-12-07", "scopeKey": "<same key>", "entityKeys": null, "chapters": [1, 2, 3], "currency": "SAR", "unit": "SAR" },
  "source": { "system": "FBC", "version": "<published-source-version>", "updatedAt": "2026-12-07T06:00:00Z" },
  "metrics": {
    "budgetCoverage": { "status": "available", "valuePercent": 50, "collected": 100, "budget": 200, "denominatorPeriod": { "from": "2026-01-01", "to": "2026-12-31" } },
    "expenseCoverage": { "status": "available", "valuePercent": 125, "collected": 100, "expenses": 80, "denominatorPeriod": { "from": "2026-01-01", "to": "2026-12-07" } }
  }
}
```

المبالغ بريال غير مقرب؛ `valuePercent` نسبة مئوية (50 يعني 50%). المؤشر غير المتاح يرجع `{ "status": "unavailable" }`. الشاشة تعرض نسبة المصدر نفسها بعد فحص الاتساق مع مكوناتها، بسماحية نصف عُشر نقطة للتقريب. تُرفض الاستجابة عند اختلاف الفترة أو النطاق أو العملة أو الوحدة أو الأبواب، أو عند مقام صفري/مفقود لمؤشر يدعي الإتاحة.

الحالات الظاهرة: بانتظار الربط، جارٍ القراءة، جاهز، أو غير متاح للاختيار/تعذر الاتصال. تحديث الشاشة يعيد قراءة المالية. لا تُعرض نتيجة سابقة عند تغيير الفلاتر. فشل المالية لا يمنع مؤشرات IIM المحلية.

## استكمال التفعيل مع فريق المالية

يلزم تزويد عنوان القراءة، وآلية اعتماد الخدمة، وربط مفاتيح الجهات والبلديات، ثم مطابقة المؤشرين لنفس الجهة والفترة مع شاشة FBC. تم تجهيز جانب IIM والعقد والاختبارات؛ لم يتم تفعيل اتصال حي أو نشر هذه التغييرات.

التحقق المحلي: `npm run test:finance-performance` و`npm run test:dashboard2`، ثم اختبارات الفلاتر واللوحة الأصلية وبناء التطبيق.


## Visual revisions

### Finance direction alignment without layout changes — 11 December 2026

Reviewed the latest cockpit chat directions and the current Finance `LeadershipCompactInstrument.jsx`, `LeadershipDetailDensity.css` and `LeadershipCockpitPalette.css`. Adapted visible actual/reference readings, explicit comparison years and accessible details to IIM. The user's subsequent instruction preserves the current screen spacing and arrangement: no sections, chart sizes or grid layouts were replaced.

The period-target card now shows cash receipts and the period target directly beside attainment; the existing gap and expandable definition remain. The collection comparison and monthly chart legends identify the actual comparison year from the snapshot scope, retaining current/prior-period labels when the comparison is not year-on-year. Revenue mix switches between exact M SAR amounts and percentage shares, without changing its composition chart or filtering behavior. No calculations, data integrations or Finance files were changed.

Browser review covered Arabic/light and English/dark at 1440px, plus 390px mobile. Amount/share switching, source filtering, unavailable source-specific targets and selected-month navigation worked. The Arabic finance row remained 126px and the overview row 365px at 1440px, matching the pre-edit measurements. No page overflow or browser errors were observed.

### Pace and concentration chart redesign — 9 December 2026

The daily pace comparison now uses two distinct markers on a shared zero-based scale instead of progress bars. Exact recent and required rates stay above the plot, with matching colors and marker shapes; the year-end gap and forecast references remain visible. Uncollected concentration uses a 100-tile grid, with fractional boundary tiles, alongside each leading entity's exact amount and share and the remaining entities' balance. Entity selection still applies the dashboard filter. Calculations, units and data scope are unchanged.

Reviewed Arabic/light at 1920px, 1440px and 390px, English/dark at 1440px, and headquarters filtering (100% concentration in the selected entity). No page or card horizontal overflow was observed. All 34 dashboard tests, the undefined-identifier check and production build passed; existing build warnings remain unchanged.

### Readability and Finance presentation alignment — 9 December 2026

The pace card now puts the required and recent daily collection figures side by side with their labels, a shared M SAR/day unit, a common bar scale and the exact pace multiple. It no longer repeats the required rate as a separate headline. The expected year-end gap, forecast and annual target remain together above the detailed analysis. Formula, scope and forecast methodology are unchanged.

The presentation was compared with the latest local FBC `ExecutiveOverview.jsx`, `ExecutiveOverview.css` and `visual-tokens.css` in `C:\Project\financial-imagination`, together with the latest cockpit chat guidance. Actual, target and prior-period accents, number/unit alignment and compact reference readings were adapted to IIM. This is presentation alignment, not a new data integration; Finance chapter 1–3 coverage still requires the configured service.

Readable supporting text replaces the earlier 9–11px styling. Major figures, chart labels, entity amounts, aging buckets, review cards and selected-month readings now share a consistent hierarchy. Headline cards wrap at intermediate widths, and the pace/concentration row stacks before either card becomes cramped. The entity/source matrix opts out of the app's automatic stacked-table conversion so its column labels and figures stay aligned on mobile; scrolling is confined to the matrix and entity names stay pinned.

Browser review covered Arabic/light at 1920px, 1440px, 1024px and 390px, plus English/dark at 1440px. Checked pace comparisons, matrix selection, exclusions, entity figures and page overflow. No page-level horizontal overflow or browser errors were observed. Dashboard tests (34), undefined-identifier and whitespace checks and the production build passed. The build retains the previously documented bundle-size, mixed-import and export-model warnings.

### Latest measures and chart replacements — 9 December 2026

The first overview now includes the expected year-end shortfall/surplus, required daily cash-collection pace and top-three-entity concentration of uncollected period invoices. Required pace uses the remaining annual target after year-to-date cash receipts, divided by calendar days after the measurement date. Its reference is the actual daily average of the last three complete months. A closed year with an unmet target has no required daily rate; missing or mismatched targets and incomplete reference history remain unavailable. Forecast calculations are unchanged, and scope-keyed loading prevents a prior filter's forecast from appearing in a new scope.

The full-width entity/source matrix shows collection rate and uncollected amount in every populated cell, ordered by entity uncollected balance. Color encodes the collection rate on a fixed 0–100% scale, not an invented performance threshold. Selecting a cell exposes net billed, collected and uncollected values and offers an explicit shared-filter action. Ministry/headquarters is consolidated once; permissions and source filters come from the authorized regional read model. Empty intersections are distinct from a real zero collection rate.

The rejected exclusions treemap is replaced with a categorical ring plus exact amounts and shares, with all reasons expandable. Aging now uses a horizontal dot plot on a common zero-based scale, with every bucket's amount and share visible beside its label. Both retain the existing palette and underlying values. These replacements supersede the earlier treemap/column presentation described below.

Validation: 34 dashboard tests, undefined-identifier check, diff whitespace check and production build passed. Browser review covered Arabic/light and English/dark desktop, 390px mobile, ring selection, all 18 matrix rows and matrix-driven headquarters/source filtering. The white-land/headquarters selection reconciled to 2,557.4 M SAR net, 769.1 M SAR collected and 1,788.3 M SAR uncollected; its unavailable source-level target stayed unavailable. No page-level horizontal overflow or browser errors were observed. The build retains existing bundle-size, mixed-import and export-model `node:fs` warnings.

### Updated executive composition — 9 December 2026

The user requested the consultant artifact's dense executive presentation. The initial view now places seven headline figures above three adjacent panels: revenue-mix donut, a compact monthly invoice trend with numerical readings, and existing prioritized reviews. A compact financial band and invoice-status tiles complete the initial overview. The next section combines exclusion bars, a ranked entity table and aging bars; the readable full-width monthly invoice/cash/target analysis follows, then contributions, geography, attention items and the cash outlook. The earlier full-width chart remains available in the same screen.

The compact trend reuses the detailed plot and invoice series; its details link leads to the full monthly analysis. The entity table uses the authorized regional dataset, includes Ministry / headquarters once, and filters the shared scope when a row is selected. No source data, monetary calculation, forecast method, access policy or Finance connection was changed. Priority chips use the Decision Room's existing priority.

Validation: dashboard suite (26), Finance contract suite (12), undefined-identifier check and frontend build passed. Browser review covered Arabic/light and English/dark desktop, laptop and mobile layouts; the headquarters table selection returned the same 769.1 million collected amount, forecast details retained actual plus remaining receipts, and all source/municipality filters and detailed chart controls remain present. No document-level horizontal overflow or browser errors were observed.

The follow-up polish retains this composition and improves label contrast, category-specific icon accents, source-share bars, ranked entity rows and an age-composition strip using the existing stock buckets. The compact trend has previous/next month controls and a persistent selected-month reading: hovering alone no longer changes the overview values. The detailed chart retains hover exploration. The assistant launcher is compact on this dashboard and expands on hover or keyboard focus, reducing overlap with figures.

The subsequent visual-forms revision replaces the entity table with ranked comparison cards: each bar's total length represents net billing on a common scale and its segments represent collected and uncollected amounts. All three figures and the collection rate remain visible. Exclusions now use a proportional treemap of the four largest reasons and their remainder, with all reasons accessible in the numeric details. Aging uses five columns on a common zero baseline, direct value labels and shares. Monthly billing uses paired columns with the prior-period line; payment-date cash receipts use columns and individual target markers. Selected-month figures, cumulative mode, shared filters and the monthly numeric table are retained. Treemap area conservation, non-overlap, source immutability and invalid-input handling are covered in the dashboard suite (28 passing tests). Browser checks covered central-entity filtering, all-reason details, cumulative totals, mobile layout and English/dark rendering.

### Previous composition — 7 December 2026

The dashboard remains one continuous Revenue Management screen. Seven compact headline figures precede a financial band (period-target progress, annual-appropriation ring, comparable-period change and the two incoming FBC coverage measures). The combined invoice/receipt trend panel occupies its own full-width row, with equal-height plots side by side on wide screens and stacked on narrower screens. The revenue mix and permission-scoped reviews share the next row. Invoice status tiles, contribution bars, regional analysis, exclusions, aging and the outlook follow below. The selected month's numerical reading is always visible; formula details and the full monthly table expand in place. Source, period, municipality and entity filters remain active.

The latest user corrections preserve the centered heading / left filter bar, remove the fixed desktop content-width cap on this page only, and replace the navy/royal-blue interface palette with the shared FBC/DGA variables in `src/finance/tokens.css`. Brand green is used for primary actions; neutral, success, warning and error colors retain their semantic roles. Following the final visual correction, the revenue mix uses a stable emerald, turquoise and blue categorical palette; the cash-receipt line retains lavender to distinguish it from target green. The interface continues to use the shared FBC/DGA semantic tokens. This is design-token reuse, not a claim of formal DGA certification.

Verification: dashboard calculation/interaction-model suite (22), FBC integration contract suite (11), undefined-identifier check and frontend build passed. Browser checks exercised KPI details and cumulative readings and reviewed 1920px desktop, 390px mobile, Arabic/light and English/dark layouts. No document-level horizontal overflow or browser errors were observed. FBC coverage continues to display its actual connection status; no coverage figures were fabricated.


## تصحيح نطاق الوزارة / الديوان وقراءة المؤشرات

- «الوزارة / الديوان» يمثل إيرادات الجهات المركزية خارج نطاق الأمانات، ويضم قطاع الإسكان الموجود في بيانات العرض. بقي مفتاح المصدر وبياناته التفصيلية كما هي، دون تكرار المبالغ عند اختيار المجموعة والقطاع معًا. لا يُفترض أن الفوترة المركزية لكل أمانة تخص الديوان.
- البلدية ظاهرة بجوار الجهة في الفلتر الرئيسي، وتتبع الأمانة المختارة. عند اختيار الوزارة / الديوان يظهر «لا بلديات لهذه الجهة».
- عقد الربط بالمالية أصبح بالإصدار 2. يجب تطبيق `context.entityKeys` مع `geography` وإعادته كما استُلم؛ القيمة `null` تعني كامل النطاق المصرّح به. اختيار الوزارة / الديوان يرسل مفاتيح المجموعة المركزية صراحةً، حتى لا تختلط نتيجة مجموعة الديوان بنتيجة قطاع الإسكان وحده رغم اشتراكهما في إذن الجهات غير البلدية.
- المؤشر السنوي هو «التحصيل النقدي المتوقع لنهاية السنة»: النقدي الفعلي منذ بداية السنة + توقع التدفقات المتبقية. صافي المفوتر أساس مختلف وقد يتجاوز التحصيل المتوقع. لا تُرفع قيمة التوقع اصطناعيًا إلى قيمة الفواتير.
- الرسم في سطر مستقل بعرض الشاشة، والرسمان بنفس الارتفاع والتدرج، مع أرقام الشهر المختار مباشرة وجدول لجميع الشهور. أسفله مسارات الإيراد والقرارات بارتفاع متوازن، دون الفراغات الجانبية الناتجة عن وضع الرسم بينهما.

التحقق بعد التصحيحات: نجحت اختبارات لوحة الإيرادات (26)، وعقد المالية (12)، والفلاتر (21)، والأداء الجغرافي (21)، والبلديات (24)، والصلاحيات (74)، وفحص الأسماء والبناء. في المتصفح تم التحقق من تصفية الوزارة / الديوان إلى 769.1 مليون محصّل، وتصفية بلدية الخرج، وتفاصيل التوقع النقدي، وتطابق القراءة التراكمية مع الإجماليات. روجعت محاذاة الرسوم والبطاقات والعرض على شاشات واسعة وصغيرة دون تمرير أفقي للصفحة.
