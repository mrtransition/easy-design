import type { Layer } from '../types';
import type { Command } from './registry';

export type AlignMode =
  | 'left'
  | 'hcenter'
  | 'right'
  | 'top'
  | 'vcenter'
  | 'bottom'
  | 'same-width'
  | 'same-height'
  | 'same-size'
  | 'h-dist'
  | 'v-dist';

export const ALIGN_LABELS: Record<AlignMode, string> = {
  left: '左对齐',
  hcenter: '水平居中',
  right: '右对齐',
  top: '顶对齐',
  vcenter: '垂直居中',
  bottom: '底对齐',
  'same-width': '等宽',
  'same-height': '等高',
  'same-size': '等尺寸',
  'h-dist': '水平等距',
  'v-dist': '垂直等距',
};

/**
 * 多图层对齐（纯函数）：返回按 mode 规整后的图层数组，保持 z 序不变。
 *
 * - left / hcenter / right：以选中集合最左 / 水平中心线 / 最右为基准对齐；
 * - top / vcenter / bottom：同理取纵向基准；
 * - same-width / same-height / same-size：以选中集合的最大尺寸为基准统一（尺寸不改坐标）；
 * - h-dist / v-dist：按图层当前位置排序后，首尾固定、中间图层均匀分布（≥3 个图层时有意义）。
 * 只返回发生变化的图层（浅拷贝），未变的图层返回原引用。
 */
export function alignLayers(layers: Layer[], mode: AlignMode): Layer[] {
  if (layers.length === 0) return layers;
  const minX = Math.min(...layers.map((l) => l.x));
  const maxX = Math.max(...layers.map((l) => l.x + l.width));
  const minY = Math.min(...layers.map((l) => l.y));
  const maxY = Math.max(...layers.map((l) => l.y + l.height));
  const centerLine = (minX + maxX) / 2;
  const middleLine = (minY + maxY) / 2;
  const maxW = Math.max(...layers.map((l) => l.width));
  const maxH = Math.max(...layers.map((l) => l.height));
  const round = (n: number): number => Math.round(n * 100) / 100;

  const out = layers.map((l) => ({ ...l }));
  switch (mode) {
    case 'left':
      for (const l of out) l.x = minX;
      break;
    case 'hcenter':
      for (const l of out) l.x = round(centerLine - l.width / 2);
      break;
    case 'right':
      for (const l of out) l.x = round(maxX - l.width);
      break;
    case 'top':
      for (const l of out) l.y = minY;
      break;
    case 'vcenter':
      for (const l of out) l.y = round(middleLine - l.height / 2);
      break;
    case 'bottom':
      for (const l of out) l.y = round(maxY - l.height);
      break;
    case 'same-width':
      for (const l of out) l.width = maxW;
      break;
    case 'same-height':
      for (const l of out) l.height = maxH;
      break;
    case 'same-size':
      for (const l of out) {
        l.width = maxW;
        l.height = maxH;
      }
      break;
    case 'h-dist':
    case 'v-dist': {
      if (out.length < 3) break;
      const horizontal = mode === 'h-dist';
      const sorted = [...out].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const start = horizontal ? first.x : first.y;
      const end = horizontal ? last.x + last.width : last.y + last.height;
      const totalGap = end - start - sorted.reduce((s, l) => s + (horizontal ? l.width : l.height), 0);
      const gaps = sorted.length - 1;
      if (totalGap < 0 || gaps === 0) break; // 重叠时无法均匀分布
      const step = totalGap / gaps;
      let cursor = start;
      for (const l of sorted) {
        if (horizontal) l.x = round(cursor);
        else l.y = round(cursor);
        cursor += (horizontal ? l.width : l.height) + step;
      }
      break;
    }
    default:
      break;
  }

  // 未发生变化的图层返回原引用，减少 immer 草稿写入
  return out.map((l, i) => {
    const src = layers[i];
    return l.x === src.x && l.y === src.y && l.width === src.width && l.height === src.height ? src : l;
  });
}

/** 多图层对齐命令：选中集合整体规整，一步撤销；对无变化的成员跳过写入。 */
export function createAlignLayersCommand(pageId: string, layerIds: string[], mode: AlignMode): Command {
  return {
    name: `对齐：${ALIGN_LABELS[mode]}`,
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) return;
      const selected = page.layers.filter((l) => layerIds.includes(l.id));
      if (selected.length < 2) return;
      const aligned = alignLayers(selected, mode);
      const byId = new Map(aligned.map((l) => [l.id, l]));
      for (let i = 0; i < page.layers.length; i += 1) {
        const next = byId.get(page.layers[i].id);
        if (next && next !== page.layers[i]) {
          page.layers[i] = { ...page.layers[i], x: next.x, y: next.y, width: next.width, height: next.height };
        }
      }
    },
  };
}
