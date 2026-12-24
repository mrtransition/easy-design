# 自定义组件包导入规则（AI 使用规范）

**适用对象**：为 easyDesign 生成「自定义组件包 JSON」的 AI / 自动化脚本
**版本**：v1.0（对齐 `schemaVersion 1.1`、组件包 `version 1`）
**最后更新**：2026-12-24
**真源**：`src/storage/componentLibrary.ts`、`src/domain/schema.ts`、`src/domain/types.ts`

> 本文档规定 AI 生成组件包时必须遵守的格式、字段、校验规则与错误约定。AI 只需输出符合本文的 JSON；导入时的 ID 重分配、归一化由程序完成，**AI 不要自行编造 `cc_` 或 `l_` 前缀 ID**（可省略或给占位值）。`category` 会被保留并在组件面板中作为分组展示，建议按业务语义分组（如「表单」「运营」「后台」）。

---

## 1. 一句话契约

组件包是一个 JSON 文件，包含 **format 标记 + 版本号 + 自定义组件列表 + 可选设计 Token**。每个自定义组件由若干相对坐标的 `Layer` 组成；导入时程序逐层走 `layerSchema` 校验，为组件与图层重新分配 ID，存入本机 `localStorage`，并把 Token 应用到当前工程。

---

## 2. 顶层结构（必须）

```json
{
  "format": "easy-design-components",
  "version": 1,
  "exportedAt": "2026-12-24T10:00:00.000Z",
  "components": [ /* CustomComponentDef[]，见第 3 节 */ ],
  "tokens": { /* DesignTokensPatch，可选，见第 5 节 */ }
}
```

| 字段 | 类型 | 必填 | 规则 |
| --- | --- | --- | --- |
| `format` | `"easy-design-components"` | 是 | 字面量精确匹配，否则报「不是 easyDesign 组件包」 |
| `version` | `1` | 是 | 仅支持 1，其他值报「不支持的组件包版本」 |
| `exportedAt` | string | 否（导出时必写） | ISO 8601 UTC，如 `2026-12-24T10:00:00.000Z` |
| `components` | array | 是 | 必须是数组；**最多读取前 100 项**，超出静默截断 |
| `tokens` | object | 否 | 见第 5 节；不合法则整包拒绝 |

---

## 3. CustomComponentDef（components 数组元素）

| 字段 | 类型 | 必填 | 导入规则 |
| --- | --- | --- | --- |
| `id` | string | 否 | **导入时一律重新分配 `cc_...`**，输入的 id 被忽略 |
| `name` | string | 是 | 去首尾空白；为空回退 `"导入组件"`；截断至 40 字符 |
| `category` | string | 否 | **导入时保留为组件分组**：去首尾空白、截断至 20 字符；缺省或空值回退 `"自定义"` |
| `width` | number | 是 | 有限正数；非法回退 `200`；最终 `Math.round` |
| `height` | number | 是 | 有限正数；非法回退 `120`；最终 `Math.round` |
| `layers` | `Layer[]` | 是 | 逐项走 `layerSchema`；最多取前 `300` 项；**空数组组件被跳过** |
| `createdAt` | string | 否 | 保留原值，缺省填当前 ISO 时间 |

**几何约定**：`layers` 的坐标是**组件内相对坐标**，原点 `(0, 0)` 为组件左上角，建议所有 `x >= 0`、`y >= 0` 且不超出 `width × height`。拖入画布时程序会整体平移到落点并为每个图层生成新 ID。

---

## 4. Layer（图层，严格遵循 `layerSchema`）

```json
{
  "id": "l_placeholder_1",
  "type": "button",
  "name": "登录按钮",
  "x": 24,
  "y": 300,
  "width": 327,
  "height": 44,
  "rotation": 0,
  "visible": true,
  "locked": false,
  "style": {
    "fill": "#1677FF",
    "radius": 8,
    "text": "登录",
    "fontSize": 15,
    "fontWeight": 600,
    "color": "#FFFFFF",
    "textAlign": "center"
  },
  "props": {}
}
```

### 4.1 字段校验表

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| `id` | string | `min(1)`；**导入时重新分配 `l_...`，输入值仅作占位** |
| `type` | 枚举 | 必须是下方 42 个 `LayerType` 之一 |
| `name` | string | 任意字符串（可为空串，建议中文） |
| `x`, `y` | number | 有限数（finite） |
| `width`, `height` | number | 有限且 **> 0** |
| `rotation` | number | 有限数，AI 应恒填 `0` |
| `visible`, `locked` | boolean | 必填；AI 应填 `true` / `false` |
| `style` | object | 见 4.2，所有字段可选但对象本身必填 |
| `props` | object | 必填，可 `{}`；组件专有属性，见 4.3 |
| `assetId` | string | 仅 `type === 'image'` 时使用，见 4.4 |

### 4.2 `style` 允许的键

| 键 | 类型 | 约束 |
| --- | --- | --- |
| `fill` | string | 颜色 `#RRGGBB` 或 `#RRGGBBAA` |
| `stroke` | string | 颜色字符串 |
| `strokeWidth` | number | finite |
| `radius` | number | finite |
| `opacity` | number | finite，`0–100` |
| `text` | string | 显示文案 |
| `fontSize` | number | finite 且 **> 0** |
| `fontWeight` | `400 \| 500 \| 600 \| 700` | 仅这四个值 |
| `color` | string | 颜色字符串 |
| `textAlign` | `'left' \| 'center' \| 'right'` | 三选一 |
| `placeholder` | string | 输入框占位文案 |

> `style` 是 zod `.object()` 且未设 `.strict()`，但 **AI 只允许输出上表字段**，未知字段应省略。

### 4.3 42 个合法 `LayerType`

```
基础：rect, text, button, input, image, list, navbar, card, icon
表单：select, textarea, switch, checkbox, radio, date, number, search
数据：table, tabs, tag, avatar, badge, stats, progress, rate, slider
导航反馈：breadcrumb, pagination, steps, timeline, bottomTab, sidebar
布局状态：collapse, modal, empty, skeleton, alert, divider, carousel, upload, tree, tooltip
```

**常用组件的推荐 `style` / `props`**（超出这些键不报错但渲染器可能忽略）：

| type | 常用 style | 常用 props |
| --- | --- | --- |
| `rect` | `fill`, `radius`, `opacity` | — |
| `text` | `text`, `fontSize`, `fontWeight`, `color`, `textAlign` | — |
| `button` | `fill`, `radius`, `text`, `fontSize`, `fontWeight`, `color` | — |
| `input` | `fill`, `stroke`, `strokeWidth`, `radius`, `placeholder`, `fontSize` | — |
| `image` | `radius` | `assetId`（顶层字段）必填 |
| `icon` | `color` | `name`: lucide 图标名，白名单见 `src/components/catalog.ts` 的 `ICON_NAMES`，未知回退 `star` |
| `list` | `fill`, `stroke`, `radius` | `itemCount`(3–10), `itemHeight`(44), `showDivider` |
| `navbar` | `fill`, `text`, `color`, `fontSize` | `showBack`, `showTitle` |
| `card` | `fill`, `radius`, `stroke`, `strokeWidth` | `shadow`: boolean |
| `table` | `fill`, `stroke`, `radius` | `columns`(2–8), `rows`(2–10), `rowHeight`(24–64), `headers` 或 `labels`（列标题，逗号分隔）, `actions`（操作列按钮，逗号分隔，末列生效）, `columnWidths`（列宽权重，如 `2,2,1,1.2`） |
| `search` / `switch` / `checkbox` / `radio` / `date` / `number` / `select` / `textarea` | `placeholder`, `text`, `fill`, `radius` | 状态相关可选 |

> **统一 `labels` 内容模型**：11 类列表型组件（`list`、`tabs`、`bottomTab`、`sidebar`、`breadcrumb`、`steps`、`timeline`、`select`、`carousel`、`tree`、`table`）支持 `props.labels`（逗号分隔字符串或字符串数组）表达每项文案；`table` 同时兼容 `headers`。缺省时渲染器回退占位文案，不破坏旧工程。
> `select` 额外支持 `selectedIndex`（默认选中项序号）；`carousel` 支持 `activeIndex`（当前页序号）。
>
> 完整元数据真源：`src/components/catalog.ts`（`COMPONENT_CATALOG`）。**AI 生成前优先读取该文件获取默认尺寸、必填 style 与专有 props。**

### 4.4 图片与资产规则（重要）

- 组件包 **不携带二进制资产**。若图层 `type === 'image'`，`assetId` 仅写引用字符串；**目标工程必须已存在同 id 的 `Asset`，否则拖拽后显示占位图**。
- 为保证自包含可复用，AI 生成组件包时**尽量避免 `image`**，改用 `rect` / `icon` / `avatar` 占位。

---

## 5. `tokens`（可选，DesignTokensPatch）

全部字段可选；出现时整体走 `tokensSchema` 校验，失败则整包导入失败。

```json
{
  "colors": {
    "primary": "#1677FF",
    "success": "#00B42A",
    "warning": "#FF7D00",
    "danger": "#F53F3F",
    "text": "#1D2129",
    "textSecondary": "#86909C",
    "border": "#E5E6EB",
    "surface": "#FFFFFF",
    "background": "#F5F7FA"
  },
  "radius": { "sm": 4, "md": 8, "lg": 16 },
  "fontSize": { "sm": 12, "md": 14, "lg": 18 }
}
```

- `colors` 的 9 个键：`primary`, `success`, `warning`, `danger`, `text`, `textSecondary`, `border`, `surface`, `background`
- `radius` / `fontSize` 的 3 个键：`sm`, `md`, `lg`（finite number）
- 有 `tokens` 时，导入会额外执行 `createUpdateTokensCommand(importedTokens)` 覆盖当前工程对应 Token（合并，不全量替换）。

---

## 6. 完整可导入示例（可直接作为 AI 输出模板）

```json
{
  "format": "easy-design-components",
  "version": 1,
  "exportedAt": "2026-12-24T10:00:00.000Z",
  "components": [
    {
      "id": "placeholder",
      "name": "手机号输入组",
      "category": "表单",
      "width": 327,
      "height": 90,
      "createdAt": "2026-12-24T10:00:00.000Z",
      "layers": [
        {
          "id": "l_1",
          "type": "text",
          "name": "标签",
          "x": 0,
          "y": 0,
          "width": 327,
          "height": 20,
          "rotation": 0,
          "visible": true,
          "locked": false,
          "style": { "text": "手机号", "fontSize": 13, "color": "#4E5969", "textAlign": "left" },
          "props": {}
        },
        {
          "id": "l_2",
          "type": "input",
          "name": "输入框",
          "x": 0,
          "y": 26,
          "width": 327,
          "height": 44,
          "rotation": 0,
          "visible": true,
          "locked": false,
          "style": {
            "fill": "#FFFFFF",
            "stroke": "#D9D9D9",
            "strokeWidth": 1,
            "radius": 8,
            "fontSize": 14,
            "placeholder": "请输入手机号"
          },
          "props": {}
        }
      ]
    }
  ],
  "tokens": {
    "colors": { "primary": "#1677FF" },
    "radius": { "md": 8 }
  }
}
```

---

## 7. 导入处理流程（程序侧，AI 无需实现但需知晓）

1. `JSON.parse(text)` → 失败抛 `组件包不是有效的 JSON 文件`
2. 顶层必须是对象；校验 `format`、`version`、`components`
3. `components.slice(0, 100)` 逐项：
   - `layerSchema.array().safeParse(c.layers)` → 失败抛 `组件包内存在非法图层数据`
   - `parsedLayers.data.slice(0, 300)`，每个图层 **`id = createId('l')`**
   - 空图层数组 → 跳过该组件
   - 归一化 `width` / `height` / `name`（40 字截断）/ `category`（保留，20 字截断，空值回退 `'自定义'`）/ `createdAt`
   - **`id = newId()`（`cc_...`）**
4. `tokens` 若存在则 `tokensSchema.safeParse` → 失败抛 `组件包内 Token 数据不合法`
5. 重复检测：以 `(category, name)` 为键（同分组同名即视为重复），检查与本地已有组件及包内其他项的冲突
   - 有重复时弹窗提醒用户选择：**确定 = 覆盖**（沿用本地组件 id，收藏不失效）、**取消 = 跳过重复项**（其余组件仍导入）
   - 无重复时直接导入全部
6. `ComponentPanel.onImportFile` 调用 `importCustomComponents` 一次性写入 localStorage，并 dispatch Token 更新命令

**保证**：导入的图层 ID 全部是新的，不与目标工程图层 ID 冲突；覆盖模式下组件 id 沿用本地值以保住收藏，包内重复名称由用户显式决定是否覆盖。

**给 AI 的建议**：为组件取带业务语义且不重复的 `name` + `category`，避免用户导入时被重复提醒打断；覆盖导入适合用于更新同一套组件包。

---

## 8. AI 生成检查清单（输出前逐项自检）

- [ ] 顶层 `format === "easy-design-components"` 且 `version === 1`
- [ ] `components` 是数组，长度 ≤ 100，每项 `layers` 非空且 ≤ 300
- [ ] 每个 layer 包含 `id, type, name, x, y, width, height, rotation, visible, locked, style, props`
- [ ] `width > 0`、`height > 0`、所有数值有限；`rotation === 0`
- [ ] `type` 属于第 4.3 节 42 个枚举之一
- [ ] `style.fontWeight` 仅是 `400|500|600|700`；`style.opacity` 在 `0–100`；`style.textAlign` 是 `left|center|right`
- [ ] 所有 `x, y >= 0` 且图层尽量落在 `width × height` 内
- [ ] 不使用 `image` / `assetId`（除非确认目标工程已有对应资产）
- [ ] `tokens` 键名完全来自第 5 节白名单；不确定就省略 `tokens`
- [ ] `category` 使用简短业务分组名（≤20 字符，如「表单」「后台」「运营」）；不需要分组时省略或填 `"自定义"`
- [ ] 输出为**纯 JSON**（无 Markdown 代码围栏之外的解释文字、无注释、无尾逗号）

---

## 9. 常见错误与原因

| 错误信息 | 原因 | 修正 |
| --- | --- | --- |
| `不是 easyDesign 组件包（缺少 format 标记）` | `format` 拼写错误或缺失 | 精确填 `"easy-design-components"` |
| `不支持的组件包版本` | `version` 不是数字 `1` | 填 `1`（数字，非字符串） |
| `组件包缺少 components 列表` | `components` 非数组 | 改为数组 |
| `组件包内存在非法图层数据` | 某图层缺必填字段 / `type` 不在枚举 / `width ≤ 0` / `fontWeight` 越界 | 对照第 4.1 节逐字段修正 |
| `组件包内 Token 数据不合法` | `tokens` 含未知键或类型错误 | 只使用第 5 节白名单键，或删除 `tokens` |
| 导入成功但组件不显示内容 | 所有组件 `layers` 为空被跳过 | 每个组件至少 1 个图层 |
| 拖入后图片显示占位 | 组件包不携带资产，`assetId` 在目标工程不存在 | 改用 `rect`/`icon`/`avatar` 占位 |
