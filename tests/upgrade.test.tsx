import { fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LayerView } from '../src/canvas/LayerView';
import {
  COMPONENT_CATALOG,
  ERP_ICON_NAMES,
  ICON_LABELS,
  ICON_NAMES,
  LAYER_TYPES,
  searchIconNames,
} from '../src/components/catalog';
import { ICON_COMPONENTS } from '../src/components/renderers/IconRenderer';
import { createUpdateTokensCommand } from '../src/domain/commands/registry';
import { createLayer, createProjectFile } from '../src/domain/factory';
import { buildPageTemplate, PAGE_TEMPLATES } from '../src/domain/pageTemplates';
import { validateProjectFile } from '../src/domain/schema';
import { themeOf, tokensFromTheme } from '../src/domain/theme';
import { tokensOf } from '../src/domain/tokens';
import { PreviewApp } from '../src/runtime/PreviewApp';
import { IconPicker } from '../src/ui/IconPicker';
import {
  addCustomComponent,
  buildComponentPackage,
  findDuplicateCustomComponents,
  importCustomComponents,
  listCustomComponents,
  listFavorites,
  parseComponentPackage,
  removeCustomComponent,
  saveFavorites,
  serializeComponentPackage,
} from '../src/storage/componentLibrary';
import { useEditorStore } from '../src/store/editorStore';

describe('整改升级：组件补齐与状态变体', () => {
  it('组件库包含 44 类组件，并新增 modal / bottomTab / sidebar', () => {
    expect(LAYER_TYPES).toContain('modal');
    expect(LAYER_TYPES).toContain('bottomTab');
    expect(LAYER_TYPES).toContain('sidebar');
    expect(LAYER_TYPES).toContain('morphLoading');
    expect(LAYER_TYPES).toContain('waveProgress');
    expect(LAYER_TYPES).toContain('chart');
    expect(LAYER_TYPES).toContain('mindmap');
    expect(LAYER_TYPES).toContain('flowchart');
    expect(LAYER_TYPES).toContain('swimlane');
    expect(LAYER_TYPES.length).toBe(48);
    for (const type of LAYER_TYPES) {
      expect(COMPONENT_CATALOG[type].label.length).toBeGreaterThan(0);
    }
  });

  it('高频组件支持禁用 / 加载 / 错误状态与多端图标变体', () => {
    const button = createLayer('button', { props: { disabled: true } });
    const r1 = render(<LayerView layer={button} styleMode="hifi" />);
    const inner = r1.container.querySelector('[data-layer-id]')!.firstElementChild as HTMLElement;
    expect(inner.style.backgroundColor).toBe('rgb(245, 247, 250)');
    r1.unmount();

    const loading = createLayer('button', { props: { loading: true } });
    const r2 = render(<LayerView layer={loading} styleMode="hifi" />);
    expect(r2.container.querySelector('svg')).not.toBeNull();
    expect(r2.container.querySelector('animateTransform')).not.toBeNull();
    r2.unmount();

    expect(COMPONENT_CATALOG.input.propFields.map((f) => f.key)).toEqual(['disabled', 'error']);
    expect(COMPONENT_CATALOG.icon.propFields.map((f) => f.key)).toEqual(['name', 'platform', 'state']);

    const icon = createLayer('icon', { props: { platform: 'ios', state: 'error' } });
    const r3 = render(<LayerView layer={icon} styleMode="hifi" />);
    const root = r3.container.querySelector('[data-icon-platform="ios"]') as HTMLElement;
    expect(root).not.toBeNull();
    expect(root.dataset.iconState).toBe('error');
  });

  it('新组件均能渲染且不抛异常', () => {
    const types = ['modal', 'bottomTab', 'sidebar', 'table', 'tabs', 'collapse', 'upload', 'tree', 'tooltip', 'empty', 'alert', 'steps', 'timeline'] as const;
    for (const type of types) {
      const layer = createLayer(type);
      const { container, unmount } = render(<LayerView layer={layer} styleMode="hifi" />);
      expect(container.querySelector('[data-layer-id]'), type).not.toBeNull();
      unmount();
    }
  });
});

describe('图标搜索与 ERP 常用图标', () => {
  it('所有图标都有渲染映射与中文标签，ERP 常用覆盖核心业务模块', () => {
    expect(ERP_ICON_NAMES.length).toBeGreaterThanOrEqual(30);
    for (const name of ICON_NAMES) {
      expect(ICON_COMPONENTS[name], name).toBeDefined();
      expect(ICON_LABELS[name].length, name).toBeGreaterThan(0);
    }
    for (const name of [
      'search',
      'warehouse',
      'package-search',
      'factory',
      'receipt',
      'file-spreadsheet',
      'calculator',
      'users',
      'truck',
      'scan-barcode',
      'clipboard-check',
      'stamp',
    ] as const) {
      expect(ICON_NAMES).toContain(name);
      expect(ICON_COMPONENTS[name]).toBeDefined();
    }
    for (const name of ['warehouse', 'factory', 'receipt', 'users', 'truck', 'file-spreadsheet'] as const) {
      expect(ERP_ICON_NAMES).toContain(name);
    }
  });

  it('图标可按名称、中文标签与 ERP 业务别名搜索', () => {
    expect(searchIconNames('仓库')).toContain('warehouse');
    expect(searchIconNames('库存', 'erp')).toEqual(expect.arrayContaining(['warehouse', 'package-search', 'boxes']));
    expect(searchIconNames('审批', 'erp')).toEqual(expect.arrayContaining(['clipboard-check', 'stamp']));
    expect(searchIconNames('warehouse', 'all')).toEqual(['warehouse']);
    expect(searchIconNames('库存 warehouse', 'erp')).toEqual(['warehouse']);
    expect(searchIconNames('不存在的图标 xyz')).toEqual([]);
  });

  it('图标选择器支持搜索、ERP 分类与选中回写', () => {
    function Harness() {
      const [value, setValue] = useState('star');
      return (
        <div>
          <IconPicker value={value} onChange={setValue} />
          <span data-testid="chosen-icon">{value}</span>
        </div>
      );
    }

    const { container, getByLabelText, getByTestId } = render(<Harness />);
    expect(getByLabelText('搜索图标')).toBeInTheDocument();
    expect(getByTestId('icon-option-star')).toBeInTheDocument();

    fireEvent.click(getByTestId('icon-group-erp'));
    expect(container.querySelector('[data-testid="icon-option-star"]')).toBeNull();
    expect(getByTestId('icon-option-warehouse')).toBeInTheDocument();

    fireEvent.change(getByLabelText('搜索图标'), { target: { value: '库存' } });
    expect(getByTestId('icon-option-warehouse')).toBeInTheDocument();
    expect(container.querySelector('[data-testid="icon-option-factory"]')).toBeNull();

    fireEvent.click(getByTestId('icon-option-warehouse'));
    expect(getByTestId('chosen-icon').textContent).toBe('warehouse');
    expect(getByTestId('icon-selected-label').textContent).toContain('仓库');

    fireEvent.change(getByLabelText('搜索图标'), { target: { value: '不存在xyz' } });
    expect(container.textContent).toContain('没有匹配的图标');
  });
});

describe('整改升级：设计 Token', () => {
  it('Token 命令可撤销，并能在渲染时替换默认主色', () => {
    const file = createProjectFile('token-test', 'mobile');
    useEditorStore.getState().loadProject(file);
    useEditorStore.getState().dispatch(createUpdateTokensCommand({ colors: { primary: '#FF0000' } }));
    const project = useEditorStore.getState().projectFile!.project;
    expect(tokensOf(project).colors.primary).toBe('#FF0000');
    // 表面色由 M3 主题派生（schema 1.2 起），不再固定为旧默认白
    expect(tokensOf(project).colors.surface).toBe(tokensFromTheme(themeOf(project)).colors.surface);

    const button = createLayer('button');
    const r1 = render(<LayerView layer={button} styleMode="hifi" tokens={tokensOf(project)} />);
    const inner = r1.container.querySelector('[data-layer-id]')!.firstElementChild as HTMLElement;
    expect(inner.style.backgroundColor).toBe('rgb(255, 0, 0)');
    r1.unmount();

    useEditorStore.getState().undo();
    expect(tokensOf(useEditorStore.getState().projectFile!.project).colors.primary).toBe(
      tokensFromTheme(themeOf(useEditorStore.getState().projectFile!.project)).colors.primary,
    );
  });

  it('Token 字段可随工程文件通过 schema 校验，新图层类型也可通过校验', () => {
    const file = createProjectFile('schema-test', 'mobile');
    file.project.tokens = { colors: { primary: '#FF0000' }, radius: { md: 10 } };
    file.project.pages[0].layers.push(createLayer('modal'), createLayer('bottomTab'), createLayer('sidebar'));
    const res = validateProjectFile(JSON.parse(JSON.stringify(file)));
    expect(res.ok).toBe(true);
  });
});

describe('整改升级：自定义组件与组件包', () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    const memory: Storage = {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
      key: (index) => Array.from(map.keys())[index] ?? null,
      removeItem: (key) => {
        map.delete(key);
      },
      setItem: (key, value) => {
        map.set(key, String(value));
      },
    };
    Object.defineProperty(window, 'localStorage', { value: memory, configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(window, 'localStorage', { value: undefined, configurable: true });
  });

  it('自定义组件可本地新增 / 读取 / 删除，收藏可持久化', () => {
    const layer = createLayer('button', { name: '保存按钮' });
    const def = addCustomComponent({ name: '我的登录块', width: 120, height: 44, layers: [layer] });
    expect(def.id).toMatch(/^cc_/);
    expect(listCustomComponents()).toHaveLength(1);
    expect(listCustomComponents()[0].name).toBe('我的登录块');

    saveFavorites(['type:button', 'type:button', 'custom:abc']);
    expect(listFavorites()).toEqual(['type:button', 'custom:abc']);

    removeCustomComponent(def.id);
    expect(listCustomComponents()).toHaveLength(0);
  });

  it('组件包 JSON 往返保留组件与 Token，非法内容给出明确错误', () => {
    const layer = createLayer('input', { name: '手机号' });
    const def = addCustomComponent({ name: '表单字段', width: 200, height: 40, layers: [layer] });
    const pkg = buildComponentPackage(listCustomComponents(), { colors: { primary: '#00AA00' } });
    const text = serializeComponentPackage(pkg);
    const parsed = parseComponentPackage(text);
    expect(parsed.components).toHaveLength(1);
    expect(parsed.components[0].name).toBe('表单字段');
    expect(parsed.components[0].layers[0].type).toBe('input');
    expect(parsed.components[0].id).not.toBe(def.id);
    expect(parsed.components[0].layers[0].id).not.toBe(layer.id);
    expect(parsed.tokens?.colors?.primary).toBe('#00AA00');

    expect(() => parseComponentPackage('{oops')).toThrow('不是有效的 JSON');
    expect(() => parseComponentPackage(JSON.stringify({ format: 'other', version: 1, components: [] }))).toThrow('组件包');
    expect(() =>
      parseComponentPackage(JSON.stringify({ format: 'easy-design-components', version: 1, components: [{ name: 'x', layers: [{ id: 1 }] }] })),
    ).toThrow('非法图层');
  });

  it('组件包导入保留自定义组件分组，缺省回退「自定义」', () => {
    const layer = createLayer('button', { name: '提交' });
    const text = JSON.stringify({
      format: 'easy-design-components',
      version: 1,
      components: [
        { name: '表单按钮', category: ' 表单组件 ', width: 120, height: 40, layers: [layer] },
        { name: '无分组组件', category: '   ', width: 120, height: 40, layers: [layer] },
        { name: '缺省分组组件', width: 120, height: 40, layers: [layer] },
      ],
    });
    const parsed = parseComponentPackage(text);
    expect(parsed.components.map((c) => c.category)).toEqual(['表单组件', '自定义', '自定义']);
    addCustomComponent(parsed.components[0]);
    expect(listCustomComponents().some((c) => c.category === '表单组件')).toBe(true);
  });

  it('组件包重复导入可按同分组同名检测并覆盖 / 跳过 / 保留两份', () => {
    const layer = createLayer('button', { name: '提交' });
    const local = addCustomComponent({ name: '表单按钮', category: '表单', width: 100, height: 40, layers: [layer] });
    const pkgText = JSON.stringify({
      format: 'easy-design-components',
      version: 1,
      components: [
        { name: '表单按钮', category: '表单', width: 240, height: 48, layers: [layer] },
        { name: '表单按钮', category: '后台', width: 120, height: 40, layers: [layer] },
        { name: '新按钮', category: '表单', width: 120, height: 40, layers: [layer] },
      ],
    });
    const parsed = parseComponentPackage(pkgText);
    expect(findDuplicateCustomComponents(parsed.components)).toHaveLength(1);
    expect(findDuplicateCustomComponents(parsed.components)[0].name).toBe('表单按钮');

    const skipped = importCustomComponents(parsed.components, 'skip');
    expect(skipped.map((c) => c.name)).toEqual(['表单按钮', '新按钮']);
    expect(listCustomComponents()).toHaveLength(3);
    expect(listCustomComponents().find((c) => c.id === local.id)?.width).toBe(100);

    const overwritten = importCustomComponents(parsed.components, 'overwrite');
    expect(overwritten).toHaveLength(3);
    const replaced = listCustomComponents().find((c) => c.id === local.id);
    expect(replaced?.width).toBe(240);
    expect(replaced?.category).toBe('表单');

    const kept = importCustomComponents([parsed.components[0]], 'keep');
    expect(kept[0].id).not.toBe(local.id);
    expect(listCustomComponents()).toHaveLength(4);
    expect(listCustomComponents().filter((c) => c.name === '表单按钮' && c.category === '表单')).toHaveLength(2);
  });
});

describe('整改升级：页面模板与预设交互', () => {
  it('登录 / 列表 / 表单页面模板均生成可用图层', () => {
    const file = createProjectFile('tpl-test', 'mobile');
    const project = file.project;
    for (const tpl of PAGE_TEMPLATES) {
      const page = buildPageTemplate(tpl.kind, project);
      expect(page.kind).toBe('page');
      expect(page.layers.length).toBeGreaterThan(5);
      const types = new Set(page.layers.map((l) => l.type));
      for (const l of page.layers) {
        expect(l.x).toBeGreaterThanOrEqual(0);
        expect(l.y).toBeGreaterThanOrEqual(0);
        expect(l.width).toBeGreaterThan(0);
        expect(l.height).toBeGreaterThan(0);
      }
      if (tpl.kind === 'login') expect(types.has('input') && types.has('button')).toBe(true);
      if (tpl.kind === 'list') expect(types.has('search') && types.has('card') && types.has('tag')).toBe(true);
      if (tpl.kind === 'form') expect(types.has('input') && types.has('textarea') && types.has('select') && types.has('button')).toBe(true);
    }
  });

  it('预览中预设交互生效：Tab 切换、折叠、弹窗关闭重开、开关切换', () => {
    const file = createProjectFile('preset-test', 'mobile');
    const page = file.project.pages[0];
    const tabs = createLayer('tabs', { x: 0, y: 0 });
    const collapse = createLayer('collapse', { x: 0, y: 80 });
    const modal = createLayer('modal', { x: 20, y: 220 });
    const toggle = createLayer('switch', { x: 20, y: 500 });
    page.layers.push(tabs, collapse, modal, toggle);

    const { container } = render(<PreviewApp file={file} />);
    const tab2 = container.querySelector(`[data-layer-id="${tabs.id}"] [data-tab-index="1"]`) as HTMLElement;
    fireEvent.click(tab2);
    expect(
      (container.querySelector(`[data-layer-id="${tabs.id}"] [data-tab-index="1"]`) as HTMLElement).dataset.active,
    ).toBe('true');

    expect(container.querySelector(`[data-layer-id="${collapse.id}"] [data-expanded="true"]`)).not.toBeNull();
    fireEvent.click(container.querySelector(`[data-layer-id="${collapse.id}"] [data-collapse-toggle]`) as HTMLElement);
    expect(container.querySelector(`[data-layer-id="${collapse.id}"] [data-expanded="false"]`)).not.toBeNull();

    expect(container.querySelector(`[data-layer-id="${modal.id}"] [data-modal-open="true"]`)).not.toBeNull();
    fireEvent.click(container.querySelector(`[data-layer-id="${modal.id}"] [data-modal-close="true"]`) as HTMLElement);
    expect(container.querySelector(`[data-layer-id="${modal.id}"] [data-modal-open="false"]`)).not.toBeNull();
    fireEvent.click(container.querySelector(`[data-layer-id="${modal.id}"] [data-modal-reopen]`) as HTMLElement);
    expect(container.querySelector(`[data-layer-id="${modal.id}"] [data-modal-open="true"]`)).not.toBeNull();

    const sw = container.querySelector(`[data-layer-id="${toggle.id}"] [data-state]`) as HTMLElement;
    expect(sw.dataset.state).toBe('checked');
    fireEvent.click(sw);
    expect(
      (container.querySelector(`[data-layer-id="${toggle.id}"] [data-state]`) as HTMLElement).dataset.state,
    ).toBe('unchecked');
  });
});
