import { useEffect, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { LayerRenderer } from '../components/renderers';
import { adaptProjectForDevice, deviceOfPage } from '../domain/responsive';
import { tokensOf } from '../domain/tokens';
import type { DeviceKind, Layer, Page, ProjectFile } from '../domain/types';
import frameCss from './frame.css?inline';
import { createInitialState, findInteractionOf, findInteractiveLayerAt, nextState } from './interpret';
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
export const PC_CHROME_HEIGHT = 40;

/** 设备外壳尺寸：手机 / 平板为 画板 + 边框；PC 为浏览器窗口（顶部 40px 标题栏） */
export function frameMetrics(device: DeviceKind, frameW: number, frameH: number): { outerW: number; outerH: number } {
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

export interface PreviewAppProps {
  /** 运行时只接收一份工程快照，不读取编辑器 store */
  file: ProjectFile;
  /**
   * 预览设备覆盖（编辑器预览工具条用）：
   * null/undefined = 跟随每个页面自身设备（手机 / 平板 / PC）；
   * 指定 phone / pad / pc = 以该设备尺寸与外壳预览全部页面（纯展示，不改数据）。
   */
  previewDevice?: DeviceKind | null;
}

/**
 * 预览运行时：设备外壳（手机 / 平板 / PC 浏览器）+ 页面切换 + 弹窗叠加。
 * 编辑器预览与离线演示包共用同一组件。
 */
export function PreviewApp({ file, previewDevice = null }: PreviewAppProps) {
  ensureFrameStyle();
  const adapted = useMemo(
    () => (previewDevice ? adaptProjectForDevice(file, previewDevice) : file),
    [file, previewDevice],
  );
  const project = adapted.project;
  const assets = adapted.assets;
  const tokens = tokensOf(project);
  const [state, setState] = useState<RuntimeState>(() => createInitialState(project));
  /** 预设组件内部状态（Tab 选中、折叠展开、开关勾选、弹窗开关等），仅存在于预览运行时 */
  const [overrides, setOverrides] = useState<Record<string, Record<string, unknown>>>({});

  const currentPage = useMemo<Page | undefined>(() => {
    const pages = project.pages;
    return pages.find((p) => p.id === state.currentPageId) ?? pages.find((p) => p.kind === 'page') ?? pages[0];
  }, [project, state.currentPageId]);

  const frameW = currentPage?.artboard.width ?? 0;
  const frameH = currentPage?.artboard.height ?? 0;
  const frameDevice: DeviceKind = previewDevice ?? (currentPage ? deviceOfPage(currentPage, project) : 'phone');
  const { outerW, outerH } = frameMetrics(frameDevice, frameW, frameH);
  const scale = useFitScale(outerW || 1, outerH || 1);

  if (!currentPage) return null;

  const apply = (action: Parameters<typeof nextState>[1]): void => {
    setState((prev) => nextState(prev, action, project));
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

  /** 预设组件交互：无需在交互面板配置，预览与离线演示包中直接可用。 */
  const handlePresetClick = (page: Page, e: MouseEvent<HTMLDivElement>): boolean => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return false;
    const layerEl = el.closest<HTMLElement>('[data-layer-id]');
    if (!layerEl || !e.currentTarget.contains(layerEl)) return false;
    const layerId = layerEl.dataset.layerId;
    const layer = layerId ? page.layers.find((l) => l.id === layerId) : undefined;
    if (!layer) return false;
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

  const handleClick = (page: Page) => (e: MouseEvent<HTMLDivElement>): void => {
    e.stopPropagation();
    if (handlePresetClick(page, e)) return;
    const { x, y } = pointInPage(e, page);
    const layer = findInteractiveLayerAt(page, x, y, project);
    const interaction = layer ? findInteractionOf(project, layer.id) : undefined;
    if (interaction) apply(interaction.action);
  };

  const renderLayers = (page: Page) =>
    page.layers.map((layer) => {
      if (!layer.visible) return null;
      const interactive = !!findInteractionOf(project, layer.id);
      const override = overrides[layer.id];
      const rendered: Layer = override ? { ...layer, props: { ...layer.props, ...override } } : layer;
      return (
        <div
          key={layer.id}
          data-layer-id={layer.id}
          data-layer-name={layer.name}
          data-layer-type={layer.type}
          data-interactive={interactive ? 'true' : undefined}
          className={interactive ? 'lp-layer lp-layer--interactive' : 'lp-layer'}
          style={{
            width: layer.width,
            height: layer.height,
            transform: `translate(${layer.x}px, ${layer.y}px)`,
            opacity: (layer.style.opacity ?? 100) / 100,
          }}
        >
          <LayerRenderer layer={rendered} styleMode={project.styleMode} assets={assets} tokens={tokens} />
        </div>
      );
    });

  const frameClass = frameDevice === 'pc' ? 'lp-pc' : `lp-device lp-device--${frameDevice}`;

  return (
    <div className="lp-preview" data-preview-device={frameDevice}>
      <div className="lp-stage" data-testid="lp-stage" style={{ width: outerW * scale, height: outerH * scale }}>
        <div
          className={frameClass}
          data-testid="lp-frame"
          data-frame-device={frameDevice}
          style={{ width: outerW, height: outerH, transform: `scale(${scale})` }}
        >
          {frameDevice === 'pc' ? (
            <div className="lp-pc__bar" data-testid="lp-pc-bar">
              <span className="lp-pc__dots">
                <i />
                <i />
                <i />
              </span>
              <span className="lp-pc__url">{project.name} · 原型草图预览</span>
            </div>
          ) : (
            <div className="lp-notch" />
          )}
          <div className="lp-screen" data-testid="lp-screen">
            <div
              className="lp-layers"
              data-testid="lp-page"
              data-page-id={currentPage.id}
              onClick={handleClick(currentPage)}
            >
              {renderLayers(currentPage)}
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
                    style={{ width: popup.artboard.width, height: popup.artboard.height }}
                    onClick={handleClick(popup)}
                  >
                    <div className="lp-popup__layers">{renderLayers(popup)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}