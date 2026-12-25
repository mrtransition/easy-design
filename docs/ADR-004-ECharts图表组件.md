# ADR-004：ECharts 图表组件

- 日期：2026-12-25
- 状态：已实施
- 关联需求：自带组件库增加 ECharts 图表组件（参考 [官方示例站](https://echarts.apache.org/examples/zh/index.html)）

## 1. 背景与目标

原型草图常涉及数据看板、报表页（ERP / 中后台 / 运营大屏）。此前只能用「统计数值 + 进度条」拼凑，
无法表达真实的图表结构。目标：内置一个开箱即用的图表组件，让草图阶段就能呈现可信的数据可视化，
并让导出的 AI 提示词 / HTML 草图带上**可直接落地的 ECharts option**。

## 2. 方案选型

| 决策点 | 选择 | 理由 |
| --- | --- | --- |
| 组件形态 | 单一 `chart` 图层 + `chartType` 属性（8 种） | 避免组件目录膨胀 8 倍；类型切换即时换演示数据，符合「快速出草图」定位 |
| 图表类型范围 | 柱状 / 折线 / 面积 / 饼图 / 散点 / 雷达 / 仪表盘 / 漏斗 | 覆盖报表场景绝大多数；K 线、桑基、地图等低频类型由「自定义 option JSON」兜底 |
| echarts 引入方式 | `echarts/core` 按需注册（7 个系列 + 5 个组件 + CanvasRenderer） | 相比全量 `echarts.min.js` 显著减体积；runtime.js 311KB → 882KB（gzip 279KB），离线包 zip 后可接受 |
| 数据编辑 | 内置演示 option + 自定义 option JSON 深合并 | 草图阶段不用填数据；需要真实数据时粘贴官方示例 JSON 即可（纯 JSON，不支持函数/表达式） |
| 合并语义 | `deepMergeOption`：对象递归、数组与标量整体替换 | 与 ECharts `setOption` 的 merge 语义一致、可预测；非法 JSON 静默回退默认并在属性面板失焦提示 |
| 草图（lofi）/ HTML 草图导出 | 零脚本 SVG 线框（`ChartSketch`），附 `data-echarts-option` | 保持「HTML 草图单文件零 JavaScript」原则；AI / 开发可直接读取属性还原真实图表 |
| PNG 导出 | 直接沿用 html-to-image 截画板 | echarts 输出为 canvas，html-to-image 会把 canvas 序列化为图片数据一并截入，无需额外处理 |

## 3. 关键实现

- `src/components/renderers/chartOption.ts`：类型表 / 默认演示 option / `deepMergeOption` /
  `parseOptionJson` / `resolveChartOption`（组装 标题 + 图例 + tooltip 开关 + 主题色 + 自定义 JSON）、
  数据提取工具（`seriesOf` / `numberSeries` / `pairSeries` / `radarValuesOf` / `legendNamesOf`）。纯数据模块，零 echarts 依赖，可被渲染器 / 提示词 / 单测复用。
- `src/components/renderers/ChartSketch.tsx`：8 种类型的 SVG 线框（柱 / 折线 / 面积 / 环形饼 / 散点 /
  雷达蛛网 / 仪表盘弧 + 指针 / 漏斗梯形），标题与图例同步绘制。
- `src/components/renderers/ChartRenderer.tsx`：
  - hifi → `echarts.init` + `setOption(option, true)` + `ResizeObserver` 自适应；
  - lofi / `staticSketch` / 初始化失败（无 canvas 环境，如 jsdom）→ SVG 线框回退；
  - **ECharts 挂载在专用内层空 div 上**：echarts `dispose()` 会清空容器 `innerHTML`，
    若与 React 管理的子节点共用容器，风格切换时会导致 React `removeChild` 崩溃
    （`NotFoundError: The node to be removed is not a child of this node`）。隔离后 dispose 仅作用于
    已脱离文档的节点，二者互不干扰。
- 属性面板：`PropFieldMeta` 新增 `kind: 'textarea'` 与 `validate: 'json'`（失焦校验非法 JSON 并提示）。
- 导出链路：
  - AI 提示词：`propsSummaryOf` 增加 chart 摘要（类型 / 标题 / 图例 / 系列与数据点 / 维度 / 自定义 option 附注）；
  - HTML 草图：`LayerRenderer` 透传 `staticSketch`，图表输出 SVG + `data-echarts-option`；
  - 离线演示包：runtime 复用同一渲染器，预览中图表为真实 ECharts（可悬浮 tooltip）。

## 4. Schema 影响

- `LayerType` 与 `layerSchema.type` 枚举新增 `'chart'`；`props` 本就是 `Record<string, unknown>`，
  无需迁移，**Schema 版本维持 1.2**。旧版运行时打开含 chart 的工程时该图层渲染为空（`renderByType` 默认 null），
  不阻断；新版打开旧工程零影响。

## 5. 已知限制

- 自定义 option 仅支持纯 JSON（官方示例中的 `formatter` 等函数无法表达，需开发阶段自行补齐）；
- 面积图通过 `line + areaStyle` 表达（与 ECharts 官方一致），`chartType` 值 `area` 在 option 内仍为 `line`；
- 编辑器主 bundle / runtime.js 因 echarts 增大约 570KB（min），属功能性取舍；
- HTML 草图为静态 SVG 示意（不执行动画 / tooltip），真实交互以预览与离线演示包为准。

## 6. 验证

- 单测 `tests/chart.test.tsx` 12 条：目录 / schema / option 组装与合并 / 8 类型 SVG / hifi 回退 / HTML 草图零脚本 / AI 提示词中英文摘要；全量 177 条通过，`tsc --noEmit` 与生产构建通过。
- Chromium 实测：拖入图表 → 真实 Canvas 渲染；类型切饼图 + 标题生效；hifi ↔ lofi 往返切换无崩溃（修复 dispose 冲突后复测）；预览中图表可交互；PNG 2× 导出成功；AI 提示词含「ECharts 图表类型：饼图（pie）…」；控制台零错误。
