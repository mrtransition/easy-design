import { describe, expect, it } from 'vitest';
import { createRemoveInteractionCommand, createUpsertInteractionCommand } from '../src/domain/commands/addInteraction';
import { createInteraction, createLayer, createPage, createProjectFile } from '../src/domain/factory';
import { itemCountOf, isItemLayer, itemLabelAt, itemLabelsOf } from '../src/domain/items';
import { validateProjectFile } from '../src/domain/schema';
import type { Interaction, Project } from '../src/domain/types';
import { buildAiPrompt } from '../src/exporter/prompt';
import { findInteractionOf, findInteractiveLayerAt, findItemInteractionOf, hasClickInteraction } from '../src/runtime/interpret';

function itemInteraction(sourceLayerId: string, itemIndex: number | undefined, targetPageId: string): Interaction {
  return {
    id: `x_${sourceLayerId}_${itemIndex ?? 'all'}`,
    sourceLayerId,
    trigger: 'click',
    action: { type: 'gotoPage', targetPageId },
    transition: 'none',
    ...(itemIndex !== undefined ? { itemIndex } : {}),
  };
}

describe('元素级跳转：条目工具 items', () => {
  it('isItemLayer 白名单与条目数量（与渲染器约束一致）', () => {
    expect(isItemLayer({ type: 'sidebar' })).toBe(true);
    expect(isItemLayer({ type: 'tabs' })).toBe(true);
    expect(isItemLayer({ type: 'bottomTab' })).toBe(true);
    expect(isItemLayer({ type: 'list' })).toBe(true);
    expect(isItemLayer({ type: 'pagination' })).toBe(true);
    expect(isItemLayer({ type: 'button' })).toBe(false);
    expect(isItemLayer({ type: 'table' })).toBe(false);

    expect(itemCountOf({ type: 'sidebar', props: { items: 6 } })).toBe(6);
    expect(itemCountOf({ type: 'sidebar', props: {} })).toBe(5);
    expect(itemCountOf({ type: 'sidebar', props: { items: 99 } })).toBe(8); // 上限
    expect(itemCountOf({ type: 'tabs', props: { items: 4 } })).toBe(4);
    expect(itemCountOf({ type: 'bottomTab', props: {} })).toBe(4);
    expect(itemCountOf({ type: 'list', props: { itemCount: 7 } })).toBe(7);
    expect(itemCountOf({ type: 'pagination', props: { total: 20 } })).toBe(5); // 可见页码最多 5
    expect(itemCountOf({ type: 'button', props: {} })).toBe(0);
  });

  it('条目文案：labels 解析与默认回退', () => {
    expect(itemLabelsOf({ type: 'sidebar', props: { labels: '首页,订单,我的' } })).toEqual(['首页', '订单', '我的', '菜单 4', '菜单 5']);
    expect(itemLabelsOf({ type: 'sidebar', props: {} })).toEqual(['菜单 1', '菜单 2', '菜单 3', '菜单 4', '菜单 5']);
    expect(itemLabelsOf({ type: 'bottomTab', props: {} })).toEqual(['首页', '搜索', '收藏', '消息']);
    expect(itemLabelsOf({ type: 'list', props: {} })).toEqual(['列表项 1', '列表项 2', '列表项 3', '列表项 4']);
    expect(itemLabelsOf({ type: 'pagination', props: { total: 8 } })).toEqual(['第 1 页', '第 2 页', '第 3 页', '第 4 页', '第 5 页']);
    expect(itemLabelAt({ type: 'sidebar', props: {} }, 1)).toBe('菜单 2');
    // 越界回退序号
    expect(itemLabelAt({ type: 'sidebar', props: {} }, 9)).toBe('第 10 项');
  });
});

describe('元素级跳转：查找语义 interpret', () => {
  const file = createProjectFile('元素级跳转', 'mobile');
  const project = file.project;
  const home = project.pages[0];
  home.layers = [
    createLayer('rect', { x: 0, y: 0, width: 375, height: 812, name: '背景' }),
    createLayer('sidebar', { x: 0, y: 0, width: 200, height: 400, name: '侧边栏' }),
  ];
  const detail = createPage('page', 'mobile', { name: '订单详情' });
  project.pages.push(detail);
  const sidebar = home.layers[1];

  it('findInteractionOf 只取整组件级；findItemInteractionOf 取条目级；hasClickInteraction 两者都算', () => {
    project.interactions = [
      itemInteraction(sidebar.id, 0, detail.id),
      itemInteraction(sidebar.id, 2, detail.id),
    ];
    expect(findInteractionOf(project, sidebar.id)).toBeUndefined();
    expect(hasClickInteraction(project, sidebar.id)).toBe(true);
    expect(findItemInteractionOf(project, sidebar.id, 0)?.action).toEqual({ type: 'gotoPage', targetPageId: detail.id });
    expect(findItemInteractionOf(project, sidebar.id, 1)).toBeUndefined();
    expect(findItemInteractionOf(project, sidebar.id, 2)?.itemIndex).toBe(2);

    // 追加整组件级后两者共存
    project.interactions.push(itemInteraction(sidebar.id, undefined, detail.id));
    expect(findInteractionOf(project, sidebar.id)?.itemIndex).toBeUndefined();
    expect(findItemInteractionOf(project, sidebar.id, 0)?.itemIndex).toBe(0);
  });

  it('findInteractiveLayerAt：仅条目级交互的图层也算可交互命中', () => {
    project.interactions = [itemInteraction(sidebar.id, 1, detail.id)];
    // 点击落在侧边栏区域内（点在无交互的背景上层之上）
    const hit = findInteractiveLayerAt(home, 10, 20, project);
    expect(hit?.id).toBe(sidebar.id);
    // 无任何交互的图层不命中
    project.interactions = [];
    expect(findInteractiveLayerAt(home, 10, 20, project)).toBeNull();
  });
});

describe('元素级跳转：命令槽位 addInteraction', () => {
  const layerId = 'l_sb';
  const draft = (): Pick<Project, 'interactions'> => ({ interactions: [] });
  const action = { type: 'goBack' } as const;

  it('同 (sourceLayerId, itemIndex) 槽位覆盖，不同槽位共存', () => {
    const d = draft();
    createUpsertInteractionCommand(itemInteraction(layerId, 0, 'pA')).apply(d as Project);
    createUpsertInteractionCommand(itemInteraction(layerId, 1, 'pB')).apply(d as Project);
    createUpsertInteractionCommand(itemInteraction(layerId, undefined, 'pC')).apply(d as Project);
    expect(d.interactions.map((it) => it.itemIndex).sort()).toEqual([undefined, 0, 1].sort());

    // 覆盖同槽位：整组件级不冲掉条目级
    createUpsertInteractionCommand(itemInteraction(layerId, undefined, 'pD')).apply(d as Project);
    expect(d.interactions).toHaveLength(3);
    expect(d.interactions.find((it) => it.itemIndex === undefined)?.action).toEqual({ type: 'gotoPage', targetPageId: 'pD' });
    // 覆盖条目槽位：其他条目保留
    createUpsertInteractionCommand(itemInteraction(layerId, 0, 'pE')).apply(d as Project);
    expect(d.interactions.find((it) => it.itemIndex === 1)?.action).toEqual({ type: 'gotoPage', targetPageId: 'pB' });
  });

  it('remove：省略 itemIndex 只删整组件级；指定 itemIndex 只删该条目', () => {
    const d = draft();
    d.interactions = [
      itemInteraction(layerId, 0, 'pA'),
      itemInteraction(layerId, 1, 'pB'),
      itemInteraction(layerId, undefined, 'pC'),
      itemInteraction('l_other', undefined, 'pA'),
    ];
    createRemoveInteractionCommand(layerId).apply(d as Project);
    expect(d.interactions.map((it) => `${it.sourceLayerId}:${it.itemIndex ?? -1}`).sort()).toEqual(['l_other:-1', 'l_sb:0', 'l_sb:1']);

    createRemoveInteractionCommand(layerId, 0).apply(d as Project);
    expect(d.interactions.map((it) => `${it.sourceLayerId}:${it.itemIndex ?? -1}`).sort()).toEqual(['l_other:-1', 'l_sb:1']);
  });

  it('factory.createInteraction 携带 itemIndex', () => {
    const it = createInteraction(layerId, action, 3);
    expect(it.itemIndex).toBe(3);
    expect(createInteraction(layerId, action).itemIndex).toBeUndefined();
  });
});

describe('元素级跳转：schema 校验与去重', () => {
  it('(sourceLayerId, itemIndex) 二元组去重：整组件级与条目级共存，同槽位后者覆盖', () => {
    const file = createProjectFile('去重', 'mobile');
    const page = file.project.pages[0];
    const target = createPage('page', 'mobile', { name: '目标页' });
    file.project.pages.push(target);
    page.layers = [createLayer('sidebar', { name: '侧边栏' })];
    const sb = page.layers[0];
    file.project.interactions = [
      itemInteraction(sb.id, 0, target.id),
      itemInteraction(sb.id, 1, target.id),
      itemInteraction(sb.id, undefined, target.id),
      { ...itemInteraction(sb.id, 1, target.id), id: 'x_later', transition: 'slide-left' },
    ];
    const result = validateProjectFile(file);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const kept = result.file.project.interactions.filter((it) => it.sourceLayerId === sb.id);
    expect(kept.map((it) => it.itemIndex ?? -1).sort((a, b) => a - b)).toEqual([-1, 0, 1]);
    expect(kept.find((it) => it.itemIndex === 1)?.id).toBe('x_later');
  });

  it('itemIndex 非法（负数 / 非整数）→ 文件校验失败', () => {
    const file = createProjectFile('非法', 'mobile');
    const page = file.project.pages[0];
    page.layers = [createLayer('sidebar', {})];
    file.project.interactions = [{ ...itemInteraction(page.layers[0].id, 0, page.layers[0].id), itemIndex: -1 }];
    expect(validateProjectFile(file).ok).toBe(false);
    file.project.interactions = [{ ...itemInteraction(page.layers[0].id, 0, page.layers[0].id), itemIndex: 1.5 }];
    expect(validateProjectFile(file).ok).toBe(false);
  });
});

describe('元素级跳转：AI 提示词导出', () => {
  it('条目级交互输出「条目「文案」」前缀，整组件级不变', () => {
    const file = createProjectFile('导出', 'mobile');
    const project = file.project;
    const home = project.pages[0];
    home.name = '首页';
    const detail = createPage('page', 'mobile', { name: '订单详情' });
    const profile = createPage('page', 'mobile', { name: '个人中心' });
    project.pages.push(detail, profile);
    home.layers = [
      createLayer('sidebar', { name: '侧边导航', props: { labels: '首页,订单,消息,我的' } }),
      createLayer('button', { name: '确认按钮' }),
    ];
    const sidebar = home.layers[0];
    project.interactions = [
      itemInteraction(sidebar.id, 1, detail.id),
      itemInteraction(sidebar.id, 3, profile.id),
      { id: 'x_btn', sourceLayerId: home.layers[1].id, trigger: 'click', action: { type: 'gotoPage', targetPageId: detail.id }, transition: 'none' },
    ];
    const zh = buildAiPrompt(file, { scope: 'project', lang: 'zh', platform: 'mobile' });
    expect(zh).toContain('点击「侧边导航」条目「订单」→ 跳转到页面「订单详情」');
    expect(zh).toContain('点击「侧边导航」条目「我的」→ 跳转到页面「个人中心」');
    expect(zh).toContain('点击「确认按钮」→ 跳转到页面「订单详情」');
    const en = buildAiPrompt(file, { scope: 'project', lang: 'en', platform: 'web' });
    expect(en).toContain('Click "侧边导航" item "订单" -> navigate to page "订单详情"');
  });
});
