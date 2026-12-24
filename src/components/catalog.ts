import type { LayerStyle, LayerType } from '../domain/types';

export interface PropFieldMeta {
  key: string;
  label: string;
  kind: 'number' | 'boolean' | 'select';
  min?: number;
  max?: number;
  step?: number;
  options?: readonly { value: string; label: string }[];
}

export interface ComponentMeta {
  type: LayerType;
  label: string;
  /** 组件面板里展示的 lucide 图标名 */
  icon: string;
  defaultSize: { width: number; height: number };
  defaultStyle: LayerStyle;
  /** 属性面板中可编辑的样式字段（含通用 opacity） */
  styleKeys: (keyof LayerStyle)[];
  defaultProps: Record<string, unknown>;
  propFields: PropFieldMeta[];
}

export const ICON_NAMES = [
  'star', 'heart', 'home', 'user', 'search', 'bell', 'settings', 'check', 'x', 'plus',
  'arrow-left', 'arrow-right', 'menu', 'mail', 'phone', 'calendar', 'clock', 'download',
  'upload', 'trash-2', 'edit', 'eye', 'image', 'folder', 'file-text', 'shopping-cart',
  'message-circle', 'camera', 'wifi', 'info',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

export const ICON_LABELS: Record<IconName, string> = {
  star: '星标', heart: '喜欢', home: '首页', user: '用户', search: '搜索', bell: '通知',
  settings: '设置', check: '完成', x: '关闭', plus: '新增', 'arrow-left': '左箭头',
  'arrow-right': '右箭头', menu: '菜单', mail: '邮件', phone: '电话', calendar: '日历',
  clock: '时间', download: '下载', upload: '上传', 'trash-2': '删除', edit: '编辑',
  eye: '查看', image: '图片', folder: '文件夹', 'file-text': '文档', 'shopping-cart': '购物车',
  'message-circle': '消息', camera: '相机', wifi: '网络', info: '信息',
};

export const ICON_OPTIONS: readonly { value: string; label: string }[] = ICON_NAMES.map((name) => ({
  value: name,
  label: `${ICON_LABELS[name]}（${name}）`,
}));

/** 组件元数据表（唯一真源，Appendix A） */
export const COMPONENT_CATALOG: Record<LayerType, ComponentMeta> = {
  rect: {
    type: 'rect',
    label: '矩形',
    icon: 'Square',
    defaultSize: { width: 120, height: 80 },
    defaultStyle: { fill: '#D9D9D9', radius: 0, opacity: 100 },
    styleKeys: ['fill', 'stroke', 'strokeWidth', 'radius', 'opacity'],
    defaultProps: {},
    propFields: [],
  },
  text: {
    type: 'text',
    label: '文本',
    icon: 'Type',
    defaultSize: { width: 120, height: 24 },
    defaultStyle: {
      text: '文本',
      fontSize: 14,
      fontWeight: 400,
      color: '#1D2129',
      textAlign: 'left',
      opacity: 100,
    },
    styleKeys: ['text', 'fontSize', 'fontWeight', 'color', 'textAlign', 'opacity'],
    defaultProps: {},
    propFields: [],
  },
  button: {
    type: 'button',
    label: '按钮',
    icon: 'RectangleHorizontal',
    defaultSize: { width: 120, height: 40 },
    defaultStyle: {
      fill: '#1677FF',
      radius: 6,
      text: '按钮',
      fontSize: 14,
      fontWeight: 500,
      color: '#FFFFFF',
      textAlign: 'center',
      opacity: 100,
    },
    styleKeys: ['text', 'fill', 'stroke', 'strokeWidth', 'radius', 'fontSize', 'fontWeight', 'color', 'textAlign', 'opacity'],
    defaultProps: {},
    propFields: [],
  },
  input: {
    type: 'input',
    label: '输入框',
    icon: 'TextCursorInput',
    defaultSize: { width: 240, height: 40 },
    defaultStyle: {
      fill: '#FFFFFF',
      stroke: '#D9D9D9',
      strokeWidth: 1,
      radius: 6,
      placeholder: '请输入内容',
      fontSize: 14,
      color: '#1D2129',
      opacity: 100,
    },
    styleKeys: ['placeholder', 'fill', 'stroke', 'strokeWidth', 'radius', 'fontSize', 'color', 'opacity'],
    defaultProps: {},
    propFields: [],
  },
  image: {
    type: 'image',
    label: '图片',
    icon: 'Image',
    defaultSize: { width: 200, height: 120 },
    defaultStyle: { radius: 0, opacity: 100 },
    styleKeys: ['radius', 'opacity'],
    defaultProps: {},
    propFields: [],
  },
  list: {
    type: 'list',
    label: '列表',
    icon: 'List',
    defaultSize: { width: 320, height: 240 },
    defaultStyle: { fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1, radius: 8, opacity: 100 },
    styleKeys: ['fill', 'stroke', 'strokeWidth', 'radius', 'opacity'],
    defaultProps: { itemCount: 4, itemHeight: 44, showDivider: true },
    propFields: [
      { key: 'itemCount', label: '列表项数', kind: 'number', min: 3, max: 10, step: 1 },
      { key: 'itemHeight', label: '每项高度', kind: 'number', min: 24, max: 200, step: 1 },
      { key: 'showDivider', label: '显示分割线', kind: 'boolean' },
    ],
  },
  navbar: {
    type: 'navbar',
    label: '导航栏',
    icon: 'PanelTop',
    defaultSize: { width: 375, height: 44 },
    defaultStyle: {
      fill: '#FFFFFF',
      text: '标题',
      color: '#1D2129',
      fontSize: 16,
      fontWeight: 600,
      opacity: 100,
    },
    styleKeys: ['text', 'fill', 'fontSize', 'fontWeight', 'color', 'opacity'],
    defaultProps: { showBack: true, showTitle: true },
    propFields: [
      { key: 'showBack', label: '显示返回箭头', kind: 'boolean' },
      { key: 'showTitle', label: '显示标题', kind: 'boolean' },
    ],
  },
  card: {
    type: 'card',
    label: '卡片',
    icon: 'LayoutPanelTop',
    defaultSize: { width: 300, height: 140 },
    defaultStyle: { fill: '#FFFFFF', radius: 8, stroke: '#E5E6EB', strokeWidth: 1, opacity: 100 },
    styleKeys: ['fill', 'stroke', 'strokeWidth', 'radius', 'opacity'],
    defaultProps: { shadow: true },
    propFields: [{ key: 'shadow', label: '显示阴影', kind: 'boolean' }],
  },
  icon: {
    type: 'icon',
    label: '图标',
    icon: 'Star',
    defaultSize: { width: 24, height: 24 },
    defaultStyle: { color: '#4E5969', opacity: 100 },
    styleKeys: ['color', 'opacity'],
    defaultProps: { name: 'star' },
    propFields: [{ key: 'name', label: '图标名称', kind: 'select', options: ICON_OPTIONS }],
  },
};

/** 组件面板顺序：按 7.1 组件元数据表 */
export const COMPONENT_LIST: readonly ComponentMeta[] = [
  COMPONENT_CATALOG.rect,
  COMPONENT_CATALOG.text,
  COMPONENT_CATALOG.button,
  COMPONENT_CATALOG.input,
  COMPONENT_CATALOG.image,
  COMPONENT_CATALOG.list,
  COMPONENT_CATALOG.navbar,
  COMPONENT_CATALOG.card,
  COMPONENT_CATALOG.icon,
];

export const LAYER_TYPES: readonly LayerType[] = COMPONENT_LIST.map((c) => c.type);