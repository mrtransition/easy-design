import { StorageError } from './StorageAdapter';

/**
 * 默认存储位置设置（schema：localStorage `lproto.storageLocation`）：
 * - idb      浏览器本地库（IndexedDB，历史默认）
 * - folder   自定义文件夹（File System Access API，工程 .lproto 直接读写磁盘目录）
 *
 * 目录句柄不能存 localStorage，单独存在 IndexedDB（store `handles`），
 * 权限过期时启动时静默 queryPermission，需要用户手势时 re-pick。
 */

export type StorageLocationKind = 'idb' | 'folder';

export interface StorageLocationPref {
  kind: StorageLocationKind;
  /** kind = folder 时的目录名（展示用）；句柄存 IndexedDB */
  folderName?: string;
}

const PREF_KEY = 'lproto.storageLocation';
const IDB_NAME = 'lproto-handles';
const IDB_VERSION = 1;
const STORE_HANDLES = 'handles';
const HANDLE_KEY = 'workspace-dir';

interface HandleRecord {
  key: string;
  handle: unknown;
}

export function readStorageLocationPref(): StorageLocationPref {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed !== null && typeof parsed === 'object') {
        const kind = (parsed as { kind?: unknown }).kind;
        const folderName = (parsed as { folderName?: unknown }).folderName;
        if (kind === 'folder' || kind === 'idb') {
          return {
            kind,
            ...(kind === 'folder' && typeof folderName === 'string' ? { folderName } : {}),
          };
        }
      }
    }
  } catch {
    /* 解析失败回退默认 */
  }
  return { kind: 'idb' };
}

export function writeStorageLocationPref(pref: StorageLocationPref): void {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(pref));
  } catch {
    /* 隐私模式忽略 */
  }
}

// ---------------------------------------------------------------------------
// 目录句柄持久化（IndexedDB 小库，独立于工程库 lproto）
// ---------------------------------------------------------------------------

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageError('E_STORAGE_FAILED', '当前环境不支持本地存储（IndexedDB）'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_HANDLES)) db.createObjectStore(STORE_HANDLES, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new StorageError('E_STORAGE_FAILED', '打开句柄存储失败'));
  });
}

/** 序列化目录句柄存入 IndexedDB（Chrome 支持 FileSystemHandle 结构化克隆）。 */
export async function persistDirHandle(handle: unknown): Promise<void> {
  const db = await openHandleDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readwrite');
      const done = () => resolve();
      tx.objectStore(STORE_HANDLES).put({ key: HANDLE_KEY, handle } as HandleRecord);
      tx.oncomplete = done;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('aborted'));
    });
  } finally {
    db.close();
  }
}

/** 读取持久化的目录句柄；不存在返回 null。 */
export async function loadDirHandle(): Promise<unknown | null> {
  try {
    const db = await openHandleDb();
    try {
      return await new Promise<unknown | null>((resolve, reject) => {
        const tx = db.transaction(STORE_HANDLES, 'readonly');
        const req = tx.objectStore(STORE_HANDLES).get(HANDLE_KEY) as IDBRequest<HandleRecord | undefined>;
        req.onsuccess = () => resolve(req.result?.handle ?? null);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearDirHandle(): Promise<void> {
  try {
    const db = await openHandleDb();
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_HANDLES, 'readwrite');
        tx.objectStore(STORE_HANDLES).delete(HANDLE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } finally {
      db.close();
    }
  } catch {
    /* 忽略清理失败 */
  }
}

/** 检查句柄权限（静默；granted 才可直接读写磁盘）。 */
export async function dirPermissionGranted(handle: unknown): Promise<boolean> {
  const h = handle as { queryPermission?: (d: { mode: string }) => Promise<PermissionState> } | null;
  if (!h || typeof h.queryPermission !== 'function') return false;
  try {
    return (await h.queryPermission({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

/** 请求句柄权限（需用户手势触发）。 */
export async function requestDirPermission(handle: unknown): Promise<boolean> {
  const h = handle as { requestPermission?: (d: { mode: string }) => Promise<PermissionState> } | null;
  if (!h || typeof h.requestPermission !== 'function') return false;
  try {
    return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}
