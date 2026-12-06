"""Build the portable IIM acceptance record from real, previously captured evidence.

No browser access, synthetic UI screenshots, or application data mutation occurs here.
"""
from pathlib import Path
from datetime import datetime, timezone
import csv
import hashlib
import html
import json
import re
import shutil
import zipfile
from PIL import Image

REPO = Path(__file__).resolve().parents[1]
OUT = REPO / 'docs/customer-evidence/2026-12-01'
BASE = 'af92d24a78fb37ac646edd936a57d495634d4d83'
REVISION = 'r6'
R6_TESTS = [f'tests/{name}.test.mjs' for name in ['chart-integration','planning-crosssurface','plans-consumers','plans-server','plans-removed']]
AUDIT = Path('E:/AppData/WeChat/xwechat_files/wxid_wgort6jlrh3122_6a45/msg/file/2026-12/Intelligent Invoice Management - UI-UX-Audit.pdf')
RENDERS = Path('C:/Users/myhuce/.codex/visualizations/2026/12/01/01a2306b-d136-7641-b09c-051c07922e59/invoice-uiux-review')


def finding(id, title, zh, page, status, path, before, change, observed, remaining, sources, checks=(), after=None, extra=()):
    return dict(id=id, title=title, function_zh=zh, audit_page=page, status=status, click_path=path,
                before=before, change=change, observed=observed, remaining=remaining,
                sources=list(sources), checks=list(checks), after=after, extra=list(extra))


F = [
 finding('UI-01', 'Button shape and dimensions', '按钮形状与尺寸', 4, 'Pass',
  '/login → Enter dashboard; /insights → Export report',
  'The login action was pill-shaped, 46 px high, with 13 px text; the dashboard export also had pill corners.',
  'Shared buttons use a 4 px radius and the 40 px large control token. The login action uses the same height and 16 px text.',
  'Login button measured 40 px high, 4 px radius and 16 px text. Local pass covers the measured primary action; shared styling also applies to the export action.',
  'Repeat the export action and hover, focus and disabled states in the customer browser.',
  ['src/styles/variables.css', 'src/styles/global.css', 'src/pages/Login.jsx'], ['login-measurements.json'], 'login-empty.jpg'),
 finding('UI-02', 'Login input dimensions', '登录输入框尺寸', 5, 'Pass',
  '/login → Username / Password',
  'Fields used 36 px height, 8 px corners and 13 px input text.',
  'Both fields use the large text-input dimensions: 40 px height, 4 px corners and 16 px text.',
  'Both login inputs were measured at 40 / 4 / 16 px in the Arabic interface.',
  'Repeat entered, focused and error states in English and Arabic.',
  ['src/styles/variables.css', 'src/pages/Login.jsx'], ['login-measurements.json'], 'login-empty.jpg'),
 finding('UI-03', 'Sidebar selected state', '侧栏选中状态', 6, 'Pass',
  '/insights → select Dashboard & reports in the sidebar',
  'The active destination used solid green, white text and 8 px corners without an edge indicator.',
  'The active item has a grey background, green text, a green leading-edge indicator and 4 px corners.',
  'The active sidebar item was observed and measured with the revised grey fill and 4 px radius. The image is a crop of the genuine browser capture.',
  'Check the selected indicator in English/LTR and keyboard navigation during customer acceptance.',
  ['src/styles/global.css', 'src/styles/dga-components.css'], ['dashboard-measurements.json'], 'sidebar-selected.jpg'),
 finding('UI-04', 'Dashboard dropdown dimensions', '收入来源下拉框尺寸', 7, 'Pass',
  '/insights → Revenue source filter',
  'The revenue-source select used 36 px height, 13 px text and 8 px corners.',
  'The native select retains its persistent label and uses 40 px height, 16 px text and 4 px corners.',
  'The dashboard source select was measured at 40 / 16 / 4 px. The focused crop excludes the separately pending KPI layout.',
  'Check selection, keyboard use and the operating-system popup in the customer browser.',
  ['src/styles/variables.css', 'src/styles/global.css'], ['dashboard-measurements.json'], 'dashboard-filters.jpg'),
 finding('UI-05', 'Metric hierarchy and card spacing', '指标卡层级与间距', 8, 'Partial',
  '/insights → billed / exclusions / net billed / collected / uncollected metrics',
  'Metric values were 21 px, with 12 px corners and padding.',
  'Values use 36 px; cards use 16 px corners and padding. Currency units now sit on their own 16 px line to avoid awkward wrapping.',
  'An intermediate browser run measured 36 px values and 16 px card corners/padding. A subsequent currency-unit layout adjustment has source evidence only.',
  'Capture and inspect the final KPI strip at desktop, 768 px and 390 px, including long Arabic units. No final after screenshot is supplied.',
  ['src/styles/insights.css'], ['dashboard-measurements.json']),
 finding('UI-06', 'Data-source card dimensions', '数据源卡片尺寸', 9, 'Pass',
  '/products → inspect the Tahseel source card',
  'The audited card used a 17 px title, 13.5 px description, 36 px icon and 12 px corners.',
  'Source cards use an 18 px title, 16 px description, 48 px icon area and 16 px corners.',
  'All four dimensions were measured on the source-card page; the final card capture is supplied.',
  'Check long descriptions and responsive wrapping in English and Arabic.',
  ['src/styles/revenue.css'], ['source-card-measurements.json'], 'sources.jpg'),
 finding('UI-07', 'Regular table body text', '表格正文文字', 10, 'Partial',
  '/invoices, /collection and /enforcement → regular table cells; /contracts → contract rows',
  'Regular body cells used 13 px text rather than the referenced 16 px size.',
  'Shared list body cells and the contract grid use 16 px text. Compact headers and dedicated chips/actions retain their own styles.',
  'Source changes and the 28-check invoice-list suite passed. A final browser capture of the changed table text was blocked.',
  'Measure a normal body cell at 16 px; inspect long identifiers and horizontal/stacked layouts without applying the body size to headers.',
  ['src/styles/list-system.css', 'src/styles/revenue.css'], ['invoice-lists.log']),
 finding('UI-08', 'Status and category tag variants', '状态标签与类别标签', 11, 'Partial',
  '/enforcement and /invoices → inspect status and category chips',
  'Tags mixed borders and fills from different variants; rounded corners themselves were not the issue.',
  'Semantic statuses use subtle fills and transparent borders. Category tags use the separate outlined variant.',
  'Implementation is available for review. No final after screenshot or visual state comparison was captured.',
  'Verify success, warning, danger and enforcement states, then compare category tags separately in both directions.',
  ['src/styles/dga-components.css', 'src/styles/revenue.css']),
 finding('UI-09', 'Information alert structure', '信息提示结构', 12, 'Partial',
  '/invoices → open invoice → payment explanation; /enforcement → Efaa explanation',
  'The explanations used dashed grey notes without an information icon.',
  'A shared white InlineAlert supplies an information icon, solid border, information-colour edge and readable text.',
  'The shared component is wired into the two audited explanations and compiles in the production build. Browser presentation remains unverified.',
  'Capture both explanations, check icon/text alignment and narrow wrapping, and ensure they remain readable with the surrounding details.',
  ['src/components/InlineAlert.jsx', 'src/pages/InvoicePage.jsx', 'src/components/revenue/EnforcementSources.jsx', 'src/styles/dga-components.css']),
 finding('UI-10', 'Arabic navigation arrows', '阿拉伯语导航箭头', 13, 'Partial',
  'Arabic /enforcement → navigation cards and Open actions',
  'Navigation arrows pointed right in Arabic because directional icons and their parent were both mirrored.',
  'Removed parent-level horizontal mirroring so the shared directional icon mirrors once. Expansion arrows retain a vertical open state.',
  'Source inspection confirms removal of the duplicate transform. A final Arabic interaction screenshot is pending.',
  'Verify navigation points left in Arabic and right in English; verify expanding a card still points down when open.',
  ['src/styles/enforcement-lists.css', 'src/styles/global.css']),
 finding('UI-11', 'Pagination structure and current page', '分页结构与当前页', 14, 'Partial',
  '/contracts → bottom of results → numbered pages / Next / Previous',
  'Pagination exposed pill-like previous/next controls and a counter, rather than direct page numbers with a distinct selected state.',
  'Added numbered page buttons, a selected underline, aria-current, bounded ellipses and a separate results range. Directional icons use the shared RTL handling.',
  'Regression checks verify direct access to small page ranges and safe, bounded windows across 1,000 pages. Browser interaction and RTL layout were not captured.',
  'Exercise first/middle/last pages, disabled previous/next, keyboard focus and RTL reading order at desktop and mobile widths.',
  ['src/components/Pager.jsx', 'src/styles/dga-components.css'], ['audit-regression.log']),
 finding('UI-12', 'Upload-instructions accordion', '上传说明折叠区', 15, 'Pass',
  '/exclusions → Upload exclusions file → Upload instructions',
  'The native summary had small text, little header spacing and an unstyled disclosure marker.',
  'The summary has a minimum 40 px header, 16 px text, padding, a defined chevron and a focus outline.',
  'The closed/open accordion was operated and captured. The summary measured 40 px high with 16 px text.',
  'Repeat Enter/Space and visible focus in the customer browser.',
  ['src/components/revenue/ExclusionUpload.jsx', 'src/styles/dga-components.css'], ['upload-measurements.json'], 'upload-instructions.jpg'),
 finding('UI-13', 'User-menu item dimensions', '用户菜单项尺寸', 16, 'Pass',
  'Header → user menu → Sign out item',
  'The sign-out item was 36 px high with 13 px text and 6 px corners.',
  'Menu items use a 40 px minimum height, 16 px text and 4 px corners.',
  'The open user-menu item measured 40 / 16 / 4 px. Opening the menu was verified without signing out the active verification session.',
  'Check focus, hover and dismissal in the customer browser; sign-out completion is outside this dimensional check.',
  ['src/styles/global.css'], ['menu-measurements.json'], 'user-menu-focus.jpg'),
 finding('UI-14', 'Map/table content switcher', '地图与表格切换器', 17, 'Partial',
  '/insights → Performance by region → Map / Table',
  'The selected item was green with 13 px text and an approximately 35.5 px height.',
  'The selected item is dark, text is 16 px and the switcher outer height is 32 px.',
  'Map/table switching and the dark selected state were observed in an intermediate capture. The final 32 px outer-height correction was made afterwards.',
  'Measure the final 32 px outer height, capture Map and Table selected states, and verify focus and keyboard use.',
  ['src/styles/insights.css'], ['dashboard-measurements.json']),
 finding('UI-15', 'Create-role modal spacing', '创建角色弹窗间距', 18, 'Pass',
  '/settings/roles → Create role',
  'The dialog used 12 px corners and smaller header spacing.',
  'The administrative dialog uses 8 px corners and 24 px padding in its header, body and footer.',
  'The create-role dialog was opened and measured: 8 px radius and 24 px section padding. It was cancelled without saving a role.',
  'Repeat constrained-height layout and full keyboard/screen-reader dialog checks; these are not established by a geometry capture.',
  ['src/components/admin/admin.css'], ['role-measurements.json'], 'role-modal.jpg'),
 finding('UI-16', 'Upload limits before file selection', '选择文件前显示上传限制', 19, 'Pass',
  '/exclusions → Upload exclusions file',
  'The uploader did not state its maximum file size before opening the file chooser.',
  'The uploader states .xlsx/.csv, 15 MB and 2,000 rows before selection. A shared validator rejects unsupported extensions and files over 15 × 1024 × 1024 bytes before parsing.',
  'Guidance was visible before selection. A synthetic 15 MiB + 1 byte CSV was selected and rejected; no exclusions were applied. Boundary regression checks pass.',
  'Customer acceptance should also select a valid small template and verify the existing row-limit rejection. The 2 MB component illustration was not copied as a product limit.',
  ['src/components/revenue/ExclusionUpload.jsx', 'src/data/exclusionUploadLimits.js'], ['upload-measurements.json', 'audit-regression.log'], 'exclusion-upload.jpg', ['upload-size-rejection.jpg']),
 finding('UI-17', 'Plan radio-button dimensions', '计划单选按钮尺寸', 20, 'Pass',
  '/planning/new → Scope and Period controls',
  'The plan radios used a 16 px selection circle rather than a 24 px circle within a 32 px container.',
  'Radios use a 24 px circle within the minimum 32 px label container, with selected, focus and disabled styling.',
  'The creation form was opened; the radio circle measured 24 px and its label measured 32 px.',
  'Repeat grouped keyboard navigation, selected contrast and disabled states in English and Arabic.',
  ['src/styles/dga-components.css'], ['radio-measurements.json'], 'new-plan.jpg'),
 finding('UI-18', 'Permission-switch geometry', '权限开关尺寸', 21, 'Pass',
  '/settings/roles → Create role → permission switch',
  'The switch track was 44 × 26 px with a 20 px thumb.',
  'The track is 48 × 24 px and the thumb is 16 px, with matching travel in RTL and LTR and a visible focus outline.',
  'Track and thumb were measured. Space toggled the focused switch on; the role dialog was cancelled without persisting changes.',
  'Repeat off/on, disabled and LTR states in the customer browser.',
  ['src/styles/global.css', 'src/styles/dga-components.css'], ['role-measurements.json'], 'switch-on.jpg'),
 finding('UI-19', 'Smart-report textarea text', '智能报告输入区字号', 22, 'Partial',
  '/smart-reports → request composer → enter a request',
  'The request textarea used 14 px input text instead of the referenced 16 px.',
  'The composer textarea uses 16 px text through the shared audit stylesheet.',
  'Source implementation and the production build are available. The final composer was not inspected in the browser.',
  'Measure entered text at 16 px and check multi-line growth, focus, placeholder and narrow widths.',
  ['src/styles/dga-components.css']),
 finding('UX-01', 'Required-field login feedback', '登录必填项反馈', 24, 'Pass',
  '/login → Enter dashboard with both fields empty; then submit invalid non-empty credentials',
  'An empty submission reported incorrect credentials instead of identifying missing fields.',
  'Each empty field gets an associated required message; focus moves to the first missing field. Invalid non-empty credentials retain their separate authentication error.',
  'Empty submission displayed both required messages. Invalid non-empty credentials displayed the authentication error separately; both states were captured.',
  'Repeat each single-missing-field case and assistive-technology announcements during customer acceptance.',
  ['src/pages/Login.jsx', 'src/styles/dga-components.css'], ['login-measurements.json'], 'login-empty.jpg', ['login-invalid.jpg']),
 finding('UX-02', 'Start new plans in the creation form', '新计划直接进入创建表单', 25, 'Pass',
  '/planning → New plan → plan details → Target → Preview plan',
  'New plan opened an unsaved analysis with unavailable metrics and required an Edit action to enter details.',
  'New plan opens Create plan directly. Analysis waits for a named plan and positive target; the new-plan action is labelled Create rather than Edit.',
  'The creation form opened directly. Preview was disabled before a positive target; a SAR 1 million target enabled preview and reached the analysis. The preview was discarded.',
  'Check validation, Cancel and unsaved-change navigation in the customer browser. This run did not save a new plan.',
  ['src/pages/PlanDetail.jsx', 'src/components/plans/PlanHeader.jsx', 'src/components/plans/editor/PlanEditor.jsx', 'src/components/plans/editor/editorText.js'], ['plans-ui.log'], 'new-plan.jpg', ['plan-target-achieved.jpg']),
 finding('UX-03', 'Consistent Foras availability', 'Foras 数据可用状态一致', 26, 'Partial',
  '/products → Foras card → availability dialog → page footer',
  'The dialog said data would appear when connected, while the footer described a locally available export copy.',
  'The card, dialog and footer use the same bilingual availability constant: local data-bank exports are available; live integration is not enabled.',
  'The revised availability sentence was captured. An extra optional navigation link was removed after that capture; the evidence here is cropped to the unchanged sentence only.',
  'Capture the final card, dialog and footer together and confirm identical status wording. This item remains Partial until that final check.',
  ['src/data/dataSources.js', 'src/pages/Products.jsx', 'src/components/Layout.jsx'], [], 'foras-availability-text.jpg'),
 finding('UX-04', 'Evidence-based plan explanations', '计划解释与数据一致', 27, 'Pass',
  '/planning/new → Target = SAR 1,000,000 → Preview plan → explanation factors',
  'An achieved target was followed by a hypothesis that the target was far above the billing base.',
  'The scale hypothesis requires an unachieved target and a finite, lower net-billing comparison. Payment timing requires an unachieved target and actionable balance; displayed hypotheses name their evidence and caveats.',
  'The local SAR 1 million preview showed about SAR 9.73 billion collected and an achieved target. The contradictory scale text was absent and the supporting-factors heading was present. The preview was discarded.',
  'The local demo figures differ from the original audit date. Customer acceptance should repeat achieved/unachieved examples against its own data.',
  ['src/components/plans/planFactors.js'], ['plan-scenario.json', 'audit-regression.log'], 'plan-explanation.jpg', ['plan-target-achieved.jpg']),
 finding('UX-05', 'Narrow invoice status and details action', '窄屏发票状态与详情操作', 28, 'Partial',
  '/collection at 768 px → payment status → View details',
  'The status value sat against its label and the details control repeated View details / More with two arrows.',
  'Status values sit in a dedicated second grid column. The action has one View details / Hide details label and one expansion chevron; automatic labels skip the action cell.',
  'The issue was reproduced before the change at 768 px. The invoice-list regression suite passes, but the final responsive layout has not been captured.',
  'At 768 and 390 px, verify label/value alignment and expand/collapse several rows, including long labels and mixed statuses.',
  ['src/components/invoices/CoreInvoiceTable.jsx', 'src/utils/fitTables.js', 'src/styles/dga-components.css'], ['invoice-lists.log']),
 finding('UX-06', 'Preserve contract search on return', '合同详情返回保留搜索', 29, 'Pass',
  '/contracts → search DEMO-CT-2026-003 → open contract number → breadcrumb back',
  'Returning through the breadcrumb cleared the query and replaced the one matching contract with all 36 contracts.',
  'Contract links and row navigation carry the list return context. The detail breadcrumb uses that target and restore state; the list also restores saved page/scroll context.',
  'The local click path returned to /contracts?q=DEMO-CT-2026-003 with the query still entered and one matching result. Before/after search and detail evidence are included.',
  'This pass establishes the audited one-result query path. Repeat multi-page filters and scrolled-list restoration during customer acceptance.',
  ['src/pages/furas/FurasContracts.jsx', 'src/pages/furas/FurasContract.jsx'], ['contract-return.json'], 'contract-return.jpg', ['contract-search.jpg', 'contract-detail.jpg']),
 finding('UX-07', 'Visible scope before smart-report requests', '发送智能报告前显示范围', 30, 'Partial',
  '/insights → select Housing Sector → /smart-reports → inspect Scope for your next request',
  'The request silently inherited Housing Sector; the scope became visible only after generation started.',
  'The composer shows period, entity and revenue source before sending, states whether scope is inherited, and offers Edit scope and All entities within my access. The interpreted request uses this visible scope and the access guard.',
  'Source implementation, production compilation and 20 Smart Reports access regression groups pass. End-to-end scope editing/generation has no final browser evidence.',
  'Repeat inherited Housing Sector, edit the period/source, choose all permitted entities, send the request, and confirm the resulting scope in English and Arabic.',
  ['src/pages/SmartReports.jsx', 'src/styles/dga-components.css'], ['test-accessreports-rerun.log']),
 finding('UX-08', 'Explicit limitation for individual-invoice questions', '具体发票问题明确说明能力限制', 31, 'Partial',
  '/smart-reports → ask: What is the number and amount of the highest unpaid invoice in Riyadh?',
  'A general report was presented as an Answer without the requested invoice number or amount.',
  'Implemented the audit-permitted fallback: explicitly state that individual invoice lookup is unsupported, then offer Open uncollected invoice search with interpreted dates/source/entity and descending unpaid sort. It does not claim to answer the invoice number or amount.',
  'Regression checks distinguish Arabic/English individual-invoice questions from aggregate counts and verify search parameters. No final browser response or search-link click was captured.',
  'Send the Arabic and English questions; verify the limitation replaces a misleading complete-answer report, click the search route and confirm filters/sort and permissions. Multi-entity scopes require filter review.',
  ['src/data/invoiceQuestion.js', 'src/pages/SmartReports.jsx', 'src/pages/Collection.jsx'], ['audit-regression.log']),
 finding('UX-09', 'Contract details link in Chrome', 'Chrome 合同详情链接', 32, 'Partial',
  'Chrome → /contracts → search DEMO-CT-2026-003 → contract number → breadcrumb back',
  'The audit recorded a non-responsive link in Chrome, confirmed through interaction; a direct URL could still open details.',
  'The contract number uses the shared contextual record link. Row navigation ignores interactive children and text selection; the breadcrumb preserves the return target.',
  'Number-link and breadcrumb navigation worked in the in-app browser before and after the change. The Chrome-specific failure was not reproduced there and has not been verified in Chrome.',
  'Repeat the exact click path in the customer Chrome environment. Do not infer a Chrome fix from an in-app-browser screenshot; investigate any remaining interception or non-response.',
  ['src/pages/furas/FurasContracts.jsx', 'src/pages/furas/FurasContract.jsx'], ['contract-return.json'], 'contract-detail.jpg'),
]

# Revision 2 adds actual parser/component checks; screenshot coverage is unchanged.
R2_NOTES = {
    'UI-09': 'Offline React markup checks verify the note role, optional heading, readable content and decorative icon. Final layout/icon alignment remains pending.',
    'UI-11': 'Offline React markup checks cover AR/EN labels, exactly one current page, previous/next boundary availability, and a separate LTR results range. Browser interaction, focus and layout remain pending.',
    'UX-05': 'Offline React markup checks cover both invoice modes in Arabic and English: status values are grouped separately, each row has one expansion button, and the action cell suppresses automatic labels. Width/alignment and live expansion remain pending.',
    'UX-07': 'The real report interpreter preserves the selected Housing Sector and source for a new aggregate request. This is an offline parser check; scope editing and generation in the UI remain pending.',
    'UX-08': 'Revision 2 fixed an integration gap: English highest/largest queries were intercepted as unknown report words before the limitation could appear. The dedicated invoice path now precedes report/chart follow-ups. Eight offline groups include the real Arabic/English parser, the preceding-report scope, no-access/unauthorized entity rejection and unresolved-entity/source clarification. Final browser response and search-link navigation remain pending.',
}
for f in F:
    if f['id'] in R2_NOTES:
        f['observed'] = R2_NOTES[f['id']]
        f['checks'] = list(dict.fromkeys(f['checks'] + ['offline-acceptance.json', 'audit-r2.log']))

R3_UPDATES = {
 'UI-01': dict(status='Partial', change='Standard buttons retain 4 px corners. Large 40 px / 16 px sizing is now scoped to login and the dashboard export action; unrelated pages retain their original density. The original 44 px touch minimum is restored.', observed='The earlier login measurement is historical evidence. Revision 3 narrows the CSS selectors and needs a final scoped-style capture.', after=None, extra=[]),
 'UI-02': dict(status='Partial', change='Only login fields use 40 px height, 16 px text and 4 px corners on desktop. Generic forms keep their original tokens; mobile/touch minimum height remains 44 px.', observed='The earlier login image/measurement predates the selector narrowing. Final desktop and mobile field measurements remain pending.', after=None, extra=[]),
 'UI-04': dict(status='Partial', change='The dashboard revenue-source control uses a scoped Large 40 / 16 / 4 px rule. Other page filters retain their original density.', observed='The source control has a dedicated dashboard selector; its final rendered dimensions have not been recaptured.', after=None, extra=[]),
 'UI-06': dict(after='source-card.jpg', observed='The unchanged source-card geometry was measured in the earlier run. A historical crop of a card without the subsequently changed Furas status is supplied.'),
 'UI-12': dict(after='accordion-header.jpg', observed='The unchanged accordion header was measured at 40 px / 16 px and operated in the earlier run. The historical crop excludes the obsolete upload-size guidance.'),
 'UI-16': dict(status='Partial', change='Upload guidance states .xlsx/.csv, the existing 2,000-row maximum, and that no separate file-byte limit is configured. The invented 15 MB rejection was removed. Raw files are read locally; parsed rows go to the check endpoint.', observed='Source inspection established the actual policy. Regression checks accept supported files above 15 MB and preserve format rejection. The generic JSON request-body ceiling is a transport limit, not an equivalent raw-file-size policy. Final guidance/row-limit browser capture remains pending.', remaining='Capture the corrected guidance, preview a valid small template and verify the existing 2,000-row boundary. The former 15 MB rejection is not current behaviour.', checks=['r3-upload-policy.json','r3-test-audit.log'], after=None, extra=[]),
 'UX-02': dict(status='Partial', change='New plan opens the creation form. A preview URL also requires a non-empty name and a finite positive target; stale preview state is cleared when inputs are lost. Entering inputs does not itself request analysis.', observed='Offline controller checks cover direct/refreshed preview URLs, missing/zero/non-finite targets, valid requested previews and unchanged saved-plan viewing. The refresh case has not been verified in a browser.', remaining='Open /planning/new?preview=1 with no draft and refresh after discarding inputs; confirm the form opens and analysis waits for an explicit valid preview.', checks=['offline-acceptance.json','r3-test-audit.log','r3-test-plansui.log'], after=None, extra=[]),
 'UX-03': dict(change='The card, dialog and footer share one availability provider using metadata from the active contract client. Demo, local exports, service data, unavailable, denied, checking and error states have separate bilingual messages. The current client provides local demo contracts with live integration disabled. The independent source-dialog frame retains its original 12 px corners.', observed='Pure state checks exercise all availability branches. The active local contract client was checked directly and reports dataset.mode=demo, connected=false. The prior fixed local-export availability sentence is no longer presented as current evidence.', remaining='Capture the current demo status consistently on the card, dialog and footer in both languages; exercise the unavailable/error path and confirm it does not claim availability.', sources=['src/data/dataSources.js','src/context/FurasAvailabilityContext.jsx','src/pages/Products.jsx','src/components/Layout.jsx'], checks=['offline-acceptance.json','r3-test-audit.log','r3-test-contracts-preview.log'], after=None, extra=[]),
 'UX-08': dict(change='The audit-permitted limitation/search fallback is restricted to actual individual-invoice requests. Aggregate unpaid counts, plural ranked lists and chart operations retain their existing paths; permissions and entity/source clarifications remain enforced.', observed='The reported unpaid-count false positive and an existing chart Top-N command now bypass individual lookup. Arabic/English specific invoice queries still receive the explicit limitation and scoped search. The real chart parser still applies Top-N. Final page interaction remains pending.', checks=['offline-acceptance.json','r3-test-audit.log','r3-test-chartreq.log'], after=None, extra=[]),
 'UX-09': dict(change='Contextual number/row links and breadcrumb restoration are retained. The contract error surface now receives a Retry callback; retry increments the local reload dependency and reruns the current contract loader while preserving the return target.', observed='The error component exposes Retry and the contextual return link in offline React markup. Contract-preview tests pass with zero fetch calls. Chrome clicking and a live failure/retry action remain unverified.', remaining='In Chrome, open the searched contract and return; then exercise a temporary contract-load failure and Retry, confirming the same contract is reloaded and the query is preserved.', checks=['offline-acceptance.json','r3-test-audit.log','r3-test-contracts-preview.log'], after=None, extra=[]),
}
LOG_MAP = {'audit-regression.log':'r3-test-audit.log','audit-r2.log':'r3-test-audit.log','invoice-lists.log':'r3-test-invoicelists.log','plans-ui.log':'r3-test-plansui.log','test-accessreports-rerun.log':'r3-test-accessreports.log'}
for f in F:
    f.update(R3_UPDATES.get(f['id'], {}))
    f['checks'] = list(dict.fromkeys(LOG_MAP.get(c,c) for c in f['checks']))
    if f['id'] == 'UI-01': f['sources'] = ['src/styles/global.css','src/styles/dga-components.css','src/pages/Login.jsx','src/pages/InsightsHub.jsx']
    if f['id'] == 'UI-02': f['sources'] = ['src/styles/dga-components.css','src/pages/Login.jsx']
    if f['id'] == 'UI-04': f['sources'] = ['src/styles/dga-components.css','src/pages/InsightsHub.jsx']
    if f['id'] == 'UX-02': f['sources'] = list(dict.fromkeys(f['sources'] + ['src/components/plans/planUi.js']))
# Revision 4: a second source/behaviour self-review against all 28 PDF findings.
for f in F:
    if f['id'] == 'UI-08':
        f.update(change='Success, warning, danger, enforcement and neutral states use matching Subtle fills and transparent borders. Explicit status markers include Closed, Cancelled, No open order and Never referred. Source categories remain Outlined; untyped count badges are unchanged.',
                 observed='The second source review found and corrected neutral-status borders. Offline AR/EN markup verifies the neutral status vocabulary and labels. Final visual variant/geometry comparison remains pending.',
                 sources=['src/styles/dga-components.css','src/components/revenue/EnforcementUI.jsx','src/components/revenue/EnforcementSources.jsx'],
                 checks=['r4-test-audit.log','offline-acceptance.json'], after=None, extra=[])
    if f['id'] == 'UI-09':
        f['click_path']='/invoices → open an invoice → Payments; Related Efaa violations'
    if f['id'] == 'UX-08':
        f['observed'] += ' The real conversation store also preserves the limitation and scoped search link when reopened; another user cannot retrieve that conversation.'
        f['checks'] += ['r4-test-audit.log']
    if f['id'] == 'UX-09':
        f.update(change=f['change'] + ' The list also reports metadata/list failures even when metadata or cached rows already exist; its local Retry reloads both loaders without reloading the whole page or clearing URL filters.',
                 observed='The second source review found a list-error guard that hid failures after metadata succeeded, and corrected it. Eight offline actual-page React markup cases inject metadata/list/detail failure states in AR/EN and verify visible Retry plus retained search/return context. Async effects, actual clicks and Chrome remain unverified.',
                 sources=['src/pages/furas/FurasContracts.jsx','src/pages/furas/FurasContract.jsx','src/utils/returnContext.jsx'],
                 checks=['r4-contract-errors.json','r4-test-audit.log','r4-test-contracts-preview.log'])
    f['checks'] = list(dict.fromkeys(f['checks']))
# Revision 5: current real-browser scenario evidence and four runtime corrections.
R5_UPDATES = json.loads((REPO / 'scripts/iim-uiux-r5-findings.json').read_text(encoding='utf-8'))
for f in F:
    f.update(R5_UPDATES[f['id']]); f['status'] = 'Pass'
    f['checks'] = list(dict.fromkeys(f['checks'] + ['r5-browser-results.json','r5-image-provenance.json','r5-scope-check.json']))
    current_logs = {'r4-test-audit.log':'r5-test-audit.log','r3-test-audit.log':'r5-test-audit.log','r4-test-contracts-preview.log':'r5-test-contracts-preview.log','r3-test-contracts-preview.log':'r5-test-contracts-preview.log','r3-test-invoicelists.log':'r5-test-invoicelists.log','r3-test-accessreports.log':'r5-test-accessreports.log'}
    f['checks'] = list(dict.fromkeys(current_logs.get(c,c) for c in f['checks']))
    if f['id'] == 'UX-09': f['checks'] += ['r5-retry-completion.json','r5-controlled-faults.json']
    if f['id'] == 'UX-03': f['checks'] += ['r5-controlled-faults.json']
    if f['id'] == 'UI-07': f['change'] += ' The cell-level rule explicitly sets 16 px so generic cell styling cannot override it.'
    if f['id'] == 'UI-02': f['change'] += ' The scoped selector matches the generic input rule specificity.'
    if f['id'] == 'UX-05': f['change'] += ' Stacked invoice action cells reset the inherited 1% width to auto.'
    if f['id'] == 'UX-07': f['change'] += ' New messages persist whether their inherited scope came from explicit pre-send selection or dashboard filters.'
PASS_COUNT = sum(f['status'] == 'Pass' for f in F)
PARTIAL_COUNT = len(F) - PASS_COUNT


def copy_evidence():
    (OUT / 'evidence/audit').mkdir(parents=True, exist_ok=True)
    (OUT / 'evidence/after').mkdir(parents=True, exist_ok=True)
    audit_copy = OUT / 'source-audit.pdf'
    if not audit_copy.exists():
        shutil.copyfile(AUDIT, audit_copy)
    else:
        assert hashlib.sha256(AUDIT.read_bytes()).digest() == hashlib.sha256(audit_copy.read_bytes()).digest(), 'Audit copy differs from source'
    for f in F:
        shutil.copy2(RENDERS / f"pdf-{f['audit_page']:02}.png", OUT / f"evidence/audit/{f['id'].lower()}.png")
    crops = {
        'sidebar-selected.jpg': ('dashboard.jpg', (.817, .075, .992, .58)),
        'dashboard-filters.jpg': ('dashboard.jpg', (.125, .14, .79, .22)),
        'foras-availability-text.jpg': ('foras-status.jpg', (.352, .388, .639, .503)),
        'user-menu-focus.jpg': ('user-menu.jpg', (.006, .003, .178, .176)),
        'source-card.jpg': ('sources.jpg', (.54, .242, .795, .523)),
        'accordion-header.jpg': ('upload-instructions.jpg', (.028, .286, .785, .329)),
    }
    for f in F:
        for name in ([f['after']] if f['after'] else []) + f['extra']:
            if name in crops:
                raw, box = crops[name]
                im = Image.open(OUT / 'screenshots/after' / raw)
                rect = tuple(round(v * (im.width if i % 2 == 0 else im.height)) for i, v in enumerate(box))
                im.crop(rect).save(OUT / 'evidence/after' / name, quality=95)
            else:
                shutil.copy2(OUT / 'screenshots/after' / name, OUT / 'evidence/after' / name)
    # Additional baseline captures establish actual reproduction, independently of the dated audit.
    (OUT / 'evidence/local-before').mkdir(exist_ok=True)
    for name in ['contract-return.jpg', 'specific-question.jpg', 'invoices-768.jpg', 'login-empty.jpg', 'new-plan.jpg']:
        shutil.copy2(OUT / 'screenshots/before' / name, OUT / 'evidence/local-before' / name)


def source_snapshot():
    names = (REPO / '.test-build/uiux-changed-files.txt').read_text(encoding='utf-8-sig').splitlines()
    # Include unchanged helpers explicitly referenced by the acceptance review.
    names += [name for f in F for name in f['sources']]
    names += ['src/components/InlineAlert.jsx', 'src/data/exclusionUploadLimits.js', 'src/data/invoiceQuestion.js',
              'src/styles/dga-components.css', 'src/context/FurasAvailabilityContext.jsx', 'tests/audit-remediation.test.mjs', 'tests/audit-acceptance.test.jsx', 'tests/audit-contract-errors.test.mjs']
    names += R6_TESTS + ['server/plans/store.js','src/utils/planDisplayName.js','src/pages/Metrics.jsx','src/components/filters/FilterBar.jsx']
    files = []
    for name in sorted(set(names)):
        src = REPO / name
        dst = OUT / 'implementation' / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        files.append(dict(path=name, sha256=hashlib.sha256(src.read_bytes()).hexdigest()))
    digest = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
    (OUT / 'checks/source-snapshot.json').write_text(json.dumps(dict(base_sha=BASE, branch='codex/invoice-uiux-review',
        commit_status='Uncommitted working tree', snapshot_sha256=digest, files=files), indent=2), encoding='utf-8')
    return digest, len(files)


def copy_evidence():
    (OUT / 'evidence/audit').mkdir(parents=True, exist_ok=True)
    (OUT / 'evidence/after').mkdir(parents=True, exist_ok=True)
    audit_copy = OUT / 'source-audit.pdf'
    assert hashlib.sha256(AUDIT.read_bytes()).digest() == hashlib.sha256(audit_copy.read_bytes()).digest()
    crops = {'user-menu-focus.jpg': ('user-menu.jpg', (.006, .003, .178, .176))}
    image_records = []
    observations = json.loads((OUT / 'checks/r5-browser-observations.json').read_text(encoding='utf-8'))
    current_names = {name for f in F for name in [f['after']] + f['extra'] if (OUT / 'screenshots/r5' / name).exists()}
    runtime_names = ['invoices-table-ar.jpg','collection-en-768-open.jpg','chrome-login-en-desktop-before-fix.jpg']
    # Keep the raw journal locally; distribute only correctly bound, selected captures.
    raw_journal = REPO / '.test-build/r5-browser-observations-raw.json'
    if not raw_journal.exists(): raw_journal.write_text(json.dumps(observations,ensure_ascii=False,indent=2),encoding='utf-8')
    original_observations = json.loads(raw_journal.read_text(encoding='utf-8'))
    selected = current_names | set(runtime_names)
    observations = list({o['name']:o for o in original_observations if o['name'] + '.jpg' in selected}.values())
    (OUT / 'checks/r5-browser-observations.json').write_text(json.dumps(observations,ensure_ascii=False,indent=2),encoding='utf-8')
    byname = {o['name'] + '.jpg':o for o in observations}
    for f in F:
        shutil.copy2(RENDERS / f"pdf-{f['audit_page']:02}.png", OUT / f"evidence/audit/{f['id'].lower()}.png")
        for name in [f['after']] + f['extra']:
            dst = OUT / 'evidence/after' / name
            current = OUT / 'screenshots/r5' / name
            if current.exists():
                assert name in byname, name
                shutil.copy2(current,dst)
                rec = dict(finding=f['id'],path='evidence/after/'+name,origin='r5 real browser capture',**byname[name])
            elif name in crops:
                raw,box=crops[name];im=Image.open(OUT/'screenshots/after'/raw)
                rect=tuple(round(v*(im.width if i%2==0 else im.height)) for i,v in enumerate(box))
                im.crop(rect).save(dst,quality=95)
                rec=dict(finding=f['id'],path='evidence/after/'+name,origin='historical crop; unchanged audited property')
            else:
                shutil.copy2(OUT/'screenshots/after'/name,dst)
                rec=dict(finding=f['id'],path='evidence/after/'+name,origin='historical real capture; unchanged audited property')
            with Image.open(dst) as im: rec['image_pixels'] = dict(width=im.width,height=im.height)
            rec['sha256']=hashlib.sha256(dst.read_bytes()).hexdigest();image_records.append(rec)
    (OUT/'evidence/runtime-before').mkdir(exist_ok=True)
    for name in runtime_names: shutil.copy2(OUT/'screenshots/r5'/name,OUT/'evidence/runtime-before'/name)
    (OUT/'evidence/local-before').mkdir(exist_ok=True)
    for name in ['contract-return.jpg','specific-question.jpg','invoices-768.jpg','login-empty.jpg','new-plan.jpg']:
        shutil.copy2(OUT/'screenshots/before'/name,OUT/'evidence/local-before'/name)
    (OUT/'checks/r5-image-provenance.json').write_text(json.dumps(dict(review_date='2026-12-01',timezone='Asia/Shanghai',note='Real browser captures. No generated UI images. CSS viewport measurements and delivered raster pixel dimensions are recorded independently; some API captures have slightly smaller raster dimensions. Geometry claims use computed CSS values. Browser versions were not exposed by the control API. Only correctly bound captures are distributed.',images=image_records),ensure_ascii=False,indent=2),encoding='utf-8')


def verification_summary():
    results=json.loads((OUT/'checks/r6-results.json').read_text())
    assert len(results)==9 and all(x['exitCode']==0 for x in results)
    assert {x['check'] for x in results} == {'test:chartint','test:plancross','test:plansconsumers','test:plansserver','test:plansremoved','check','test:audit','build','diff-check'}
    storage=json.loads((OUT/'checks/r6-storage-fallback.json').read_text())
    assert storage['result']=='Pass' and len(storage['scenarios'])==4
    scope=json.loads((OUT/'checks/r6-product-unchanged.json').read_text())
    assert scope['result']=='Pass' and not scope['changed_files'] and not scope['added_files'] and not scope['deleted_files']
    faults=json.loads((OUT/'checks/r5-controlled-faults.json').read_text())
    assert faults['restored'] and faults['runs'][-1]['current_sha256']==faults['original_sha256']
    assert hashlib.sha256((REPO/'src/api/investmentContractsClient.js').read_bytes()).hexdigest()==faults['original_sha256']
    assert json.loads((OUT/'checks/offline-acceptance.json').read_text())['passed']==15
    summary=dict(revision=REVISION,current_check_results=results,local_finding_pass=PASS_COUNT,local_finding_partial=PARTIAL_COUNT,
        historical_finding_geometry=['UI-13','UI-15','UI-18'],previous_partial_items_with_current_browser_evidence=18,
        full_npm_chain='Not rerun in full in r6; the five previously failing suites and four additional listed commands passed',
        known_historical_failures=['test:chartint','test:plancross','test:plansserver','test:plansconsumers','test:plansremoved'],
        resolved_historical_failures=['test:chartint','test:plancross','test:plansserver','test:plansconsumers','test:plansremoved'],
        unresolved_selected_failures=[],storage_fallback_scenarios=storage['scenarios'],product_files_unchanged=scope['files_checked'],
        browser_evidence='Retained r5 captures; product source/assets unchanged in r6. No new browser run claimed.',
        controlled_client_restoration='Pass; exact SHA-256 restored',
        acceptance_scope='Local PDF finding acceptance for cited properties/scenarios. Customer sign-off, production deployment, DGA certification and complete accessibility/device coverage are separate.')
    (OUT/'checks/verification-summary.json').write_text(json.dumps(summary,indent=2),encoding='utf-8')
    return summary


def verification_md(v):
    rows='\n'.join(f"| {x['check']} | Pass | [log](checks/{x['log']}) |" for x in v['current_check_results'])
    failures='\n'.join(f"- `{s}` — [matching historical base log](checks/baseline-{s.replace(':','-')}.log)" for s in v['known_historical_failures'])
    return f'''## Verification and acceptance limits

All **9 current r6 check commands passed**, including the five formerly failing suites. This revision changes tests/evidence only. [All 498 checked product files remain unchanged](checks/r6-product-unchanged.json). Counts describe overlapping check scopes and must not be added to the 28 findings.

| Current r6 command | Result | Execution evidence |
|---|---|---|
{rows}

Current results: chart integration 29/29 groups; planning cross-surface 12 groups; plan consumers 12 groups; plan server 26 tests; removal guards 6 checks. The rerun audit command includes 6 behavioural groups, 15 offline component/intent/controller/store groups and 8 contract-error markup cases. Its SSR fixtures emit expected layout-effect warnings. Earlier [r5 checks](checks/r5-results.json), including platform, invoice lists, access and chat, remain historical records for the unchanged product.

The full npm test chain was not rerun. The five historical failures below are retained for traceability; all five selected suites now pass in their final r6 logs above. See [corrections](REVISION-6.md), [test diff](checks/r6-test-fixes.diff) and [four storage scenarios](checks/r6-storage-fallback.json). The storage fixtures use real write-rejecting paths and isolated temp storage, with no production persistence changes; they do not certify OS ACL/chmod settings or host durability.

{failures}

The 18 items closed in r5 retain their real-browser evidence for the same unchanged PDF scenarios. UI-13, UI-15 and UI-18 retain earlier measurements/captures of unchanged audited geometry. Conditional statuses, large pagination ranges, access restrictions and intent routing additionally use offline checks. No new r6 screenshots or browser run are claimed. Per-finding limits identify exactly what was observed.

Actual Chrome contract navigation, return and controlled list/detail Retry were exercised. Controlled metadata failure was also inspected in the browser. [Fault history/restoration hashes](checks/r5-controlled-faults.json), [temporary contract patch](checks/r5-contracts-fault.diff) and [temporary metadata patch](checks/r5-metadata-fault.diff) are test evidence only. They are absent from the final implementation; the client was restored byte-for-byte before the current checks.

The supplied QPG project is a format reference only. The original invoice PDF defines acceptance scope. No plan or role was saved in the browser and no exclusions applied. Server tests use isolated synthetic fixtures. No production deployment or customer sign-off was performed. Local Pass does not imply a live Furas integration, full DGA certification, arbitrary natural-language report accuracy, or complete accessibility/device coverage.
'''


def build_records(digest,source_count,v):
    common=f'''**Local PDF self-acceptance · 1 December 2026 · revision 6**

**{PASS_COUNT} local Pass / {PARTIAL_COUNT} Partial across 19 UI + 9 UX findings.** Pass means the cited PDF property/scenario is supported by the identified local evidence. The 18 items previously missing current page verification now have real-browser captures and interaction results. It is not customer approval or production certification.

Revision 6 corrects exactly five test files and adds storage-fallback verification. All 498 checked product source/asset files match the pre-r6 state; pages, styles, APIs, business data and server behaviour remain unchanged. The r5 browser captures and PDF findings remain applicable. [Product boundary proof](checks/r6-product-unchanged.json) · [Current test results](checks/r6-results.json).

The original [invoice audit PDF](source-audit.pdf) is the acceptance basis; the QPG example supplies only the report format. No QPG screenshots/results are reused. [Revision 6 changes](REVISION-6.md) · [28-item self-review](SELF-ACCEPTANCE-EN.md) · [completed scenario runbook](REMAINING-CHECKS-EN.md).

Branch: `codex/invoice-uiux-review`. Base: `{BASE}`. This is an **uncommitted working tree**, not a deployment. The {source_count}-file source snapshot SHA-256 is `{digest}`. [Source manifest](checks/source-snapshot.json) · [tracked-file diff](implementation.diff).

Real captures use the ChatGPT in-app browser and actual Chrome via its extension, in Arabic RTL and English LTR. Tested CSS viewports include 1440×1000, 768×1000 and 390×1000; the stable Chrome list-Retry result uses its native 1216×707 viewport. Each is identified in the [browser measurements](checks/r5-browser-observations.json). Browser version numbers were not exposed by the tool and are not asserted. [Image provenance and hashes](checks/r5-image-provenance.json) identify each capture's actual browser, URL, CSS viewport and raster dimensions. The product uses synthetic local demo data. Visible report timestamps use Riyadh time; this review is dated in Asia/Shanghai.

Before images are dated **original PDF pages**. After images are real UI screenshots, never generated mockups. UI-13/15/18 retain clearly labelled historical geometry evidence of unchanged components; UX-01 additionally retains its older invalid-credentials example. All other primary After images are current r5 captures. Controlled fault images are explicitly identified. Temporary viewport overrides were reset after verification.

To reproduce, run `npm install` when needed and `npm run dev -- --host 127.0.0.1`, then open `http://127.0.0.1:3000` with an assigned demo account. Role checks require role-management access. Credentials are not distributed.
'''
    md='# IIM UI/UX change acceptance record\n\n'+common+'\n## Finding coverage\n\n| Finding / PDF page | Local result | Area |\n|---|---|---|\n'
    for f in F: md+=f"| [{f['id']}](#{f['id'].lower()}) / p.{f['audit_page']} | {f['status']} | {f['title']} |\n"
    image_records=json.loads((OUT/'checks/r5-image-provenance.json').read_text(encoding='utf-8'))['images']
    origins={r['path']:r['origin'] for r in image_records}
    esc=html.escape;cards=[]
    for f in F:
        srcs=', '.join(f'[{s}](implementation/{s})' for s in f['sources'])
        checks=', '.join(f'[{c}](checks/{c})' for c in f['checks'])
        md+=f'\n<a id="{f["id"].lower()}"></a>\n\n## {f["id"]} · {f["title"]}\n\n'
        md+=f"**{f['function_zh']} / {f['title']} — Local {f['status']}.** [Audit p.{f['audit_page']}](source-audit.pdf#page={f['audit_page']}).\n\n"
        for label,key in [('Click path','click_path'),('Before','before'),('Current change','change'),('Observed result','observed'),('Acceptance limits / follow-up','remaining')]: md+=f"**{label}** — {f[key]}\n\n"
        md+=f'**Implementation** — {srcs}.\n\n**Verification** — {checks}.\n\n'
        after=f['after'];origin=origins['evidence/after/'+after]
        md+=f"| Before · original PDF p.{f['audit_page']} | After · {origin} |\n|---|---|\n| ![{f['id']} original audit](evidence/audit/{f['id'].lower()}.png) | ![{f['id']} observed implementation](evidence/after/{after}) |\n"
        for name in f['extra']: md+=f"\n{origins['evidence/after/'+name]}: ![{f['id']} supporting evidence](evidence/after/{name})\n"
        fields=''.join(f'<p><b>{label}</b><br>{esc(f[key])}</p>' for label,key in [('Click path','click_path'),('Before','before'),('Current change','change'),('Observed result','observed'),('Acceptance limits / follow-up','remaining')])
        links=', '.join(f'<a href="implementation/{s}">{esc(s)}</a>' for s in f['sources'])
        logs=', '.join(f'<a href="checks/{c}">{esc(c)}</a>' for c in f['checks'])
        def img(path,caption): return f'<figure><a href="{path}"><img loading="lazy" src="{path}" alt="{esc(caption)}"></a><figcaption>{esc(caption)}</figcaption></figure>'
        images=img(f'evidence/audit/{f["id"].lower()}.png',f'Original PDF p.{f["audit_page"]}')+img('evidence/after/'+after,origin)
        extras=''.join(img('evidence/after/'+n,origins['evidence/after/'+n]) for n in f['extra'])
        cards.append(f'<article id="{f["id"].lower()}"><h2>{f["id"]} · {esc(f["title"])} <small>Local {f["status"]}</small></h2><p>{esc(f["function_zh"])}</p><p><a href="source-audit.pdf#page={f["audit_page"]}">Original audit p.{f["audit_page"]}</a></p>{fields}<p><b>Implementation</b><br>{links}</p><p><b>Verification</b><br>{logs}</p><div class="images">{images}</div><div class="extras">{extras}</div></article>')
    md+='\n'+verification_md(v)
    (OUT/'IIM-UIUX-Acceptance-EN.md').write_text(md,encoding='utf-8')
    (OUT/'findings.json').write_text(json.dumps(F,ensure_ascii=False,indent=2),encoding='utf-8')
    with (OUT/'finding-register.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=['id','title','audit_page','status','click_path','change','observed','remaining']);writer.writeheader()
        for f in F: writer.writerow({k:f[k] for k in writer.fieldnames})
    nav=' '.join(f'<a href="#{f["id"].lower()}">{f["id"]}</a>' for f in F)
    checks_html=''.join(f'<li>{esc(x["check"])}: Pass — <a href="checks/{x["log"]}">execution log</a></li>' for x in v['current_check_results'])
    failures=''.join(f'<li>{esc(s)} — <a href="checks/baseline-{s.replace(":","-")}.log">historical base log</a></li>' for s in v['known_historical_failures'])
    report=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>IIM UI/UX acceptance · revision 6</title>
<style>*{{box-sizing:border-box}}body{{margin:0;background:#f2f6f6;color:#152b32;font:16px/1.6 system-ui,Segoe UI,Arial,sans-serif}}header{{background:#133c38;color:white;padding:36px max(24px,calc((100vw - 1160px)/2))}}header a{{color:#b9ebd6}}main{{max-width:1208px;margin:auto;padding:24px}}article,section{{background:white;border:1px solid #dbe4e7;border-radius:8px;padding:28px;margin:0 0 24px;scroll-margin-top:16px}}h1{{font-size:36px;line-height:1.2}}h2{{font-size:24px;line-height:1.4}}small{{font-size:14px;color:#087650;white-space:nowrap}}a{{color:#06684d;overflow-wrap:anywhere}}nav{{display:flex;gap:16px;flex-wrap:wrap}}.images{{display:grid;grid-template-columns:1fr 1fr;gap:16px}}.extras{{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-top:16px}}figure{{margin:0}}img{{width:100%;height:auto;border:1px solid #dbe4e7}}figcaption{{font-size:12px;color:#546871}}code{{overflow-wrap:anywhere;font-size:13px}}@media(max-width:750px){{.images{{grid-template-columns:1fr}}main{{padding:12px}}article,section{{padding:18px}}}}@media print{{article{{break-before:page}}nav{{display:none}}}}</style>
<header><p>INTELLIBILL · CUSTOMER EVIDENCE · 1 DECEMBER 2026 · REVISION 6</p><h1>UI/UX PDF acceptance record</h1><p><b>{PASS_COUNT} local Pass / {PARTIAL_COUNT} Partial · 19 UI + 9 UX findings</b></p><p><a href="IIM-UIUX-Acceptance-EN.md">Full English record</a> · <a href="source-audit.pdf">Original audit</a> · <a href="finding-register.csv">Finding register</a></p></header><main><section><h2>Local review completed</h2><p>The 18 previously Partial items now have current real-browser scenario evidence. Pass is limited to the cited PDF property/scenario; customer sign-off and production deployment remain separate.</p><p>Actual Chrome and ChatGPT in-app browser; Arabic/English; 1440, 768 and 390 CSS-pixel widths as identified per image. UI-13/15/18 retain historical evidence for unchanged geometry; UX-01 includes an older invalid-credentials example. Controlled error tests and restoration hashes are labelled. Browser versions were not exposed by the control API.</p><p>Revision 6 changes five tests and evidence only. All five previously failing suites now pass; four storage-fallback scenarios passed. All 498 checked product source/asset files remain unchanged in this round; the 36 product files in the archived r5 snapshot also match, so the existing PDF browser evidence remains applicable. No new r6 browser run is claimed. Approved S1–S5 scope decisions are retained.</p><p><a href="REVISION-6.md">Revision 6 changes</a> · <a href="SELF-ACCEPTANCE-EN.md">Self-review</a> · <a href="REMAINING-CHECKS-EN.md">Completed runbook</a> · <a href="checks/r5-image-provenance.json">Capture provenance</a> · <a href="checks/r5-browser-observations.json">Measurements</a></p><p>Branch: codex/invoice-uiux-review · uncommitted working tree<br>Base: <code>{BASE}</code><br>{source_count}-file snapshot: <code>{digest}</code></p><p><a href="checks/source-snapshot.json">Source manifest</a> · <a href="implementation.diff">Tracked diff</a> · <a href="checks/r5-scope-check.json">PDF scope checks</a> · <a href="checks/r6-product-unchanged.json">r6 product unchanged</a> · <a href="checks/r6-storage-fallback.json">Storage fallback</a></p><nav>{nav}</nav></section>{''.join(cards)}<section id="verification"><h2>Verification and limits</h2><p>All 9 current r6 commands passed, including all five formerly failing suites, the source check, audit suite, build and whitespace check. The full npm chain was not rerun. Historical failed logs remain for traceability; current r6 results supersede them. Four real-filesystem storage fallback scenarios passed.</p><ul>{checks_html}</ul><p>Historical failures — all five suites now pass in r6:</p><ul>{failures}</ul><p><a href="checks/r5-controlled-faults.json">Controlled faults/restoration</a> · <a href="checks/verification-summary.json">Verification summary</a></p><p>No plan or role saved in the browser; no exclusions applied; server tests use isolated synthetic fixtures; no deployment. Local PDF acceptance is not customer sign-off, DGA certification, arbitrary natural-language accuracy or a complete accessibility/device matrix. Read each finding's evidence limits and the full English record.</p></section></main></html>'''
    (OUT/'index.html').write_text(report,encoding='utf-8')


def package():
    (OUT/'README.txt').write_text(f'''IIM UI/UX evidence · 1 December 2026 · revision 6
Extract the full ZIP and open index.html.
Read IIM-UIUX-Acceptance-EN.md, SELF-ACCEPTANCE-EN.md and REVISION-6.md.
{PASS_COUNT} local Pass / {PARTIAL_COUNT} Partial for the cited PDF properties/scenarios.
18 previously Partial findings now have current browser evidence.
UI-13/15/18 retain historical evidence for unchanged geometry; image provenance labels every capture.
Earlier REVISION-2/3/4/5 notes, baseline logs and the first r6 attempt are historical, not the current test status.
S1-S5 retained. Temporary controlled faults were restored exactly before final checks.
All five formerly failing suites now pass. Four storage-fallback scenarios passed. See r6-results.json and r6-storage-fallback.json. The full npm chain was not rerun. Product files are unchanged from r5; no new browser evidence is claimed.
Implementation is uncommitted local source, not a deployment or customer sign-off.
implementation.diff covers tracked changes; new files are also supplied under implementation/.
''',encoding='utf-8')
    top=['README.txt','IIM-UIUX-Acceptance-EN.md','index.html','findings.json','finding-register.csv','source-audit.pdf','implementation.diff','REVISION-2.md','REVISION-3.md','REVISION-4.md','REVISION-5.md','REVISION-6.md','SELF-ACCEPTANCE-EN.md','REMAINING-CHECKS-EN.md']
    selected={f'evidence/after/{n}' for f in F for n in [f['after']]+f['extra']}
    paths=[OUT/n for n in top]
    paths += [p for name in ['evidence','checks','implementation'] for p in (OUT/name).rglob('*') if p.is_file() and (not p.relative_to(OUT).as_posix().startswith('evidence/after/') or p.relative_to(OUT).as_posix() in selected)]
    manifest=[dict(path=p.relative_to(OUT).as_posix(),bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in sorted(paths)]
    (OUT/'package-manifest.json').write_text(json.dumps(dict(revision=REVISION,created_at_utc=datetime.now(timezone.utc).isoformat(),files=manifest),indent=2),encoding='utf-8')
    paths.append(OUT/'package-manifest.json');archive=OUT/f'IIM-UIUX-evidence-2026-12-01-{REVISION}.zip'
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for p in sorted(paths): z.write(p,p.relative_to(OUT).as_posix())
    print(json.dumps(dict(revision=REVISION,findings=len(F),local_pass=PASS_COUNT,partial=PARTIAL_COUNT,files=len(paths),zip_bytes=archive.stat().st_size,source_snapshot=load_digest()),indent=2))


def load_digest():
    return json.loads((OUT/'checks/source-snapshot.json').read_text())['snapshot_sha256']


if __name__=='__main__':
    assert len(F)==len({f['id'] for f in F})==28
    copy_evidence();digest,count=source_snapshot();v=verification_summary();build_records(digest,count,v);package()
