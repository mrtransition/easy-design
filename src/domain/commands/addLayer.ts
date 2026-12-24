import { MAX_LAYERS_PER_PAGE } from '../schema';
import type { Layer } from '../types';
import type { Command } from './registry';

export function createAddLayerCommand(pageId: string, layer: Layer, opts: { index?: number } = {}): Command {
  return {
    name: '添加图层',
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) return;
      if (page.layers.length >= MAX_LAYERS_PER_PAGE) return;
      if (opts.index !== undefined) {
        const at = Math.max(0, Math.min(opts.index, page.layers.length));
        page.layers.splice(at, 0, layer);
      } else {
        page.layers.push(layer);
      }
    },
  };
}

/** 一次添加多个图层（粘贴 / 原地复制），只产生一条历史；超出单页上限的部分忽略。 */
export function createAddLayersCommand(pageId: string, layers: Layer[], opts: { name?: string } = {}): Command {
  return {
    name: opts.name ?? '添加图层',
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page || layers.length === 0) return;
      const room = MAX_LAYERS_PER_PAGE - page.layers.length;
      if (room <= 0) return;
      page.layers.push(...layers.slice(0, room));
    },
  };
}