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

/** 一个图层最多一条 click 交互（按 sourceLayerId 索引）。 */
export function findLayerInteraction(project: Project, layerId: string): Interaction | undefined {
  return project.interactions.find((i) => i.sourceLayerId === layerId && i.trigger === 'click');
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

/** 同页中与指定矩形相交的可见、未锁定图层（框选命中）。 */
export function layersInRect(page: Page, rect: { x: number; y: number; width: number; height: number }, excludeIds: Iterable<string> = []): Layer[] {
  const exclude = new Set(excludeIds);
  return page.layers.filter((l) => {
    if (!l.visible || l.locked || exclude.has(l.id)) return false;
    return l.x < rect.x + rect.width && l.x + l.width > rect.x && l.y < rect.y + rect.height && l.y + l.height > rect.y;
  });
}