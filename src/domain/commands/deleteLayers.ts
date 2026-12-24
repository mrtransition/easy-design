import type { Command } from './registry';

/** 删除图层，同时删除以这些图层为源的交互。 */
export function createDeleteLayersCommand(layerIds: string[]): Command {
  return {
    name: '删除图层',
    apply(draft) {
      const ids = new Set(layerIds);
      if (ids.size === 0) return;
      for (const page of draft.pages) {
        page.layers = page.layers.filter((l) => !ids.has(l.id));
      }
      draft.interactions = draft.interactions.filter((it) => !ids.has(it.sourceLayerId));
    },
  };
}