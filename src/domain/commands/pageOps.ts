import { adaptLayers } from '../responsive';
import type { Action, DeviceKind, Page, StyleMode, SwipeDirection } from '../types';
import type { Command } from './registry';

export function createAddPageCommand(page: Page, index?: number): Command {
  return {
    name: '新增页面',
    apply(draft) {
      if (index !== undefined && index >= 0 && index <= draft.pages.length) {
        draft.pages.splice(index, 0, page);
      } else {
        draft.pages.push(page);
      }
    },
  };
}

export function createRenamePageCommand(pageId: string, name: string): Command {
  return {
    name: '重命名页面',
    coalesceKey: `page-name:${pageId}`,
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (page && name.trim()) page.name = name;
    },
  };
}

export interface PagePatch {
  name?: string;
  artboard?: { width: number; height: number };
}

export function createUpdatePageCommand(pageId: string, patch: PagePatch, opts: { coalesceKey?: string } = {}): Command {
  return {
    name: patch.artboard ? '调整画板尺寸' : '修改页面',
    coalesceKey: opts.coalesceKey,
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) return;
      if (patch.name !== undefined && patch.name.trim()) page.name = patch.name;
      if (patch.artboard) {
        page.artboard = {
          width: Math.max(1, Math.round(patch.artboard.width)),
          height: Math.max(1, Math.round(patch.artboard.height)),
        };
      }
    },
  };
}

function actionTarget(action: Action): string | undefined {
  if (action.type === 'gotoPage' || action.type === 'openPopup' || action.type === 'closePopup') return action.targetPageId;
  return undefined;
}

/** 删除页面：同时级联删除该页图层上的交互，以及所有指向该页面的交互。 */
export function createDeletePageCommand(pageId: string): Command {
  return {
    name: '删除页面',
    apply(draft) {
      const target = draft.pages.find((p) => p.id === pageId);
      if (!target) return;
      const layerIds = new Set(target.layers.map((l) => l.id));
      draft.pages = draft.pages.filter((p) => p.id !== pageId);
      draft.interactions = draft.interactions.filter(
        (it) => !layerIds.has(it.sourceLayerId) && actionTarget(it.action) !== pageId,
      );
    },
  };
}

/** 拖拽排序：把 activeId 移动到 overId 所在的位置。 */
export function createReorderPagesCommand(activeId: string, overId: string): Command {
  return {
    name: '页面排序',
    apply(draft) {
      const from = draft.pages.findIndex((p) => p.id === activeId);
      const to = draft.pages.findIndex((p) => p.id === overId);
      if (from < 0 || to < 0 || from === to) return;
      const [moved] = draft.pages.splice(from, 1);
      draft.pages.splice(to, 0, moved);
    },
  };
}

/**
 * 切换页面设备（手机 / 平板 / PC）：写入目标设备与画板尺寸，并按 responsive.ts 的规则
 * 将全部图层适配到新画板。整页适配是一次命令，可一步撤销。
 */
export function createChangePageDeviceCommand(
  pageId: string,
  device: DeviceKind,
  artboard: { width: number; height: number },
): Command {
  return {
    name: `切换为${device === 'phone' ? '手机' : device === 'pad' ? '平板' : 'PC'}设备`,
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) return;
      const next = {
        width: Math.max(1, Math.round(artboard.width)),
        height: Math.max(1, Math.round(artboard.height)),
      };
      page.device = device;
      page.layers = adaptLayers(page.layers, page.artboard, next);
      page.artboard = next;
    },
  };
}

export function createSetStyleModeCommand(mode: StyleMode): Command {
  return {
    name: mode === 'lofi' ? '切换线框风格' : '切换高保真风格',
    apply(draft) {
      draft.styleMode = mode;
    },
  };
}

/** 设置 / 清除页面某一方向的滑动交互（schema 1.2）。 */
export function createSetSwipeInteractionCommand(
  pageId: string,
  direction: SwipeDirection,
  targetPageId: string | null,
): Command {
  return {
    name: targetPageId ? '设置滑动交互' : '清除滑动交互',
    apply(draft) {
      const page = draft.pages.find((p) => p.id === pageId);
      if (!page) return;
      const next = { ...(page.swipeInteractions ?? {}) };
      if (targetPageId) next[direction] = targetPageId;
      else delete next[direction];
      page.swipeInteractions = Object.keys(next).length > 0 ? next : undefined;
    },
  };
}