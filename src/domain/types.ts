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

export interface Project {
  id: string;
  name: string;
  artboardType: ArtboardType;
  styleMode: StyleMode;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  pages: Page[]; // 顺序即页面树顺序
  interactions: Interaction[]; // 全局存放，按 sourceLayerId 索引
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
  | 'icon';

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