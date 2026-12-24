import { createId } from './factory';
import type { Command } from './commands/registry';
import type { Interaction, Page, Project } from './types';

/** 从用户模板实例化一个可加入当前项目的新页面（重分配图层/交互 id，剔除悬空的跨页跳转）。 */
export function instantiateUserTemplate(
  template: {
    name: string;
    artboard: { width: number; height: number };
    layers: Page['layers'];
    interactions: Interaction[];
  },
  project: Project,
): { page: Page; interactions: Interaction[] } {
  const idMap = new Map<string, string>();
  const layers = template.layers.map((layer) => {
    const nextId = createId('l');
    idMap.set(layer.id, nextId);
    return { ...(JSON.parse(JSON.stringify(layer)) as Page['layers'][number]), id: nextId };
  });

  const page: Page = {
    id: createId('p'),
    name: template.name,
    kind: 'page',
    device: project.pages[0]?.device,
    artboard: { ...template.artboard },
    layers,
  };

  const pageIds = new Set(project.pages.map((p) => p.id));
  const interactions = template.interactions.flatMap((it) => {
    const sourceLayerId = idMap.get(it.sourceLayerId);
    if (!sourceLayerId) return [];
    const a = it.action;
    if ((a.type === 'gotoPage' || a.type === 'openPopup') && !pageIds.has(a.targetPageId)) return [];
    return [{
      id: createId('x'),
      sourceLayerId,
      trigger: it.trigger,
      action: { ...a },
    }];
  });

  return { page, interactions };
}

/** 新增用户模板页面的一步命令：页面 + 对应交互一并写入，可整体撤销。 */
export function createAddUserTemplatePageCommand(
  page: Page,
  interactions: Interaction[],
): Command {
  return {
    name: `应用模板「${page.name}」`,
    apply(draft) {
      draft.pages.push(page);
      if (interactions.length > 0) draft.interactions.push(...interactions);
    },
  };
}
