# Demo handover — INTELLIBILL revenue intelligence (branch `phase0-fixes`)

A clearly labelled **synthetic-data demonstration**. It is **not production-ready**, and no accessibility-conformance or "reliable AI understanding" claim is made. Scope is frozen; the branch is ready for review. Nothing is pushed or merged.

## 1. Final commit
The final commit — code **and** documentation together — is the commit tagged **`demo-baseline-final`** on branch `phase0-fixes`:
```bash
git rev-parse demo-baseline-final     # the exact commit hash
git show --stat demo-baseline-final   # code + docs in one commit
```
(A commit cannot contain its own hash, so the tag is the stable reference; the hash is also reported in the hand-off message.) Evidence and statuses: `docs/findings-register.md` (Rounds 1–7); interpreter first runs: `docs/interpreter-heldout*-first-run.txt`.

## 2. Run instructions and demo date
Requirements: Node ≥ 18 and npm. (Python 3 with `python-docx`, `openpyxl`, `python-pptx` only for the optional export-parity check.)
```bash
npm install
npm run dev                                  # http://localhost:3000 (data service runs inside Vite)
# or the built form:
npm run build && PORT=3000 npm start
```
Sign in with the seeded demo account **demo / demo123** (reviewer rights); `auditor / demo123` is read-only. The form is pre-filled.

**Demo date.** The app uses today's real date in Asia/Riyadh. For a repeatable demonstration, open
`http://localhost:3000/login?demoToday=2026-10-09`. **`demoToday` is demo/review-only:** it pins the displayed date for the browser session, a banner on every page says so («وضع العرض … للعرض والمراجعة فقط») with an *unpin* link, and `?demoToday=reset` returns to the real date. It is not a production feature.

**Your data is stored in the browser** (plans, scenarios, actions, Smart-report conversations in `localStorage`; filters in `sessionStorage`) and is never overwritten by starting the app. To try the demo without touching existing data, use another origin, e.g. `http://127.0.0.1:3000` instead of `http://localhost:3000`. Backup/restore: «أين تُحفظ بياناتي؟ النسخ الاحتياطي والاستعادة».

Checks: `npm test` (84 tests), `npm run build`, `npm run verify:exports`.

### Docker / Nginx deployment (HTTP 405 after sign-in)

The deployed application needs **both** `dist/` and `dist-server/server.mjs`.
The login page does not call the data service; opening it successfully does not
verify the deployment. After sign-in, `/insights` calls `GET /api/meta`,
`GET /api/sanad-cases` and `POST /api/snapshot`. A static-only Nginx deployment
returns the SPA HTML for the GET requests and HTTP 405 for the POST request.
`/dashboard` remains a compatibility redirect to `/insights?view=dashboard`;
changing the browser route does not repair the API routing.

The Dockerfile builds both bundles and runs the existing Node server on **8085**:

```bash
docker build -t intellibill:api-fix .
docker run --rm -p 8085:8085 intellibill:api-fix
```

Use this image in the existing deployment and keep the existing port mapping.
Any external reverse proxy must forward `/api/*` to this application along with
the page routes. The container health check verifies `/api/meta` returns JSON.
No runtime `npm install` is needed; the server bundle uses Node built-ins.

For a separate Nginx installation, the repository's `nginx.conf` serves `dist`
on 8085 and proxies `/api` and `/api/*` to `127.0.0.1:3000`. Run
`PORT=3000 node dist-server/server.mjs` alongside it under your process manager.
If Node is in another container, replace that upstream with its service address;
`127.0.0.1` refers to the Nginx container itself. The Dockerfile does not use this
optional Nginx configuration.

Verify the actual public origin after redeployment (replace the origin as needed):

```bash
curl -i https://io.momah.net/api/meta
curl -i -X POST https://io.momah.net/api/snapshot -H 'Content-Type: application/json' --data '{}'
```

Both must return **200 and JSON**, not `index.html` or an Nginx error page. Then
sign in, open `/insights`, and refresh it. `npm run test:deployment` builds into
an isolated directory and checks the built page routes, assets and startup APIs
without replacing the existing `dist/`. Docker itself must also be checked on
the deployment host.

## 3. Demonstration script (≈ 6 minutes, Arabic interface, date pinned to 2026-10-09)
1. **Dashboard** — «386 فاتورة … المحصّل حتى 9 أكتوبر 2026»; the identities (gross = exclusions + net; net = collected + uncollected); a «؟» definition; «المرشحات» → «الشهر الماضي» + an Amanah.
2. **Drill-down** — «التفاصيل: الفواتير والأدلة» → the same invoices; open one (focus stays in the drawer; Esc returns); browser back → filters kept.
3. **Fixed reports** — «الملخص التنفيذي الشهري» → same figures → «تصدير Excel».
4. **Smart reports** — read the bold line: *fixed rules, not a language model; check «How I read your request»*. Type «تقرير الرياض وجدة ومكة هذا الشهر» → the system **asks for confirmation** (several Amanahs; a short name) with the editable interpretation → confirm → report → chip «قارن بالشهر الماضي» → «تعديل» → period «السنة حتى اليوم» → apply → export. Then «تقرير الإيرادات بالدولار» → it **asks** («تابع بدونه») instead of ignoring the currency.
5. **Planning** — «ما الذي يقيسه كل رقم؟»: *collected 7.83 bn* (capped at each invoice's net) **+ 50 thousand** (one overpayment: cash received above the invoice net) **+ 580.82 million** (paid on older invoices) **= received 8.41 bn** (total cash by payment date). Set the collection-rate lever: the funding table's baseline **does not move**; the scenario's effect is shown **separately** («سيناريو — غير معتمد», no scenario balance). Save a named scenario, save a version, «الإصدارات» → «إعادة الاحتساب».
6. **Close** — say the limitations below aloud.

### Supported Smart Report prompts (what the rules understand)
* **Period:** «هذا الشهر حتى اليوم», «الشهر الماضي», «آخر 3 أشهر», «الربع الحالي حتى اليوم», «السنة حتى اليوم», a month name, «الربع الأول…», «من 1 مارس إلى 15 مارس», «منذ أول يناير» (the last two ask for confirmation).
* **Scope:** an Amanah («اعرض أمانة الرياض فقط»; several Amanahs and short/variant names ask for confirmation), a municipality direction, a revenue source (Furas investment, fines, municipal fees, licences, accommodation, tobacco, white lands), invoice status («المتأخرة فقط», «المحصّلة», «الملغاة»).
* **Comparison:** «قارن بالشهر الماضي», «قارن بالعام الماضي»; **sections:** sources, Amanahs, aging, exclusions, monthly trend, gaps, payment status, data quality; «ملخص» / «تفصيلي»; follow-ups («أضف تحليل الاستبعادات»).
* **Not supported (the system asks or declines, never ignores):** top-N rankings, grouping/sorting by other fields, amount thresholds, currencies other than SAR, named payers/districts, «excluding …», forecasts, partial periods («نهاية العام الماضي»), weeks/days/«n years ago», weekdays, and actions such as send/translate/schedule (use the export buttons).

## 4. Known limitations
* Synthetic data only; no real Ministry figures in code or UI. Data lives in one browser; backups are manual.
* **The Smart-report interpreter is rule-based, not a language model.** It asks more than a person would and can still misread requests outside the confirmed categories. Fresh-set first runs: 76.4 %, 92.2 %, 70.3 %, 95.2 %, 76.2 % (see the register); regression sets passing is not accuracy evidence. Always check the interpreted scope shown with each report. **F-05 stays partial.**
* **F-23 stays partial.** Planning explains and reconciles the two actual measures (the bridge above). The funding view shows the baseline only and the scenario separately; a compatible funding calculation that includes the scenario would need a defined conversion from invoice-basis collections to payment-date receipts and the unresolved coverage definition — neither is assumed.
* «Collected» is **capped at each invoice's net**; «received» is **total cash**, including overpayments and payments on invoices outside the period — they are different figures by design.
* Chinese is incomplete (shown as English with an on-screen notice); Arabic and English are the authored languages.
* Not verified: screen readers; the real OS download and file chooser for backup/restore; keyboard choice inside native select pop-ups and typing into native date segments; real cross-browser behaviour. Clean automated axe results are not conformance.
* One unexplained redirect (`/invoices` → `/insights`) was seen once and not reproduced in 7 attempts.
* Production dependencies: a server-side store with identity, roles and audit (F-19); a real approval workflow; real data connections; a formal accessibility audit; a language model or an owned, tested rule set for free-form understanding.

## 5. Outstanding business decisions (nothing is assumed)
EQ2 grace periods (collection reporting vs enforcement referral — two parameters, both unset) · EQ3 exclusions under unapproved rules · EQ4 who approves plans/objectives/actions · EQ5 the official operating-spending coverage definition · EQ6 fiscal year and target approval (D-13) · EQ9 new July report types · official logo, Figma specification and icon licence.

## Final verification (summary)
`npm test` 84 passed · `npm run build` ok · `npm run verify:exports` 100 % (docx/pptx tables 4744/4744, xlsx amounts 2202/2202, 1408/1408 items per format, now including a funding table with an active scenario) · four main journeys, date-rollover checks (2026-09-30, 2026-10-01, 2026-12-31, 2027-01-01, simulated Riyadh midnight) and the final Planning checks run in an isolated browser origin; the `localhost:3000` profile was not touched. Details: register Rounds 6–7.

## Addendum — enforcement orders and invoice matching (branch `enforcement-order-matching`)
Orders from Sanad cover **one or several invoices of any type**; open **Operations → Noncollection & exclusions → «Open enforcement orders»** (or an invoice's «Enforcement orders» row). Demo (date pinned to 2026-10-09): open **EN-5078** (amount discrepancy stays visible), **EN-5026** (add `public/samples/enforcement-orders/EN-5026-multi_partial_refs.pdf`, confirm the two new references → fully matched only after the last), **EN-5065** (ambiguous serial: a reason is required), **EN-5039** (add the scanned sample: pages are «NOT read», OCR is not connected). Say aloud: **the Sanad feed is synthetic, live Sanad retrieval and Sanad PDF retrieval are not connected, and there is no OCR engine — only the text layer of digital PDFs is read.** Details, verification and dependencies: `docs/enforcement-order-matching.md`. Sample PDFs are regenerated with `npm run make:samples`.

### Update — full-page records (same branch)
Invoices, contracts, enforcement orders and analysis results now open as **full pages** (no side drawers): `/invoices/:id`, `/contracts/:id`, `/enforcement-orders/:n`, `/analysis/:id`; the list **«إدارة أوامر التنفيذ»** is under Operations. Demo: Invoices → filter + page 2 → open an invoice → «Back» (same filter/page/scroll); open **INV-2024-0000027** (an order closed and one in execution: *current enforcement* and *referred before* are shown apart from *payment status*); **EN-5143** with `ar-EN-5143-scanned.pdf` (Arabic scan: «NOT read — no OCR») then type the two invoice numbers; **EN-5013** with `ar-EN-5013-digital.pdf`. Say aloud: **the Sanad feed is synthetic; live Sanad and Sanad-PDF retrieval and real OCR are not connected.** Backups do not contain PDF files. Details: `docs/full-page-records.md`, `docs/ocr-integration-assessment.md`. Arabic samples: `npm run make:samples:ar` (needs LibreOffice + pdftoppm).

### Update — enforcement management as a primary area
**«إدارة التنفيذ»** is now a third primary navigation entry with a landing page of defined counts and four views (orders · referred invoices · related contracts · review exceptions). Enforcement no longer changes any collection category: an unpaid invoice stays in the uncollected view whether its order is in execution, suspended or closed; suspended orders are shown separately («open, not proceeding»). Sanad's official status mapping is **not** known. Details: `docs/enforcement-management.md`, `docs/old-ocr-review.md`.

### Update — every source of references, cancelled invoices, contract mentions
Orders now read **all** sources (structured field, description, notes, PDF, Word tables); unreadable files are kept and flagged; cancelled-in-source invoices with a confirmed order are flagged «source/enforcement conflict — review required» (ENF-1 retained, pending EQ3); contracts show *mentioned* / *directly referred* / *invoices referred* separately. Demo: **EN-6007** (description only) → **EN-6014** (add the PDF) → **EN-6021** (add the `.docx`, confirm the contract mention) → **EN-6042** (scan + legacy `.doc` flagged) → **EN-6028** (conflicting years) → invoice **INV-2025-0000012** (conflict finding). Full script, evidence and dependencies: `docs/all-sources-and-cancelled-invoices.md`. Live Sanad retrieval and actual OCR remain pending.

### Update — simplified journey and OCR simulation
The order page is now three steps (**إضافة المستند · تحليل المستند · مراجعة وتأكيد الربط**) with one primary action «تحليل وربط الفواتير» and one confirm action «تأكيد ربط الفواتير المحددة». Eight prepared scanned samples run a labelled **«محاكاة OCR — للعرض التجريبي»** (not real OCR); other files use real extraction or are flagged unread. Enforcement no longer changes any amount by itself (ENF-1 only on a reviewer decision; EQ3 open). Demo: EN-6000 → EN-6028 → EN-6014 → EN-5065 → EN-6021 → EN-5039 → EN-6063/EN-6119 → EN-6035 → invoice from EN-6126. Details: `docs/simplified-journey-and-ocr-simulation.md`. Live Sanad and actual OCR remain pending.

### Update — Sanad CSV structure
The orders list now follows the Sanad extract (request number, Amanah · municipality, debtor type, referral status as written, referral date, amount, invoice-number field, matching-review status); all 20 columns are in the order page («حقول المصدر»). Scientific-notation identifiers are listed, never matched. The «apply ENF-1» reviewer action was removed: nothing changes any amount; the cancellation/enforcement conflict stays visible (EQ3 open). Demo: list → **EN-6049** (numbers only in the description) → **EN-6056** (corrupted structured number) → invoice **INV-2025-0000217** (conflict, balance 0, no action). Current sample orders: prepared samples EN-6014, EN-5039, EN-6042, EN-6028, EN-5065, EN-6035, EN-5078, EN-5143; Word EN-6007 (mention only) and EN-6098 (explicit statement); scan + `.doc` EN-6063; PDF EN-6000. Details: `docs/sanad-csv-mapping.md`.


### Update — Round 14: status semantics, identifier quality, stable ids, simplified enforcement area
**Run:** `http://127.0.0.1:3000/?demoToday=2026-10-09` (local demo account of the app; a separate origin from any personal profile). **Documents:** `docs/sanad-csv-mapping.md` §11 · `docs/stable-demo-ids.md` · `docs/findings-register.md` (Round 14).

**What the reviewer sees now**
* **Enforcement management** — landing with four counting-unit cards (requests · needing action · referred invoices · cancelled-and-referred invoices; never added), breakdown on demand; the orders list is the main area (request no., Amanah · municipality, source status **as written**, amount, linked invoices, one review status; search by request number or invoice reference; Amanah; review status; the rest under «فلاتر إضافية»; chips + one reset). Filter, sort, page and scroll come back after order → invoice → contract and back.
* **Statuses** — only «مغلق …» is treated as closed; every other source status is «غير مصنّف». No status is called suspended (including «وقف المهل»). Closing/withdrawing an order never implies payment, never removes the referral and never changes a balance.
* **Identifiers in scientific notation** — decided from the raw string: complete → recovered and matched; rounded/missing digits → «رقم غير موثوق», never padded or matched. Demo orders: **EN-6056** (rounded, in the structured field) and **EN-6298** (complete, recoverable).
* **ENF-1** stays disabled (history only, no effect on any amount); internal terms (ENF-1, EQ numbers, audit ids) are gone from user-facing screens.

**Stable sample ids (frozen)** — EN-6000 attach_pdf · EN-6007 attach_docx · EN-6014 one_attached · EN-6021 contract_mention · EN-6028 same_serial_two_years · EN-6035 genuine_conflict · EN-6042 mixed_sources · EN-6049 desc_sadad · EN-6056 corrupted_structured · EN-6063 attach_unreadable · EN-6070 desc_multi · EN-6077 desc_only · EN-6084 cancelled_open · EN-6091 cancelled_closed · EN-6098 · EN-6105 · EN-6112 (second copies) · **EN-6298 notation_exact**. Prepared samples: EN-6014, EN-5039, EN-6042, EN-6028, EN-5065, EN-6035, EN-5078, EN-5143. To add a scenario: append to the end of the list in `server/world.js`, never reorder (rules in `docs/stable-demo-ids.md`). **If a browser holds work saved by an earlier build,** the landing page lists records saved under the old numbering; they are applied to nothing until the reviewer restores each to the right order.

**Verification evidence (this round)** — `npm test` 130 passed (new: status classes, notation exact/rounded/long/unreliable, stable-id table, legacy-record quarantine and restore, review status/alerts/search, list memory); `npx vite build` ok (dist rebuilt); `npm run verify:exports` 100 % (docx/pptx tables 4744/4744, xlsx amounts 2202/2202, 1408/1408 items per format). Browser, isolated origin: statuses + unclassified counts; search by request/invoice/SADAD number/raw notation; filter + sort + page + scroll restoration; upload → analysis → confirm → withdraw with count updates (needing-action 30 → 29, referred invoices +3 on confirm) and the financial-gap notice and next action; order → invoice → contract and every step back; a legacy store is set aside, listed, restored to a chosen order with a history entry; keyboard-only search → open → back; mobile 375 px (landing, order page, invoices, contracts, planning, noncollection: no horizontal scroll). Test storage restored afterwards (localStorage empty; IndexedDB `ib_enforcement_docs` deleted; `ib_listmem_*` / `ib_scroll_*` / `ib_origin_*` cleared). Screenshots: `docs/screenshots/before-r14-*` / `after-r14-*`.

**Still pending (nothing here is claimed done):** live Sanad retrieval and attachments · actual OCR (the prepared-sample OCR is a labelled simulation) · legacy `.doc` · business confirmation of the meaning of each Sanad status, of ENF-1's conditions and authority (EQ3), and an export that keeps identifiers as text · screen-reader verification · the login page layout at 375 px (not touched this round: its content is clipped on a phone-width viewport). Statuses F-05 / F-19 / F-23 / F-27 / D-13 / G-01 and EQ2/3/4/5/6/9 unchanged; the data is synthetic, the synthetic feed is labelled, and this is not production-ready.

### Update — navigation: operations vs system settings (Round 15)
Main bar: dashboards & reports · planning · enforcement management · **Operations ▾** (invoices · noncollection · collection worklist · contracts · **المخاطر والانحرافات**) · **إعدادات النظام** (مصادر البيانات · **جودة البيانات** · قاموس المقاييس). `/data-sources` and `/metrics` redirect to `/settings/…`; `/risk` keeps its address. Record-level data-quality findings (missing fields, unlinked contracts, pending links) moved from the risk page to «جودة البيانات». The topbar control is «التفضيلات والحساب». Rationale, routes and open points: `docs/navigation-structure.md`. Tests 131.

### Deployment on Vercel (added after the first production check)
The app is a static Vite build **plus** a data service (`server/`) that answers `/api/*`. On Vercel the data service runs as one serverless function, `api/[...path].js`, which calls the same `handleApi` as `npm start` and the dev server. The server code uses extensionless imports, so `npm run build` bundles it into `api/_handler.mjs` (`npm run build:api`); **commit that file after any change under `server/` or the shared data modules**, exactly like `dist-server/server.mjs`. `vercel.json` rewrites every non-API, non-asset path to `index.html` so direct links and refreshes (`/planning#outlook`, `/login`) work. The demo world is generated in memory per function instance (deterministic, a few milliseconds); records uploaded in one session are not shared between instances, which is acceptable for the demo. Verified locally: the function (raw stream and Vercel-style pre-parsed body) returns byte-identical responses to the standalone server. Not verifiable locally: Vercel's own routing — check `/api/meta` and a deep link after the first deployment.

### Update — Strategic Dashboard simplified; «المقبوضات» retired (Round 18)
«التخطيط المالي والاستراتيجي» (`/planning`) is now one page: year · Amanah · annual goal rate (with its equivalent amount) · four figures (target collection amount, collected revenue to the reporting date, current collection rate, remaining) · one cumulative plan-versus-actual chart · a short explanation of progress and the pace needed. Calculations: `src/data/collectionGoal.js` (adjusted total = gross − approved exclusions; the data service is called with only approved rules enabled). The even monthly plan is a labelled assumption; «حفظ الخطة» fixes the months (local storage, only on that action). Terminology: «الإيرادات المحصلة» / «المبلغ المحصل» only. Business questions and the list of unclear/duplicated features: `docs/strategic-dashboard-simplification.md`. Tests 140. `api/_handler.mjs` (the Vercel function bundle) was regenerated because `server/engine.js` gained the optional capped series.

### Update — dashboard corrections (Round 19)
Unapproved exclusion rules are off by default, so net billed = the dashboard's adjusted total everywhere (14.36 bn for 2026 to 13 Oct on the compact demo). Zero/missing target and no-base states added. Budget/expenditure/coverage features and the old planning modules were removed (see `docs/strategic-dashboard-simplification.md` §8). Open business decisions: are cancelled invoices an approved exclusion; which target definition is official (dashboard rate-based vs the report demo amount); is the target based on billing-to-date or expected full-year billing; who approves a monthly plan.

### Update — dashboard on the Ministry of Finance file structure (Round 20)
The Strategic Dashboard's target is the revenue appropriation (chapters 1–3) per entity/Ministry; spending on chapters 1–3 is shown beside it. Figures are illustrative (`src/data/appropriations.js`); replace that table to load the real workbook. Open decisions: collection-vs-spending coverage definition; whether collected counts payments by payment date (current) or on the year's own invoices; who approves the monthly plan.
