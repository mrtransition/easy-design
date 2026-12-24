import { beforeEach, describe, expect, it } from 'vitest';
import {
  createDeletePageCommand,
  createDeleteLayersCommand,
  createMoveLayersCommand,
  createReorderPagesCommand,
  createUpdateLayerCommand,
} from '../src/domain/commands/registry';
import { createProjectFile, createTemplateProjectFile } from '../src/domain/factory';
import type { ProjectFile } from '../src/domain/types';
import { useEditorStore } from '../src/store/editorStore';
import { HISTORY_LIMIT, useHistoryStore } from '../src/store/historyStore';

let file: ProjectFile;
const layerId = 'l_1';

beforeEach(() => {
  file = createProjectFile('测试项目', 'mobile');
  const page = file.project.pages[0];
  page.layers.push({
    id: layerId,
    type: 'rect',
    name: '矩形 1',
    x: 10,
    y: 20,
    width: 100,
    height: 80,
    rotation: 0,
    visible: true,
    locked: false,
    style: { fill: '#D9D9D9', radius: 0, opacity: 100 },
    props: {},
  });
  useEditorStore.getState().loadProject(file);
});

const store = () => useEditorStore.getState();
const history = () => useHistoryStore.getState();
const layer = () => {
  const found = store().projectFile?.project.pages[0].layers.find((l) => l.id === layerId);
  if (!found) throw new Error('layer not found');
  return found;
};

describe('T04 编辑器 Store + 命令 + 撤销重做', () => {
  it('dispatch 是唯一写入入口：修改进入 projectFile 并标记 dirty、入历史栈', () => {
    expect(store().dirty).toBe(false);
    store().dispatch(createUpdateLayerCommand(layerId, { x: 50 }));
    expect(layer().x).toBe(50);
    expect(store().dirty).toBe(true);
    expect(history().undoStack).toHaveLength(1);
    expect(history().undoStack[0].name).toBe('修改图层');
    expect(history().redoStack).toHaveLength(0);
    // 原对象未被修改（immer 不可变更新）
    expect(file.project.pages[0].layers[0].x).toBe(10);
  });

  it('undo / redo：位置还原与重放', () => {
    store().dispatch(createUpdateLayerCommand(layerId, { x: 50 }));
    store().dispatch(createUpdateLayerCommand(layerId, { y: 60 }));
    expect(layer().x).toBe(50);
    expect(layer().y).toBe(60);

    store().undo();
    expect(layer().x).toBe(50);
    expect(layer().y).toBe(20);
    expect(history().redoStack).toHaveLength(1);

    store().redo();
    expect(layer().y).toBe(60);
    expect(history().redoStack).toHaveLength(0);
    expect(history().undoStack).toHaveLength(2);
  });

  it('连续 3 次移动后，一次 undo 只回退最后一次', () => {
    store().dispatch(createMoveLayersCommand([layerId], 1, 0, { coalesceKey: 'move-a' }));
    store().dispatch(createMoveLayersCommand([layerId], 1, 0, { coalesceKey: 'move-b' }));
    store().dispatch(createMoveLayersCommand([layerId], 1, 0, { coalesceKey: 'move-c' }));
    expect(layer().x).toBe(13);
    expect(history().undoStack).toHaveLength(3);

    store().undo();
    expect(layer().x).toBe(12);
    store().undo();
    expect(layer().x).toBe(11);
    store().undo();
    expect(layer().x).toBe(10);
  });

  it('拖拽合并：同 coalesceKey 的连续移动合并为 1 步撤销', () => {
    for (let i = 0; i < 5; i += 1) {
      store().dispatch(createMoveLayersCommand([layerId], 2, 3, { coalesceKey: 'drag:l_1' }));
    }
    expect(layer().x).toBe(20);
    expect(layer().y).toBe(35);
    expect(history().undoStack).toHaveLength(1);

    store().undo();
    expect(layer().x).toBe(10);
    expect(layer().y).toBe(20);
    expect(history().undoStack).toHaveLength(0);

    store().redo();
    expect(layer().x).toBe(20);
    expect(layer().y).toBe(35);
  });

  it('合并后的逆操作完整：撤销合并组回到拖拽前，重做回到拖拽后', () => {
    for (let i = 0; i < 3; i += 1) {
      store().dispatch(createMoveLayersCommand([layerId], 5, 0, { coalesceKey: 'drag-x' }));
    }
    store().dispatch(createUpdateLayerCommand(layerId, { name: '新名字' }));
    store().undo();
    expect(layer().name).toBe('矩形 1');
    expect(layer().x).toBe(25);
    store().undo();
    expect(layer().x).toBe(10);
    store().redo();
    expect(layer().x).toBe(25);
    store().redo();
    expect(layer().name).toBe('新名字');
  });

  it('undo 到底后再 undo 无异常（无操作）', () => {
    store().dispatch(createUpdateLayerCommand(layerId, { x: 99 }));
    expect(() => {
      store().undo();
      store().undo();
      store().undo();
    }).not.toThrow();
    expect(layer().x).toBe(10);
    expect(history().undoStack).toHaveLength(0);
    expect(() => store().redo()).not.toThrow();
  });

  it('redo 在 dispatch 新命令后清空', () => {
    store().dispatch(createUpdateLayerCommand(layerId, { x: 50 }));
    store().undo();
    expect(history().redoStack).toHaveLength(1);
    store().dispatch(createUpdateLayerCommand(layerId, { y: 77 }));
    expect(history().redoStack).toHaveLength(0);
    expect(layer().x).toBe(10);
    expect(layer().y).toBe(77);
    expect(history().undoStack).toHaveLength(1);
  });

  it('历史栈上限 100：超出丢弃最旧', () => {
    for (let i = 0; i < HISTORY_LIMIT + 15; i += 1) {
      store().dispatch(createUpdateLayerCommand(layerId, { x: 10 + i }, { coalesceKey: `k-${i}` }));
    }
    expect(history().undoStack).toHaveLength(HISTORY_LIMIT);
    expect(layer().x).toBe(10 + HISTORY_LIMIT + 14);
    let undone = 0;
    while (history().undoStack.length > 0) {
      store().undo();
      undone += 1;
    }
    expect(undone).toBe(HISTORY_LIMIT);
    // 最早的 15 步已被丢弃：回到第 15 步之后的状态（x = 10 + 14）
    expect(layer().x).toBe(10 + 14);
  });

  it('无变化的 dispatch 不入历史栈', () => {
    store().dispatch(createUpdateLayerCommand('l_not_exist', { x: 99 }));
    expect(history().undoStack).toHaveLength(0);
    expect(store().dirty).toBe(false);
  });

  it('多选文本/样式修改：undo 后恢复全部', () => {
    const current = store();
    current.dispatch(createUpdateLayerCommand(layerId, { style: { fill: '#FF0000' } }));
    expect(layer().style.fill).toBe('#FF0000');
    expect(layer().style.radius).toBe(0);
    store().undo();
    expect(layer().style.fill).toBe('#D9D9D9');
  });

  it('选中集合在删除后自动剔除已不存在的图层', () => {
    store().select([layerId]);
    expect(store().selectedLayerIds).toEqual([layerId]);
    store().dispatch(createDeleteLayersCommand([layerId]));
    expect(store().selectedLayerIds).toEqual([]);
    store().undo();
    expect(store().projectFile?.project.pages[0].layers).toHaveLength(1);
  });
});

describe('T08 页面树：删除页面级联清理交互、排序与当前页切换', () => {
  it('删除页面后指向它的交互与被删页图层上的交互同步消失，撤销可恢复', () => {
    const template = createTemplateProjectFile('登录流程', 'mobile');
    useEditorStore.getState().loadProject(template);
    const pages = useEditorStore.getState().projectFile!.project.pages;
    const login = pages.find((p) => p.name === '登录页')!;
    const home = pages.find((p) => p.name === '首页')!;
    const homeLayerIds = new Set(home.layers.map((l) => l.id));

    const before = useEditorStore.getState().projectFile!.project.interactions;
    expect(before.some((i) => i.action.type === 'gotoPage' && i.action.targetPageId === home.id)).toBe(true);
    expect(before.some((i) => homeLayerIds.has(i.sourceLayerId))).toBe(true);

    useEditorStore.getState().dispatch(createDeletePageCommand(home.id));
    const after = useEditorStore.getState().projectFile!.project;
    expect(after.pages.some((p) => p.id === home.id)).toBe(false);
    for (const it of after.interactions) {
      expect(homeLayerIds.has(it.sourceLayerId)).toBe(false);
      const target = 'targetPageId' in it.action ? it.action.targetPageId : undefined;
      expect(target).not.toBe(home.id);
    }
    // 当前页仍是登录页
    expect(useEditorStore.getState().currentPageId).toBe(login.id);
    // 撤销恢复页面与交互
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().projectFile!.project.pages.some((p) => p.id === home.id)).toBe(true);
    expect(useEditorStore.getState().projectFile!.project.interactions).toHaveLength(before.length);
  });

  it('删除当前页后自动切换到剩余的第一个页面', () => {
    const template = createTemplateProjectFile('登录流程', 'mobile');
    useEditorStore.getState().loadProject(template);
    const first = useEditorStore.getState().projectFile!.project.pages[0];
    expect(useEditorStore.getState().currentPageId).toBe(first.id);
    useEditorStore.getState().dispatch(createDeletePageCommand(first.id));
    const remaining = useEditorStore.getState().projectFile!.project.pages;
    expect(useEditorStore.getState().currentPageId).toBe(remaining[0].id);
    expect(useEditorStore.getState().selectedLayerIds).toEqual([]);
  });

  it('页面排序：pages 数组顺序与拖拽目标一致', () => {
    const template = createTemplateProjectFile('登录流程', 'mobile');
    useEditorStore.getState().loadProject(template);
    const ids = useEditorStore.getState().projectFile!.project.pages.map((p) => p.id);
    // 把第 3 个页面拖到第 1 个位置
    useEditorStore.getState().dispatch(createReorderPagesCommand(ids[2], ids[0]));
    const next = useEditorStore.getState().projectFile!.project.pages.map((p) => p.id);
    expect(next).toEqual([ids[2], ids[0], ids[1], ...ids.slice(3)]);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().projectFile!.project.pages.map((p) => p.id)).toEqual(ids);
  });

  it('切换页面清空选中并触发画布重新适配', () => {
    const template = createTemplateProjectFile('登录流程', 'mobile');
    useEditorStore.getState().loadProject(template);
    const pages = useEditorStore.getState().projectFile!.project.pages;
    const layerIdToSelect = pages[0].layers[0].id;
    useEditorStore.getState().select([layerIdToSelect]);
    const beforeNonce = useEditorStore.getState().fitNonce;
    useEditorStore.getState().setCurrentPage(pages[1].id);
    expect(useEditorStore.getState().currentPageId).toBe(pages[1].id);
    expect(useEditorStore.getState().selectedLayerIds).toEqual([]);
    expect(useEditorStore.getState().fitNonce).toBe(beforeNonce + 1);
  });
});

