import type { Command } from './registry';

export type ReorderMode = 'front' | 'back' | 'forward' | 'backward';

const MODE_NAMES: Record<ReorderMode, string> = {
  front: '置顶',
  back: '置底',
  forward: '上移一层',
  backward: '下移一层',
};

/**
 * 层级调整：layers 数组顺序即 z 序（索引越大越靠上）。
 * 支持单选与多选（多选时保持彼此相对顺序）。
 */
export function createReorderLayersCommand(pageId: string, layerIds: string[], mode: ReorderMode): Command {
  return {
    name: MODE_NAMES[mode],
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) return;
      const ids = new Set(layerIds);
      if (!page.layers.some((l) => ids.has(l.id))) return;

      if (mode === 'front' || mode === 'back') {
        const moving = page.layers.filter((l) => ids.has(l.id));
        const rest = page.layers.filter((l) => !ids.has(l.id));
        page.layers = mode === 'front' ? [...rest, ...moving] : [...moving, ...rest];
        return;
      }

      const layers = page.layers;
      if (mode === 'forward') {
        for (let i = layers.length - 2; i >= 0; i -= 1) {
          if (ids.has(layers[i].id) && !ids.has(layers[i + 1].id)) {
            const cur = layers[i];
            layers[i] = layers[i + 1];
            layers[i + 1] = cur;
          }
        }
      } else {
        for (let i = 1; i < layers.length; i += 1) {
          if (ids.has(layers[i].id) && !ids.has(layers[i - 1].id)) {
            const cur = layers[i];
            layers[i] = layers[i - 1];
            layers[i - 1] = cur;
          }
        }
      }
    },
  };
}