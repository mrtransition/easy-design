# 轻量原型设计工具（本地优先版）· AI 开发手册

文档编号：DEV-SPEC-001
版本：V1.0（对齐 PRD V1.0）
面向读者：接手本项目的 AI 编码 Agent（Claude Code / Codex / 自研 Agent 均可）
工程基线：TypeScript 5.x + React 18 + Vite 5，单前端应用，MVP 无后端

---

## 0. 这份文档怎么用（Agent 必读）

1. **按顺序读**：第 1→4 章是约束与契约，必须在写任何代码前读完；第 5→8 章是实现细节参考；第 9 章是任务队列（T01–T12），实际开发按任务逐个推进。
2. **契约优先**：第 4 章的数据模型与第 5 章的接口签名是"不可擅自改动"的部分。需要改动时，先在实现说明里列出改动点与影响面，再改，并同步更新本文档版本号。
3. **一次只做一个任务**：不要在一次提交里同时实现多个 T 编号。每个任务完成的标准是"验收项全部通过 + 对应单测通过"。
4. **不许超范围实现**：第 1.4 节列出的非目标（实时协同、AI 生成、标注切图、变量运算、中继器、组件变体）任何情况下都不要提前写，哪怕"顺手"。
5. **不许静默加依赖**：新增 npm 包必须在提交说明里写明包名、用途、替代方案，第 2 章已锁定的技术栈不可替换。
6. **不许伪造完成**：跑不通的测试不要注释掉；未实现的函数不要返回假数据冒充成功；做不到的验收项如实写"未完成 + 原因"。

---

## 1. 项目概览

### 1.1 一句话定位

> 面向产品经理 / 业务 / 售前的轻量可点击原型工具：拖拽搭页面、连点击交互、本地保存、导出离线演示包。不做 Figma 式重型设计系统，不做 Axure 式复杂逻辑。

### 1.2 核心能力（MVP 必须全部具备）

| 能力 | 一句话验证方式 |
| --- | --- |
| 项目管理 | 新建 → 编辑 → 保存为 `.lproto` → 重新打开，内容一致 |
| 画布编辑 | 拖入组件、移动、缩放、多选、对齐吸附、图层排序、撤销重做 |
| 页面管理 | 多页面 + 弹窗，页面树可重命名 / 排序 / 删除 |
| 交互配置 | 点击 → 跳页面 / 开弹窗 / 关弹窗 / 返回 |
| 预览 | 编辑态点预览，点击元素按配置走流程，可退出 |
| 导出 | `.lproto` 工程文件、离线 HTML 演示包（双击可跑）、当前页 PNG |

### 1.3 交付形态

- **MVP**：Web 应用，静态托管，全前端，无账号体系，数据落浏览器本地 + 用户磁盘文件。
- **二期**：Tauri 桌面壳（复用同一份前端核心，仅替换 StorageAdapter 与文件对话框）。
- **三期**：云协同后端（不在本文范围）。

### 1.4 明确的非目标（禁止提前实现）

多人实时协同 / CRDT、AI 生成原型、用户账号与权限、评论评审、组件变体与自定义组件包、变量与数据绑定、中继器、条件分支、动效曲线编辑、切图标注与设计交付、手绘自由绘制、矢量路径编辑、多端代码导出（React / 小程序）。

---

## 2. 技术栈锁定

| 层 | 选型 | 版本约束 | 禁止替代 |
| --- | --- | --- | --- |
| 语言 | TypeScript | ≥5.3，`strict: true` | 禁止 `any` 逃逸到公开接口 |
| 框架 | React | 18.x | 不换 Vue / Svelte |
| 构建 | Vite | 5.x | 不换 Webpack |
| 状态 | Zustand | 4.x | 不引入 Redux/MobX |
| 不可变更新 | immer | 10.x（配合 patches 做撤销重做） | 不手写深拷贝 |
| 画布渲染 | DOM + 绝对定位 | — | **禁止**用 Canvas 渲染主画布 |
| 拖拽 | @dnd-kit/core | 6.x | 仅用于"组件库→画布"与页面树排序 |
| 校验 | zod | 3.x | 用于工程文件 schema 校验与迁移 |
| 打包 zip | fflate | 0.8.x | 比 JSZip 体积小 |
| 截图导出 | 自研 DOM→PNG（html-to-image） | 1.11.x | 不引入 html2canvas（对 CSS 支持差） |
| 图标 | lucide-react | 最新 | — |
| 样式 | Tailwind CSS | 3.x | 不引入 UI 组件库（MVP 手写原子组件） |
| 测试 | Vitest + @testing-library/react | — | 不引入 Jest |

**统一约束**
- 目录内一律 `import type` 分离类型导入。
- 所有跨模块调用只经 `src/domain`、`src/storage`、`src/export` 的公开入口，禁止跨层直接读对方内部文件。
- 时间统一 `new Date().toISOString()`，不存本地化字符串。

---

## 3. 仓库结构与目录规范

```
/
├─ public/
├─ src/
│  ├─ app/                     # 应用壳：路由、布局、快捷键、全局提示
│  │  ├─ App.tsx
│  │  ├─ routes.tsx
│  │  ├─ layout/EditorLayout.tsx
│  │  └─ shortcuts/registry.ts
│  ├─ domain/                  # 纯领域模型，零 UI 依赖，可单测
│  │  ├─ types.ts             # 第 4 章全部类型
│  │  ├─ schema.ts            # zod schema + 校验
│  │  ├─ migration.ts         # 版本迁移
│  │  ├─ factory.ts           # createProject/createPage/createLayer
│  │  ├─ queries.ts           # 查找 layer/page、校验 target 是否存在
│  │  └─ commands/            # 命令模式（撤销重做单元）
│  │     ├─ registry.ts
│  │     ├─ addLayer.ts
│  │     ├─ updateLayer.ts
│  │     ├─ deleteLayers.ts
│  │     ├─ reorderLayer.ts
│  │     ├─ addInteraction.ts
│  │     └─ pageOps.ts
│  ├─ store/                   # Zustand store（编辑器唯一状态源）
│  │  ├─ editorStore.ts       # 当前项目、选中、缩放、脏标记
│  │  ├─ historyStore.ts      # 撤销栈 / 重做栈
│  │  └─ selectors.ts
│  ├─ canvas/                  # 画布渲染与交互
│  │  ├─ Canvas.tsx
│  │  ├─ LayerView.tsx
│  │  ├─ SelectionBox.tsx
│  │  ├─ SmartGuides.tsx      # 吸附辅助线
│  │  ├─ coords.ts            # 坐标换算（纯函数）
│  │  └─ snapping.ts          # 吸附算法（纯函数）
│  ├─ panels/                  # 左/右面板
│  │  ├─ ComponentPanel.tsx
│  │  ├─ PageTree.tsx
│  │  ├─ InspectorPanel.tsx   # 属性
│  │  └─ InteractionPanel.tsx # 交互配置
│  ├─ components/              # 内置组件定义与渲染器
│  │  ├─ catalog.ts           # 组件元数据表
│  │  └─ renderers/*.tsx
│  ├─ runtime/                 # 预览运行时（与编辑器解耦，可独立打包）
│  │  ├─ interpret.ts         # 交互解释器（纯函数 + 状态机）
│  │  ├─ PreviewApp.tsx
│  │  └─ frame.css            # 设备外壳
│  ├─ storage/
│  │  ├─ StorageAdapter.ts    # 接口
│  │  ├─ idbAdapter.ts
│  │  ├─ fileAdapter.ts       # .lproto 读写（File System Access + 下载兜底）
│  │  └─ memoryAdapter.ts     # 测试用
│  ├─ exporter/
│  │  ├─ lproto.ts            # 打包 .lproto
│  │  ├─ offlineBundle.ts     # 打包离线 HTML 包
│  │  └─ png.ts
│  └─ ui/                      # 原子组件：Button/Input/ColorPicker/Toast...
├─ tests/
├─ docs/                       # 本文档 + 后续 ADR
├─ vite.config.ts
└─ package.json
```

**命名规范**：文件 PascalCase（组件）/ camelCase（函数与工具）；类型 `PascalCase`；常量 `SCREAMING_SNAKE`；id 前缀固定（`p_` 页面、`l_` 图层、`x_` 交互、`a_` 资源）。

---

## 4. 数据模型（契约，不可擅改）

### 4.1 TypeScript 定义（`src/domain/types.ts`）

```ts
export type ArtboardType = 'mobile' | 'web' | 'admin';
export type StyleMode = 'lofi' | 'hifi';

export interface ProjectFile {
  schemaVersion: '1.0';          // 当前唯一合法值
  project: Project;
  assets: Record<AssetId, Asset>; // 图片等二进制资源，离线包内联
}

export interface Project {
  id: string;
  name: string;
  artboardType: ArtboardType;
  styleMode: StyleMode;
  createdAt: string;             // ISO
  updatedAt: string;             // ISO
  pages: Page[];                 // 顺序即页面树顺序
  interactions: Interaction[];   // 全局存放，按 sourceLayerId 索引
}

export interface Page {
  id: string;
  name: string;
  kind: 'page' | 'popup';
  artboard: { width: number; height: number };
  layers: Layer[];               // 数组顺序即 z 序：索引越大越靠上
}

export type LayerType =
  | 'rect' | 'text' | 'button' | 'input' | 'image'
  | 'list' | 'navbar' | 'card' | 'icon';

export interface Layer {
  id: string;
  type: LayerType;
  name: string;                  // 默认取组件中文名 + 序号
  x: number; y: number;
  width: number; height: number;
  rotation: number;              // MVP 恒为 0，保留字段
  visible: boolean;
  locked: boolean;
  style: LayerStyle;
  props: Record<string, unknown>; // 组件专有属性，见 7.2
  assetId?: AssetId;              // 仅 image 使用
}

export interface LayerStyle {
  fill?: string;                 // #RRGGBB / #RRGGBBAA
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  opacity?: number;              // 0–100
  text?: string;
  fontSize?: number;
  fontWeight?: number;           // 400 | 500 | 600 | 700
  color?: string;
  textAlign?: 'left' | 'center' | 'right';
  placeholder?: string;
}

export interface Interaction {
  id: string;
  sourceLayerId: string;         // 必须存在于某个 page.layers
  trigger: 'click';
  action: Action;
}

export type Action =
  | { type: 'gotoPage';  targetPageId: string }
  | { type: 'openPopup'; targetPageId: string }   // target 必须 kind === 'popup'
  | { type: 'closePopup'; targetPageId?: string } // 省略则关闭栈顶
  | { type: 'goBack' };

export interface Asset {
  id: AssetId;
  mime: string;                  // image/png | image/jpeg | image/svg+xml
  dataBase64: string;            // 无 data: 前缀
  width: number; height: number;
  bytes: number;
}
```

**硬约束**
- 一个图层最多一条 `click` 交互（MVP）。`sourceLayerId` 唯一，重复则后者覆盖。
- `layers` 顺序即层级，**不要**引入 `zIndex` 数字字段（排序以数组为准，避免与拖拽排序冲突）。
- 弹窗页面（`kind === 'popup'`）不参与 `gotoPage`，`gotoPage` 的 target 必须 `kind === 'page'`。
- 所有 id 用 `crypto.randomUUID()` 加前缀生成，例如 `l_${uuid}`。
- `styleMode` 只影响渲染外观，不影响数据。

### 4.2 校验规则（`src/domain/schema.ts`，zod）

按顺序执行，失败即中断并返回错误码：

1. `schemaVersion` 是否为已知值 → 否则 `E_SCHEMA_VERSION_UNSUPPORTED`（可先尝试 `migration.ts` 迁移）。
2. `pages.length ≥ 1`。
3. 每个 page：`layers.length ≤ 300`，否则 `E_LAYER_LIMIT`。
4. `layer.width > 0 && layer.height > 0`，`x/y` 为有限数。
5. 每个 interaction：`sourceLayerId` 存在；`gotoPage` 目标存在且 `kind==='page'`；`openPopup` 目标存在且 `kind==='popup'`；否则 `E_INTERACTION_DANGLING`（加载时**剔除**该交互并记录警告，不阻断打开）。
6. 每个 `assetId` 在 `assets` 中存在，否则 `E_ASSET_MISSING`，该图层渲染为灰底占位。

### 4.3 版本迁移（`src/domain/migration.ts`）

```ts
type Migration = { from: string; to: string; run: (raw: unknown) => unknown };
```
`migrate(raw): ProjectFile`：循环查表直到到达当前版本；无可用迁移路径则报 `E_SCHEMA_VERSION_UNSUPPORTED`。MVP 只有 `1.0`，函数必须存在且被调用（为后续版本留位）。

### 4.4 示例工程

```json
{
  "schemaVersion": "1.0",
  "assets": {},
  "project": {
    "id": "p_8f2c",
    "name": "登录流程",
    "artboardType": "mobile",
    "styleMode": "hifi",
    "createdAt": "2026-12-23T09:00:00.000Z",
    "updatedAt": "2026-12-23T09:30:00.000Z",
    "pages": [
      {
        "id": "pg_01",
        "name": "登录页",
        "kind": "page",
        "artboard": { "width": 375, "height": 812 },
        "layers": [
          { "id": "l_01", "type": "input", "name": "输入框 1", "x": 24, "y": 300,
            "width": 327, "height": 44, "rotation": 0, "visible": true, "locked": false,
            "style": { "fill": "#FFFFFF", "stroke": "#D9D9D9", "strokeWidth": 1, "radius": 8,
                       "fontSize": 14, "placeholder": "请输入手机号" }, "props": {} },
          { "id": "l_02", "type": "button", "name": "按钮 1", "x": 24, "y": 368,
            "width": 327, "height": 44, "rotation": 0, "visible": true, "locked": false,
            "style": { "fill": "#1677FF", "radius": 8, "text": "登录", "fontSize": 15,
                       "color": "#FFFFFF", "textAlign": "center" }, "props": {} }
        ]
      },
      { "id": "pg_02", "name": "首页", "kind": "page",
        "artboard": { "width": 375, "height": 812 }, "layers": [] }
    ],
    "interactions": [
      { "id": "x_01", "sourceLayerId": "l_02", "trigger": "click",
        "action": { "type": "gotoPage", "targetPageId": "pg_02" } }
    ]
  }
}
```

---

## 5. 接口契约

### 5.1 存储层 `StorageAdapter`

```ts
export interface ProjectMeta {
  id: string; name: string; updatedAt: string;
  pageCount: number; source: 'idb' | 'file';
}

export interface SnapshotMeta { id: string; label: string; createdAt: string; }

export interface StorageAdapter {
  readonly kind: 'idb' | 'file' | 'memory';
  listProjects(): Promise<ProjectMeta[]>;
  readProject(id: string): Promise<ProjectFile>;
  writeProject(file: ProjectFile): Promise<void>;
  deleteProject(id: string): Promise<void>;
  saveSnapshot(projectId: string, label: string, file: ProjectFile): Promise<SnapshotMeta>;
  listSnapshots(projectId: string): Promise<SnapshotMeta[]>;
  restoreSnapshot(projectId: string, snapshotId: string): Promise<ProjectFile>;
}
```

行为约定：
- `writeProject` 必须整体成功或整体失败（先写临时键再切换，避免半份文件）。
- `idbAdapter` 库名 `lproto`，store 三张：`projects`、`snapshots`、`assets`。
- `fileAdapter.writeProject` 优先 File System Access API（`showSaveFilePicker`），不支持时降级为下载 Blob；读取用 `showOpenFilePicker` + 文件拖拽/`<input type=file>`。
- 快照上限每项目 10 条，超出淘汰最旧（按 `createdAt`）。
- 任何写入失败抛 `StorageError`，带 `code` 字段。

### 5.2 编辑器 Store 对外形状

```ts
interface EditorState {
  projectFile: ProjectFile | null;
  currentPageId: string | null;
  selectedLayerIds: string[];
  scale: number;            // 0.1 – 4
  offset: { x: number; y: number };
  dirty: boolean;
  activeTool: 'select' | 'hand';
  // actions
  loadProject(file: ProjectFile): void;
  dispatch(command: Command): void;     // 唯一写入入口，内部走 history
  undo(): void; redo(): void;
  select(ids: string[]): void;
}
```

**唯一写入规则**：所有数据修改必须构造 `Command` 并经 `dispatch`。禁止组件里直接 `set(state => state.projectFile...)`。

### 5.3 命令模式（撤销重做）

```ts
export interface Command {
  name: string;                                   // 用于调试与历史面板
  apply(draft: Project): void;                    // 接收 immer draft
  coalesceKey?: string;                           // 同 key 且 500ms 内可合并（拖拽/输入用）
}
```

实现要点：
- `dispatch` 内用 `produceWithPatches` 执行 `apply`，把 `patches / inversePatches` 入栈；`undo` 用 `applyPatches(draft, inversePatches)`。
- 栈上限 100，超出丢最旧；新命令入栈清空 redo 栈。
- 合并：`coalesceKey` 相同且间隔 < 500ms 时，把新 patch 追加到栈顶条目（一次拖拽 = 一步撤销，不是 60 步）。

---

## 6. 画布行为规格

### 6.1 坐标换算（`canvas/coords.ts`，纯函数，必测）

```
screen = canvas * scale + offset
canvas = (screen - offset) / scale
```
- 缩放以指针位置为不动点：缩放前后指针下的画布点不变。
- `scale` 范围 `[0.1, 4]`，滚轮步进 0.1（Ctrl/⌘ + 滚轮），普通滚轮为纵向滚动。
- 空格 + 拖拽 = 抓手平移，`activeTool === 'hand'` 时左键拖拽也平移。

### 6.2 选择
- 单击选中；Shift 点击加选 / 减选；空白处拖拽 = 框选（与矩形相交即选中）。
- `locked` 图层不可选；`visible === false` 图层不可见不可选。
- Esc：清空选中；Delete / Backspace：删除选中图层及其关联交互。
- 多选时右侧属性面板只显示共有可编辑字段（位置/尺寸/填充/透明度），修改对全部生效。

### 6.3 移动与吸附（`canvas/snapping.ts`，纯函数，必测）

吸附源：画板中心线与边缘（x: 0, W/2, W；y: 0, H/2, H）+ 其他图层（同页所有可见图层）。

```
候选线 = [边界left, 中心centerX, 边界right]（y 同理）
若 |待吸附值 - 候选线| <= 6/scale，则吸附到候选线
同级距离多条命中时取最近的一条
```
- 吸附时渲染 `SmartGuides`（1px 洋红线，长度覆盖对齐两端）。
- 阈值按屏幕像素 6px 计，即画布阈值 `6 / scale`。
- 拖拽 + Shift 锁定单轴（水平或垂直）。

### 6.4 层级与几何
- 置顶/置底 = 移到 `layers` 数组尾/首；上移/下移一层 = 与前/后元素换位。
- 尺寸输入最小值 1；坐标允许负数（允许元素出画板，预览时裁切）。
- 复制粘贴：偏移 (10, 10)，新 id，交互不复制。

### 6.5 快捷键表（`app/shortcuts/registry.ts`）

| 快捷键 | 功能 |
| --- | --- |
| Ctrl/⌘ + Z / Shift+Z | 撤销 / 重做 |
| Ctrl/⌘ + C / V / X | 复制 / 粘贴 / 剪切 |
| Ctrl/⌘ + D | 原地复制 |
| Delete / Backspace | 删除 |
| Ctrl/⌘ + A | 全选当前页图层 |
| 方向键 / Shift+方向键 | 移动 1px / 10px |
| Ctrl/⌘ + ] / [ | 上移一层 / 下移一层 |
| 空格拖拽 | 平移画布 |
| Ctrl/⌘ + 滚轮 | 缩放 |
| Ctrl/⌘ + S | 保存（写回本地） |
| P | 进入预览 |
| Esc | 清空选择 / 退出预览 |

---

## 7. 组件目录与渲染规格

### 7.1 组件元数据表（`components/catalog.ts`）

| type | 中文名 | 默认尺寸 | 必填 style | 专有 props |
| --- | --- | --- | --- | --- |
| rect | 矩形 | 120×80 | fill, radius, opacity | — |
| text | 文本 | 120×24 | text, fontSize, color, textAlign | — |
| button | 按钮 | 120×40 | fill, radius, text, fontSize, color, textAlign | — |
| input | 输入框 | 240×40 | fill, stroke, strokeWidth, radius, placeholder, fontSize | — |
| image | 图片 | 200×120 | radius | assetId 必填 |
| list | 列表 | 320×240 | fill, stroke, radius | itemCount（3–10）, itemHeight（44）, showDivider |
| navbar | 导航栏 | 375×44 | fill, text, color, fontSize | showBack, showTitle |
| card | 卡片 | 300×140 | fill, radius, stroke, strokeWidth | shadow(boolean) |
| icon | 图标 | 24×24 | color | name（lucide 图标名） |

- 默认样式以组件元数据为准，新建图层时由 `factory.ts` 填充。
- 所有渲染器接收 `(layer, styleMode)`，纯展示，不持有交互逻辑。
- `lofi` 模式：强制手绘风格 —— 填充变为 `#FFFFFF`、描边 1.5px `#333`、圆角归零、字体 `Comic Sans MS` 回退 `cursive`，**不改数据**，只改渲染。

### 7.2 渲染要点
- 每个图层为绝对定位 div，`transform: translate(x, y)`，宽高由 layer 决定；文字竖排居中用 flex。
- 图片：`object-fit: cover`，源为 `assets[assetId]` 的 `data:${mime};base64,${dataBase64}`。
- 画板为固定尺寸容器，overflow hidden；画板外区域深灰底（`#F4F5F7`）。

---

## 8. 交互运行时 + 预览 + 导出

### 8.1 解释器（`runtime/interpret.ts`，纯函数 + 状态机，必测）

```ts
export interface RuntimeState {
  currentPageId: string;
  pageStack: string[];      // 页面历史，用于 goBack
  popupStack: string[];     // 弹窗叠加栈
}

export function nextState(
  state: RuntimeState,
  action: Action,
  model: Project
): RuntimeState;
```

规则：
- `gotoPage`：`pageStack.push(currentPageId)`，`currentPageId = target`，`popupStack` 清空。
- `openPopup`：`popupStack.push(targetPageId)`；同一弹窗重复打开不重复入栈（置顶）。
- `closePopup`：带 target 则移除该 id，否则 pop 栈顶；栈空时无操作。
- `goBack`：`pageStack.pop()` 作为新 `currentPageId`，栈空时无操作。
- 解释器不读写 DOM、不抛异常；非法 target 一律返回原 state。

### 8.2 预览（`runtime/PreviewApp.tsx`）
- 进入预览：`scale = 1`（或按可用空间自动适配），隐藏所有编辑控件，禁用编辑器快捷键（除 Esc 退出）。
- 设备外壳：`mobile` 显示 375×812 手机框；`web` / `admin` 无外壳。
- 点击命中：冒泡链上第一个绑定 `click` 交互的图层触发（子元素先于父级）。
- 弹窗渲染在页面之上，带半透明遮罩（`rgba(0,0,0,.45)`），点击遮罩按"关闭弹窗"处理（不跳转）。
- 运行时**不读取**编辑器 store，只接收一份 `Project` 快照。

### 8.3 `.lproto` 工程文件（`exporter/lproto.ts`）

本质是 zip：
```
manifest.json     { schemaVersion, name, exportedAt, appVersion }
project.json      Project 本体
assets/<assetId>  原始二进制
```
- 大小上限 50MB，超出报 `E_EXPORT_TOO_LARGE`。
- 文件名：`${project.name}-${yyyyMMdd}.lproto`，非法字符替换为 `_`。

### 8.4 离线演示包（`exporter/offlineBundle.ts`）

```
index.html        # 内联 runtime.js 的引用 + 挂载点，带 <title>
runtime.js        # 单独构建产物（vite build --lib），仅含 interpret + PreviewApp + 组件渲染器
project.json      # 同 8.3
assets/...
```
- 必须是纯静态、零请求后端、`file://` 可直接打开（资源用相对路径，**不要**用绝对路径）。
- 构建产物通过 `import('./runtime-entry')` 打包，不在运行时 `eval`。
- 双击 `index.html` 能完成：首屏渲染 → 点击跳转 → 弹窗打开/关闭 → 返回。
- 体积目标：空项目离线包 < 400KB。

### 8.5 PNG 导出（`exporter/png.ts`）
- 导出范围 = 当前画板，`pixelRatio = 2`；
- 导出前隐藏选中框、辅助线、hover 态；导出后恢复；
- 失败报 `E_EXPORT_FAILED`（常见原因：跨域图片），提示用户改用内联图片。

### 8.6 错误码表

| code | 场景 | 用户提示（中文） |
| --- | --- | --- |
| E_FILE_INVALID | 非法 JSON / zip 结构错 | 文件已损坏，无法打开 |
| E_SCHEMA_VERSION_UNSUPPORTED | 版本过新或过旧 | 该工程由更新版本创建，请升级工具 |
| E_LAYER_LIMIT | 单页 > 300 图层 | 当前页元素过多，建议拆分为多个页面 |
| E_ASSET_MISSING | 图片资源缺失 | 图片资源丢失，已显示占位 |
| E_INTERACTION_DANGLING | 交互目标不存在 | 已自动移除无效交互（N 条） |
| E_EXPORT_TOO_LARGE | 导出 > 50MB | 工程体积过大，请压缩图片后重试 |
| E_EXPORT_FAILED | 导出异常 | 导出失败，请重试 |
| E_QUOTA_EXCEEDED | IndexedDB 超限 | 本地存储已满，请清理历史项目 |

---

## 9. 开发任务队列（按顺序执行）

> 每个任务单独提交一次。任务内的"验收"必须可被自动或人工事实核对。

### T01 工程骨架
目标：Vite + React + TS + Tailwind + Zustand + Vitest 可跑；`src` 目录按第 3 章建齐（空文件占位即可）。
产出：`package.json`、`vite.config.ts`、`tsconfig.json`、`tests/setup.ts`、空目录结构。
验收：`npm run dev` 出空白编辑布局；`npm run test` 通过至少 1 个 smoke 用例；`npm run build` 成功。

### T02 领域模型与校验
目标：实现第 4 章全部类型、schema、factory、迁移、queries。
产出：`domain/types.ts`、`schema.ts`、`migration.ts`、`factory.ts`、`queries.ts`。
验收（单测必须覆盖）：合法示例通过校验；删掉 pages → 报 `E_FILE_INVALID`；版本改 `2.0` → 报 `E_SCHEMA_VERSION_UNSUPPORTED`；悬空交互被剔除且返回警告；301 个图层 → `E_LAYER_LIMIT`。

### T03 存储层
目标：实现三个 Adapter，`memoryAdapter` 供测试。
验收：写-读-删往返一致；快照保存第 11 条淘汰最旧；`memoryAdapter` 单测全绿；IDB 半写失败不产生脏数据（模拟抛错）。

### T04 编辑器 Store + 命令 + 撤销重做
目标：`dispatch` 唯一写入、patch 栈、合并、100 上限、redo 清空。
验收：连续 3 次移动后一次 undo 只回退最后一组；拖拽合并为 1 步；undo 到底后再 undo 无异常；redo 在 dispatch 后清空。

### T05 画布渲染与选择
目标：画板、图层渲染、hifi/lofi 双模式、单击/多选/框选、选中框。
验收：9 类组件全部可正确渲染；多选时选中框覆盖并集；lofi 切换不改变数据（导出 JSON 前后一致）。

### T06 拖拽、吸附、图层排序、快捷键
目标：从组件库拖入、移动、缩放、吸附辅助线、层级操作、第 6 章快捷键全实现。
验收：`snapping.ts` 单测含"6px 内吸附 / 超出不吸附 / 多候选取最近"；拖拽一次只产生 1 条历史；置顶后渲染在最上层。

### T07 属性面板 + 交互面板
目标：按图层类型动态渲染字段；交互面板支持 4 种动作与目标选择；目标下拉只列合法页面/弹窗。
验收：改字段即时反映画布且只产生 1 条历史；一个图层只能有 1 条 click 交互；目标列表过滤正确。

### T08 页面树与页面操作
目标：新增页面/弹窗、重命名、拖拽排序、删除（删除页面级联删除引用它的交互）。
验收：删除页面后 `project.interactions` 中指向它的交互同步消失；排序后 `pages` 数组与 UI 一致。

### T09 预览运行时
目标：`interpret.ts` + `PreviewApp` + 设备外壳 + 遮罩关闭弹窗。
验收（`interpret` 纯函数单测）：四个动作全部路径正确；`goBack` 空栈安全；非法 target 返回原 state；预览中点按钮能跳页，`file://` 环境同样成立。

### T10 导出三件套
目标：`.lproto`、离线 HTML 包、PNG。
验收：导出 `.lproto` 再导入，图层/交互/图片完全一致；离线包 unzip 后 `index.html` 双击可用（Vite preview 不可作为验证）；PNG 尺寸 = 画板 × 2 且无选中框残留。

### T11 工作台与项目管理
目标：项目列表（本地 + 最近）、新建（含 3 种画板模板）、打开、重命名、复制、删除、快照与回滚、脏标记与离开提醒。
验收：新建模板能直接预览；改名即时反映；未保存离开有二次确认。

### T12 收尾与验收
目标：错误码提示全覆盖、空状态、加载态、第 10 章验收清单逐条自测、README 写清运行方式。
验收：验收清单 100% 打勾，未通过项必须写明原因。

---

## 10. MVP 验收清单（发布前逐条打勾）

**A. 编辑**
- [ ] 3 种画板类型新建正常，画板尺寸正确（375×812 / 1440×900 / 1280×800）
- [ ] 9 类组件拖入即渲染，默认样式符合 7.1 表
- [ ] 移动/缩放/多选/框选/对齐吸附/层级/复制粘贴/删除均可用
- [ ] 撤销重做正确，拖拽合并为一步
- [ ] 全部快捷键按 6.5 生效

**B. 数据**
- [ ] 保存 → 刷新页面 → 从本地项目列表打开，内容一致
- [ ] 导出 `.lproto` → 重新导入，深度比对 JSON 一致（图片 base64 相同）
- [ ] 快照可保存、可回滚，界面回滚后画布同步

**C. 交互与预览**
- [ ] 4 种动作全部可配置并可执行
- [ ] 弹窗遮罩点击可关闭；`goBack` 有历史时生效
- [ ] 预览与编辑互不干扰，Esc 可退出

**D. 导出**
- [ ] 离线包在干净机器（无 Node、无网）双击可跑完整流程
- [ ] PNG 无选中框/辅助线残留

**E. 非功能**
- [ ] 单页 200 图层时拖拽无可感知卡顿（MacBook 级设备 60fps 主观通过）
- [ ] 常规项目打开 < 2s；离线包首屏 < 3s
- [ ] 非法/损坏文件给出中文友好提示，不白屏

---

## 11. 编码与提交规范（Agent 执行守则）

1. **提交粒度**：一个 T 编号一次提交，提交信息 `T05: 画布渲染与选择`。
2. **每次提交前自检**：`npm run test` 全绿、`npm run build` 通过、`tsc --noEmit` 无错、无 `console.log` 残留、无 `any`。
3. **纯函数优先**：坐标换算、吸附、解释器、校验必须是纯函数并配单测——这三处最容易出回归。
4. **UI 不写业务规则**：业务规则只在 `domain` 与 `store`；组件只负责渲染与事件上报。
5. **禁止**：`eval`、动态执行外部脚本、在离线包里请求网络、把本地路径写进交付物、给用户文件改名或删除。
6. **不确定就记录**：遇到契约未覆盖的边界，写进 `docs/ADR-xxx.md`，再选取最小可选方案实现，并在提交说明中标注。
7. **不美化失败**：测试失败先修或标注；不允许 `skip`、`only`、注释断言来变绿。

---

## 12. 交给我审的产出模板（Agent 每次完成任务后回报）

```
任务：T0X <名称>
改动文件：<列表>
实现要点：<3 行内>
验收结果：<逐条 对/不对>
已知问题/偏差：<无 或 说明>
下一步建议：T0X+1
```

---

## 附录 A：组件默认值来源
`catalog.ts` 是唯一真源，`factory.ts` 从它取默认值生成图层；面板、导出、预览渲染器都从它取元数据。新增组件只改这两个文件 + 一个 renderer。

## 附录 B：术语
- 画板（Artboard）：一个页面的可视区域容器。
- 图层（Layer）：画布上的一个组件实例。
- 交互（Interaction）：图层点击后执行的动作。
- 工程文件（`.lproto`）：zip 封装的 JSON + 资源，可再次编辑。
- 离线演示包：独立静态 HTML 目录，只读只演，不可编辑。
