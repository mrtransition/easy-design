import { firstPageId } from '../domain/queries';
import type { Action, Interaction, Layer, Page, Project } from '../domain/types';

export interface RuntimeState {
  currentPageId: string;
  pageStack: string[]; // 页面历史，用于 goBack
  popupStack: string[]; // 弹窗叠加栈
}

export function createInitialState(model: Project): RuntimeState {
  return { currentPageId: firstPageId(model) ?? '', pageStack: [], popupStack: [] };
}

/**
 * 交互解释器（纯函数 + 状态机，不读写 DOM、不抛异常）。
 * - gotoPage：pageStack.push(currentPageId)，currentPageId = target，popupStack 清空
 * - openPopup：popupStack.push(target)；同一弹窗重复打开不重复入栈（置顶）
 * - closePopup：带 target 则移除该 id，否则 pop 栈顶；栈空时无操作
 * - goBack：pageStack.pop() 作为新 currentPageId，栈空时无操作
 * 非法 target 一律返回原 state。
 */
export function nextState(state: RuntimeState, action: Action, model: Project): RuntimeState {
  const findPage = (id: string): Page | undefined => model.pages.find((p) => p.id === id);
  const current = findPage(state.currentPageId);

  switch (action.type) {
    case 'gotoPage': {
      const target = findPage(action.targetPageId);
      if (!target || target.kind !== 'page') return state;
      if (!current) return state;
      return {
        currentPageId: target.id,
        pageStack: [...state.pageStack, state.currentPageId],
        popupStack: [],
      };
    }
    case 'openPopup': {
      const target = findPage(action.targetPageId);
      if (!target || target.kind !== 'popup') return state;
      if (!current) return state;
      const rest = state.popupStack.filter((id) => id !== target.id);
      return { ...state, popupStack: [...rest, target.id] };
    }
    case 'closePopup': {
      if (state.popupStack.length === 0) return state;
      if (action.targetPageId !== undefined) {
        const target = findPage(action.targetPageId);
        if (!target || target.kind !== 'popup') return state;
        if (!state.popupStack.includes(target.id)) return state;
        return { ...state, popupStack: state.popupStack.filter((id) => id !== target.id) };
      }
      return { ...state, popupStack: state.popupStack.slice(0, -1) };
    }
    case 'goBack': {
      if (state.pageStack.length === 0) return state;
      const prevId = state.pageStack[state.pageStack.length - 1];
      const prev = findPage(prevId);
      if (!prev || prev.kind !== 'page') return state;
      return { ...state, currentPageId: prevId, pageStack: state.pageStack.slice(0, -1) };
    }
    default:
      return state;
  }
}

export function findInteractionOf(model: Project, layerId: string): Interaction | undefined {
  return model.interactions.find((it) => it.sourceLayerId === layerId && it.trigger === 'click');
}

/**
 * 预览点击命中：从最上层图层向下找，第一个包含点击坐标且绑定了 click 交互的图层。
 * （上层未绑定交互的图层不阻挡下层可交互元素，等价于「冒泡链上第一个绑定交互的元素」）
 */
export function findInteractiveLayerAt(page: Page, x: number, y: number, model: Project): Layer | null {
  for (let i = page.layers.length - 1; i >= 0; i -= 1) {
    const layer = page.layers[i];
    if (!layer.visible) continue;
    if (x < layer.x || y < layer.y || x > layer.x + layer.width || y > layer.y + layer.height) continue;
    if (findInteractionOf(model, layer.id)) return layer;
  }
  return null;
}