# Chart colour semantics

The current role palette is defined in `src/utils/chartColors.js`. The mapping below describes application semantics.

- 已收款／实际／正向差额: #1B8354
- 对比期收款: #54C08A
- 未收款: #F79009
- 待处理余额: #DC6803
- 逾期／低于计划: #D92D20
- 基数／未到期: #6C737F
- 排除项／目标参考: #9DA4AE
- 计划: #1570EF
- 预测: #84CAFF

SVG role resolution lives in src/utils/chartColors.js. Builders carry roles or dimensional measure keys, independent of translated labels, values and order. Unknown single measures use neutral grey; unknown multiple categories use the shared categorical palette. Screen axes and labels inherit theme tokens; exported SVG uses literal colours. Canvas components use the same role palette and observe theme changes.

No financial calculations, thresholds or permission scopes change. The regional collection-rate bands retain their existing explicit threshold semantics. Editable native PowerPoint charts retain their separate template theme.

Regional collection-rate bands use the separate palette in `src/data/regional/collectionBands.js`: below 40% `#FDA29B`, 40%–<60% `#FEC84B`, 60%–<80% `#FEF0C7`, and 80% or above `#88D8AD`. These thresholds apply to the invoice-based collection rate.

Validation commands: `npm run test:chartcolors`, `npm run test:regional`, and `npm run test:chartexport`.
