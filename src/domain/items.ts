import type { Layer, LayerType } from './types';

/**
 * 支持条目级交互的列表型组件（schema 1.3，元素级跳转）。
 * 条目索引统一为 0 基；分页组件的页码从 1 开始，交互存储时换算为 0 基。
 */
export const ITEM_LAYER_TYPES: readonly LayerType[] = ['sidebar', 'tabs', 'bottomTab', 'list', 'pagination'];

export function isItemLayer(layer: Pick<Layer, 'type'>): boolean {
  return (ITEM_LAYER_TYPES as readonly string[]).includes(layer.type);
}

/** 数量规则与各渲染器的 toInt 约束保持一致，保证面板与预览看到的条目数相同。 */
export function itemCountOf(layer: Pick<Layer, 'type' | 'props'>): number {
  const props = layer.props ?? {};
  const n = (key: string, fallback: number, min: number, max: number): number => {
    const v = props[key];
    const num = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    return Math.max(min, Math.min(max, Math.round(num)));
  };
  switch (layer.type) {
    case 'sidebar':
      return n('items', 5, 2, 8);
    case 'tabs':
      return n('items', 3, 2, 6);
    case 'bottomTab':
      return n('items', 4, 2, 5);
    case 'list':
      return n('itemCount', 4, 3, 10);
    case 'pagination':
      return Math.min(n('total', 10, 2, 20), 5);
    default:
      return 0;
  }
}

/** 与渲染器 parseItems 相同的解析规则（逗号分隔或字符串数组，缺失项回退默认文案）。 */
function parseItems(labels: unknown, count: number, prefix: string): string[] {
  const parsed = Array.isArray(labels)
    ? labels.filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter(Boolean)
    : typeof labels === 'string'
      ? labels.split(/[,，]/).map((v) => v.trim()).filter(Boolean)
      : [];
  return Array.from({ length: count }, (_, i) => parsed[i] ?? `${prefix} ${i + 1}`);
}

/** 条目文案：面板与 AI 提示词用它指代「第几个条目」。 */
export function itemLabelsOf(layer: Pick<Layer, 'type' | 'props'>): string[] {
  const props = layer.props ?? {};
  const count = itemCountOf(layer);
  switch (layer.type) {
    case 'sidebar':
      return parseItems(props.labels, count, '菜单');
    case 'tabs':
      return parseItems(props.labels, count, '标签');
    case 'bottomTab':
      return parseItems(props.labels ?? ['首页', '搜索', '收藏', '消息', '我的'], count, '标签');
    case 'list':
      return parseItems(props.labels, count, '列表项');
    case 'pagination':
      return Array.from({ length: count }, (_, i) => `第 ${i + 1} 页`);
    default:
      return [];
  }
}

/** 条目文案，越界回退「第 N 项」。 */
export function itemLabelAt(layer: Pick<Layer, 'type' | 'props'>, itemIndex: number): string {
  const label = itemLabelsOf(layer)[itemIndex];
  return label ?? `第 ${itemIndex + 1} 项`;
}
