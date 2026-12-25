import type { Layer, LayerStateName, LayerStyle } from '../types';
import type { Command } from './registry';

export type LayerPatch = Partial<
  Pick<Layer, 'name' | 'x' | 'y' | 'width' | 'height' | 'rotation' | 'visible' | 'locked' | 'assetId' | 'parentId'>
> & {
  style?: Partial<LayerStyle>;
  props?: Record<string, unknown>;
  /** 状态预设：按 key 合并，传 null 表示删除该状态 */
  states?: Partial<Record<LayerStateName, Partial<LayerStyle> | boolean | null>>;
};

function applyToLayer(target: Layer, patch: LayerPatch): void {
  const { style, props, states, ...rest } = patch;
  Object.assign(target, rest);
  if (style) Object.assign(target.style, style);
  if (props) Object.assign(target.props, props);
  if (states) {
    const current = (target.states ?? {}) as Record<string, unknown>;
    for (const [key, value] of Object.entries(states)) {
      if (value === null) delete current[key];
      else if (key === 'loading') current.loading = Boolean(value);
      else current[key] = { ...((current[key] as Record<string, unknown>) ?? {}), ...(value as Record<string, unknown>) };
    }
    target.states = current;
  }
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
          if (layer.type === 'group' && ids.has(layer.id)) {
            const children = Array.isArray(layer.props.childrenIds) ? (layer.props.childrenIds as string[]) : [];
            for (const id of children) ids.add(id);
          }
        }
      }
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