import type { ProjectFile } from '../domain/types';
import { downloadBytes } from '../exporter/download';
import { buildLprotoBytes, lprotoFileName, readLprotoBytes } from '../exporter/lproto';
import type { ValidationWarning } from '../domain/schema';
import { MAX_SNAPSHOTS_PER_PROJECT, StorageError, cloneFile } from './StorageAdapter';
import type { ProjectMeta, SnapshotMeta, StorageAdapter } from './StorageAdapter';
import { createId } from '../domain/factory';

export interface FileHandleLike {
  createWritable(): Promise<{ write(data: Uint8Array): Promise<void>; close(): Promise<void> }>;
  getFile(): Promise<File>;
}

interface PickerFileType {
  description: string;
  accept: Record<string, string[]>;
}

type PickerWindow = Window & {
  showSaveFilePicker?: (opts: { suggestedName?: string; types?: PickerFileType[] }) => Promise<FileHandleLike>;
  showOpenFilePicker?: (opts: { multiple?: boolean; types?: PickerFileType[] }) => Promise<FileHandleLike[]>;
};

const META_KEY = 'lproto.fileProjects';

const LPROTO_TYPES: PickerFileType[] = [
  { description: '轻量原型工程文件', accept: { 'application/zip': ['.lproto'] } },
];

interface StoredMeta {
  id: string;
  name: string;
  updatedAt: string;
  pageCount: number;
  fileName: string;
}

interface LocalSnapshot {
  id: string;
  projectId: string;
  label: string;
  createdAt: string;
  seq: number;
  file: ProjectFile;
}

function readMetas(): StoredMeta[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredMeta[]).filter((m) => m && typeof m.id === 'string') : [];
  } catch {
    return [];
  }
}

function writeMetas(list: StoredMeta[]): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* localStorage 不可用时仅保留当前会话的内存记录 */
  }
}

export interface OpenedProject {
  file: ProjectFile;
  fileName: string;
  warnings: ValidationWarning[];
}

export interface FileAdapter extends StorageAdapter {
  /** 另存为 .lproto：优先 File System Access API，不支持时降级为下载 Blob。 */
  saveProjectAsFile(file: ProjectFile): Promise<{ method: 'fs' | 'download'; fileName: string; cancelled: boolean }>;
  /** 打开 .lproto：优先 showOpenFilePicker，不支持时降级为 <input type=file>。 */
  openProjectWithDialog(): Promise<OpenedProject | null>;
  /** 从 Blob/拖拽文件解析工程。 */
  openProjectFromBlob(blob: Blob, fileName?: string): Promise<OpenedProject>;
  rememberProject(file: ProjectFile, fileName: string): void;
}

function pickViaInput(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.lproto';
    input.style.display = 'none';
    document.body.appendChild(input);
    let settled = false;
    const finish = (value: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    input.click();
  });
}

/**
 * 文件适配器：.lproto 读写与最近文件元信息（localStorage）。
 * 快照在此仅保留于当前会话内存中（工程文件本身才是持久载体）。
 */
export function createFileAdapter(): FileAdapter {
  const opened = new Map<string, ProjectFile>();
  const snapshots = new Map<string, LocalSnapshot>();
  let seq = 0;

  const remember = (file: ProjectFile, fileName: string): void => {
    opened.set(file.project.id, cloneFile(file));
    const meta: StoredMeta = {
      id: file.project.id,
      name: file.project.name,
      updatedAt: file.project.updatedAt,
      pageCount: file.project.pages.length,
      fileName,
    };
    const list = readMetas().filter((m) => m.id !== meta.id);
    writeMetas([meta, ...list]);
  };

  const adapter: FileAdapter = {
    kind: 'file',

    rememberProject: remember,

    async openProjectFromBlob(blob: Blob, fileName = '未命名.lproto'): Promise<OpenedProject> {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const { file, warnings } = readLprotoBytes(bytes);
      remember(file, fileName);
      return { file, fileName, warnings };
    },

    async openProjectWithDialog(): Promise<OpenedProject | null> {
      const picker = (window as PickerWindow).showOpenFilePicker;
      if (typeof picker === 'function') {
        let handle: FileHandleLike;
        try {
          const handles = await picker.call(window, { multiple: false, types: LPROTO_TYPES });
          if (!handles.length) return null;
          handle = handles[0];
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') return null;
          throw err;
        }
        const blob = await handle.getFile();
        return adapter.openProjectFromBlob(blob, blob.name || '未命名.lproto');
      }
      const file = await pickViaInput();
      if (!file) return null;
      return adapter.openProjectFromBlob(file, file.name || '未命名.lproto');
    },

    async saveProjectAsFile(file: ProjectFile): Promise<{ method: 'fs' | 'download'; fileName: string; cancelled: boolean }> {
      const bytes = buildLprotoBytes(file);
      const fileName = lprotoFileName(file.project.name);
      const savePicker = (window as PickerWindow).showSaveFilePicker;
      if (typeof savePicker === 'function') {
        try {
          const handle = await savePicker.call(window, { suggestedName: fileName, types: LPROTO_TYPES });
          const writable = await handle.createWritable();
          await writable.write(bytes);
          await writable.close();
          remember(file, fileName);
          return { method: 'fs', fileName, cancelled: false };
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') {
            return { method: 'fs', fileName, cancelled: true };
          }
          // 其它异常（如权限受限）降级为下载
        }
      }
      downloadBytes(bytes, fileName, 'application/zip');
      remember(file, fileName);
      return { method: 'download', fileName, cancelled: false };
    },

    async listProjects(): Promise<ProjectMeta[]> {
      return readMetas()
        .map((m) => ({
          id: m.id,
          name: m.name,
          updatedAt: m.updatedAt,
          pageCount: m.pageCount,
          source: 'file' as const,
        }))
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    },

    async readProject(id: string): Promise<ProjectFile> {
      const file = opened.get(id);
      if (!file) throw new StorageError('E_NOT_FOUND', '请重新打开该工程文件');
      return cloneFile(file);
    },

    async writeProject(file: ProjectFile): Promise<void> {
      await adapter.saveProjectAsFile(file);
    },

    async deleteProject(id: string): Promise<void> {
      opened.delete(id);
      writeMetas(readMetas().filter((m) => m.id !== id));
      for (const [sid, rec] of snapshots) if (rec.projectId === id) snapshots.delete(sid);
    },

    async saveSnapshot(projectId: string, label: string, file: ProjectFile): Promise<SnapshotMeta> {
      const existing = [...snapshots.values()]
        .filter((s) => s.projectId === projectId)
        .sort((a, b) => (a.createdAt === b.createdAt ? a.seq - b.seq : a.createdAt < b.createdAt ? -1 : 1));
      const overflow = existing.length - (MAX_SNAPSHOTS_PER_PROJECT - 1);
      for (let i = 0; i < overflow; i += 1) snapshots.delete(existing[i].id);
      seq += 1;
      const rec: LocalSnapshot = {
        id: createId('s'),
        projectId,
        label: label.trim() || `快照 ${existing.length + 1}`,
        createdAt: new Date().toISOString(),
        seq,
        file: cloneFile(file),
      };
      snapshots.set(rec.id, rec);
      return { id: rec.id, label: rec.label, createdAt: rec.createdAt };
    },

    async listSnapshots(projectId: string): Promise<SnapshotMeta[]> {
      return [...snapshots.values()]
        .filter((s) => s.projectId === projectId)
        .sort((a, b) => (a.createdAt === b.createdAt ? b.seq - a.seq : a.createdAt < b.createdAt ? 1 : -1))
        .map((s) => ({ id: s.id, label: s.label, createdAt: s.createdAt }));
    },

    async restoreSnapshot(projectId: string, snapshotId: string): Promise<ProjectFile> {
      const rec = snapshots.get(snapshotId);
      if (!rec || rec.projectId !== projectId) throw new StorageError('E_NOT_FOUND', '快照不存在或已被清理');
      return cloneFile(rec.file);
    },
  };

  return adapter;
}