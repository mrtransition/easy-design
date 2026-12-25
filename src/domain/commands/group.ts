import { createGroupLayer } from '../factory';
import type { Layer } from '../types';
import type { Command } from './registry';

function expandSelection(page: { layers: Layer[] }, ids: Iterable<string>): Set<string> {
  const byId = new Map(page.layers.map((l) => [l.id, l]));
  const out = new Set<string>();
  for (const id of ids) {
    const layer = byId.get(id);
    if (!layer) continue;
    out.add(layer.id);
    if (layer.type === 'group') {
      const children = Array.isArray(layer.props.childrenIds) ? (layer.props.childrenIds as string[]) : [];
      for (const child of children) out.add(child);
    }
  }
  return out;
}

/** 把选中图层编为一组：成员保留在原 z 序位置，组图层置于同页最上层。 */
export type GroupLayersCommand = Command & { readonly groupId: string | undefined };

export function createGroupLayersCommand(pageId: string, layerIds: string[], name?: string): GroupLayersCommand {
  let createdId: string | undefined;
  return {
    name: '编组',
    get groupId() {
      return createdId;
    },
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) return;
      const ids = expandSelection(page, layerIds);
      const members = page.layers.filter((l) => ids.has(l.id) && l.type !== 'group');
      if (members.length < 2) return;
      // 若成员已属于其他组，先从旧组中移除；组内成员清空后移除该组
      for (const layer of page.layers) {
        if (layer.type !== 'group') continue;
        const children = Array.isArray(layer.props.childrenIds) ? (layer.props.childrenIds as string[]) : [];
        layer.props.childrenIds = children.filter((id) => !ids.has(id));
      }
      const emptied = new Set(
        page.layers
          .filter((l) => l.type === 'group' && Array.isArray(l.props.childrenIds) && (l.props.childrenIds as string[]).length === 0)
          .map((l) => l.id),
      );
      if (emptied.size > 0) page.layers = page.layers.filter((l) => !emptied.has(l.id));

      const group = createGroupLayer(members, name ? { name } : {});
      createdId = group.id;
      for (const member of members) member.parentId = group.id;
      page.layers.push(group);
    },
  };
}

/** 解组：移除组图层并清空成员的 parentId。 */
export function createUngroupLayersCommand(groupIds: string[]): Command {
  return {
    name: '解组',
    apply(draft) {
      const ids = new Set(groupIds);
      for (const page of draft.pages) {
        const groups = page.layers.filter((l) => l.type === 'group' && ids.has(l.id));
        if (groups.length === 0) continue;
        for (const group of groups) {
          const children = Array.isArray(group.props.childrenIds) ? (group.props.childrenIds as string[]) : [];
          for (const layer of page.layers) {
            if (children.includes(layer.id) && layer.parentId === group.id) delete layer.parentId;
          }
        }
        page.layers = page.layers.filter((l) => !ids.has(l.id));
      }
    },
  };
}
