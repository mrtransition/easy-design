import type { Layer } from './types';

const GAP = 4;

function overlap(a1: number, a2: number, b1: number, b2: number): number {
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
}

/**
 * 磁吸合并（纯展示）：同类型图层间距 ≤ 4px 且投影重叠时，视为视觉连续组，
 * 相邻圆角自动置 0。只返回需要将圆角置 0 的图层 id，不修改任何图层数据。
 */
export function magnetMergedIds(layers: Layer[]): Set<string> {
  const merged = new Set<string>();
  const visible = layers.filter((l) => l.visible && l.type !== 'group');
  for (let i = 0; i < visible.length; i += 1) {
    for (let j = i + 1; j < visible.length; j += 1) {
      const a = visible[i];
      const b = visible[j];
      if (a.type !== b.type) continue;
      const xOverlap = overlap(a.x, a.x + a.width, b.x, b.x + b.width);
      const yOverlap = overlap(a.y, a.y + a.height, b.y, b.y + b.height);
      const vGap = Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height);
      const hGap = Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width);
      const verticalNeighbors = vGap >= -1 && vGap <= GAP && xOverlap > Math.min(a.width, b.width) * 0.4;
      const horizontalNeighbors = hGap >= -1 && hGap <= GAP && yOverlap > Math.min(a.height, b.height) * 0.4;
      if (verticalNeighbors || horizontalNeighbors) {
        merged.add(a.id);
        merged.add(b.id);
      }
    }
  }
  return merged;
}
