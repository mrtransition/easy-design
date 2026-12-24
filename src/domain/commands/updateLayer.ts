import type { Layer, LayerStyle } from '../types';
import type { Command } from './registry';

export type LayerPatch = Partial<
  Pick<Layer, 'name' | 'x' | 'y' | 'width' | 'height' | 'rotation' | 'visible' | 'locked' | 'assetId'>
> & {
  style?: Partial<LayerStyle>;
  props?: Record<string, unknown>;
};

function applyToLayer(target: Layer, patch: LayerPatch): void {
  const { style, props, ...rest } = patch;
  Object.assign(target, rest);
  if (style) Object.assign(target.style, style);
  if (props) Object.assign(target.props, props);
}

function findLayer(draft: { pages: { layers: Layer[] }[] }, layerId: string): Layer | undefined {
  for (const page of draft.pages) {
    const layer = page.layers.find((l) => l.id === layerId);
    if (layer) return layer;
  }
  return undefined;
}

export interface UpdateOptions {
  name?: string;
  coalesceKey?: string;
}

export function createUpdateLayerCommand(layerId: string, patch: LayerPatch, opts: UpdateOptions = {}): Command {
  return {
    name: opts.name ?? '修改图层',
    coalesceKey: opts.coalesceKey,
    apply(draft) {
      const layer = findLayer(draft, layerId);
      if (layer) applyToLayer(layer, patch);
    },
  };
}

/** 多选批量修改：同一份 patch 对全部图层生效。 */
export function createUpdateLayersCommand(layerIds: string[], patch: LayerPatch, opts: UpdateOptions = {}): Command {
  return {
    name: opts.name ?? '批量修改图层',
    coalesceKey: opts.coalesceKey,
    apply(draft) {
      const ids = new Set(layerIds);
      for (const page of draft.pages) {
        for (const layer of page.layers) {
          if (ids.has(layer.id)) applyToLayer(layer, patch);
        }
      }
    },
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** 按位移量移动多个图层（拖拽提交 / 方向键微调用，一次操作 = 一条命令）。 */
export function createMoveLayersCommand(layerIds: string[], dx: number, dy: number, opts: UpdateOptions = {}): Command {
  return {
    name: opts.name ?? '移动图层',
    coalesceKey: opts.coalesceKey,
    apply(draft) {
      const ids = new Set(layerIds);
      for (const page of draft.pages) {
        for (const layer of page.layers) {
          if (ids.has(layer.id)) {
            layer.x = round2(layer.x + dx);
            layer.y = round2(layer.y + dy);
          }
        }
      }
    },
  };
}