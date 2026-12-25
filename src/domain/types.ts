/** 画板家族：手机（mobile）、平板（pad）、PC 网页（web）、PC 后台（admin） */
export type ArtboardType = 'mobile' | 'pad' | 'web' | 'admin';
export type StyleMode = 'lofi' | 'hifi';
/** 页面所属设备：手机 / 平板 / PC（schema 1.1 起，页面级） */
export type DeviceKind = 'phone' | 'pad' | 'pc';

export interface ProjectFile {
  schemaVersion: '1.3';
  project: Project;
  assets: Record<AssetId, Asset>; // 图片等二进制资源，离线包内联
}

// ---------------------------------------------------------------------------
// M3 主题（schema 1.2）：种子色 + 明暗 / 对比度 / 形状 / 字体 / 动效档位
// ---------------------------------------------------------------------------

/** Material 3 色板角色（由种子色生成，全量存于内存，不写入工程文件） */
export type M3ColorRole =
  | 'primary'
  | 'onPrimary'
  | 'primaryContainer'
  | 'onPrimaryContainer'
  | 'inversePrimary'
  | 'secondary'
  | 'onSecondary'
  | 'secondaryContainer'
  | 'onSecondaryContainer'
  | 'tertiary'
  | 'onTertiary'
  | 'tertiaryContainer'
  | 'onTertiaryContainer'
  | 'error'
  | 'onError'
  | 'errorContainer'
  | 'onErrorContainer'
  | 'surface'
  | 'surfaceContainerLow'
  | 'surfaceContainer'
  | 'surfaceContainerHigh'
  | 'surfaceContainerHighest'
  | 'onSurface'
  | 'onSurfaceVariant'
  | 'outline'
  | 'outlineVariant'
  | 'inverseSurface'
  | 'inverseOnSurface';

export type M3Palette = Record<M3ColorRole, string> & { seed: string };

export type ThemeMode = 'light' | 'dark';
export type ThemeContrast = 'standard' | 'medium' | 'high';
/** 形状等级：方形 / 标准圆角 / 全圆 */
export type ThemeShape = 'square' | 'standard' | 'full';
export type ThemeFont = 'system' | 'rounded' | 'serif' | 'mono';
/** 动效等级：无 / 标准 / 强调 */
export type ThemeMotion = 'none' | 'standard' | 'expressive';

/** 项目级 M3 主题；缺省时按默认种子色生成浅色标准主题 */
export interface ProjectTheme {
  seed: string;
  mode: ThemeMode;
  contrast: ThemeContrast;
  shape: ThemeShape;
  font: ThemeFont;
  motion: ThemeMotion;
  /** 使用的预设主题 key（自定义种子色时为空） */
  preset?: string;
}

export type ProjectThemePatch = Partial<ProjectTheme>;

export interface DesignTokens {
  colors: {
    primary: string;
    success: string;
    warning: string;
    danger: string;
    text: string;
    textSecondary: string;
    border: string;
    surface: string;
    background: string;
  };
  radius: { sm: number; md: number; lg: number };
  fontSize: { sm: number; md: number; lg: number };
  /** 主题字体族（schema 1.2 起；缺省按系统字体） */
  fontFamily?: string;
}

export type DesignTokensPatch = {
  colors?: Partial<DesignTokens['colors']>;
  radius?: Partial<DesignTokens['radius']>;
  fontSize?: Partial<DesignTokens['fontSize']>;
  fontFamily?: string;
};

export interface Project {
  id: string;
  name: string;
  artboardType: ArtboardType;
  styleMode: StyleMode;
  /** 项目级设计 Token；缺省时使用 DEFAULT_TOKENS 或主题派生值 */
  tokens?: DesignTokensPatch;
  /** 项目级 M3 主题（schema 1.2 起） */
  theme?: ProjectTheme;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  pages: Page[]; // 顺序即页面树中同级显示顺序（schema 1.3：配合 folders 组成层级树）
  /** 页面文件夹（schema 1.3）：纯组织容器，不渲染、不可交互 */
  folders?: PageFolder[];
  interactions: Interaction[]; // 全局存放，按 sourceLayerId 索引
}

/** 页面文件夹（schema 1.3）：parentId 指向另一文件夹构成多级目录；页面通过 Page.parentId 归入文件夹 */
export interface PageFolder {
  id: string;
  name: string;
  /** 父文件夹 id；undefined = 根级 */
  parentId?: string;
}

/** 本地自定义组件（由画布选区另存而来，离线存储在 localStorage） */
export interface CustomComponentDef {
  id: string;
  name: string;
  category?: string;
  width: number;
  height: number;
  layers: Layer[];
  createdAt: string;
}

/** 组件包（JSON）：自定义组件 + 项目 Token，可导入/导出分享 */
export interface ComponentPackage {
  format: 'easy-design-components';
  version: 1;
  exportedAt: string;
  components: CustomComponentDef[];
  tokens?: DesignTokensPatch;
}

export interface Page {
  id: string;
  name: string;
  kind: 'page' | 'popup';
  /** 所属文件夹 id（schema 1.3）；undefined / 指向不存在 id 时视为根级 */
  parentId?: string;
  /** 页面所属设备（1.0 工程迁移时按项目画板类型补齐） */
  device?: DeviceKind;
  artboard: { width: number; height: number };
  layers: Layer[]; // 数组顺序即 z 序：索引越大越靠上
  /** 页面级滑动交互（schema 1.2）：方向 → 目标页面 id */
  swipeInteractions?: Partial<Record<SwipeDirection, string>>;
}

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

/** 页面转场效果（schema 1.2） */
export type TransitionKind =
  | 'none'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'fade'
  | 'zoom';

export type LayerType =
  | 'rect'
  | 'text'
  | 'button'
  | 'input'
  | 'image'
  | 'list'
  | 'navbar'
  | 'card'
  | 'icon'
  // 表单与选择
  | 'select'
  | 'textarea'
  | 'switch'
  | 'checkbox'
  | 'radio'
  | 'date'
  | 'number'
  | 'search'
  // 数据展示
  | 'table'
  | 'tabs'
  | 'tag'
  | 'avatar'
  | 'badge'
  | 'stats'
  | 'progress'
  | 'rate'
  | 'slider'
  | 'chart'
  // 辅助设计图（脑图 / 流程图 / 泳道图，不参与 AI 提示词导出）
  | 'mindmap'
  | 'flowchart'
  | 'swimlane'
  // 导航与反馈
  | 'breadcrumb'
  | 'pagination'
  | 'steps'
  | 'timeline'
  | 'bottomTab'
  | 'sidebar'
  // 布局与状态
  | 'collapse'
  | 'modal'
  | 'empty'
  | 'skeleton'
  | 'alert'
  | 'divider'
  | 'carousel'
  | 'upload'
  | 'tree'
  | 'tooltip'
  // schema 1.2：编组与 M3 特色动效
  | 'group'
  | 'morphLoading'
  | 'waveProgress';

/** 图层交互状态预设：hover / focus / pressed 样式覆盖，loading 显示加载覆盖层 */
export interface LayerStates {
  hover?: Partial<LayerStyle>;
  focus?: Partial<LayerStyle>;
  pressed?: Partial<LayerStyle>;
  loading?: boolean;
}

export type LayerStateName = keyof LayerStates;

export interface Layer {
  id: string;
  type: LayerType;
  name: string; // 默认取组件中文名 + 序号
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // MVP 恒为 0，保留字段
  visible: boolean;
  locked: boolean;
  style: LayerStyle;
  props: Record<string, unknown>; // 组件专有属性，见 7.2
  assetId?: AssetId; // 仅 image 使用
  /** 所属编组图层 id（schema 1.2；仅 group.props.childrenIds 的成员携带） */
  parentId?: string;
  /** 状态预设（schema 1.2） */
  states?: LayerStates;
}

export interface LayerStyle {
  fill?: string; // #RRGGBB / #RRGGBBAA
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  opacity?: number; // 0–100
  text?: string;
  fontSize?: number;
  fontWeight?: number; // 400 | 500 | 600 | 700
  color?: string;
  textAlign?: 'left' | 'center' | 'right';
  placeholder?: string;
  fontFamily?: string;
}

export interface Interaction {
  id: string;
  sourceLayerId: string; // 必须存在于某个 page.layers
  trigger: 'click';
  action: Action;
  /** 页面跳转转场（schema 1.2；缺省 none） */
  transition?: TransitionKind;
  /**
   * 条目级交互（schema 1.3）：列表型组件（sidebar / tabs / bottomTab / list / pagination）
   * 内某个条目的 0 基索引。缺省 = 整组件级交互。
   * 同一 (sourceLayerId, itemIndex) 二元组仅一条 click 交互。
   */
  itemIndex?: number;
}

export type Action =
  | { type: 'gotoPage'; targetPageId: string }
  | { type: 'openPopup'; targetPageId: string } // target 必须 kind === 'popup'
  | { type: 'closePopup'; targetPageId?: string } // 省略则关闭栈顶
  | { type: 'goBack' };

export type AssetId = string;

export interface Asset {
  id: AssetId;
  mime: string; // image/png | image/jpeg | image/svg+xml
  dataBase64: string; // 无 data: 前缀
  width: number;
  height: number;
  bytes: number;
}