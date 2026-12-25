import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { LayerRenderer } from '../components/renderers';
import { magnetMergedIds } from '../domain/magnet';
import { isItemLayer } from '../domain/items';
import { adaptProjectForDevice, deviceOfPage } from '../domain/responsive';
import { motionDuration, themeCssVars, themeOf } from '../domain/theme';
import { tokensOf } from '../domain/tokens';
import type { DeviceKind, Layer, Page, ProjectFile, SwipeDirection } from '../domain/types';
import frameCss from './frame.css?inline';
import {
  createInitialState,
  findInteractionOf,
  findInteractiveLayerAt,
  findItemInteractionOf,
  hasClickInteraction,
  nextState,
  swipeTarget,
  swipeTransition,
} from './interpret';
import type { RuntimeState } from './interpret';

let frameStyleInjected = false;

function ensureFrameStyle(): void {
  if (frameStyleInjected || typeof document === 'undefined') return;
  frameStyleInjected = true;
  if (document.querySelector('style[data-lproto-frame]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-lproto-frame', 'true');
  style.textContent = frameCss;
  document.head.appendChild(style);
}

export const PHONE_BEZEL = 12;
export const PAD_BEZEL = 16;
export const PC_CHROME_HEIGHT = 64;

/** 设备外壳尺寸：手机 / 平板为 画板 + 边框；PC 为浏览器窗口（顶部 64px 标签 + 地址栏） */
function frameMetrics(device: DeviceKind, frameW: number, frameH: number): { outerW: number; outerH: number } {
  if (device === 'phone') return { outerW: frameW + PHONE_BEZEL * 2, outerH: frameH + PHONE_BEZEL * 2 };
  if (device === 'pad') return { outerW: frameW + PAD_BEZEL * 2, outerH: frameH + PAD_BEZEL * 2 };
  return { outerW: frameW, outerH: frameH + PC_CHROME_HEIGHT };
}

/** 按可用空间自适应缩放（不超过 1）：宽 - 48，高 - 96（为顶部提示条留空间） */
function useFitScale(width: number, height: number): number {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const compute = (): void => {
      if (typeof window === 'undefined') return;
      const next = Math.min(1, (window.innerWidth - 48) / width, (window.innerHeight - 96) / height);
      setScale(Math.max(0.15, Math.round(next * 1000) / 1000));
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, [width, height]);
  return scale;
}

const SWIPE_THRESHOLD = 60;
const SWIPE_DOMINANCE = 1.4;

interface SwipeDrag {
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  moved: boolean;
}

export interface PreviewAppProps {
  /** 运行时只接收一份工程快照，不读取编辑器 store */
  file: ProjectFile;
  /**
   * 预览设备覆盖（编辑器预览工具条用）：
   * null/undefined = 跟随每个页面自身设备（手机 / 平板 / PC）；
   * 指定 phone / pad / pc = 以该设备尺寸与外壳预览全部页面（纯展示，不改数据）。
   */
  previewDevice?: DeviceKind | null;
  /** 初始页面 id（编辑器预览传当前页；弹窗页或无效 id 回退到第一个普通页面） */
  initialPageId?: string;
}

/**
 * 预览运行时：设备外壳（手机 / 平板 / PC 浏览器）+ 页面切换 + 弹窗叠加
 * + M3 转场动画 + 滑动交互 + 组件状态反馈。
 * 编辑器预览与离线演示包共用同一组件。
 */
export function PreviewApp({ file, previewDevice = null, initialPageId }: PreviewAppProps) {
  ensureFrameStyle();
  const adapted = useMemo(
    () => (previewDevice ? adaptProjectForDevice(file, previewDevice) : file),
    [file, previewDevice],
  );
  const project = adapted.project;
  const assets = adapted.assets;
  const theme = themeOf(project);
  const tokens = tokensOf(project);
  const motionMs = motionDuration(theme);
  const [state, setState] = useState<RuntimeState>(() => createInitialState(project, initialPageId));
  /** 预设组件内部状态（Tab 选中、折叠展开、开关勾选、弹窗开关等），仅存在于预览运行时 */
  const [overrides, setOverrides] = useState<Record<string, Record<string, unknown>>>({});
  const [hovered, setHovered] = useState<string | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [swipe, setSwipe] = useState<{ dx: number; dy: number } | null>(null);
  const swipeRef = useRef<SwipeDrag | null>(null);
  const suppressClickRef = useRef(false);

  const currentPage = useMemo<Page | undefined>(() => {
    const pages = project.pages;
    return pages.find((p) => p.id === state.currentPageId) ?? pages.find((p) => p.kind === 'page') ?? pages[0];
  }, [project, state.currentPageId]);

  const mergedIds = useMemo(() => magnetMergedIds(currentPage?.layers ?? []), [currentPage?.layers]);

  const frameW = currentPage?.artboard.width ?? 0;
  const frameH = currentPage?.artboard.height ?? 0;
  const frameDevice: DeviceKind = previewDevice ?? (currentPage ? deviceOfPage(currentPage, project) : 'phone');
  const { outerW, outerH } = frameMetrics(frameDevice, frameW, frameH);
  const scale = useFitScale(outerW || 1, outerH || 1);

  if (!currentPage) return null;

  const apply = (action: Parameters<typeof nextState>[1], transition: Parameters<typeof nextState>[3] = 'none'): void => {
    setState((prev) => nextState(prev, action, project, transition));
    setSwipe(null);
    setHovered(null);
    setPressed(null);
  };

  const pointInPage = (e: MouseEvent<HTMLDivElement>, page: Page): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: ((e.clientX - rect.left) / rect.width) * page.artboard.width,
        y: ((e.clientY - rect.top) / rect.height) * page.artboard.height,
      };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const setLayerOverride = (layerId: string, patch: Record<string, unknown>): void => {
    setOverrides((prev) => ({ ...prev, [layerId]: { ...(prev[layerId] ?? {}), ...patch } }));
  };

  /**
   * 解析点击的真实目标元素。
   * 页面容器在 pointerdown 时 setPointerCapture，真实鼠标点击的 click 事件目标会变成容器本身，
   * 此时用坐标命中真实条目 / 图层（合成事件不受影响，直接返回 e.target）。
   */
  const resolveClickTarget = (e: MouseEvent<HTMLDivElement>): Element | null => {
    const direct = e.target instanceof Element ? e.target : null;
    if (direct?.closest('[data-layer-id],[data-item-index],[data-tab-index],[data-page-index]')) return direct;
    // jsdom 等环境无 elementFromPoint：守卫后退回直接目标
    if (typeof document.elementFromPoint === 'function') {
      const atPoint = document.elementFromPoint(e.clientX, e.clientY);
      if (atPoint instanceof Element) return atPoint;
    }
    return direct;
  };

  /** 预设组件交互：无需在交互面板配置，预览与离线演示包中直接可用。 */
  const handlePresetClick = (el: Element | null, layer: Layer): boolean => {
    if (!el) return false;
    const props: Record<string, unknown> = { ...layer.props, ...(overrides[layer.id] ?? {}) };
    if (props.disabled === true) return true;

    const tabEl = el.closest<HTMLElement>('[data-tab-index]');
    if ((layer.type === 'tabs' || layer.type === 'bottomTab') && tabEl) {
      const idx = Number(tabEl.dataset.tabIndex);
      if (Number.isInteger(idx) && idx >= 0) {
        setLayerOverride(layer.id, { activeIndex: idx });
        return true;
      }
    }
    const itemEl = el.closest<HTMLElement>('[data-item-index]');
    if (layer.type === 'sidebar' && itemEl) {
      const idx = Number(itemEl.dataset.itemIndex);
      if (Number.isInteger(idx) && idx >= 0) {
        setLayerOverride(layer.id, { activeIndex: idx });
        return true;
      }
    }
    const pageEl = el.closest<HTMLElement>('[data-page-index]');
    if (layer.type === 'pagination' && pageEl) {
      const num = Number(pageEl.dataset.pageIndex);
      if (Number.isInteger(num) && num >= 1) {
        setLayerOverride(layer.id, { current: num });
        return true;
      }
    }
    if (layer.type === 'collapse' && el.closest('[data-collapse-toggle]')) {
      setLayerOverride(layer.id, { expanded: !(props.expanded !== false) });
      return true;
    }
    if (layer.type === 'switch' || layer.type === 'checkbox') {
      const current = typeof props.checked === 'boolean' ? props.checked : layer.type === 'switch';
      setLayerOverride(layer.id, { checked: !current });
      return true;
    }
    if (layer.type === 'radio') {
      setLayerOverride(layer.id, { checked: true });
      return true;
    }
    if (layer.type === 'modal') {
      if (el.closest('[data-modal-close], [data-modal-cancel], [data-modal-confirm]')) {
        setLayerOverride(layer.id, { open: false });
        return true;
      }
      if (el.closest('[data-modal-reopen]')) {
        setLayerOverride(layer.id, { open: true });
        return true;
      }
    }
    return false;
  };

  /** 从点击目标解析条目索引：分页页码从 1 开始，统一换算为 0 基索引。 */
  const itemIndexFromEvent = (el: Element | null, layer: Layer): number | undefined => {
    if (!el || !isItemLayer(layer)) return undefined;
    const itemEl = el.closest<HTMLElement>('[data-item-index],[data-tab-index],[data-page-index]');
    if (!itemEl) return undefined;
    const raw = itemEl.dataset.itemIndex ?? itemEl.dataset.tabIndex ?? itemEl.dataset.pageIndex;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) return undefined;
    return layer.type === 'pagination' ? n - 1 : n;
  };

  const handleClick = (page: Page) => (e: MouseEvent<HTMLDivElement>): void => {
    e.stopPropagation();
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const target = resolveClickTarget(e);
    const layerEl = target?.closest<HTMLElement>('[data-layer-id]');
    const layerId = layerEl?.dataset.layerId;
    const layer = layerId ? page.layers.find((l) => l.id === layerId) : undefined;
    // 条目级跳转优先于预设切换：命中已配置的条目交互时直接执行。
    if (layer) {
      const idx = itemIndexFromEvent(target, layer);
      const itemInteraction = idx !== undefined ? findItemInteractionOf(project, layer.id, idx) : undefined;
      if (itemInteraction) {
        apply(itemInteraction.action, itemInteraction.transition ?? 'none');
        return;
      }
    }
    if (layer && handlePresetClick(target, layer)) {
      setFocused(layer.type === 'input' || layer.type === 'textarea' || layer.type === 'select' ? layer.id : null);
      return;
    }
    if (layer) {
      setFocused(layer.type === 'input' || layer.type === 'textarea' || layer.type === 'select' ? layer.id : null);
    }
    const { x, y } = pointInPage(e, page);
    const hit = findInteractiveLayerAt(page, x, y, project);
    const interaction = hit ? findInteractionOf(project, hit.id) : undefined;
    if (interaction) apply(interaction.action, interaction.transition ?? 'none');
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return;
    swipeRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = swipeRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
    drag.dx = dx;
    drag.dy = dy;
    if (drag.moved) setSwipe({ dx, dy });
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = swipeRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    swipeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setSwipe(null);
    setPressed(null);
    if (!drag.moved) return;
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 60);
    const horizontal = Math.abs(drag.dx) > Math.abs(drag.dy) * SWIPE_DOMINANCE;
    const vertical = Math.abs(drag.dy) > Math.abs(drag.dx) * SWIPE_DOMINANCE;
    let direction: SwipeDirection | null = null;
    if (horizontal && Math.abs(drag.dx) > SWIPE_THRESHOLD) direction = drag.dx < 0 ? 'left' : 'right';
    else if (vertical && Math.abs(drag.dy) > SWIPE_THRESHOLD) direction = drag.dy < 0 ? 'up' : 'down';
    if (!direction) return;
    const targetId = swipeTarget(currentPage, direction);
    if (!targetId) return;
    const target = project.pages.find((p) => p.id === targetId && p.kind === 'page');
    if (!target) return;
    apply({ type: 'gotoPage', targetPageId: target.id }, swipeTransition(direction));
  };

  const renderLayers = (page: Page) => {
    const groups = new Map(page.layers.filter((l) => l.type === 'group').map((l) => [l.id, l]));
    return page.layers.map((layer) => {
      if (layer.type === 'group') return null;
      const group = layer.parentId ? groups.get(layer.parentId) : undefined;
      if (!layer.visible || group?.visible === false) return null;
      const interactive = hasClickInteraction(project, layer.id);
      const override = overrides[layer.id];
      const base: Layer = mergedIds.has(layer.id) ? { ...layer, style: { ...layer.style, radius: 0 } } : layer;
      const rendered: Layer = override ? { ...base, props: { ...base.props, ...override } } : base;
      const stateName = pressed === layer.id ? 'pressed' : focused === layer.id ? 'focus' : hovered === layer.id ? 'hover' : undefined;
      return (
        <div
          key={layer.id}
          data-layer-id={layer.id}
          data-layer-name={layer.name}
          data-layer-type={layer.type}
          data-interactive={interactive ? 'true' : undefined}
          className={interactive ? 'lp-layer lp-layer--interactive' : 'lp-layer'}
          onPointerEnter={() => setHovered(layer.id)}
          onPointerLeave={() => {
            setHovered((id) => (id === layer.id ? null : id));
            setPressed((id) => (id === layer.id ? null : id));
          }}
          onPointerDown={() => setPressed(layer.id)}
          onPointerUp={() => setPressed((id) => (id === layer.id ? null : id))}
          style={{
            width: layer.width,
            height: layer.height,
            transform: `translate(${layer.x}px, ${layer.y}px)`,
            opacity: (layer.style.opacity ?? 100) / 100,
            transition: `opacity ${motionMs}ms var(--lp-ease, cubic-bezier(.2,0,0,1))`,
          }}
        >
          <LayerRenderer
            layer={rendered}
            styleMode={project.styleMode}
            assets={assets}
            tokens={tokens}
            state={stateName}
          />
        </div>
      );
    });
  };

  const frameClass = frameDevice === 'pc' ? 'lp-pc' : `lp-device lp-device--${frameDevice}`;
  const animClass = `lp-anim lp-anim--${state.transition ?? 'none'}`;
  const animKey = `${currentPage.id}:${state.transitionSeq ?? 0}`;
  const swipeStyle: CSSProperties | undefined = swipe
    ? { transform: `translate(${swipe.dx}px, ${swipe.dy}px)`, transition: 'none' }
    : { transform: 'translate(0px, 0px)', transition: `transform ${motionMs}ms var(--lp-ease, cubic-bezier(.2,0,0,1))` };

  return (
    <div
      className="lp-preview"
      data-preview-device={frameDevice}
      data-theme-mode={theme.mode}
      style={themeCssVars(theme) as CSSProperties}
    >
      <div className="lp-stage" data-testid="lp-stage" style={{ width: outerW * scale, height: outerH * scale }}>
        <div
          className={frameClass}
          data-testid="lp-frame"
          data-frame-device={frameDevice}
          style={{ width: outerW, height: outerH, transform: `scale(${scale})` }}
        >
          {frameDevice === 'pc' ? (
            <div className="lp-pc__bar" data-testid="lp-pc-bar">
              <div className="lp-pc__tabs">
                <span className="lp-pc__tab">
                  <i className="lp-pc__tab-icon" />
                  <span className="lp-pc__tab-name">{currentPage.name}</span>
                </span>
                <span className="lp-pc__tab-add">+</span>
              </div>
              <div className="lp-pc__toolbar">
                <span className="lp-pc__dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="lp-pc__nav">‹</span>
                <span className="lp-pc__nav">›</span>
                <span className="lp-pc__url">{project.name} · 原型草图预览</span>
              </div>
            </div>
          ) : (
            <div className={frameDevice === 'pad' ? 'lp-pad__camera' : 'lp-notch'} />
          )}
          <div className="lp-screen" data-testid="lp-screen" style={{ background: tokens.colors.surface }}>
            <div className="lp-page-anim" key={animKey} data-transition={state.transition ?? 'none'}>
              <div
                className={animClass}
                style={{
                  position: 'absolute',
                  inset: 0,
                  animationDuration: motionMs > 0 && state.transition !== 'none' ? `${motionMs}ms` : '0ms',
                }}
              >
                <div
                  className="lp-layers"
                  data-testid="lp-page"
                  data-page-id={currentPage.id}
                  style={{ ...swipeStyle, background: tokens.colors.surface }}
                  onClick={handleClick(currentPage)}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                >
                  {renderLayers(currentPage)}
                </div>
              </div>
            </div>

            {state.popupStack.map((popupId) => {
              const popup = project.pages.find((p) => p.id === popupId);
              if (!popup) return null;
              return (
                <div key={popupId} className="lp-popup-root" data-testid="lp-popup-root" data-popup-id={popupId}>
                  <div
                    className="lp-overlay"
                    data-testid="popup-overlay"
                    onClick={(e) => {
                      e.stopPropagation();
                      apply({ type: 'closePopup' });
                    }}
                  />
                  <div
                    className="lp-popup"
                    data-testid="lp-popup"
                    style={{ width: popup.artboard.width, height: popup.artboard.height, animationDuration: `${motionMs}ms` }}
                    onClick={handleClick(popup)}
                  >
                    <div className="lp-popup__layers">{renderLayers(popup)}</div>
                  </div>
                </div>
              );
            })}

            {frameDevice === 'phone' || frameDevice === 'pad' ? (
              <>
                <div className="lp-statusbar" aria-hidden="true">
                  <span className="lp-statusbar__time">9:41</span>
                  <span className="lp-statusbar__icons">
                    <svg width="15" height="10" viewBox="0 0 15 10" fill="currentColor">
                      <rect x="0" y="7" width="2.4" height="3" rx="0.6" />
                      <rect x="4" y="5" width="2.4" height="5" rx="0.6" />
                      <rect x="8" y="3" width="2.4" height="7" rx="0.6" />
                      <rect x="12" y="0" width="2.4" height="10" rx="0.6" opacity="0.4" />
                    </svg>
                    <svg width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.3">
                      <path d="M1 3.2a9 9 0 0 1 12 0M3.2 5.6a5.6 5.6 0 0 1 7.6 0" strokeLinecap="round" />
                      <circle cx="7" cy="8.4" r="1.1" fill="currentColor" stroke="none" />
                    </svg>
                    <svg width="20" height="10" viewBox="0 0 20 10" fill="none">
                      <rect x="0.5" y="0.5" width="16" height="9" rx="2" stroke="currentColor" opacity="0.5" />
                      <rect x="2" y="2" width="12" height="6" rx="1" fill="currentColor" />
                      <rect x="17.5" y="3" width="2" height="4" rx="1" fill="currentColor" opacity="0.5" />
                    </svg>
                  </span>
                </div>
                <div className="lp-homebar" aria-hidden="true" />
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
