import { useEffect } from 'react';
import {
  createAddLayersCommand,
  createDeleteLayersCommand,
  createMoveLayersCommand,
  createReorderLayersCommand,
} from '../../domain/commands/registry';
import type { ReorderMode } from '../../domain/commands/registry';
import { createId } from '../../domain/factory';
import { MAX_LAYERS_PER_PAGE } from '../../domain/schema';
import type { Layer } from '../../domain/types';
import { useEditorStore } from '../../store/editorStore';
import { selectCurrentPage, selectSelectedLayers } from '../../store/selectors';
import { toastWarning } from '../../ui/Toast';
import { saveCurrentToLocal } from '../projectActions';

/** 快捷键表（第 6.5 节），供帮助弹窗展示。 */
export const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'Ctrl/⌘ + Z', label: '撤销' },
  { keys: 'Ctrl/⌘ + Shift + Z', label: '重做' },
  { keys: 'Ctrl/⌘ + C / V / X', label: '复制 / 粘贴 / 剪切' },
  { keys: 'Ctrl/⌘ + D', label: '原地复制（偏移 10, 10）' },
  { keys: 'Delete / Backspace', label: '删除选中图层' },
  { keys: 'Ctrl/⌘ + A', label: '全选当前页图层' },
  { keys: '方向键 / Shift + 方向键', label: '移动 1px / 10px' },
  { keys: 'Ctrl/⌘ + ] / [', label: '上移一层 / 下移一层' },
  { keys: '空格 + 拖拽', label: '平移画布' },
  { keys: 'Ctrl/⌘ + 滚轮', label: '缩放画布（±0.1）' },
  { keys: 'Ctrl/⌘ + S', label: '保存到本地' },
  { keys: 'P', label: '进入预览' },
  { keys: 'Esc', label: '清空选择 / 退出预览' },
];

let clipboard: Layer[] = [];
let pasteCount = 0;

function cloneLayer(layer: Layer): Layer {
  return JSON.parse(JSON.stringify(layer)) as Layer;
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
  );
}

function copySelection(): Layer[] {
  const state = useEditorStore.getState();
  const selected = selectSelectedLayers(state);
  clipboard = selected.map(cloneLayer);
  pasteCount = 0;
  return selected;
}

function deleteSelection(): void {
  const state = useEditorStore.getState();
  const page = selectCurrentPage(state);
  if (!page) return;
  const ids = selectSelectedLayers(state)
    .filter((l) => !l.locked)
    .map((l) => l.id);
  if (ids.length === 0) return;
  state.dispatch(createDeleteLayersCommand(ids));
}

function pasteClipboard(): void {
  const state = useEditorStore.getState();
  const page = selectCurrentPage(state);
  if (!page || clipboard.length === 0) return;
  if (page.layers.length + clipboard.length > MAX_LAYERS_PER_PAGE) {
    toastWarning('当前页元素过多，建议拆分为多个页面');
    return;
  }
  pasteCount += 1;
  const offset = 10 * pasteCount;
  // 新 id；交互不复制（交互按 sourceLayerId 索引，新图层天然无交互）
  const additions: Layer[] = clipboard.map((l) => ({ ...cloneLayer(l), id: createId('l'), x: l.x + offset, y: l.y + offset }));
  state.dispatch(createAddLayersCommand(page.id, additions, { name: '粘贴图层' }));
  state.select(additions.map((l) => l.id));
}

function duplicateSelection(): void {
  const state = useEditorStore.getState();
  const page = selectCurrentPage(state);
  if (!page) return;
  const selected = selectSelectedLayers(state).filter((l) => !l.locked);
  if (selected.length === 0) return;
  if (page.layers.length + selected.length > MAX_LAYERS_PER_PAGE) {
    toastWarning('当前页元素过多，建议拆分为多个页面');
    return;
  }
  const additions: Layer[] = selected.map((l) => ({ ...cloneLayer(l), id: createId('l'), x: l.x + 10, y: l.y + 10 }));
  state.dispatch(createAddLayersCommand(page.id, additions, { name: '原地复制' }));
  state.select(additions.map((l) => l.id));
}

function nudge(dx: number, dy: number): void {
  const state = useEditorStore.getState();
  const page = selectCurrentPage(state);
  if (!page) return;
  const ids = selectSelectedLayers(state)
    .filter((l) => l.visible && !l.locked)
    .map((l) => l.id);
  if (ids.length === 0) return;
  // 同一方向连续微调合并为一步撤销；不同方向各自成步
  state.dispatch(
    createMoveLayersCommand(ids, dx, dy, { name: '微调位置', coalesceKey: `nudge:${page.id}:${dx},${dy}:${ids.join(',')}` }),
  );
}

function reorder(mode: ReorderMode): void {
  const state = useEditorStore.getState();
  const page = selectCurrentPage(state);
  if (!page) return;
  const ids = selectSelectedLayers(state)
    .filter((l) => !l.locked)
    .map((l) => l.id);
  if (ids.length === 0) return;
  state.dispatch(createReorderLayersCommand(page.id, ids, mode));
}

function selectAll(): void {
  const state = useEditorStore.getState();
  const page = selectCurrentPage(state);
  if (!page) return;
  state.select(
    page.layers
      .filter((l) => l.visible && !l.locked)
      .map((l) => l.id),
  );
}

/**
 * 编辑器快捷键（第 6.5 节）。预览状态下全部禁用，仅由预览层处理 Esc 退出。
 */
export function useEditorShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const state = useEditorStore.getState();
      if (state.previewing || !state.projectFile) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key;
      const lower = key.length === 1 ? key.toLowerCase() : key;

      // 保存：输入框内也生效
      if (mod && lower === 's') {
        e.preventDefault();
        void saveCurrentToLocal();
        return;
      }

      // 输入类元素内不触发编辑快捷键（只允许 Esc 失焦）
      if (isEditableTarget(e.target)) {
        if (key === 'Escape') (e.target as HTMLElement).blur();
        return;
      }

      if (key === 'Escape') {
        state.select([]);
        return;
      }

      if (mod) {
        if (lower === 'z') {
          e.preventDefault();
          if (e.shiftKey) state.redo();
          else state.undo();
          return;
        }
        if (lower === 'y') {
          e.preventDefault();
          state.redo();
          return;
        }
        if (lower === 'c') {
          e.preventDefault();
          copySelection();
          return;
        }
        if (lower === 'x') {
          e.preventDefault();
          if (copySelection().length > 0) deleteSelection();
          return;
        }
        if (lower === 'v') {
          e.preventDefault();
          pasteClipboard();
          return;
        }
        if (lower === 'd') {
          e.preventDefault();
          duplicateSelection();
          return;
        }
        if (lower === 'a') {
          e.preventDefault();
          selectAll();
          return;
        }
        if (key === ']') {
          e.preventDefault();
          reorder('forward');
          return;
        }
        if (key === '[') {
          e.preventDefault();
          reorder('backward');
          return;
        }
        return;
      }

      if (key === 'Delete' || key === 'Backspace') {
        e.preventDefault();
        deleteSelection();
        return;
      }
      if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (key === 'ArrowLeft') nudge(-step, 0);
        else if (key === 'ArrowRight') nudge(step, 0);
        else if (key === 'ArrowUp') nudge(0, -step);
        else nudge(0, step);
        return;
      }
      if (lower === 'p') {
        e.preventDefault();
        state.setPreviewing(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}