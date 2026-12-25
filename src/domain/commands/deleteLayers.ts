import type { Layer } from '../types';
import type { Command } from './registry';

function expandGroups(layers: Layer[], ids: Set<string>): Set<string> {
  const out = new Set(ids);
  for (const layer of layers) {
    if (layer.type !== 'group' || !out.has(layer.id)) continue;
    const children = Array.isArray(layer.props.childrenIds) ? (layer.props.childrenIds as string[]) : [];
    for (const id of children) out.add(id);
  }
  return out;
}

/** 删除图层（含编组内成员），同时删除以这些图层为源的交互并清理编组引用。 */
export function createDeleteLayersCommand(layerIds: string[]): Command {
  return {
    name: '删除图层',
    apply(draft) {
      const initial = new Set(layerIds);
      if (initial.size === 0) return;
      const removed = new Set<string>();
      for (const page of draft.pages) {
        const ids = expandGroups(page.layers, initial);
        for (const id of ids) removed.add(id);
        page.layers = page.layers.filter((l) => !ids.has(l.id));
        for (const layer of page.layers) {
          if (layer.parentId && ids.has(layer.parentId)) delete layer.parentId;
          if (layer.type === 'group' && Array.isArray(layer.props.childrenIds)) {
            layer.props.childrenIds = (layer.props.childrenIds as string[]).filter((id) => !ids.has(id));
          }
        }
      }
      draft.interactions = draft.interactions.filter((it) => !removed.has(it.sourceLayerId));
    },
  };
}
