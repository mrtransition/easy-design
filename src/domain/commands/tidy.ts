import { tidyChangeCount, tidyLayers } from '../tidy';
import type { Command } from './registry';

/** 一键排版：按 8dp 栅格与通栏 / 悬浮 / 列表规则规整当前页，一步撤销。 */
export type TidyCommand = Command & { readonly changed: number };

export function createTidyPageCommand(pageId: string): TidyCommand {
  let changed = 0;
  return {
    name: '一键排版',
    get changed() {
      return changed;
    },
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) {
        changed = 0;
        return;
      }
      changed = tidyChangeCount(page.layers, page.artboard);
      page.layers = tidyLayers(page.layers, page.artboard);
    },
  } as TidyCommand;
}
