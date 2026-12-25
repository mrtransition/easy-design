import { firstPageId } from '../domain/queries';
import type { Action, Interaction, Layer, Page, Project, SwipeDirection, TransitionKind } from '../domain/types';

export interface RuntimeState {
  currentPageId: string;
  pageStack: string[]; // 页面历史，用于 goBack
  popupStack: string[]; // 弹窗叠加栈
  /** 最近一次转场（预览层用于播放动画） */
  transition?: TransitionKind;
  /** 转场序号：每次导航自增，用作动画重放 key */
  transitionSeq?: number;
  /** 与 pageStack 平行的前进转场，goBack 时反向播放 */
  forwardTransitions?: TransitionKind[];
}

export function createInitialState(model: Project, initialPageId?: string): RuntimeState {
  // 编辑器预览优先从当前编辑的普通页面开始；弹窗页或无效 id 回退到第一个普通页面
  const preferred = initialPageId
    ? model.pages.find((p) => p.id === initialPageId && p.kind === 'page')
    : undefined;
  return {
    currentPageId: preferred?.id ?? firstPageId(model) ?? '',
    pageStack: [],
    popupStack: [],
    transition: 'none',
    transitionSeq: 0,
    forwardTransitions: [],
  };
}

/** 转场反向：左右 / 上下互换，淡入与缩放保持自身（返回时反向播放） */
export function reverseTransition(kind: TransitionKind): TransitionKind {
  switch (kind) {
    case 'slide-left':
      return 'slide-right';
    case 'slide-right':
      return 'slide-left';
    case 'slide-up':
      return 'slide-down';
    case 'slide-down':
      return 'slide-up';
    default:
      return kind;
  }
}

/** 滑动方向 → 转场：内容跟随手指方向反向滑出 */
export function swipeTransition(direction: SwipeDirection): TransitionKind {
  if (direction === 'left') return 'slide-left';
  if (direction === 'right') return 'slide-right';
  if (direction === 'up') return 'slide-up';
  return 'slide-down';
}

/** 页面在指定滑动方向上的目标页（未配置返回 undefined） */
export function swipeTarget(page: Page, direction: SwipeDirection): string | undefined {
  return page.swipeInteractions?.[direction];
}

/**
 * 交互解释器（纯函数 + 状态机，不读写 DOM、不抛异常）。
 * - gotoPage：pageStack.push(currentPageId)，currentPageId = target，popupStack 清空
 * - openPopup：popupStack.push(target)；同一弹窗重复打开不重复入栈（置顶）
 * - closePopup：带 target 则移除该 id，否则 pop 栈顶；栈空时无操作
 * - goBack：pageStack.pop() 作为新 currentPageId，栈空时无操作
 * 非法 target 一律返回原 state。transition 只影响返回的动画字段，不改变数据。
 */
export function nextState(
  state: RuntimeState,
  action: Action,
  model: Project,
  transition: TransitionKind = 'none',
): RuntimeState {
  const findPage = (id: string): Page | undefined => model.pages.find((p) => p.id === id);
  const current = findPage(state.currentPageId);
  const seq = (state.transitionSeq ?? 0) + 1;

  switch (action.type) {
    case 'gotoPage': {
      const target = findPage(action.targetPageId);
      if (!target || target.kind !== 'page') return state;
      if (!current) return state;
      return {
        currentPageId: target.id,
        pageStack: [...state.pageStack, state.currentPageId],
        popupStack: [],
        transition,
        transitionSeq: seq,
        forwardTransitions: [...(state.forwardTransitions ?? []), transition],
      };
    }
    case 'openPopup': {
      const target = findPage(action.targetPageId);
      if (!target || target.kind !== 'popup') return state;
      if (!current) return state;
      const rest = state.popupStack.filter((id) => id !== target.id);
      return { ...state, popupStack: [...rest, target.id], transition: transition === 'none' ? 'zoom' : transition, transitionSeq: seq };
    }
    case 'closePopup': {
      if (state.popupStack.length === 0) return state;
      if (action.targetPageId !== undefined) {
        const target = findPage(action.targetPageId);
        if (!target || target.kind !== 'popup') return state;
        if (!state.popupStack.includes(target.id)) return state;
        return {
          ...state,
          popupStack: state.popupStack.filter((id) => id !== target.id),
          transition: transition === 'none' ? 'zoom' : transition,
          transitionSeq: seq,
        };
      }
      return {
        ...state,
        popupStack: state.popupStack.slice(0, -1),
        transition: transition === 'none' ? 'zoom' : transition,
        transitionSeq: seq,
      };
    }
    case 'goBack': {
      if (state.pageStack.length === 0) return state;
      const prevId = state.pageStack[state.pageStack.length - 1];
      const prev = findPage(prevId);
      if (!prev || prev.kind !== 'page') return state;
      const forwards = state.forwardTransitions ?? [];
      const last = forwards[forwards.length - 1] ?? 'none';
      return {
        ...state,
        currentPageId: prevId,
        pageStack: state.pageStack.slice(0, -1),
        transition: reverseTransition(last),
        transitionSeq: seq,
        forwardTransitions: forwards.slice(0, -1),
      };
    }
    default:
      return state;
  }
}

/** 整组件级交互（无 itemIndex）：面板配置与几何命中共用。 */
export function findInteractionOf(model: Project, layerId: string): Interaction | undefined {
  return model.interactions.find((it) => it.sourceLayerId === layerId && it.trigger === 'click' && it.itemIndex === undefined);
}

/** 条目级交互：命中返回该条目绑定的交互。 */
export function findItemInteractionOf(model: Project, layerId: string, itemIndex: number): Interaction | undefined {
  return model.interactions.find((it) => it.sourceLayerId === layerId && it.trigger === 'click' && it.itemIndex === itemIndex);
}

/** 图层是否绑定了任意 click 交互（整组件级或任一条目级）。 */
export function hasClickInteraction(model: Project, layerId: string): boolean {
  return model.interactions.some((it) => it.sourceLayerId === layerId && it.trigger === 'click');
}

/**
 * 预览点击命中：从最上层图层向下找，第一个包含点击坐标且绑定了任意 click 交互（整组件级或条目级）的图层。
 * （上层未绑定交互的图层不阻挡下层可交互元素，等价于「冒泡链上第一个绑定交互的元素」）
 */
export function findInteractiveLayerAt(page: Page, x: number, y: number, model: Project): Layer | null {
  const groups = new Map(page.layers.filter((l) => l.type === 'group').map((l) => [l.id, l]));
  for (let i = page.layers.length - 1; i >= 0; i -= 1) {
    const layer = page.layers[i];
    if (layer.type === 'group' || !layer.visible) continue;
    const group = layer.parentId ? groups.get(layer.parentId) : undefined;
    if (group && (group.visible === false || group.locked === true)) continue;
    if (x < layer.x || y < layer.y || x > layer.x + layer.width || y > layer.y + layer.height) continue;
    if (hasClickInteraction(model, layer.id)) return layer;
  }
  return null;
}
