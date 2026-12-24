/** 画板家族：手机（mobile）、平板（pad）、PC 网页（web）、PC 后台（admin） */
export type ArtboardType = 'mobile' | 'pad' | 'web' | 'admin';
export type StyleMode = 'lofi' | 'hifi';
/** 页面所属设备：手机 / 平板 / PC（schema 1.1 起，页面级） */
export type DeviceKind = 'phone' | 'pad' | 'pc';

export interface ProjectFile {
  schemaVersion: '1.1';
  project: Project;
  assets: Record<AssetId, Asset>; // 图片等二进制资源，离线包内联
}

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
}

export type DesignTokensPatch = {
  colors?: Partial<DesignTokens['colors']>;
  radius?: Partial<DesignTokens['radius']>;
  fontSize?: Partial<DesignTokens['fontSize']>;
};

export interface Project {
  id: string;
  name: string;
  artboardType: ArtboardType;
  styleMode: StyleMode;
  /** 项目级设计 Token；缺省时使用 DEFAULT_TOKENS */
  tokens?: DesignTokensPatch;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  pages: Page[]; // 顺序即页面树顺序
  interactions: Interaction[]; // 全局存放，按 sourceLayerId 索引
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
  /** 页面所属设备（1.0 工程迁移时按项目画板类型补齐） */
  device?: DeviceKind;
  artboard: { width: number; height: number };
  layers: Layer[]; // 数组顺序即 z 序：索引越大越靠上
}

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
  | 'tooltip';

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
}

export interface Interaction {
  id: string;
  sourceLayerId: string; // 必须存在于某个 page.layers
  trigger: 'click';
  action: Action;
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