import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInteraction, createLayer, createProjectFile } from '../src/domain/factory';
import { createAddUserTemplatePageCommand, instantiateUserTemplate } from '../src/domain/userTemplates';
import { PageTree } from '../src/panels/PageTree';
import { TemplateManagerDialog } from '../src/panels/TemplateManagerDialog';
import {
  buildTemplatePackage,
  findDuplicateUserTemplates,
  importUserTemplates,
  listUserTemplates,
  parseTemplatePackage,
  removeUserTemplate,
  saveUserTemplate,
  serializeTemplatePackage,
} from '../src/storage/templateLibrary';
import { useEditorStore } from '../src/store/editorStore';

const KEY = 'easyDesign.pageTemplates.v1';

let storeMap = new Map<string, string>();

beforeEach(() => {
  storeMap = new Map();
  const memory: Storage = {
    length: 0,
    clear: () => { storeMap.clear(); },
    getItem: (key) => (storeMap.has(key) ? (storeMap.get(key) as string) : null),
    key: (index) => Array.from(storeMap.keys())[index] ?? null,
    removeItem: (key) => { storeMap.delete(key); },
    setItem: (key, value) => { storeMap.set(key, String(value)); },
  };
  Object.defineProperty(window, 'localStorage', { value: memory, configurable: true });
  useEditorStore.getState().closeProject();
  vi.restoreAllMocks();
});

afterEach(() => {
  Object.defineProperty(window, 'localStorage', { value: undefined, configurable: true });
});

function sampleTemplate(overrides: Partial<Parameters<typeof saveUserTemplate>[0]> = {}) {
  const layer = createLayer('button', { name: '提交按钮', x: 10, y: 20 });
  return saveUserTemplate({
    name: '订单模板',
    category: '业务',
    description: '订单示例',
    artboard: { width: 375, height: 812 },
    layers: [layer],
    interactions: [createInteraction(layer.id, { type: 'goBack' })],
    ...overrides,
  });
}

describe('用户模板库：存储与 CRUD', () => {
  it('保存、读取、更新、删除模板，名称分组归一化', () => {
    const layer = createLayer('text', { x: 0, y: 0 });
    const saved = saveUserTemplate({
      name: '  首页模板  ',
      category: '  业务  ',
      description: '说明',
      artboard: { width: 375, height: 812 },
      layers: [layer],
      interactions: [],
    });
    expect(saved.name).toBe('首页模板');
    expect(saved.category).toBe('业务');
    expect(listUserTemplates()).toHaveLength(1);

    const updated = saveUserTemplate({ ...saved, name: '首页模板 V2', category: '' });
    expect(updated.id).toBe(saved.id);
    expect(updated.category).toBe('我的模板');
    expect(updated.createdAt).toBe(saved.createdAt);
    expect(listUserTemplates()).toHaveLength(1);

    removeUserTemplate(saved.id);
    expect(listUserTemplates()).toHaveLength(0);
  });

  it('过滤损坏的本地模板记录', () => {
    window.localStorage.setItem(KEY, JSON.stringify([
      { id: 'bad' },
      { id: 'tpl_ok', name: '正常', category: '默认', artboard: { width: 100, height: 100 }, layers: [], interactions: [] },
    ]));
    expect(listUserTemplates().map((t) => t.id)).toEqual(['tpl_ok']);
  });

  it('按同分组同名检测重复，支持 overwrite / skip / keep', () => {
    const local = sampleTemplate({ name: '订单模板', category: '业务' });
    const incoming = parseTemplatePackage(serializeTemplatePackage(buildTemplatePackage([local])));
    expect(findDuplicateUserTemplates(incoming)).toHaveLength(1);

    expect(importUserTemplates(incoming, 'skip')).toHaveLength(0);
    expect(listUserTemplates()).toHaveLength(1);

    const modified: typeof incoming = [{ ...incoming[0], artboard: { width: 1440, height: 900 } }];
    const overwritten = importUserTemplates(modified, 'overwrite');
    expect(overwritten[0].id).toBe(local.id);
    expect(listUserTemplates()[0].artboard.width).toBe(1440);

    const kept = importUserTemplates(incoming, 'keep');
    expect(kept[0].id).not.toBe(local.id);
    expect(listUserTemplates()).toHaveLength(2);
  });
});

describe('模板包 JSON 导入导出', () => {
  it('导出再导入时重分配模板/图层/交互 id 并保留页面内交互', () => {
    const tpl = sampleTemplate();
    const text = serializeTemplatePackage(buildTemplatePackage([tpl]));
    const parsed = parseTemplatePackage(text);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).not.toBe(tpl.id);
    expect(parsed[0].layers[0].id).not.toBe(tpl.layers[0].id);
    expect(parsed[0].interactions[0].sourceLayerId).toBe(parsed[0].layers[0].id);
    expect(parsed[0].interactions[0].id).not.toBe(tpl.interactions[0].id);
    expect(parsed[0].category).toBe('业务');
  });

  it('拒绝非法模板包', () => {
    expect(() => parseTemplatePackage('{bad')).toThrow('不是有效的 JSON');
    expect(() => parseTemplatePackage(JSON.stringify({ format: 'wrong', version: 1, templates: [] }))).toThrow('缺少 format');
    expect(() => parseTemplatePackage(JSON.stringify({ format: 'easy-design-templates', version: 2, templates: [] }))).toThrow('版本');
    expect(() => parseTemplatePackage(JSON.stringify({
      format: 'easy-design-templates',
      version: 1,
      templates: [{ name: '坏', artboard: { width: 0, height: 10 }, layers: [], interactions: [] }],
    }))).toThrow('画板尺寸');
  });

  it('忽略悬空交互并剔除非法动作', () => {
    const layer = createLayer('button');
    const pkg = {
      format: 'easy-design-templates',
      version: 1,
      exportedAt: new Date().toISOString(),
      templates: [{
        name: '混合交互',
        category: '我的模板',
        artboard: { width: 300, height: 300 },
        layers: [layer],
        interactions: [
          createInteraction('l_missing', { type: 'goBack' }),
          createInteraction(layer.id, { type: 'gotoPage', targetPageId: 'p_other' }),
          { id: 'x_bad', sourceLayerId: layer.id, trigger: 'click', action: { type: 'unknown' } },
        ],
      }],
    };
    const parsed = parseTemplatePackage(JSON.stringify(pkg));
    expect(parsed[0].interactions).toHaveLength(1);
    expect(parsed[0].interactions[0].action.type).toBe('gotoPage');
    expect(parsed[0].interactions[0].sourceLayerId).toBe(parsed[0].layers[0].id);
  });
});

describe('模板实例化', () => {
  it('生成新页面与新 id，剔除指向不存在页面的交互，走命令可撤销', () => {
    const file = createProjectFile('proj', 'mobile');
    const layer = createLayer('button', { x: 10, y: 20 });
    const tpl = sampleTemplate({
      layers: [layer],
      interactions: [
        createInteraction(layer.id, { type: 'goBack' }),
        createInteraction(layer.id, { type: 'gotoPage', targetPageId: 'p_not_exist' }),
      ],
    });
    const { page, interactions } = instantiateUserTemplate(tpl, file.project);
    expect(page.name).toBe('订单模板');
    expect(page.id).not.toBe(file.project.pages[0].id);
    expect(page.layers[0].id).not.toBe(tpl.layers[0].id);
    expect(interactions).toHaveLength(1);
    expect(interactions[0].sourceLayerId).toBe(page.layers[0].id);
    expect(interactions[0].action.type).toBe('goBack');

    useEditorStore.getState().loadProject(file);
    useEditorStore.getState().dispatch(createAddUserTemplatePageCommand(page, interactions));
    expect(useEditorStore.getState().projectFile?.project.pages).toHaveLength(2);
    expect(useEditorStore.getState().projectFile?.project.interactions).toHaveLength(1);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().projectFile?.project.pages).toHaveLength(1);
    expect(useEditorStore.getState().projectFile?.project.interactions).toHaveLength(0);
  });
});

describe('模板管理界面', () => {
  it('支持存当前页、搜索、筛选、重命名、删除与应用为新页面', () => {
    const file = createProjectFile('proj', 'mobile');
    useEditorStore.getState().loadProject(file);
    const prompt = vi.spyOn(window, 'prompt')
      .mockReturnValueOnce('我的订单页')
      .mockReturnValueOnce('业务');
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const view = render(<TemplateManagerDialog open onClose={() => {}} />);
    fireEvent.click(screen.getByTestId('save-as-template'));
    expect(prompt).toHaveBeenCalledTimes(2);
    expect(listUserTemplates()).toHaveLength(1);
    const tpl = listUserTemplates()[0];
    expect(tpl.name).toBe('我的订单页');
    expect(tpl.category).toBe('业务');

    fireEvent.change(screen.getByTestId('template-search'), { target: { value: '不存在' } });
    expect(screen.queryByTestId(`template-card-${tpl.id}`)).toBeNull();
    fireEvent.change(screen.getByTestId('template-search'), { target: { value: '订单' } });
    expect(screen.getByTestId(`template-card-${tpl.id}`)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`rename-template-${tpl.id}`));
    fireEvent.change(screen.getByLabelText('模板名称'), { target: { value: '改名的模板' } });
    fireEvent.change(screen.getByLabelText('模板分组'), { target: { value: '常用' } });
    fireEvent.click(screen.getByText('保存'));
    expect(listUserTemplates()[0].name).toBe('改名的模板');
    expect(listUserTemplates()[0].category).toBe('常用');

    fireEvent.change(screen.getByTestId('template-search'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId(`apply-template-${tpl.id}`));
    expect(useEditorStore.getState().projectFile?.project.pages).toHaveLength(2);

    view.unmount();
    render(<TemplateManagerDialog open onClose={() => {}} />);
    fireEvent.click(screen.getByTestId(`delete-template-${tpl.id}`));
    expect(listUserTemplates()).toHaveLength(0);
  });

  it('页面树提供模板管理入口', () => {
    const file = createProjectFile('proj', 'mobile');
    useEditorStore.getState().loadProject(file);
    render(<PageTree />);
    fireEvent.click(screen.getByTestId('template-manager-toggle'));
    expect(screen.getByTestId('template-manager')).toBeInTheDocument();
  });
});
