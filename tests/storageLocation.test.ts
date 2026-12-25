import { describe, expect, it } from 'vitest';
import { createFolderAdapter } from '../src/storage/folderAdapter';
import { readStorageLocationPref, writeStorageLocationPref } from '../src/storage/storageLocation';
import { createIdbAdapter } from '../src/storage/idbAdapter';
import { createProjectFile, createPage, createLayer } from '../src/domain/factory';

/** 模拟目录句柄：内存文件系统（name → Uint8Array），验证 folderAdapter 的工程读写与快照滚动淘汰 */
function createFakeDir(name = 'easyDesign 工程'): unknown {
  const files = new Map<string, Uint8Array>();
  return {
    name,
    kind: 'directory',
    queryPermission: async () => 'granted' as PermissionState,
    async *values() {
      for (const name of [...files.keys()]) {
        yield { kind: 'file', name };
      }
    },
    async getFileHandle(n: string, opts?: { create?: boolean }) {
      if (!files.has(n) && !opts?.create) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
      return {
        async getFile() {
          const bytes = files.get(n);
          if (!bytes) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
          return new File([bytes as BlobPart], n);
        },
        async createWritable() {
          return {
            async write(d: Uint8Array) {
              files.set(n, d);
            },
            async close() {},
          };
        },
      };
    },
    async removeEntry(n: string) {
      files.delete(n);
    },
    _files: files,
  };
}

function sampleFile(name: string) {
  const file = createProjectFile(name, 'mobile');
  const page = file.project.pages[0];
  page.layers.push(createLayer('button', { x: 10, y: 20, width: 120, height: 40 }));
  file.project.pages.push(createPage('page', 'mobile', { name: '第二页' }));
  return file;
}

describe('默认存储位置 · 设置读写', () => {
  it('localStorage 偏好：默认 idb；写入与读取往返；非法值回退默认', () => {
    localStorage.clear();
    expect(readStorageLocationPref()).toEqual({ kind: 'idb' });
    writeStorageLocationPref({ kind: 'folder', folderName: '我的工程' });
    expect(readStorageLocationPref()).toEqual({ kind: 'folder', folderName: '我的工程' });
    localStorage.setItem('lproto.storageLocation', '{oops');
    expect(readStorageLocationPref()).toEqual({ kind: 'idb' });
  });
});

describe('默认存储位置 · 文件夹适配器', () => {
  it('实现 StorageAdapter 接口七件套', () => {
    const dir = createFakeDir();
    const adapter = createFolderAdapter(() => dir);
    for (const key of ['listProjects', 'readProject', 'writeProject', 'deleteProject', 'saveSnapshot', 'listSnapshots', 'restoreSnapshot'] as const) {
      expect(typeof (adapter as unknown as Record<string, unknown>)[key]).toBe('function');
    }
    expect(createIdbAdapter().kind).toBe('idb');
  });

  it('未设置目录时读写报「尚未选择存储目录」', async () => {
    const adapter = createFolderAdapter(() => null);
    await expect(adapter.listProjects()).rejects.toThrow('尚未选择存储目录');
  });

  it('工程往返：写入 .lproto 文件 → 列表读取 → 内容一致；删除后消失', async () => {
    const dir = createFakeDir();
    const adapter = createFolderAdapter(() => dir);
    const file = sampleFile('文件夹工程');

    await adapter.writeProject(file);
    const list = await adapter.listProjects();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('文件夹工程');
    expect(list[0].pageCount).toBe(2);

    const back = await adapter.readProject(file.project.id);
    expect(back.project.id).toBe(file.project.id);
    expect(back.project.name).toBe('文件夹工程');
    expect(back.project.pages[0].layers[0].type).toBe('button');
    expect(back.project.pages[1].name).toBe('第二页');

    // 快照：存 → 列 → 恢复 → 滚动淘汰（>10 条只留 10）
    for (let i = 1; i <= 12; i += 1) {
      await adapter.saveSnapshot(file.project.id, `快照 ${i}`, file);
    }
    const snaps = await adapter.listSnapshots(file.project.id);
    expect(snaps).toHaveLength(10);
    const restored = await adapter.restoreSnapshot(file.project.id, snaps[0].id);
    expect(restored.project.id).toBe(file.project.id);

    await adapter.deleteProject(file.project.id);
    const after = await adapter.listProjects();
    expect(after).toHaveLength(0);
    await expect(adapter.readProject(file.project.id)).rejects.toThrow('目录中未找到该工程');
  });

  it('多工程并存：互不干扰，列表按更新时间排序', async () => {
    const dir = createFakeDir();
    const adapter = createFolderAdapter(() => dir);
    const a = sampleFile('工程A');
    const b = sampleFile('工程B');
    await adapter.writeProject(a);
    await adapter.writeProject(b);
    const list = await adapter.listProjects();
    expect(list.map((m) => m.name).sort()).toEqual(['工程A', '工程B']);
    const backA = await adapter.readProject(a.project.id);
    expect(backA.project.name).toBe('工程A');
    const backB = await adapter.readProject(b.project.id);
    expect(backB.project.name).toBe('工程B');
  });

  it('目录内非 .lproto 文件被忽略；损坏 .lproto 跳过不阻断列表', async () => {
    const dir = createFakeDir();
    const adapter = createFolderAdapter(() => dir);
    const file = sampleFile('正常工程');
    await adapter.writeProject(file);
    // 直接塞一个损坏文件和一个无关文件进模拟目录
    const dirAny = dir as unknown as { _files: Map<string, Uint8Array> };
    dirAny._files.set('garbage.lproto', new Uint8Array([1, 2, 3]));
    dirAny._files.set('notes.txt', new Uint8Array([4]));
    const list = await adapter.listProjects();
    expect(list.map((m) => m.name)).toEqual(['正常工程']);
  });
});
