import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { LayerRenderer } from '../src/components/renderers';
import {
  createAlignLayersCommand,
  createDeleteLayersCommand,
  createGroupLayersCommand,
  createMoveLayersCommand,
  createSetThemeCommand,
  createTidyPageCommand,
  createUngroupLayersCommand,
} from '../src/domain/commands/registry';
import { alignLayers } from '../src/domain/commands/align';
import { createLayer, createPage, createProjectFile } from '../src/domain/factory';
import { magnetMergedIds } from '../src/domain/magnet';
import { migrate } from '../src/domain/migration';
import { validateProjectFile } from '../src/domain/schema';
import { schemeFromSeed, themeOf, tokensFromTheme } from '../src/domain/theme';
import { tidyChangeCount, tidyLayers } from '../src/domain/tidy';
import { tokensOf } from '../src/domain/tokens';
import type { Layer, Page, ProjectFile } from '../src/domain/types';
import { buildAiPrompt } from '../src/exporter/prompt';
import { PreviewApp } from '../src/runtime/PreviewApp';
import { createInitialState, nextState, swipeTarget, reverseTransition } from '../src/runtime/interpret';
import { useEditorStore } from '../src/store/editorStore';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withPage(types: { type: Layer['type']; x: number; y: number; w: number; h: number }[]): ProjectFile {
  const file = createProjectFile('v12', 'mobile');
  const page = file.project.pages[0];
  page.layers = types.map((t, i) => createLayer(t.type, { seq: i + 1, x: t.x, y: t.y, width: t.w, height: t.h }));
  return file;
}

describe('schema 1.2 · M3 主题', () => {
  it('种子色生成完整 M3 色板，明暗 / 对比度档位可区分', () => {
    const light = schemeFromSeed('#1677FF');
    const dark = schemeFromSeed('#1677FF', { dark: true });
    const high = schemeFromSeed('#1677FF', { contrast: 'high' });
    const roles = ['primary', 'onPrimary', 'secondary', 'tertiary', 'error', 'surface', 'onSurface', 'outline'] as const;
    for (const role of roles) {
      expect(light[role]).toMatch(/^#[0-9A-F]{6}$/);
      expect(dark[role]).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(light.surface).not.toBe(dark.surface);
    expect(light.primary).not.toBe(high.primary);
    // 任意非预览种子（灰度 / 非法值）都不能抛异常
    expect(schemeFromSeed('#808080').primary).toMatch(/^#/);
    expect(schemeFromSeed('not-a-color').seed).toBe('#1677FF');
  });

  it('主题派生 Token：形状映射圆角、字体族生效、颜色随明暗切换', () => {
    const square = tokensFromTheme({ ...themeOf(null), shape: 'square' });
    const full = tokensFromTheme({ ...themeOf(null), shape: 'full' });
    const dark = tokensFromTheme({ ...themeOf(null), mode: 'dark' });
    expect(square.radius).toEqual({ sm: 0, md: 0, lg: 0 });
    expect(full.radius.lg).toBe(999);
    expect(dark.colors.surface).not.toBe(tokensFromTheme(themeOf(null)).colors.surface);
    expect(tokensFromTheme({ ...themeOf(null), font: 'mono' }).fontFamily).toContain('mono');
  });

  it('主题命令可撤销：切换预设 / 明暗后 tokensOf 与 themeOf 同步变化', () => {
    const file = createProjectFile('theme-undo', 'mobile');
    useEditorStore.getState().loadProject(file);
    useEditorStore.getState().dispatch(createSetThemeCommand({ seed: '#C25E00', preset: 'amber', mode: 'dark', shape: 'full' }));
    const project = useEditorStore.getState().projectFile!.project;
    expect(themeOf(project).preset).toBe('amber');
    expect(themeOf(project).mode).toBe('dark');
    expect(tokensOf(project).radius.lg).toBe(999);
    useEditorStore.getState().undo();
    expect(themeOf(useEditorStore.getState().projectFile!.project).mode).toBe('light');
  });
});

describe('schema 1.2 · 迁移与校验', () => {
  beforeEach(() => {
    useEditorStore.getState().closeProject();
  });

  it('1.1 工程迁移到 1.2：旧主色作为种子色、颜色交给主题、图层补默认状态', () => {
    const raw = clone(createProjectFile('legacy', 'mobile')) as unknown as {
      schemaVersion: string;
      project: Record<string, unknown>;
    };
    raw.schemaVersion = '1.1';
    delete raw.project.theme;
    raw.project.tokens = { colors: { primary: '#FF0000' }, radius: { md: 10 } };
    const layers = (raw.project.pages as { layers: Record<string, unknown>[] }[])[0].layers;
    for (const layer of layers) {
      delete layer.locked;
      delete layer.visible;
    }
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.file.schemaVersion).toBe('1.3');
    expect(result.file.project.theme?.seed).toBe('#FF0000');
    expect(result.file.project.tokens?.colors).toBeUndefined();
    expect(result.file.project.tokens?.radius?.md).toBe(10);
    expect(result.file.project.pages[0].layers.every((l) => l.locked === false && l.visible === true)).toBe(true);
    expect(result.file.project.interactions.every((it) => it.transition === 'none')).toBe(true);
  });

  it('300 图层大文件迁移与校验不丢数据', () => {
    const file = createProjectFile('300', 'mobile');
    const page = file.project.pages[0];
    page.layers = Array.from({ length: 300 }, (_, i) =>
      createLayer('rect', { seq: i + 1, x: (i % 20) * 10, y: Math.floor(i / 20) * 10, width: 20, height: 20 }),
    );
    const raw = clone(file) as unknown as { schemaVersion: string; project: Record<string, unknown> };
    raw.schemaVersion = '1.1';
    delete raw.project.theme;
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.file.project.pages[0].layers).toHaveLength(300);
      expect(new Set(result.file.project.pages[0].layers.map((l) => l.id)).size).toBe(300);
    }
  });

  it('滑动交互目标校验：合法保留、非法剔除并告警；编组引用自动清理', () => {
    const file = createProjectFile('swipe', 'mobile');
    const second = createPage('page', 'mobile', { name: '第二页' });
    file.project.pages.push(second);
    const page = file.project.pages[0];
    page.swipeInteractions = { left: second.id, up: 'p_missing' };
    const group = createLayer('group', { props: { childrenIds: ['l_missing'] } });
    const child = createLayer('rect');
    child.parentId = group.id;
    page.layers.push(group, child);
    const result = validateProjectFile(clone(file));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const first = result.file.project.pages[0];
    expect(first.swipeInteractions).toEqual({ left: second.id });
    expect(result.warnings.some((w) => w.code === 'E_INTERACTION_DANGLING')).toBe(true);
    expect(first.layers.find((l) => l.type === 'group')?.props.childrenIds).toEqual([]);
  });
});

describe('schema 1.2 · 编组 / 磁吸 / 一键排版', () => {
  it('编组与解组：成员带 parentId，组图层可整体移动，删除组级联成员与交互', () => {
    const file = withPage([
      { type: 'button', x: 10, y: 10, w: 80, h: 40 },
      { type: 'input', x: 10, y: 60, w: 200, h: 40 },
      { type: 'text', x: 10, y: 110, w: 100, h: 20 },
    ]);
    useEditorStore.getState().loadProject(file);
    const page = file.project.pages[0];
    const ids = page.layers.map((l) => l.id);
    const cmd = createGroupLayersCommand(page.id, ids);
    useEditorStore.getState().dispatch(cmd);
    const grouped = useEditorStore.getState().projectFile!.project.pages[0];
    const group = grouped.layers.find((l) => l.type === 'group')!;
    expect(cmd.groupId).toBe(group.id);
    expect(grouped.layers.filter((l) => l.parentId === group.id)).toHaveLength(3);

    useEditorStore.getState().dispatch(createMoveLayersCommand([group.id], 5, 5));
    const moved = useEditorStore.getState().projectFile!.project.pages[0];
    expect(moved.layers.find((l) => l.id === ids[0])!.x).toBe(15);
    expect(moved.layers.find((l) => l.id === group.id)!.x).toBe(15);

    useEditorStore.getState().dispatch(createUngroupLayersCommand([group.id]));
    const ungrouped = useEditorStore.getState().projectFile!.project.pages[0];
    expect(ungrouped.layers.some((l) => l.type === 'group')).toBe(false);
    expect(ungrouped.layers.every((l) => !l.parentId)).toBe(true);

    useEditorStore.getState().dispatch(createGroupLayersCommand(page.id, ids));
    const group2 = useEditorStore.getState().projectFile!.project.pages[0].layers.find((l) => l.type === 'group')!;
    useEditorStore.getState().dispatch(createDeleteLayersCommand([group2.id]));
    const deleted = useEditorStore.getState().projectFile!.project.pages[0];
    expect(deleted.layers).toHaveLength(0);
  });

  it('磁吸合并：同类相邻 ≤4px 圆角置 0，远离或其他类型不合并', () => {
    const a = createLayer('button', { x: 0, y: 0, width: 100, height: 40 });
    const b = createLayer('button', { x: 0, y: 42, width: 100, height: 40 });
    const c = createLayer('button', { x: 0, y: 200, width: 100, height: 40 });
    const d = createLayer('input', { x: 0, y: 82, width: 100, height: 40 });
    const merged = magnetMergedIds([a, b, c, d]);
    expect(merged.has(a.id)).toBe(true);
    expect(merged.has(b.id)).toBe(true);
    expect(merged.has(c.id)).toBe(false);
    expect(merged.has(d.id)).toBe(false);
  });

  it('一键排版：通栏贴边、悬浮归位、列表等距、8dp 对齐，且可一步撤销', () => {
    const file = createProjectFile('tidy', 'mobile');
    const page = file.project.pages[0];
    page.artboard = { width: 375, height: 812 };
    page.layers = [
      createLayer('navbar', { x: 20, y: 100, width: 300, height: 44 }),
      createLayer('search', { x: 20, y: 200, width: 300, height: 36 }),
      createLayer('bottomTab', { x: 20, y: 700, width: 300, height: 50 }),
      createLayer('button', { x: 300, y: 700, width: 56, height: 56 }),
      createLayer('list', { x: 20, y: 300, width: 300, height: 80 }),
      createLayer('list', { x: 10, y: 420, width: 320, height: 80 }),
      createLayer('rect', { x: 37, y: 51, width: 100, height: 50 }),
    ];
    const next = tidyLayers(page.layers, page.artboard);
    const byType = (type: Layer['type'], i = 0): Layer => next.filter((l) => l.type === type)[i];
    expect(byType('navbar')).toMatchObject({ x: 0, y: 0, width: 375 });
    expect(byType('search')).toMatchObject({ x: 0, y: 48, width: 375 });
    expect(byType('bottomTab')).toMatchObject({ x: 0, y: 760, width: 375 });
    expect(byType('button')).toMatchObject({ x: 304, y: 744 });
    const lists = next.filter((l) => l.type === 'list');
    expect(lists[0].x).toBe(lists[1].x);
    expect(lists[0].width).toBe(lists[1].width);
    expect(lists[1].y).toBe(lists[0].y + lists[0].height + 8);
    expect(byType('rect')).toMatchObject({ x: 40, y: 48, width: 104, height: 48 });
    expect(tidyChangeCount(page.layers, page.artboard)).toBeGreaterThan(0);

    useEditorStore.getState().loadProject(file);
    useEditorStore.getState().dispatch(createTidyPageCommand(page.id));
    expect(useEditorStore.getState().projectFile!.project.pages[0].layers[0].x).toBe(0);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().projectFile!.project.pages[0].layers[0].x).toBe(20);
  });
});

describe('schema 1.2 · 交互 / 状态 / 提示词', () => {
  const model = (() => {
    const file = withPage([{ type: 'button', x: 10, y: 10, w: 80, h: 40 }]);
    const second = createPage('page', 'mobile', { name: '详情页' });
    file.project.pages.push(second);
    file.project.pages[0].swipeInteractions = { left: second.id };
    return file.project;
  })();

  it('转场状态机：前进记录转场，返回自动反向播放', () => {
    const start = createInitialState(model);
    const next = nextState(start, { type: 'gotoPage', targetPageId: model.pages[1].id }, model, 'slide-left');
    expect(next.transition).toBe('slide-left');
    expect(next.forwardTransitions).toEqual(['slide-left']);
    const back = nextState(next, { type: 'goBack' }, model);
    expect(back.transition).toBe('slide-right');
    expect(back.forwardTransitions).toEqual([]);
    expect(reverseTransition('fade')).toBe('fade');
    expect(swipeTarget(model.pages[0], 'left')).toBe(model.pages[1].id);
  });

  it('图层状态预设：hover 覆盖填充色，loading 叠加加载层', () => {
    const layer = createLayer('button', { style: { fill: '#1677FF' }, states: { hover: { fill: '#FF0000' }, loading: true } });
    const { container } = render(<LayerRenderer layer={layer} styleMode="hifi" state="hover" />);
    const candidates = Array.from(container.querySelectorAll<HTMLElement>('div'));
    const button = candidates.find((el) => el.style.backgroundColor === 'rgb(255, 0, 0)');
    expect(button).toBeTruthy();
    expect(container.querySelector('[data-state="loading"]')).not.toBeNull();
  });

  it('预览从编辑器当前页开始：initialPageId 生效，弹窗页回退第一页', () => {
    const file = withPage([{ type: 'button', x: 10, y: 10, w: 80, h: 40 }]);
    const second = createPage('page', 'mobile', { name: '第二页' });
    const popup = createPage('popup', 'mobile', { name: '弹窗页' });
    file.project.pages.push(second, popup);

    expect(createInitialState(file.project, second.id).currentPageId).toBe(second.id);
    expect(createInitialState(file.project, popup.id).currentPageId).toBe(file.project.pages[0].id);
    expect(createInitialState(file.project, 'missing').currentPageId).toBe(file.project.pages[0].id);

    const { container } = render(<PreviewApp file={file} initialPageId={second.id} />);
    expect(container.querySelector('[data-testid="lp-page"]')?.getAttribute('data-page-id')).toBe(second.id);
  });

  it('多图层对齐：六向对齐 / 等尺寸 / 等距分布，命令可撤销', () => {
    const base = [
      createLayer('rect', { x: 0, y: 0, width: 100, height: 40 }),
      createLayer('rect', { x: 50, y: 100, width: 60, height: 60 }),
      createLayer('rect', { x: 200, y: 200, width: 80, height: 20 }),
    ];
    // 左对齐
    expect(alignLayers(base, 'left').every((l) => l.x === 0)).toBe(true);
    // 右对齐（基准 = 最右 280）
    expect(alignLayers(base, 'right').map((l) => l.x + l.width).every((v) => v === 280)).toBe(true);
    // 垂直居中（包围盒 y 0–220，中线 110）
    expect(alignLayers(base, 'vcenter').map((l) => l.y + l.height / 2).every((v) => Math.abs(v - 110) < 0.01)).toBe(true);
    // 等尺寸 → 全部 100×60
    expect(alignLayers(base, 'same-size').every((l) => l.width === 100 && l.height === 60)).toBe(true);
    // 水平等距：首尾固定，中间均匀分布
    const hDist = alignLayers(base, 'h-dist');
    expect(hDist[0].x).toBe(0);
    expect(hDist[2].x + hDist[2].width).toBe(280);
    const gap1 = hDist[1].x - (hDist[0].x + hDist[0].width);
    const gap2 = hDist[2].x - (hDist[1].x + hDist[1].width);
    expect(Math.abs(gap1 - gap2)).toBeLessThan(0.01);
    // 两个图层等距无操作（数组内容不变，逐项引用不变）
    const two = base.slice(0, 2);
    const twoAligned = alignLayers(two, 'h-dist');
    expect(twoAligned[0]).toBe(two[0]);
    expect(twoAligned[1]).toBe(two[1]);

    // 命令纳入撤销栈
    const file = withPage([]);
    const page = file.project.pages[0];
    page.layers = base.map((l) => ({ ...l }));
    useEditorStore.getState().loadProject(file);
    useEditorStore.getState().dispatch(createAlignLayersCommand(page.id, page.layers.map((l) => l.id), 'left'));
    expect(useEditorStore.getState().projectFile!.project.pages[0].layers.every((l) => l.x === 0)).toBe(true);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().projectFile!.project.pages[0].layers.map((l) => l.x)).toEqual([0, 50, 200]);
  });

  it('AI 提示词：五段式结构、中英双语、单页 / 全项目范围', () => {
    const file = withPage([{ type: 'button', x: 10, y: 10, w: 80, h: 40 }]);
    file.project.pages[0].name = '首页唯一名';
    const second = createPage('page', 'mobile', { name: '第二页唯一名' });
    file.project.pages.push(second);
    file.project.interactions.push({
      id: 'x1',
      sourceLayerId: file.project.pages[0].layers[0].id,
      trigger: 'click',
      action: { type: 'gotoPage', targetPageId: second.id },
      transition: 'slide-left',
    });
    const zh = buildAiPrompt(file, { scope: 'project', lang: 'zh', platform: 'mobile' });
    for (const title of ['## 一、页面概述', '## 二、布局结构', '## 三、组件明细', '## 四、交互逻辑', '## 五、设计规范']) {
      expect(zh).toContain(title);
    }
    expect(zh).toContain('首页唯一名');
    expect(zh).toContain('第二页唯一名');
    expect(zh).toContain('跳转到页面');
    expect(zh).toContain('向左滑入');
    const en = buildAiPrompt(file, { scope: 'page', lang: 'en', platform: 'web', pageId: file.project.pages[0].id });
    expect(en).toContain('## 1. Overview');
    expect(en).toContain('## 5. Design spec');
    expect(en).toContain('首页唯一名');
    // 单页范围仍会描述本页交互指向的目标页名称
    expect(en).toContain('navigate to page "第二页唯一名"');
  });

  it('AI 提示词：表格与各组件的关键属性完整输出', () => {
    const file = createProjectFile('props-prompt', 'mobile');
    const page = file.project.pages[0];
    const table = createLayer('table', {
      name: '库存表',
      props: { rows: 4, columns: 3, headers: '商品,库存,操作', actions: '编辑,删除' },
    });
    const tabs = createLayer('tabs', { name: '状态页签', props: { items: 3, labels: '全部,待付款,已完成', activeIndex: 1 } });
    const progress = createLayer('progress', { name: '上传进度', props: { percent: 80 } });
    const modal = createLayer('modal', { name: '删除确认', props: { title: '删除确认', content: '删除后不可恢复', confirmText: '删除', cancelText: '取消' } });
    page.layers = [table, tabs, progress, modal];

    const zh = buildAiPrompt(file, { scope: 'project', lang: 'zh', platform: 'mobile' });
    expect(zh).toContain('4 行 × 3 列');
    expect(zh).toContain('表头「商品 / 库存 / 操作」');
    expect(zh).toContain('操作列「编辑 / 删除」');
    expect(zh).toContain('标签「全部 / 待付款 / 已完成」');
    expect(zh).toContain('选中第 2 个');
    expect(zh).toContain('进度 80%');
    expect(zh).toContain('标题「删除确认」');
    expect(zh).toContain('内容「删除后不可恢复」');

    const en = buildAiPrompt(file, { scope: 'project', lang: 'en', platform: 'web' });
    expect(en).toContain('4 rows × 3 cols');
    expect(en).toContain('headers [商品, 库存, 操作]');
    expect(en).toContain('actions [编辑, 删除]');
    expect(en).toContain('80%');
  });

  it('迁移入口：v1.1 原始 JSON 可直接解析到 1.2', () => {
    const raw = clone(createProjectFile('json', 'mobile')) as unknown as { schemaVersion: string };
    raw.schemaVersion = '1.1';
    const migrated = migrate(raw);
    expect(migrated.schemaVersion).toBe('1.3');
    expect(migrated.project.theme).toBeDefined();
  });
});

describe('page type guard', () => {
  it('page helper returns Page', () => {
    const page: Page = createPage('page', 'mobile');
    expect(page.kind).toBe('page');
  });
});
