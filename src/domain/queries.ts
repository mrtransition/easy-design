import { isInteractionTargetValid } from './schema';
import type { Action, Interaction, Layer, LayerType, Page, Project } from './types';

export function findPage(project: Project | null | undefined, pageId: string | null | undefined): Page | undefined {
  if (!project || !pageId) return undefined;
  return project.pages.find((p) => p.id === pageId);
}

export function findLayer(page: Page | null | undefined, layerId: string): Layer | undefined {
  if (!page) return undefined;
  return page.layers.find((l) => l.id === layerId);
}

export function findLayerInProject(project: Project, layerId: string): { page: Page; layer: Layer } | undefined {
  for (const page of project.pages) {
    const layer = page.layers.find((l) => l.id === layerId);
    if (layer) return { page, layer };
  }
  return undefined;
}

export function pageOfLayer(project: Project, layerId: string): Page | undefined {
  return project.pages.find((p) => p.layers.some((l) => l.id === layerId));
}

/** 整组件级 click 交互（按 sourceLayerId 索引；条目级交互由 items 模块与 interpret 单独处理）。 */
export function findLayerInteraction(project: Project, layerId: string): Interaction | undefined {
  return project.interactions.find((i) => i.sourceLayerId === layerId && i.trigger === 'click' && i.itemIndex === undefined);
}

export function isTargetValid(project: Project, action: Action): boolean {
  return isInteractionTargetValid(project.pages, action);
}

/** 预览起始页：第一个普通页面；没有普通页面时退回第一个页面。 */
export function firstPageId(project: Project): string | null {
  const normal = project.pages.find((p) => p.kind === 'page');
  if (normal) return normal.id;
  return project.pages[0]?.id ?? null;
}

export function normalPages(project: Project): Page[] {
  return project.pages.filter((p) => p.kind === 'page');
}

export function popupPages(project: Project): Page[] {
  return project.pages.filter((p) => p.kind === 'popup');
}

/** 同类型图层下一个序号（用于默认命名「按钮 2」）。 */
export function nextLayerSeq(page: Page, type: LayerType): number {
  let count = 0;
  for (const l of page.layers) if (l.type === type) count += 1;
  return count + 1;
}

/** 同页中与指定矩形相交的可见、未锁定图层（框选命中；编组成员继承组状态）。 */
export function layersInRect(page: Page, rect: { x: number; y: number; width: number; height: number }, excludeIds: Iterable<string> = []): Layer[] {
  const exclude = new Set(excludeIds);
  const groups = new Map(page.layers.filter((l) => l.type === 'group').map((l) => [l.id, l]));
  return page.layers.filter((l) => {
    if (l.type === 'group' || exclude.has(l.id)) return false;
    const group = l.parentId ? groups.get(l.parentId) : undefined;
    if (!l.visible || l.locked || group?.visible === false || group?.locked === true) return false;
    return l.x < rect.x + rect.width && l.x + l.width > rect.x && l.y < rect.y + rect.height && l.y + l.height > rect.y;
  });
}

/** 组图层及其成员（保持 z 序）；非组返回空数组。 */
export function groupMembers(page: Page, groupId: string): Layer[] {
  const group = page.layers.find((l) => l.id === groupId && l.type === 'group');
  if (!group) return [];
  const ids = Array.isArray(group.props.childrenIds) ? (group.props.childrenIds as string[]) : [];
  return page.layers.filter((l) => ids.includes(l.id) || l.id === groupId);
}

/** 图层所属编组图层（若有）。 */
export function groupOfLayer(page: Page, layerId: string): Layer | undefined {
  const layer = page.layers.find((l) => l.id === layerId);
  if (!layer?.parentId) return undefined;
  return page.layers.find((l) => l.id === layer.parentId && l.type === 'group');
}

/** 图层的有效可见性 / 锁定：编组成员继承组图层的隐藏与锁定。 */
export function effectiveLayerFlags(page: Page, layer: Layer): { visible: boolean; locked: boolean } {
  const group = layer.parentId
    ? page.layers.find((l) => l.id === layer.parentId && l.type === 'group')
    : undefined;
  return {
    visible: layer.visible && (group ? group.visible : true),
    locked: layer.locked || (group ? group.locked : false),
  };
}

/** 选中编组时展开为其全部成员 id（用于拖拽 / 批量操作）。 */
export function expandGroupSelection(page: Page, layerIds: string[]): string[] {
  const out = new Set<string>();
  for (const id of layerIds) {
    const layer = page.layers.find((l) => l.id === id);
    if (!layer) continue;
    if (layer.type === 'group') {
      for (const member of groupMembers(page, id)) out.add(member.id);
    } else {
      out.add(id);
    }
  }
  return [...out];
}