"""Build a traceable review register from extracted handbook table rows.

Run extract-handbook-stories.py first. Statuses are explicit review observations,
not derived from the draft's 'Existing' labels or claims of acceptance.
"""
from pathlib import Path
import collections
import json

root = Path(__file__).resolve().parents[1]
rows = json.loads((root / 'tmp/requirements-review/stories.json').read_text(encoding='utf-8'))
groups = [
 (1,7,'P00','/login + common frame','src/pages/Login.jsx; src/context/AuthContext.jsx; src/components/Layout.jsx'),
 (8,16,'P01','/insights','src/pages/InsightsHub.jsx; src/components/insights/InsightsDashboard.jsx'),
 (17,24,'P02','/smart-reports','src/pages/SmartReportsPage.jsx; src/data/assistantRouter.js'),
 (25,32,'P03','/planning','src/pages/PlanningArea.jsx; src/data/planTargets.js'),
 (33,41,'P04','/enforcement','src/pages/EnforcementHome.jsx; src/pages/EnforcementOrders.jsx'),
 (42,49,'P05','/enforcement-orders/:enforceNum','src/pages/EnforcementOrderPage.jsx; src/components/revenue/OrderJourney.jsx'),
 (50,59,'P06','/exclusions','src/pages/Exclusions.jsx'),
 (60,64,'P07','/products','src/pages/Products.jsx; src/data/catalog.js'),
 (65,69,'P08','/products/:key','src/pages/ProductPage.jsx; src/data/productInsights.js'),
 (70,75,'P09','/invoices','src/pages/Invoices.jsx; src/components/CsvExport.jsx; server/lists.js'),
 (76,84,'P10','/collection','src/pages/Collection.jsx; src/components/revenue/IssueWorklist.jsx'),
 (85,93,'P11','/invoices/:id','src/pages/InvoicePage.jsx; src/components/record/InvoiceParts.jsx'),
 (94,98,'P12','/contracts','src/pages/Contracts.jsx; server/contracts.js'),
 (99,103,'P13','/contracts/:no','src/pages/ContractPage.jsx; server/contracts.js'),
 (104,111,'P14','/risk','src/pages/Risk.jsx; src/components/revenue/IssueWorklist.jsx'),
 (112,117,'P15','/decisions','src/pages/Decisions.jsx; src/data/workflowStore.js'),
 (118,121,'P16','/analysis/:taskId','src/pages/AnalysisResultPage.jsx; src/analysis/analysisTasks.js'),
 (122,126,'P17','/settings/metrics','src/pages/Metrics.jsx; src/data/metricDictionary.js; src/data/ruleRegistry.js')
]
# A route being present is not evidence that every acceptance criterion passes.
notes = {
 1: ('外部依赖', '仅本地演示身份；需提供 Ministry SSO、服务端会话与身份声明。'),
 2: ('部分实现', '演示范围过滤与回归已存在；生产权限必须来自可信身份，不能信任浏览器传入的范围。'),
 4: ('部分实现', '本地以阿拉伯语和英语为主；是否要求中文仍须确认。'),
 5: ('外部依赖', '本地只读角色不等于服务端生产授权；需身份、操作权限和不可篡改审计。'),
 6: ('待确认', '通知触发条件、接收人和通道尚未确定；不擅自接入邮件或发送通知。'),
 13: ('待确认', '已有演示目标；正式目标版本、批准人和生效日期尚未提供。'),
 14: ('部分实现', '本轮启用当前数据服务的 Decision Room，仪表盘与导航提供入口；完整跨模块决策类别和生产协作仍待对接。'),
 15: ('部分实现', '浏览器打印已存在；手册提议服务端生成 PDF，仍需确认交付方式。'),
 16: ('待确认', '本地存在解释模块，但自然语言能力范围和 Q-F1 仍需确认。'),
 17: ('部分实现', '当前为规则识别和模板报告；语言模型需求、供应商和隐私条件待确认。'),
 21: ('部分实现', '文件读取已有本地流程；正式类型上限、保留期与生产处理机制待确认。'),
 22: ('部分实现', '本地多格式导出已有实现与回归；PDF 主要依赖打印，服务端生成仍是提议。'),
 23: ('外部依赖', '历史保存在浏览器；跨设备服务端持久化、身份与保留期未落地。'),
 24: ('外部依赖', '演示组织过滤不能替代生产端可信身份授权。'),
 26: ('部分实现', '目标编辑、版本化本地存储可用；服务器保存和正式审批尚缺。'),
 28: ('外部依赖', '预算为演示值；预算来源和字段映射、正式导入权限待确认。'),
 29: ('部分实现', '当前已有按月权重与汇总，较草稿仅默认曲线有进展；正式月度曲线待提供。'),
 30: ('待确认', '预测算法、阈值与适用期限需要业务验证；不得显示为已验证概率。'),
 32: ('待确认', '推荐行动方法和责任边界尚未批准。'),
 40: ('外部依赖', '当前使用演示 Sanad 数据；未接入真实同步。'),
 41: ('本轮补齐', '新增当前筛选后全部执行请求 CSV，保留请求号、原始状态、金额、关联数、匹配状态、转交日期与筛选元数据；覆盖空结果。'),
 48: ('外部依赖', '自动提取真实附件需 Sanad 接口；现有模拟不能算真实集成。'),
 49: ('待确认', '现有状态/关闭原因展示需与正式原因代码、撤回条件和操作审计逐项确认。'),
 53: ('本轮补齐', '新增排除专用 CSV 模板与列说明，显示允许的规则；最大 2 MiB、5000 行。'),
 54: ('部分实现', '专用 CSV 已接服务端逐行预检：标识、组织与范围、规则开关、证据、重复、未付余额与部分源条件；真实来源核验和生产权限仍需对接。'),
 55: ('部分实现', '新增接受行预览与人工确认，确认前重新校验并防止过期预览；应用到本地演示分析层。正式审批服务待对接。'),
 56: ('本轮补齐', '新增完整拒绝行及原因下载；修正后的拒绝文件可重新导入，不必手工删除辅助列。'),
 57: ('待确认', '当前采用 S6 自动应用假设；正式审批模型不应由本轮自行改写。'),
 58: ('部分实现', '支持单行及整批撤回、保留本地历史，恢复先前分析状态且不撤销其他批次原因；新数据纳入当前账户/机构备份。正式不可篡改审计仍待对接。'),
 59: ('本轮补齐', '新增排除清单完整流式 CSV，沿用当前原因、范围与优先顺序；金额与现有服务统一，超大文件支持直接保存。'),
 64: ('待确认', '产品目录管理权限、版本与持久化未定义，当前目录来自本地代码。'),
 69: ('外部依赖', '资产回报需要资产价值与关联数据，不能由现有发票估造。'),
 70: ('部分实现', '本地发票列表有全部/已收款视图；需按验收标准区分部分收款和全额收款。'),
 75: ('部分实现', '大 CSV 流式导出已有回归；复扫补入范围、参考日期、规则版本、排序、行数和配置元数据。超长上下文显示明确省略提示与摘要，不静默截断。'),
 79: ('待确认', '排序权重为演示配置，需要业务认可与边界样本。'),
 80: ('待确认', '已有按是否超过到期日加宽限期区分；宽限期口径需要业务确认，不能将演示默认值认定为正式规则。'),
 81: ('部分实现', '当前有未收款分析入口；需按样本验收分析范围、结果及返回路径，不等于真实模型推理。'),
 83: ('部分实现', '催收列表单行可打开 Decision Room 指派和记录下一步；责任人为本地标签，正式用户目录、跨人协作与通知仍需生产服务。'),
 84: ('本轮补齐', '新增完整优先队列流式导出，含排名、分数、类别和双语下一步；全量顺序与分页列表一致。'),
 87: ('外部依赖', '来源块仍含演示记录；需真实数据映射和源更新时间。'),
 89: ('部分实现', '发票详情已有待核查问题与风险提示；正式检测口径和业务样本仍待验证。'),
 90: ('待确认', '草稿关于审核是否改变数字的描述须与现有决策叠加行为确认；本轮未改金额口径。'),
 91: ('外部依赖', '本地备注不是可追溯的服务端正式审计记录。'),
 92: ('部分实现', '已有执行单、文档和合同关联导航；真实链路依赖权威来源与关联键，演示关联不能替代。'),
 98: ('外部依赖', '跨合同应开未开发票清单依赖 Furas 分期计划及开票关联。'),
 103: ('部分实现', '商业登记提示存在；纠错链、低置信度处理和权威登记状态来源待落实。'),
 107: ('待确认', '同类异常阈值和样本门槛是演示规则，需要业务验证。'),
 110: ('缺口', '风险页尚未提供正式风险权重管理和变更审计。'),
 111: ('外部依赖', '死亡信息依赖获准权威数据源；按草稿要求暂缓，不推断自然人死亡。'),
 121: ('外部依赖', '分析结果生命周期、刷新恢复与服务端保留策略未完成。'),
 122: ('本轮补齐', '修正规划目标说明和空白值；规划值明确跳转到其独立年/实体/计划上下文。'),
 123: ('本轮补齐', '新增规则视图；显示当前开关、影响、演示版本、生效日期和独立的正式批准待确认状态。'),
 124: ('部分实现', '补充公式与数据映射入口；来源仅为草稿映射，逐字段批准、转换和生产映射仍缺。'),
 125: ('本轮补齐', '明确未提供正式批准人和批准日期；不将数据截止日期显示为定义更新时间。批准证据仍待提供。'),
 126: ('外部依赖', '尚无正式版本编辑、审批、生效与审计服务；只读演示视图不能替代。')
}
for n in range(112,118):
    notes[n] = ('部分实现', {
      112: '新增 /decisions，使用当前数据服务的未收款优先队列；尚非所有模块的完整决策集合。',
      113: '支持队列类别、组织/来源/期间范围，以及已存动作的责任人与状态筛选。',
      114: '可保存本地责任人标签和期限、标识逾期；未连接真实用户目录或发送通知。',
      115: '支持状态、备注和附加本地历史，刷新可恢复；正式审批与共享审计仍需生产服务。',
      116: '决策队列和动作可打开实际发票详情，再访问已有合同、执行单及来源证据。',
      117: '保存首次/最新动作时的实际观测指标与版本；不将差值宣称为决策造成的效果。'
    }[n])

assert len(rows) == 126 and {x['id'] for x in rows} == {f'US-{i:03}' for i in range(1,127)}
out = []
for row in rows:
    n = int(row['id'][3:])
    group = next(g for g in groups if g[0] <= n <= g[1])
    status, finding = notes.get(n, ('已定位演示路径', '找到对应页面/模块；本轮未逐条执行该故事的全部验收标准，需保留业务样本与逐项验收证据。'))
    evidence = group[4].split('; ')
    assert all((root / p).is_file() for p in evidence), evidence
    out.append({**row, 'pageId': group[2], 'route': group[3], 'localStatus': status, 'finding': finding, 'codeEvidence': evidence, 'acceptanceVerifiedThisRound': False})
base = root / 'docs/requirements-implementation-matrix-2026-10-25'
base.with_suffix('.json').write_text(json.dumps(out, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
def clean(s): return ' '.join(s.split()).replace('|', '\\|')
counts = collections.Counter(x['localStatus'] for x in out)
md = ['# IIM 草稿需求与本地实现对照（2026-10-25）', '',
 '来源：客户提供的 IIM Handbook v0.2（59 页），完整提取 US-001–US-126 共 126 条；页码为 PDF 文件页码。配套 JSON 保留原始故事、全部验收标准和草稿状态。', '',
 '范围：本地代码与客户草稿的静态追溯，加本轮指标字典专项验证。未访问客户线上 demo，不宣称两者同版本；未将草稿 Existing 视为当前已验收。所有故事的完整验收仍须记录用例、输入、预期与实际结果。', '',
 '本轮补齐表示明确的本地界面/说明修复，不表示完整故事或生产要求已获客户验收。已定位演示路径仅确认代码位置，不代表全部验收标准完成。', '',
 '状态统计：' + '；'.join(f'{k} {v}' for k,v in counts.items()) + '。', '',
 '## 现阶段边界与需要客户确认的事项', '',
 '- 正式 SSO、服务端可信范围/角色、持久化和审计需要生产后端；当前生产模式有阻断保护。',
 '- XLSX 仍在 SO 审核；SO 的具体角色、字段归属、主键、日期/金额/状态转换与验收样本需确认。',
 '- 确认 S6 自动应用、S9 取消转执行处理、排除批准权限与正式口径；本轮不改变现有金融计算开关。',
 '- 确认年度覆盖目标、月权重、预算来源、预测方法及正式审批版本；演示默认值不视为正式目标。',
 '- Decision Room 已提供当前数据服务的本地队列、指派和状态历史；真实用户目录、跨用户协作和完整审批仍需确认与对接。',
 '- 三类清单导出和排除 CSV 工作流已补齐本地能力；正式文件审批、权威数据核验与持久化审计仍需生产服务。',
 '- 官方完整组件库/深色令牌、生成式 AI、真实 OCR、外部数据保留与通知通道仍有待明确；不声称完整设计合规。', '',
 '## 页面与路由', '', '| 页面 | 当前预期地址 | 代码证据 |', '|---|---|---|']
for _,_,page,route,files in groups: md.append(f'| {page} | `{route}` | '+', '.join(f'`{p}`' for p in files.split('; '))+' |')
md += ['', '## 126 条逐项登记', '', '| 故事 / PDF 页 | 页面 | 草稿用户故事 | 本地状态 | 差异与剩余工作 |', '|---|---|---|---|---|']
for x in out:
    md.append(f"| {x['id']} / p{x['pdfPage']} | {x['pageId']} | {clean(x['story'])} | {x['localStatus']} | {clean(x['finding'])} |")
md += ['', '## 本轮实际修改', '',
 '- 后续补齐阶段已新增三类清单导出、排除文件完整本地流程、独立 Decision Room 与备份支持；具体入口、验证及生产边界见 `docs/workflow-completion-2026-10-25.md`。',
 '- 指标字典增加指标、排除规则、公式、数据映射四个视图，支持键盘操作与手机换行。数据映射视图目前提供草稿来源和口径说明，尚非逐字段的正式映射管理器。',
 '- 修复 5 个规划相关指标的空白/破折号，提供明确的规划页链接；规划有独立年份、实体与草稿目标上下文，不能直接复用发票范围数字。',
 '- 将年度目标与收入预算拨款区分，说明覆盖目标 × 调整后支出预算和可编辑的月度权重。',
 '- S9 取消转执行说明与当前服务端计算开关一致，ENF-1 保持独立报告维度；INC-1、EXE-1、OBJ-1 的说明与默认启用配置一致。没有修改金额计算或规则开关。',
 '- 各指标/规则明确正式批准待确认、批准人和日期未提供；数据截止日改称数据参考日；完整度改称范围估计下界。',
 '- 原始故事、验收标准、草稿状态与本地判断分栏保存，避免将草稿状态自动继承为本地验收结论。', '',
 '## 验证证据', '',
 '- 首次补齐阶段的 `npm test` 完整通过：151 个平台检查、10 组对话检查及命令内其余数据/键盘/导航/历史/组织范围/导出回归。日志：`tmp/requirements-test.log`。复扫阶段另见 `docs/rescan-findings-2026-10-25.md`。',
 '- `npm run build` 通过（前端、服务端和 API）。日志：`tmp/requirements-build.log`。',
 '- `tests/metric-dictionary-ui.mjs`：英文 1440px、阿拉伯语 375px 各 4 个字典视图，共 8 项通过；另检查了键盘激活、规划链接、空值、批准提示和 S9 说明。无页面错误或整页横向溢出。记录与截图：`.audit-artifacts/2026-10-25-metric-dictionary/`。',
 '- 这组证据针对本轮本地修复，不构成正式业务批准或 126 条故事的全量验收；未执行真实 SSO、外部数据接口、真实生产权限或人工系统文件选择器验收。', '']
base.with_suffix('.md').write_text('\n'.join(md), encoding='utf-8')
print(json.dumps({'stories':len(out), 'pages':len(groups), 'counts':counts}, ensure_ascii=False))
