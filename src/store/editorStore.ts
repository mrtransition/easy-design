import { applyPatches, enablePatches, produceWithPatches } from 'immer';
import { create } from 'zustand';
import { clampScale } from '../canvas/coords';
import type { Command } from '../domain/commands/registry';
import { firstPageId } from '../domain/queries';
import type { Asset, Project, ProjectFile } from '../domain/types';
import { useHistoryStore } from './historyStore';

// patches / inversePatches 用于撤销重做，必须在使用 produceWithPatches 前启用插件
enablePatches();

export interface EditorState {
  projectFile: ProjectFile | null;
  currentPageId: string | null;
  selectedLayerIds: string[];
  scale: number; // 0.1 – 4
  offset: { x: number; y: number };
  dirty: boolean;
  activeTool: 'select' | 'hand';
  /** 预览中：隐藏编辑控件、禁用编辑器快捷键 */
  previewing: boolean;
  /** 画布需要重新适配视口时自增 */
  fitNonce: number;

  // actions
  loadProject(file: ProjectFile): void;
  closeProject(): void;
  setCurrentPage(pageId: string): void;
  dispatch(command: Command): void; // 唯一数据写入入口，内部走 history
  undo(): void;
  redo(): void;
  select(ids: string[]): void;
  setView(scale: number, offset: { x: number; y: number }): void;
  setActiveTool(tool: 'select' | 'hand'): void;
  setPreviewing(previewing: boolean): void;
  requestFit(): void;
  markSaved(file: ProjectFile): void;
  putAsset(asset: Asset): void;
}

function sanitize(
  project: Project,
  currentPageId: string | null,
  selectedLayerIds: string[],
): { currentPageId: string | null; selectedLayerIds: string[] } {
  const page = project.pages.find((p) => p.id === currentPageId) ?? project.pages[0];
  if (!page) return { currentPageId: null, selectedLayerIds: [] };
  const valid = new Set(page.layers.map((l) => l.id));
  return { currentPageId: page.id, selectedLayerIds: selectedLayerIds.filter((id) => valid.has(id)) };
}

export const useEditorStore = create<EditorState>((set, get) => ({
  projectFile: null,
  currentPageId: null,
  selectedLayerIds: [],
  scale: 1,
  offset: { x: 0, y: 0 },
  dirty: false,
  activeTool: 'select',
  previewing: false,
  fitNonce: 0,

  loadProject(file) {
    useHistoryStore.getState().clear();
    set((s) => ({
      projectFile: file,
      currentPageId: firstPageId(file.project),
      selectedLayerIds: [],
      scale: 1,
      offset: { x: 0, y: 0 },
      dirty: false,
      activeTool: 'select',
      previewing: false,
      fitNonce: s.fitNonce + 1,
    }));
  },

  closeProject() {
    useHistoryStore.getState().clear();
    set((s) => ({
      projectFile: null,
      currentPageId: null,
      selectedLayerIds: [],
      previewing: false,
      dirty: false,
      activeTool: 'select',
      fitNonce: s.fitNonce + 1,
    }));
  },

  setCurrentPage(pageId) {
    const state = get();
    if (!state.projectFile?.project.pages.some((p) => p.id === pageId)) return;
    set((s) => ({ currentPageId: pageId, selectedLayerIds: [], fitNonce: s.fitNonce + 1 }));
  },

  dispatch(command) {
    const state = get();
    const file = state.projectFile;
    if (!file) return;
    const [nextProject, patches, inversePatches] = produceWithPatches(file.project, (draft) => {
      command.apply(draft);
    });
    if (patches.length === 0) return;
    useHistoryStore.getState().push({
      name: command.name,
      patches,
      inversePatches,
      coalesceKey: command.coalesceKey,
      time: Date.now(),
    });
    const nextFile: ProjectFile = { ...file, project: nextProject };
    const san = sanitize(nextProject, state.currentPageId, state.selectedLayerIds);
    set({ projectFile: nextFile, dirty: true, currentPageId: san.currentPageId, selectedLayerIds: san.selectedLayerIds });
  },

  undo() {
    const state = get();
    const file = state.projectFile;
    if (!file) return;
    const entry = useHistoryStore.getState().popUndo();
    if (!entry) return;
    const project = applyPatches(file.project, entry.inversePatches);
    useHistoryStore.getState().pushRedo(entry);
    const san = sanitize(project, state.currentPageId, state.selectedLayerIds);
    set({ projectFile: { ...file, project }, dirty: true, currentPageId: san.currentPageId, selectedLayerIds: san.selectedLayerIds });
  },

  redo() {
    const state = get();
    const file = state.projectFile;
    if (!file) return;
    const entry = useHistoryStore.getState().popRedo();
    if (!entry) return;
    const project = applyPatches(file.project, entry.patches);
    useHistoryStore.getState().pushUndo(entry);
    const san = sanitize(project, state.currentPageId, state.selectedLayerIds);
    set({ projectFile: { ...file, project }, dirty: true, currentPageId: san.currentPageId, selectedLayerIds: san.selectedLayerIds });
  },

  select(ids) {
    const state = get();
    const project = state.projectFile?.project;
    if (!project) {
      set({ selectedLayerIds: [] });
      return;
    }
    const page = project.pages.find((p) => p.id === state.currentPageId);
    const valid = new Set(page ? page.layers.map((l) => l.id) : []);
    const seen = new Set<string>();
    const next: string[] = [];
    for (const id of ids) {
      if (valid.has(id) && !seen.has(id)) {
        seen.add(id);
        next.push(id);
      }
    }
    set({ selectedLayerIds: next });
  },

  setView(scale, offset) {
    set({ scale: clampScale(scale), offset });
  },

  setActiveTool(tool) {
    set({ activeTool: tool });
  },

  setPreviewing(previewing) {
    set({ previewing });
  },

  requestFit() {
    set((s) => ({ fitNonce: s.fitNonce + 1 }));
  },

  markSaved(file) {
    set({ projectFile: file, dirty: false });
  },

  putAsset(asset) {
    const state = get();
    const file = state.projectFile;
    if (!file) return;
    set({
      projectFile: { ...file, assets: { ...file.assets, [asset.id]: asset } },
      dirty: true,
    });
  },
}));