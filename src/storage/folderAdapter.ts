import type { ProjectFile } from '../domain/types';
import { buildLprotoBytes, readLprotoBytes } from '../exporter/lproto';
import { StorageError } from './StorageAdapter';
import { dirPermissionGranted } from './storageLocation';
import type { ProjectMeta, StorageAdapter } from './StorageAdapter';

/**
 * 文件夹存储适配器：工程以 `.lproto` 文件直接读写于用户授权的目录。
 * 每工程一个文件（以工程 id 命名，避免重名冲突）；快照存 `<工程id>.snapshots.json`（最多 10 条滚动淘汰）。
 * 每次操作都从 directoryHandle() 取当前句柄，支持运行中切换目录。
 */

interface DirHandleLike {
  name: string;
  values(): AsyncIterable<{ kind: string; name: string }>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FileHandleLike2>;
  removeEntry(name: string): Promise<void>;
}

interface FileHandleLike2 {
  createWritable(): Promise<{ write(data: Uint8Array): Promise<void>; close(): Promise<void> }>;
  getFile(): Promise<File>;
}

interface SnapshotFile {
  id: string;
  projectId: string;
  label: string;
  createdAt: string;
  seq: number;
  file: ProjectFile;
}

function toStorageError(err: unknown): StorageError {
  if (err instanceof StorageError) return err;
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'NotFoundError') return new StorageError('E_NOT_FOUND', '存储目录不可用，请在设置中重新选择目录');
  return new StorageError('E_STORAGE_FAILED', '目录读写失败，请重试');
}

const projectFileName = (id: string): string => `${id}.lproto`;
const snapshotFileName = (id: string): string => `${id}.snapshots.json`;

/** Blob → Uint8Array；jsdom 的 File 缺 arrayBuffer / text 时回退 FileReader。 */
async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof blob.text === 'function') {
    return new TextEncoder().encode(await blob.text());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsArrayBuffer(blob);
  });
}

async function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text();
  const bytes = await readBlobBytes(blob);
  return new TextDecoder().decode(bytes);
}

async function readJson<T>(dir: DirHandleLike, name: string): Promise<T | null> {
  try {
    const fh = await dir.getFileHandle(name);
    const blob = await fh.getFile();
    return JSON.parse(await readBlobText(blob)) as T;
  } catch {
    return null;
  }
}

async function writeBytes(dir: DirHandleLike, name: string, bytes: Uint8Array): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const writable = await fh.createWritable();
  await writable.write(bytes);
  await writable.close();
}

/** 创建文件夹适配器：directoryHandle 返回当前授权目录（可能为 null = 未设置）。 */
export function createFolderAdapter(directoryHandle: () => unknown): StorageAdapter {
  const ensure = async (): Promise<DirHandleLike> => {
    const handle = directoryHandle();
    if (!handle) throw new StorageError('E_NOT_FOUND', '尚未选择存储目录，请到「设置」中选择');
    const ok = await dirPermissionGranted(handle);
    if (!ok) throw new StorageError('E_NOT_FOUND', '存储目录权限已过期，请到「设置」中重新授权');
    return handle as unknown as DirHandleLike;
  };

  return {
    // source 字段仅用于工作台徽标；目录存储复用「本地库」展示
    kind: 'idb',

    async listProjects(): Promise<ProjectMeta[]> {
      const d = await ensure();
      const out: ProjectMeta[] = [];
      for await (const entry of d.values()) {
        if (entry.kind !== 'file' || !entry.name.endsWith('.lproto')) continue;
        try {
          const fh = await d.getFileHandle(entry.name);
          const bytes = await readBlobBytes(await fh.getFile());
          const { file } = readLprotoBytes(bytes);
          out.push({
            id: file.project.id,
            name: file.project.name,
            updatedAt: file.project.updatedAt,
            pageCount: file.project.pages.length,
            source: 'idb' as const,
          });
        } catch {
          /* 损坏文件跳过 */
        }
      }
      return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    },

    async readProject(id: string): Promise<ProjectFile> {
      const d = await ensure();
      try {
        const fh = await d.getFileHandle(projectFileName(id));
        const bytes = await readBlobBytes(await fh.getFile());
        return readLprotoBytes(bytes).file;
      } catch (err) {
        if (err instanceof StorageError) throw err;
        throw new StorageError('E_NOT_FOUND', '目录中未找到该工程');
      }
    },

    async writeProject(file: ProjectFile): Promise<void> {
      const d = await ensure();
      try {
        await writeBytes(d, projectFileName(file.project.id), buildLprotoBytes(file));
      } catch (err) {
        throw toStorageError(err);
      }
    },

    async deleteProject(id: string): Promise<void> {
      const d = await ensure();
      try {
        await d.removeEntry(projectFileName(id));
      } catch {
        /* 文件不存在视为已删除 */
      }
      try {
        await d.removeEntry(snapshotFileName(id));
      } catch {
        /* 快照文件可能不存在 */
      }
    },

    async saveSnapshot(projectId: string, label: string, file: ProjectFile): Promise<{ id: string; label: string; createdAt: string }> {
      const d = await ensure();
      const list = (await readJson<SnapshotFile[]>(d, snapshotFileName(projectId))) ?? [];
      const rec: SnapshotFile = {
        id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        projectId,
        label: label.trim() || `快照 ${list.length + 1}`,
        createdAt: new Date().toISOString(),
        seq: Date.now(),
        file,
      };
      const next = [...list, rec].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
      while (next.length > 10) next.shift();
      try {
        await writeBytes(d, snapshotFileName(projectId), new TextEncoder().encode(JSON.stringify(next)));
      } catch (err) {
        throw toStorageError(err);
      }
      return { id: rec.id, label: rec.label, createdAt: rec.createdAt };
    },

    async listSnapshots(projectId: string): Promise<Array<{ id: string; label: string; createdAt: string }>> {
      const d = await ensure();
      const list = (await readJson<SnapshotFile[]>(d, snapshotFileName(projectId))) ?? [];
      return list
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((s) => ({ id: s.id, label: s.label, createdAt: s.createdAt }));
    },

    async restoreSnapshot(projectId: string, snapshotId: string): Promise<ProjectFile> {
      const d = await ensure();
      const list = (await readJson<SnapshotFile[]>(d, snapshotFileName(projectId))) ?? [];
      const rec = list.find((s) => s.id === snapshotId);
      if (!rec) throw new StorageError('E_NOT_FOUND', '快照不存在或已被清理');
      return rec.file;
    },
  };
}
