# /contracts 本地模拟数据

`/contracts` 和 `/contracts/:no` 已同步自 `D:/沙特/staging/invoice-frontend` 当前版本的页面，保留原列表、筛选、分页、详情、记录对比、分期、发票引用、语言切换及 CSV 导出。

本项目合同页面使用 `src/api/investmentContractsClient.js` 的纯前端模拟数据实现，固定读取 `src/data/demo/investmentContracts.json`，不请求真实合同服务，也不依赖 `/api/furas/*`、本地 CSV 或环境变量切换。

数据全部为虚构：36 个 `DEMO-CT-*` 合同、6 类服务、6 个机构，覆盖多机会、来源记录冲突、续签关联、已付/部分已付/未来分期、缺失金额和空分期等原页面场景。页面保留 Demo contracts 提示。

搜索覆盖合同号、机会号及机会名称；筛选值、More filters 的 Apply/Cancel/Reset 和列表分页使用同一套模拟记录。详情可通过 URL 直接打开，合同导出包含全部匹配记录，分期导出包含该合同全部模拟分期。

项目原有登录、路由和权限继续使用原实现；这次仅替换合同页面的数据来源，不扩大页面或导出权限，不修改其他模块。

运行方式仍为 `npm run dev`，登录现有演示账号后通过菜单进入 Investment contracts。`npm run test:contracts-preview` 验证该模块在禁止 fetch 的条件下仍能完成查询和导出。
