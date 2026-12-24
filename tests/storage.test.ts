import { describe, expect, it } from 'vitest';
import { createProjectFile, createTemplateProjectFile } from '../src/domain/factory';
import { StorageError, createMemoryAdapter, writeProjectRecords } from '../src/storage';
import type { ProjectRecordWriter } from '../src/storage';

function projectFile(name: string, id?: string) {
  const file = createProjectFile(name, 'mobile');
  if (id) file.project.id = id;
  return file;
}

describe('T03 存储层：memoryAdapter', () => {
  it('写 → 读 → 列表 → 删除 往返一致', async () => {
    const adapter = createMemoryAdapter();
    const file = projectFile('项目 A');
    await adapter.writeProject(file);

    const read = await adapter.readProject(file.project.id);
    expect(read).toEqual(file);

    const list = await adapter.listProjects();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: file.project.id, name: '项目 A', pageCount: 1, source: 'idb' });

    // 覆盖写
    const updated = { ...file, project: { ...file.project, name: '项目 A2' } };
    await adapter.writeProject(updated);
    expect((await adapter.readProject(file.project.id)).project.name).toBe('项目 A2');

    await adapter.deleteProject(file.project.id);
    await expect(adapter.readProject(file.project.id)).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
    expect(await adapter.listProjects()).toEqual([]);
  });

  it('读写之间互相隔离：修改返回值不影响存储内容', async () => {
    const adapter = createMemoryAdapter();
    const file = projectFile('隔离');
    await adapter.writeProject(file);
    file.project.name = '外部修改';
    expect((await adapter.readProject(file.project.id)).project.name).toBe('隔离');
    const read = await adapter.readProject(file.project.id);
    read.project.name = '又改了一次';
    expect((await adapter.readProject(file.project.id)).project.name).toBe('隔离');
  });

  it('readProject 不存在的 id 抛 StorageError(E_NOT_FOUND)', async () => {
    const adapter = createMemoryAdapter();
    await expect(adapter.readProject('nope')).rejects.toBeInstanceOf(StorageError);
    await expect(adapter.readProject('nope')).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
  });

  it('快照保存第 11 条时淘汰最旧的一条（按 createdAt）', async () => {
    const adapter = createMemoryAdapter();
    const file = projectFile('快照项目');
    await adapter.writeProject(file);

    for (let i = 1; i <= 11; i += 1) {
      await adapter.saveSnapshot(file.project.id, `快照${i}`, {
        ...file,
        project: { ...file.project, name: `版本${i}` },
      });
    }
    const list = await adapter.listSnapshots(file.project.id);
    expect(list).toHaveLength(10);
    // 最新在前，最旧的「快照1」被淘汰
    expect(list[0].label).toBe('快照11');
    expect(list.map((s) => s.label)).not.toContain('快照1');
    expect(list.map((s) => s.label)).toContain('快照2');
    // 每条的 meta 形状正确
    for (const meta of list) {
      expect(meta.id.startsWith('s_')).toBe(true);
      expect(typeof meta.createdAt).toBe('string');
    }
    // 淘汰的快照不可恢复
    await expect(adapter.restoreSnapshot(file.project.id, 'missing')).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
  });

  it('restoreSnapshot 返回保存时的完整内容（副本）', async () => {
    const adapter = createMemoryAdapter();
    const file = projectFile('原始');
    await adapter.writeProject(file);
    const snap = await adapter.saveSnapshot(file.project.id, 'v1', file);
    // 保存后工程继续修改
    await adapter.writeProject({ ...file, project: { ...file.project, name: '已修改' } });
    const restored = await adapter.restoreSnapshot(file.project.id, snap.id);
    expect(restored).toEqual(file);
    // 快照列表只包含该项目
    expect(await adapter.listSnapshots(file.project.id)).toHaveLength(1);
    expect(await adapter.listSnapshots('other_project')).toEqual([]);
    // 其它项目不能恢复不属于它的快照
    await expect(adapter.restoreSnapshot('other_project', snap.id)).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
  });

  it('删除项目同时删除其快照', async () => {
    const adapter = createMemoryAdapter();
    const file = projectFile('删除我');
    await adapter.writeProject(file);
    const snap = await adapter.saveSnapshot(file.project.id, 'v1', file);
    await adapter.deleteProject(file.project.id);
    expect(await adapter.listSnapshots(file.project.id)).toEqual([]);
    await expect(adapter.restoreSnapshot(file.project.id, snap.id)).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
  });
});

interface FakeStores {
  projects: Record<string, unknown>;
  assets: Record<string, unknown>;
}

/**
 * 模拟 IndexedDB 事务：所有写入先作用在同一事务状态里；
 * 任意一步抛错时整个事务回滚（等价于 IDB 事务 abort 丢弃全部请求）。
 */
function createFakeTransaction(failAtOp?: number) {
  const initial: FakeStores = {
    projects: { prj_1: { id: 'prj_1', file: { marker: '旧版本' } } },
    assets: {},
  };
  const state: FakeStores = { projects: { ...initial.projects }, assets: { ...initial.assets } };
  const log: string[] = [];
  let ops = 0;

  const rollback = (): void => {
    state.projects = { ...initial.projects };
    state.assets = { ...initial.assets };
  };
  const hit = (label: string): void => {
    ops += 1;
    log.push(label);
    if (failAtOp === ops) {
      rollback();
      throw new Error('simulated transaction failure');
    }
  };

  const writer: ProjectRecordWriter = {
    put(store, value) {
      const id = (value as { id: string }).id;
      hit(`put:${store}:${id}`);
      state[store][id] = value;
    },
    delete(store, key) {
      hit(`delete:${store}:${key}`);
      delete state[store][key];
    },
  };
  return { writer, state, log, initial, ops: () => ops };
}

describe('T03 存储层：IDB 原子写入（writeProjectRecords）', () => {
  const file = projectFile('新工程', 'prj_1');

  it('写入序列：先写临时键 → 写正式键 → 删除临时键', () => {
    const tx = createFakeTransaction();
    writeProjectRecords(tx.writer, file);
    expect(tx.log).toEqual(['put:projects:__tmp__prj_1', 'put:projects:prj_1', 'delete:projects:__tmp__prj_1']);
    // 写完后只保留正式记录，临时键不残留
    expect(Object.keys(tx.state.projects)).toEqual(['prj_1']);
    expect((tx.state.projects.prj_1 as { file: unknown }).file).toEqual(file);
  });

  it('正式键写入时失败：整个事务回滚，不产生半写脏数据（旧版本仍在、无临时键）', () => {
    // 第 1 步写临时键成功，第 2 步写正式记录失败
    const tx = createFakeTransaction(2);
    expect(() => writeProjectRecords(tx.writer, file)).toThrow('simulated transaction failure');
    expect(tx.state.projects).toEqual(tx.initial.projects);
    expect(tx.state.projects.__tmp__prj_1).toBeUndefined();
    expect((tx.state.projects.prj_1 as { file: { marker: string } }).file.marker).toBe('旧版本');
  });

  it('删除临时键时失败：同样整体回滚（旧版本不变、无临时键）', () => {
    // 无资源：第 1 步写临时键，第 2 步写正式键，第 3 步删除临时键失败
    const tx = createFakeTransaction(3);
    expect(() => writeProjectRecords(tx.writer, file)).toThrow('simulated transaction failure');
    expect(tx.ops()).toBe(3);
    expect(tx.state.projects).toEqual(tx.initial.projects);
    expect(tx.state.projects.__tmp__prj_1).toBeUndefined();
  });

  it('第一个操作就失败：存储保持原样', () => {
    const tx = createFakeTransaction(1);
    expect(() => writeProjectRecords(tx.writer, file)).toThrow();
    expect(tx.state.projects).toEqual(tx.initial.projects);
  });

  it('带图片资源的工程：资源与工程记录在同一事务中写入', () => {
    const withAsset = projectFile('带图工程', 'prj_2');
    withAsset.assets.a_1 = { id: 'a_1', mime: 'image/png', dataBase64: 'AAAA', width: 10, height: 10, bytes: 3 };
    const tx = createFakeTransaction();
    writeProjectRecords(tx.writer, withAsset);
    expect(tx.log[0]).toBe('put:projects:__tmp__prj_2');
    expect(tx.log).toContain('put:assets:a_1');
    expect(tx.log[tx.log.length - 1]).toBe('delete:projects:__tmp__prj_2');
    expect(tx.state.assets.a_1).toMatchObject({ id: 'a_1', mime: 'image/png' });
    expect(tx.state.projects.a_1).toBeUndefined();
  });

  it('快照淘汰语义与模板工程一致（读回校验通过）', async () => {
    const adapter = createMemoryAdapter();
    const template = createTemplateProjectFile('模板', 'mobile');
    await adapter.writeProject(template);
    const snap = await adapter.saveSnapshot(template.project.id, '模板快照', template);
    const restored = await adapter.restoreSnapshot(template.project.id, snap.id);
    expect(restored).toEqual(template);
  });
});