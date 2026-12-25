# ADR-003 吸收 m3e-canvas 设计的升级（Schema 1.2）

- 状态：已采纳
- 关联文档：`docs/easy-design 吸收 m3e-canvas 设计的升级方案.md`、`others/m3e-canvas-main`（参考实现）
- 日期：2026-12-25
- 说明：本次升级将 m3e-canvas 的 M3 主题、图层管理、转场 / 手势、一键排版与提示词导出等能力按本工具「轻量、本地优先、草图定位」选择性落地；**不集成联网 AI、不做云端分享**。

## 1. Schema 1.2 的可选字段与迁移

新增字段全部可选，`1.0 / 1.1` 工程打开时经 `MIGRATIONS` 链式自动升级（1.0 → 1.1 → 1.2），编辑与导出行为不变：

| 字段 | 位置 | 说明 |
| --- | --- | --- |
| `theme` | `Project` | M3 主题：`seed`（#RRGGBB）、`mode`（light/dark）、`contrast`（standard/medium/high）、`shape`（square/standard/full）、`font`（system/rounded/serif/mono）、`motion`（none/standard/expressive）、`preset` |
| `parentId` | `Layer` | 编组成员指向组图层 id；组图层的 `props.childrenIds` 记录成员 |
| `states` | `Layer` | `hover / focus / pressed` 为 `Partial<LayerStyle>` 覆盖，`loading` 为布尔 |
| `transition` | `Interaction` | 7 种转场，缺省 `none` |
| `swipeInteractions` | `Page` | `left / right / up / down → targetPageId`（目标必须是普通页面，非法项在加载校验时剔除并告警） |
| `fontFamily` | `LayerStyle` / `DesignTokensPatch` | 主题字体族经 Token 解析注入，不改写图层数据 |

**旧 Token 的映射取舍**：1.1 工程的 `tokens.colors.primary` 作为主题种子色；`tokens.colors` 整体移除（颜色交给 M3 色板接管，否则旧 9 色补丁会覆盖主题切换），`radius / fontSize / fontFamily` 保留为叠加补丁。带 `theme` 的工程中，`tokensOf` 先按种子色派生基线再叠加补丁，无 `theme` 的工程仍走 `DEFAULT_TOKENS`，保证旧工程观感不变。

## 2. M3 色板实现

`src/domain/theme.ts` 以「种子色 → CIE L\* 色调 + 角色色度 → sRGB 裁剪」生成完整 M3 色板（28 个角色，含明暗两套 tone 表与三档对比度），不引入 material-color-utilities 依赖。色板只在内存中计算、不写入工程文件，保证文件体积与主题切换实时性；圆角按形状档位映射为 `{sm, md, lg}` Token（square 0/0/0、standard 8/12/16、full 12/24/999）。

## 3. 编组的数据结构

组图层 `type: 'group'` 本身无视觉渲染，成员**保留在 `page.layers` 中**并携带 `parentId`：

- z 序仍由 `layers` 数组唯一决定，渲染与命中逻辑只需跳过组图层并继承组的 `visible / locked`；
- 选择、移动、层级调整、删除、复制粘贴均按命令内展开组 → 成员处理（`expandGroupSelection` 等），一步撤销；
- 删除组级联删除成员与交互；解组清空 `parentId` 并移除组图层；悬空 `childrenIds / parentId` 在加载校验时自动清理。

**取舍**：未采用「成员嵌套进组图层 `props.children`」的递归结构，避免 z 序、命中、框选、撤销等全链路两套数据通路，符合方案「不做深度组件融合」的边界。

## 4. 转场 / 滑动 / 状态的运行时语义

- `nextState` 增加可选 `transition` 入参与 `transition / transitionSeq / forwardTransitions` 出参：`gotoPage` 记录前进转场，`goBack` 弹出并**反向播放**（左右、上下互换）；`openPopup / closePopup` 缺省使用 `zoom`；
- 页面容器以 `currentPageId + transitionSeq` 为 key 重挂载并挂 `lp-anim--<kind>` 动画类，时长 / 缓动由主题 `motion` 档位（0 / 260ms / 460ms + Expressive 曲线）注入；
- 滑动为指针拖拽实现：位移 > 6px 判定手势并抑制后续 click，松手时按主轴位移 > 60px 且配置了 `swipeInteractions` 才跳转，否则回弹；
- 组件状态仅预览运行时驱动：hover / pressed 由指针事件、focus 由输入类组件点击产生，`LayerRenderer` 合并 `states` 补丁后渲染；`loading` 在渲染器层叠加加载覆盖层（导出静态 HTML 时同样可见）。

## 5. 一键排版与磁吸合并

- `tidyLayers`（`src/domain/tidy.ts`）纯函数，四条规则依次执行：通栏贴边（导航 / 搜索 / 底部 Tab）→ 悬浮按钮右下 16dp 归位 → 列表类等宽 8dp 等距 → 全局 8px 栅格对齐（通栏宽度最终严格等于画板宽度）；经 `createTidyPageCommand` 纳入历史栈，一步撤销；
- `magnetMergedIds`（`src/domain/magnet.ts`）只返回需要「圆角置 0」的图层 id 集合，编辑画布与预览共用，**不修改任何图层数据**。

## 6. AI 提示词与移动端

- `src/exporter/prompt/index.ts` 纯本地生成五段式提示词（中英双语 × 当前页 / 全项目），平台按当前页设备自动选择 Web / 移动端技术栈描述；导出菜单复制到剪贴板（`navigator.clipboard` 优先、`execCommand` 兜底），零网络请求；
- 编辑器在 `(max-width: 768px)` 切换为 `MobileEditor` 简易模式：单屏画布 + 底部弹出面板（组件点按添加到画板中心 / 页面树 / 属性），布局偏好与侧栏状态持久化在 `localStorage`（key `easy-design:editor-layout:v2`）。

## 7. 体积与兼容

- 离线演示包 runtime.js 由 226KB 增至约 312KB（新增迁移与主题色板，gzip 约 88KB），仍满足离线包 < 400KB 的原目标；主包无新增运行时依赖；
- 旧版（1.1 数据）离线包仍可打开：runtime 读取内联 / project.json 后按 `schemaVersion` 调用 `migrateToCurrent` 升级，损坏或版本过高时显示中文提示。
