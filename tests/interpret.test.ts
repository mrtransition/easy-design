import { describe, expect, it } from 'vitest';
import { createLayer, createPage } from '../src/domain/factory';
import type { Interaction, Page, Project } from '../src/domain/types';
import {
  createInitialState,
  findInteractiveLayerAt,
  findInteractionOf,
  nextState,
} from '../src/runtime/interpret';
import type { RuntimeState } from '../src/runtime/interpret';

function model(): Project {
  const pA: Page = { ...createPage('page', 'mobile', { name: 'A' }), id: 'pA' };
  const pB: Page = { ...createPage('page', 'mobile', { name: 'B' }), id: 'pB' };
  const pC: Page = { ...createPage('page', 'mobile', { name: 'C' }), id: 'pC' };
  const popup1: Page = { ...createPage('popup', 'mobile', { name: '弹窗1' }), id: 'pP1' };
  const popup2: Page = { ...createPage('popup', 'mobile', { name: '弹窗2' }), id: 'pP2' };
  const interactions: Interaction[] = [];
  return {
    id: 'prj_test',
    name: 'test',
    artboardType: 'mobile',
    styleMode: 'hifi',
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
    pages: [pA, pB, pC, popup1, popup2],
    interactions,
  };
}

const start: RuntimeState = { currentPageId: 'pA', pageStack: [], popupStack: [] };

describe('T09 交互解释器 interpret（纯函数 + 状态机）', () => {
  it('createInitialState 取第一个普通页面（跳过弹窗）', () => {
    const m = model();
    const popupFirst: Project = { ...m, pages: [m.pages[3], m.pages[0], m.pages[1]] };
    expect(createInitialState(popupFirst).currentPageId).toBe('pA');
    expect(createInitialState(popupFirst).popupStack).toEqual([]);
  });

  it('gotoPage：pageStack 压入当前页、currentPageId 指向目标、popupStack 清空', () => {
    const m = model();
    const opened = nextState(start, { type: 'openPopup', targetPageId: 'pP1' }, m);
    expect(opened.popupStack).toEqual(['pP1']);
    const next = nextState(opened, { type: 'gotoPage', targetPageId: 'pB' }, m);
    expect(next.currentPageId).toBe('pB');
    expect(next.pageStack).toEqual(['pA']);
    expect(next.popupStack).toEqual([]);
    // 不修改原 state
    expect(start).toEqual({ currentPageId: 'pA', pageStack: [], popupStack: [] });
    // 继续 goto 形成页面栈
    const third = nextState(next, { type: 'gotoPage', targetPageId: 'pC' }, m);
    expect(third.pageStack).toEqual(['pA', 'pB']);
  });

  it('gotoPage 目标为弹窗或不存在 → 返回原 state（同一引用）', () => {
    const m = model();
    expect(nextState(start, { type: 'gotoPage', targetPageId: 'pP1' }, m)).toBe(start);
    expect(nextState(start, { type: 'gotoPage', targetPageId: 'p_missing' }, m)).toBe(start);
  });

  it('openPopup：入栈；同一弹窗重复打开不重复入栈而是置顶', () => {
    const m = model();
    const s1 = nextState(start, { type: 'openPopup', targetPageId: 'pP1' }, m);
    expect(s1.popupStack).toEqual(['pP1']);
    const s2 = nextState(s1, { type: 'openPopup', targetPageId: 'pP2' }, m);
    expect(s2.popupStack).toEqual(['pP1', 'pP2']);
    const s3 = nextState(s2, { type: 'openPopup', targetPageId: 'pP1' }, m);
    expect(s3.popupStack).toEqual(['pP2', 'pP1']);
    expect(s3.popupStack.filter((id) => id === 'pP1')).toHaveLength(1);
    // 重复打开最顶部的弹窗：状态不变（内容相同）
    const s4 = nextState(s3, { type: 'openPopup', targetPageId: 'pP1' }, m);
    expect(s4.popupStack).toEqual(['pP2', 'pP1']);
  });

  it('openPopup 目标为普通页面或不存在 → 原 state', () => {
    const m = model();
    expect(nextState(start, { type: 'openPopup', targetPageId: 'pB' }, m)).toBe(start);
    expect(nextState(start, { type: 'openPopup', targetPageId: 'p_missing' }, m)).toBe(start);
  });

  it('closePopup：无 target 关闭栈顶；带 target 移除指定 id；栈空 / 不存在 → 原 state', () => {
    const m = model();
    // 栈空
    expect(nextState(start, { type: 'closePopup' }, m)).toBe(start);
    expect(nextState(start, { type: 'closePopup', targetPageId: 'pP1' }, m)).toBe(start);

    const s1 = nextState(start, { type: 'openPopup', targetPageId: 'pP1' }, m);
    const s2 = nextState(s1, { type: 'openPopup', targetPageId: 'pP2' }, m);

    const top = nextState(s2, { type: 'closePopup' }, m);
    expect(top.popupStack).toEqual(['pP1']);

    const specific = nextState(s2, { type: 'closePopup', targetPageId: 'pP1' }, m);
    expect(specific.popupStack).toEqual(['pP2']);

    // target 不在栈中 / 非法 target
    expect(nextState(s2, { type: 'closePopup', targetPageId: 'p_missing' }, m)).toBe(s2);
    expect(nextState(s2, { type: 'closePopup', targetPageId: 'pB' }, m)).toBe(s2);
    const onlyOne = nextState(s1, { type: 'closePopup', targetPageId: 'pP2' }, m);
    expect(onlyOne).toBe(s1);
  });

  it('goBack：弹出页面栈返回上一页；空栈安全（原 state）', () => {
    const m = model();
    expect(nextState(start, { type: 'goBack' }, m)).toBe(start);
    const sB = nextState(start, { type: 'gotoPage', targetPageId: 'pB' }, m);
    const sC = nextState(sB, { type: 'gotoPage', targetPageId: 'pC' }, m);
    const back1 = nextState(sC, { type: 'goBack' }, m);
    expect(back1.currentPageId).toBe('pB');
    expect(back1.pageStack).toEqual(['pA']);
    const back2 = nextState(back1, { type: 'goBack' }, m);
    expect(back2.currentPageId).toBe('pA');
    expect(back2.pageStack).toEqual([]);
    // 再返回一次无操作
    expect(nextState(back2, { type: 'goBack' }, m)).toBe(back2);
  });

  it('非法 target 一律返回原 state，不抛异常', () => {
    const m = model();
    const states: RuntimeState[] = [
      start,
      { currentPageId: 'pA', pageStack: [], popupStack: ['pP1'] },
      nextState(start, { type: 'gotoPage', targetPageId: 'pB' }, m),
    ];
    const actions = [
      { type: 'gotoPage', targetPageId: 'ghost' },
      { type: 'openPopup', targetPageId: 'ghost' },
      { type: 'closePopup', targetPageId: 'ghost' },
      { type: 'gotoPage', targetPageId: 'pP1' },
      { type: 'openPopup', targetPageId: 'pB' },
    ] as const;
    for (const state of states) {
      for (const action of actions) {
        expect(() => nextState(state, action, m)).not.toThrow();
        expect(nextState(state, action, m)).toBe(state);
      }
    }
    // 当前页不存在的脏状态：所有动作都安全返回原 state
    const broken: RuntimeState = { currentPageId: 'ghost', pageStack: [], popupStack: [] };
    expect(nextState(broken, { type: 'gotoPage', targetPageId: 'pB' }, m)).toBe(broken);
    expect(nextState(broken, { type: 'openPopup', targetPageId: 'pP1' }, m)).toBe(broken);
  });

  it('点击命中：第一个包含点击坐标且绑定 click 交互的图层（上层未绑定交互的元素不阻挡下层）', () => {
    const m = model();
    const button = createLayer('button', { x: 20, y: 100, width: 120, height: 40, name: '覆盖层下的按钮' });
    const label = createLayer('text', { x: 30, y: 105, width: 80, height: 24, name: '按钮上的文字' });
    const page = { ...m.pages[0], layers: [button, label] };
    m.pages[0] = page;
    m.interactions.push({ id: 'x_1', sourceLayerId: button.id, trigger: 'click', action: { type: 'goBack' } });

    // 点在文字上（文字无交互）→ 穿透到下层按钮
    const hit = findInteractiveLayerAt(page, 50, 115, m);
    expect(hit?.id).toBe(button.id);
    expect(findInteractionOf(m, button.id)?.action).toEqual({ type: 'goBack' });
    // 点在按钮范围之外 → 无命中
    expect(findInteractiveLayerAt(page, 10, 10, m)).toBeNull();
    expect(findInteractiveLayerAt(page, 20, 100, m)?.id).toBe(button.id);
    // 隐藏的交互图层不命中
    page.layers[0] = { ...button, visible: false };
    expect(findInteractiveLayerAt(page, 50, 115, m)).toBeNull();
  });
});