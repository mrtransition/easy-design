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
      for (const layer of page.layers) {
        if (layer.type === 'group' && ids.has(layer.id)) {
          const children = Array.isArray(layer.props.childrenIds) ? (layer.props.childrenIds as string[]) : [];
          for (const id of children) ids.add(id);
        }
      }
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

/** 图层面板拖拽排序：把 activeId 移动到 overId 之前 / 之后（组图层只移动自身）。 */
export function createMoveLayerCommand(
  pageId: string,
  activeId: string,
  overId: string,
  position: 'before' | 'after' = 'after',
): Command {
  return {
    name: '调整图层顺序',
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page || activeId === overId) return;
      const layers = page.layers;
      const from = layers.findIndex((l) => l.id === activeId);
      if (from < 0) return;
      const [moved] = layers.splice(from, 1);
      const overIndex = layers.findIndex((l) => l.id === overId);
      if (overIndex < 0) {
        layers.splice(from, 0, moved);
        return;
      }
      const insertAt = position === 'before' ? overIndex : overIndex + 1;
      layers.splice(insertAt, 0, moved);
    },
  };
}