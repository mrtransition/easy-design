import { createId } from '../domain/factory';
import type { ProjectFile } from '../domain/types';
import { MAX_SNAPSHOTS_PER_PROJECT, StorageError, cloneFile, projectMetaFromFile } from './StorageAdapter';
import type { ProjectMeta, SnapshotMeta, StorageAdapter } from './StorageAdapter';

interface SnapshotRecord {
  id: string;
  projectId: string;
  label: string;
  createdAt: string;
  seq: number;
  file: ProjectFile;
}

/** 内存适配器：测试用，语义与 idbAdapter 对齐。 */
export function createMemoryAdapter(seed: ProjectFile[] = []): StorageAdapter {
  const projects = new Map<string, ProjectFile>();
  const snapshots = new Map<string, SnapshotRecord>();
  let seq = 0;

  for (const file of seed) projects.set(file.project.id, cloneFile(file));

  const projectSnapshots = (projectId: string): SnapshotRecord[] =>
    [...snapshots.values()].filter((s) => s.projectId === projectId);

  return {
    kind: 'memory',

    async listProjects(): Promise<ProjectMeta[]> {
      return [...projects.values()]
        .map((f) => projectMetaFromFile(f, 'memory' as never))
        .map((m) => ({ ...m, source: 'idb' as const }))
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    },

    async readProject(id: string): Promise<ProjectFile> {
      const file = projects.get(id);
      if (!file) throw new StorageError('E_NOT_FOUND', '项目不存在或已被删除');
      return cloneFile(file);
    },

    async writeProject(file: ProjectFile): Promise<void> {
      projects.set(file.project.id, cloneFile(file));
    },

    async deleteProject(id: string): Promise<void> {
      projects.delete(id);
      for (const [sid, rec] of snapshots) {
        if (rec.projectId === id) snapshots.delete(sid);
      }
    },

    async saveSnapshot(projectId: string, label: string, file: ProjectFile): Promise<SnapshotMeta> {
      const existing = projectSnapshots(projectId).sort((a, b) =>
        a.createdAt === b.createdAt ? a.seq - b.seq : a.createdAt < b.createdAt ? -1 : 1,
      );
      const overflow = existing.length - (MAX_SNAPSHOTS_PER_PROJECT - 1);
      for (let i = 0; i < overflow; i += 1) snapshots.delete(existing[i].id);

      seq += 1;
      const createdAt = new Date().toISOString();
      const record: SnapshotRecord = {
        id: createId('s'),
        projectId,
        label: label.trim() || `快照 ${existing.length + 1}`,
        createdAt,
        seq,
        file: cloneFile(file),
      };
      snapshots.set(record.id, record);
      return { id: record.id, label: record.label, createdAt: record.createdAt };
    },

    async listSnapshots(projectId: string): Promise<SnapshotMeta[]> {
      return projectSnapshots(projectId)
        .sort((a, b) => (a.createdAt === b.createdAt ? b.seq - a.seq : a.createdAt < b.createdAt ? 1 : -1))
        .map((s) => ({ id: s.id, label: s.label, createdAt: s.createdAt }));
    },

    async restoreSnapshot(projectId: string, snapshotId: string): Promise<ProjectFile> {
      const rec = snapshots.get(snapshotId);
      if (!rec || rec.projectId !== projectId) throw new StorageError('E_NOT_FOUND', '快照不存在或已被清理');
      return cloneFile(rec.file);
    },
  };
}