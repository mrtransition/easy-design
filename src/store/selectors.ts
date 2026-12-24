import { findPage } from '../domain/queries';
import type { Layer, Page, Project, StyleMode } from '../domain/types';
import type { EditorState } from './editorStore';

export function selectProject(state: EditorState): Project | null {
  return state.projectFile?.project ?? null;
}

export function selectCurrentPage(state: EditorState): Page | null {
  return findPage(state.projectFile?.project ?? null, state.currentPageId) ?? null;
}

/** 当前页中已选中的图层（保持图层数组的 z 序） */
export function selectSelectedLayers(state: EditorState): Layer[] {
  const page = selectCurrentPage(state);
  if (!page) return [];
  const ids = new Set(state.selectedLayerIds);
  return page.layers.filter((l) => ids.has(l.id));
}

export function selectStyleMode(state: EditorState): StyleMode {
  return state.projectFile?.project.styleMode ?? 'hifi';
}