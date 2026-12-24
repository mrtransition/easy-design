import type { ErrorCode } from '../domain/errors';
import type { ProjectFile } from '../domain/types';

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: string;
  pageCount: number;
  source: 'idb' | 'file';
}

export interface SnapshotMeta {
  id: string;
  label: string;
  createdAt: string;
}

export type StorageErrorCode = ErrorCode | 'E_STORAGE_FAILED' | 'E_NOT_FOUND';

export class StorageError extends Error {
  readonly code: StorageErrorCode;

  constructor(code: StorageErrorCode, message?: string) {
    super(message ?? (code === 'E_QUOTA_EXCEEDED' ? '本地存储已满，请清理历史项目' : '本地存储操作失败，请重试'));
    this.name = 'StorageError';
    this.code = code;
  }
}

export const MAX_SNAPSHOTS_PER_PROJECT = 10;

export interface StorageAdapter {
  readonly kind: 'idb' | 'file' | 'memory';
  listProjects(): Promise<ProjectMeta[]>;
  readProject(id: string): Promise<ProjectFile>;
  writeProject(file: ProjectFile): Promise<void>;
  deleteProject(id: string): Promise<void>;
  saveSnapshot(projectId: string, label: string, file: ProjectFile): Promise<SnapshotMeta>;
  listSnapshots(projectId: string): Promise<SnapshotMeta[]>;
  restoreSnapshot(projectId: string, snapshotId: string): Promise<ProjectFile>;
}

export function projectMetaFromFile(file: ProjectFile, source: ProjectMeta['source']): ProjectMeta {
  return {
    id: file.project.id,
    name: file.project.name,
    updatedAt: file.project.updatedAt,
    pageCount: file.project.pages.length,
    source,
  };
}

/** 深拷贝工程文件（存储适配器内部隔离读写双方引用）。 */
export function cloneFile(file: ProjectFile): ProjectFile {
  return JSON.parse(JSON.stringify(file)) as ProjectFile;
}

export function sortNewestFirst<T extends { createdAt?: string; updatedAt?: string }>(items: T[], key: 'createdAt' | 'updatedAt'): T[] {
  return [...items].sort((a, b) => {
    const av = a[key] ?? '';
    const bv = b[key] ?? '';
    if (av === bv) return 0;
    return av < bv ? 1 : -1;
  });
}