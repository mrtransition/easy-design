import type { ProjectFile } from '../domain/types';
import { MAX_SNAPSHOTS_PER_PROJECT, StorageError, projectMetaFromFile } from './StorageAdapter';
import type { ProjectMeta, SnapshotMeta, StorageAdapter } from './StorageAdapter';

export const IDB_NAME = 'lproto';
export const IDB_VERSION = 1;
export const STORE_PROJECTS = 'projects';
export const STORE_SNAPSHOTS = 'snapshots';
export const STORE_ASSETS = 'assets';

interface ProjectRecord {
  id: string;
  file: ProjectFile;
}

interface SnapshotRecord {
  id: string;
  projectId: string;
  label: string;
  createdAt: string;
  seq: number;
  file: ProjectFile;
}

const TMP_PREFIX = '__tmp__';

/**
 * 事务内写入器（同步排队请求）。真实实现由 IDBTransaction 提供；
 * 单测用可回滚的假实现验证「先写临时键 → 写正式键 → 删临时键」的原子性。
 */
export interface ProjectRecordWriter {
  put(store: 'projects' | 'assets', value: object): void;
  delete(store: 'projects', key: string): void;
}

/**
 * 工程写入序列：同一事务内先写临时键，再写正式键，最后删除临时键。
 * 任何一步失败整个事务回滚，不会留下半份工程。
 */
export function writeProjectRecords(writer: ProjectRecordWriter, file: ProjectFile): void {
  const id = file.project.id;
  const tmpId = `${TMP_PREFIX}${id}`;
  const record: ProjectRecord = { id, file };
  writer.put(STORE_PROJECTS, { id: tmpId, file });
  for (const asset of Object.values(file.assets)) {
    writer.put(STORE_ASSETS, { ...asset });
  }
  writer.put(STORE_PROJECTS, record);
  writer.delete(STORE_PROJECTS, tmpId);
}

function toStorageError(err: unknown): StorageError {
  if (err instanceof StorageError) return err;
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'QuotaExceededError') return new StorageError('E_QUOTA_EXCEEDED');
  return new StorageError('E_STORAGE_FAILED', '本地存储写入失败，请重试');
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageError('E_STORAGE_FAILED', '当前环境不支持本地存储（IndexedDB）'));
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(IDB_NAME, IDB_VERSION);
    } catch (err) {
      reject(toStorageError(err));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const store = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        store.createIndex('projectId', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new StorageError('E_STORAGE_FAILED', '打开本地存储失败'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function commitTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
  });
}

/** IndexedDB 适配器：库名 lproto，三张表 projects / snapshots / assets。 */
export function createIdbAdapter(): StorageAdapter {
  async function withDb<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
    const db = await openDb();
    try {
      return await work(db);
    } catch (err) {
      throw toStorageError(err);
    } finally {
      db.close();
    }
  }

  return {
    kind: 'idb',

    async listProjects(): Promise<ProjectMeta[]> {
      return withDb(async (db) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const records = await request(tx.objectStore(STORE_PROJECTS).getAll() as IDBRequest<ProjectRecord[]>);
        return records
          .filter((r) => r && typeof r.id === 'string' && !r.id.startsWith(TMP_PREFIX) && r.file)
          .map((r) => projectMetaFromFile(r.file, 'idb'))
          .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
      });
    },

    async readProject(id: string): Promise<ProjectFile> {
      return withDb(async (db) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const record = await request(tx.objectStore(STORE_PROJECTS).get(id) as IDBRequest<ProjectRecord | undefined>);
        if (!record || !record.file) throw new StorageError('E_NOT_FOUND', '项目不存在或已被删除');
        return record.file;
      });
    },

    async writeProject(file: ProjectFile): Promise<void> {
      return withDb(async (db) => {
        const tx = db.transaction([STORE_PROJECTS, STORE_ASSETS], 'readwrite');
        const done = commitTx(tx);
        try {
          const writer: ProjectRecordWriter = {
            put: (store, value) => {
              tx.objectStore(store).put(value);
            },
            delete: (store, key) => {
              tx.objectStore(store).delete(key);
            },
          };
          writeProjectRecords(writer, file);
        } catch (err) {
          try {
            tx.abort();
          } catch {
            /* 事务可能已结束 */
          }
          throw err;
        }
        await done;
      });
    },

    async deleteProject(id: string): Promise<void> {
      return withDb(async (db) => {
        const tx = db.transaction([STORE_PROJECTS, STORE_SNAPSHOTS], 'readwrite');
        const done = commitTx(tx);
        tx.objectStore(STORE_PROJECTS).delete(id);
        const snapshots = tx.objectStore(STORE_SNAPSHOTS);
        const index = snapshots.index('projectId');
        const req = index.getAll(id) as IDBRequest<SnapshotRecord[]>;
        req.onsuccess = () => {
          for (const rec of req.result) snapshots.delete(rec.id);
        };
        await done;
      });
    },

    async saveSnapshot(projectId: string, label: string, file: ProjectFile): Promise<SnapshotMeta> {
      return withDb(async (db) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
        const done = commitTx(tx);
        const store = tx.objectStore(STORE_SNAPSHOTS);
        const createdAt = new Date().toISOString();
        const record: SnapshotRecord = {
          id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
          projectId,
          label: label.trim() || '快照',
          createdAt,
          seq: Date.now(),
          file,
        };
        const req = store.index('projectId').getAll(projectId) as IDBRequest<SnapshotRecord[]>;
        req.onsuccess = () => {
          const list = [...req.result].sort((a, b) =>
            a.createdAt === b.createdAt ? (a.seq ?? 0) - (b.seq ?? 0) : a.createdAt < b.createdAt ? -1 : 1,
          );
          const overflow = list.length - (MAX_SNAPSHOTS_PER_PROJECT - 1);
          for (let i = 0; i < overflow; i += 1) store.delete(list[i].id);
          if (!record.label || record.label === '快照') record.label = `快照 ${list.length + 1}`;
          store.put(record);
        };
        await done;
        return { id: record.id, label: record.label, createdAt: record.createdAt };
      });
    },

    async listSnapshots(projectId: string): Promise<SnapshotMeta[]> {
      return withDb(async (db) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
        const list = await request(tx.objectStore(STORE_SNAPSHOTS).index('projectId').getAll(projectId) as IDBRequest<SnapshotRecord[]>);
        return list
          .sort((a, b) => (a.createdAt === b.createdAt ? (b.seq ?? 0) - (a.seq ?? 0) : a.createdAt < b.createdAt ? 1 : -1))
          .map((s) => ({ id: s.id, label: s.label, createdAt: s.createdAt }));
      });
    },

    async restoreSnapshot(projectId: string, snapshotId: string): Promise<ProjectFile> {
      return withDb(async (db) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
        const rec = await request(tx.objectStore(STORE_SNAPSHOTS).get(snapshotId) as IDBRequest<SnapshotRecord | undefined>);
        if (!rec || rec.projectId !== projectId) throw new StorageError('E_NOT_FOUND', '快照不存在或已被清理');
        return rec.file;
      });
    },
  };
}