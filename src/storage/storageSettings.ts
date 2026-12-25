import { create } from 'zustand';
import { createFolderAdapter } from './folderAdapter';
import {
  dirPermissionGranted,
  loadDirHandle,
  persistDirHandle,
  readStorageLocationPref,
  requestDirPermission,
  supportsDirectoryPicker,
  writeStorageLocationPref,
} from './storageLocation';
import type { StorageLocationKind, StorageLocationPref } from './storageLocation';
import { createIdbAdapter } from './idbAdapter';
import type { StorageAdapter } from './StorageAdapter';

/**
 * 存储位置设置（全局单例）：
 * 当前生效的工程库适配器由设置决定——idb（IndexedDB）或 folder（授权目录）。
 * 目录句柄持久化在 IndexedDB；启动时恢复并静默校验权限。
 */

interface PickerWindow extends Window {
  showDirectoryPicker?: (opts?: { mode?: string }) => Promise<unknown>;
}

const idbAdapter = createIdbAdapter();
let folderHandle: unknown = null;
const folderAdapter = createFolderAdapter(() => folderHandle);

interface StorageSettingsState {
  pref: StorageLocationPref;
  /** 目录句柄当前是否可用（有权限） */
  folderReady: boolean;
  /** 环境是否支持目录选择（Chrome / Edge） */
  folderSupported: boolean;
  /** 目录权限待重新授权 */
  permissionPending: boolean;

  // actions
  init(): Promise<void>;
  selectFolder(): Promise<boolean>;
  setLocation(kind: StorageLocationKind): Promise<void>;
  requestPermission(): Promise<boolean>;
}

export const useStorageSettings = create<StorageSettingsState>((set, get) => ({
  pref: { kind: 'idb' },
  folderReady: false,
  folderSupported: false,
  permissionPending: false,

  async init() {
    const pref = readStorageLocationPref();
    const supported = supportsDirectoryPicker();
    if (pref.kind === 'folder' && supported) {
      const handle = await loadDirHandle();
      if (handle) {
        const granted = await dirPermissionGranted(handle);
        folderHandle = handle;
        set({ pref, folderReady: granted, folderSupported: true, permissionPending: !granted });
        return;
      }
    }
    set({ pref: { kind: 'idb' }, folderReady: false, folderSupported: supported, permissionPending: false });
  },

  async selectFolder() {
    const picker = (window as PickerWindow).showDirectoryPicker;
    if (typeof picker !== 'function') return false;
    try {
      const handle = await (picker as (opts?: { mode?: string }) => Promise<unknown>).call(window, { mode: 'readwrite' });
      if (!handle) return false;
      folderHandle = handle;
      const granted = await dirPermissionGranted(handle);
      const folderName = (handle as { name?: string }).name ?? '';
      // 句柄持久化失败（DataCloneError 等）不阻断切换：本次会话仍可用目录，重启后需重新选择
      try {
        await persistDirHandle(handle);
      } catch {
        /* 结构化克隆不支持时仅内存保留 */
      }
      const pref: StorageLocationPref = { kind: 'folder', folderName };
      writeStorageLocationPref(pref);
      set({ pref, folderReady: granted, permissionPending: !granted, folderSupported: true });
      return granted;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return false;
      return false;
    }
  },

  async setLocation(kind) {
    if (kind === 'folder') {
      if (!get().folderReady) {
        // 未授权目录先选择
        await get().selectFolder();
        return;
      }
      const pref: StorageLocationPref = { kind: 'folder', folderName: get().pref.folderName };
      writeStorageLocationPref(pref);
      set({ pref });
      return;
    }
    writeStorageLocationPref({ kind: 'idb' });
    set({ pref: { kind: 'idb' } });
  },

  async requestPermission() {
    const handle = folderHandle ?? (await loadDirHandle());
    if (!handle) return false;
    folderHandle = handle;
    const ok = await requestDirPermission(handle);
    set({ folderReady: ok, permissionPending: !ok });
    return ok;
  },
}));

/** 当前生效的工程库适配器（按设置路由）。 */
export function activeAdapter(): StorageAdapter {
  const pref = useStorageSettings.getState().pref;
  return pref.kind === 'folder' && useStorageSettings.getState().folderReady ? folderAdapter : idbAdapter;
}
