import { createIdbAdapter } from './idbAdapter';
import { createFileAdapter } from './fileAdapter';

export type { ProjectMeta, SnapshotMeta, StorageAdapter, StorageErrorCode } from './StorageAdapter';
export { StorageError, MAX_SNAPSHOTS_PER_PROJECT, projectMetaFromFile, cloneFile } from './StorageAdapter';
export { createIdbAdapter, writeProjectRecords, IDB_NAME, IDB_VERSION } from './idbAdapter';
export type { ProjectRecordWriter } from './idbAdapter';
export { createMemoryAdapter } from './memoryAdapter';
export { createFileAdapter } from './fileAdapter';
export type { FileAdapter, OpenedProject } from './fileAdapter';
export { createFolderAdapter } from './folderAdapter';
export type { StorageLocationKind, StorageLocationPref } from './storageLocation';
export {
  readStorageLocationPref,
  writeStorageLocationPref,
  supportsDirectoryPicker,
} from './storageLocation';
export { useStorageSettings, activeAdapter } from './storageSettings';

/** 本地工程库（IndexedDB）单例 */
export const localAdapter = createIdbAdapter();
/** .lproto 工程文件读写适配器单例 */
export const fileAdapter = createFileAdapter();
