import type { Patch } from 'immer';
import { create } from 'zustand';

export interface HistoryEntry {
  name: string;
  patches: Patch[];
  inversePatches: Patch[];
  coalesceKey?: string;
  time: number;
}

export const HISTORY_LIMIT = 100;
/** 同 coalesceKey 的连续命令在该时间窗内合并为一步 */
export const COALESCE_WINDOW_MS = 500;

interface HistoryState {
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
  push(entry: HistoryEntry): void;
  /** 重做专用：把条目放回 undo 栈，不清空剩余 redo、不参与合并 */
  pushUndo(entry: HistoryEntry): void;
  pushRedo(entry: HistoryEntry): void;
  popUndo(): HistoryEntry | undefined;
  popRedo(): HistoryEntry | undefined;
  clear(): void;
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  undoStack: [],
  redoStack: [],

  push(entry) {
    const { undoStack } = get();
    const top = undoStack[undoStack.length - 1];
    // 合并：同 key 且 500ms 内把新 patch 追加到栈顶条目（一次拖拽/连续输入 = 一步撤销）
    if (top && entry.coalesceKey && top.coalesceKey === entry.coalesceKey && entry.time - top.time < COALESCE_WINDOW_MS) {
      const merged: HistoryEntry = {
        ...top,
        patches: [...top.patches, ...entry.patches],
        inversePatches: [...entry.inversePatches, ...top.inversePatches],
        time: entry.time,
      };
      set({ undoStack: [...undoStack.slice(0, -1), merged], redoStack: [] });
      return;
    }
    const next = [...undoStack, entry];
    if (next.length > HISTORY_LIMIT) next.splice(0, next.length - HISTORY_LIMIT);
    // 新命令入栈清空 redo 栈
    set({ undoStack: next, redoStack: [] });
  },

  pushUndo(entry) {
    const next = [...get().undoStack, entry];
    if (next.length > HISTORY_LIMIT) next.splice(0, next.length - HISTORY_LIMIT);
    set({ undoStack: next });
  },

  pushRedo(entry) {
    set({ redoStack: [...get().redoStack, entry] });
  },

  popUndo() {
    const { undoStack } = get();
    const entry = undoStack[undoStack.length - 1];
    if (!entry) return undefined;
    set({ undoStack: undoStack.slice(0, -1) });
    return entry;
  },

  popRedo() {
    const { redoStack } = get();
    const entry = redoStack[redoStack.length - 1];
    if (!entry) return undefined;
    set({ redoStack: redoStack.slice(0, -1) });
    return entry;
  },

  clear() {
    set({ undoStack: [], redoStack: [] });
  },
}));