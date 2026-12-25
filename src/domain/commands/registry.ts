import type { Project } from '../types';

/**
 * 命令模式（撤销重做单元）。
 * 所有数据修改必须构造 Command 并经 editorStore.dispatch 进入历史栈。
 */
export interface Command {
  name: string; // 用于调试与历史面板
  apply(draft: Project): void; // 接收 immer draft
  coalesceKey?: string; // 同 key 且 500ms 内可合并（拖拽/输入用）
}

export { createAddLayerCommand, createAddLayersCommand } from './addLayer';
export { createUpdateLayerCommand, createUpdateLayersCommand, createMoveLayersCommand } from './updateLayer';
export type { LayerPatch } from './updateLayer';
export { createDeleteLayersCommand } from './deleteLayers';
export { createReorderLayersCommand, createMoveLayerCommand } from './reorderLayer';
export type { ReorderMode } from './reorderLayer';
export { createUpsertInteractionCommand, createRemoveInteractionCommand } from './addInteraction';
export {
  createAddPageCommand,
  createRenamePageCommand,
  createUpdatePageCommand,
  createDeletePageCommand,
  createReorderPagesCommand,
  createChangePageDeviceCommand,
  createSetStyleModeCommand,
  createSetSwipeInteractionCommand,
} from './pageOps';
export { createUpdateTokensCommand } from './tokens';
export { createSetThemeCommand } from './theme';
export { createGroupLayersCommand, createUngroupLayersCommand } from './group';
export { createAlignLayersCommand, alignLayers, ALIGN_LABELS } from './align';
export type { AlignMode } from './align';
export { createTidyPageCommand } from './tidy';
export type { TidyCommand } from './tidy';
export { createAddUserTemplatePageCommand, instantiateUserTemplate } from '../userTemplates';
export {
  createAddFolderCommand,
  createRenameFolderCommand,
  createDeleteFolderCommand,
  createMovePageIntoFolderCommand,
  createMovePageNearCommand,
  createMoveFolderCommand,
  createReorderFolderCommand,
} from './folderOps';
