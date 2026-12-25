import { useDroppable } from '@dnd-kit/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { cn } from '../ui/cn';
import { createMoveLayersCommand, createUpdateLayerCommand } from '../domain/commands/registry';
import { magnetMergedIds } from '../domain/magnet';
import { effectiveLayerFlags, expandGroupSelection, layersInRect } from '../domain/queries';
import { themeOf } from '../domain/theme';
import { tokensOf } from '../domain/tokens';
import type { Layer } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { selectCurrentPage, selectSelectedLayers, selectStyleMode } from '../store/selectors';
import { fitViewport, normalizeRect, screenToCanvas, zoomAt } from './coords';
import type { Point } from './coords';
import { LayerView } from './LayerView';
import type { RectPreview } from './LayerView';
import { SelectionBox } from './SelectionBox';
import type { ResizeHandle } from './SelectionBox';
import { SmartGuides } from './SmartGuides';
import { computeSnap } from './snapping';
import type { Guide, RectLike } from './snapping';

export const CANVAS_VIEWPORT_ID = 'canvas-viewport';
export const CANVAS_DROPPABLE_ID = 'canvas-drop';
export const ARTBOARD_TEST_ID = 'artboard';

type Drag =
  | { kind: 'pan'; pointerId: number; startScreen: Point; startOffset: Point }
  | { kind: 'marquee'; pointerId: number; start: Point; current: Point; additiveIds: string[]; moved: boolean }
  | { kind: 'move'; pointerId: number; start: Point; ids: string[]; origins: RectLike[]; dx: number; dy: number }
  | {
      kind: 'resize';
      pointerId: number;
      start: Point;
      handle: ResizeHandle;
      layerId: string;
      origin: RectPreview;
      rect: RectPreview;
    };

type Preview =
  | { kind: 'move'; ids: string[]; dx: number; dy: number }
  | { kind: 'resize'; layerId: string; rect: RectPreview };

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
  );
}

function unionOf(rects: RectLike[]): RectLike {
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * 画布：DOM + 绝对定位渲染，屏幕坐标 ↔ 画布坐标换算见 coords.ts。
 * 负责：画板与图层渲染、单选/多选/框选、移动与缩放（带吸附辅助线）、平移与缩放视图。
 */
export function Canvas() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const artboardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const spaceRef = useRef(false);

  const [spacePressed, setSpacePressed] = useState(false);
  const [panning, setPanning] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [marquee, setMarquee] = useState<RectPreview | null>(null);
  const [vpSize, setVpSize] = useState({ width: 0, height: 0 });

  const page = useEditorStore(selectCurrentPage);
  const projectFile = useEditorStore((s) => s.projectFile);
  const scale = useEditorStore((s) => s.scale);
  const offset = useEditorStore((s) => s.offset);
  const activeTool = useEditorStore((s) => s.activeTool);
  const fitNonce = useEditorStore((s) => s.fitNonce);
  const styleMode = useEditorStore(selectStyleMode);
  const selectedLayers = useEditorStore(selectSelectedLayers);
  const projectTokens = tokensOf(projectFile?.project);
  const projectTheme = themeOf(projectFile?.project);
  const dark = projectTheme.mode === 'dark';
  const mergedIds = useMemo(() => magnetMergedIds(page?.layers ?? []), [page?.layers]);
  const groupById = useMemo(
    () => new Map((page?.layers ?? []).filter((l) => l.type === 'group').map((l) => [l.id, l])),
    [page?.layers],
  );

  const { setNodeRef, isOver } = useDroppable({ id: CANVAS_DROPPABLE_ID });

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      viewportRef.current = node;
      setNodeRef(node);
    },
    [setNodeRef],
  );

  const pageId = page?.id ?? null;
  const artboardW = page?.artboard.width ?? 0;
  const artboardH = page?.artboard.height ?? 0;

  // 视口尺寸变化（窗口缩放、桌面/移动端布局切换）时重新适配
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setVpSize({ width: vp.clientWidth, height: vp.clientHeight }));
    ro.observe(vp);
    return () => ro.disconnect();
  }, []);

  // 视图适配：项目加载、切换页面、画板尺寸变化、视口尺寸变化、点击「适应画布」时重新居中
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !pageId || artboardW <= 0 || artboardH <= 0) return;
    if (vp.clientWidth <= 0 || vp.clientHeight <= 0) return;
    const view = fitViewport({ width: vp.clientWidth, height: vp.clientHeight }, { width: artboardW, height: artboardH });
    useEditorStore.getState().setView(view.scale, view.offset);
  }, [fitNonce, pageId, artboardW, artboardH, vpSize.width, vpSize.height]);

  // 滚轮：Ctrl/⌘ + 滚轮缩放（以指针为不动点，步进 0.1）；普通滚轮纵向滚动；Shift + 滚轮横向滚动
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const state = useEditorStore.getState();
      if (e.ctrlKey || e.metaKey) {
        const rect = vp.getBoundingClientRect();
        const pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        const dir = e.deltaY < 0 ? 1 : -1;
        const nextScale = Math.round((state.scale + dir * 0.1) * 100) / 100;
        const view = zoomAt({ scale: state.scale, offset: state.offset }, pointer, nextScale);
        state.setView(view.scale, view.offset);
      } else if (e.shiftKey) {
        state.setView(state.scale, { x: state.offset.x - e.deltaY, y: state.offset.y });
      } else {
        state.setView(state.scale, { x: state.offset.x, y: state.offset.y - e.deltaY });
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  // 空格 + 拖拽 = 抓手平移
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.code !== 'Space' || isEditableTarget(e.target)) return;
      if (useEditorStore.getState().previewing) return;
      if (!spaceRef.current) {
        spaceRef.current = true;
        setSpacePressed(true);
      }
    };
    const up = (e: KeyboardEvent): void => {
      if (e.code === 'Space' && spaceRef.current) {
        spaceRef.current = false;
        setSpacePressed(false);
      }
    };
    const blur = (): void => {
      spaceRef.current = false;
      setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const effectiveRect = (layer: Layer): RectPreview => {
    if (preview?.kind === 'resize' && preview.layerId === layer.id) return preview.rect;
    if (preview?.kind === 'move' && preview.ids.includes(layer.id)) {
      return { x: layer.x + preview.dx, y: layer.y + preview.dy, width: layer.width, height: layer.height };
    }
    return { x: layer.x, y: layer.y, width: layer.width, height: layer.height };
  };

  const viewportPoint = (e: { clientX: number; clientY: number }): Point => {
    const vp = viewportRef.current;
    if (!vp) return { x: 0, y: 0 };
    const rect = vp.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  

  const finishDrag = (pointerId: number): void => {
    try {
      if (viewportRef.current?.hasPointerCapture(pointerId)) viewportRef.current.releasePointerCapture(pointerId);
    } catch {
      /* 指针捕获可能已释放 */
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 && e.button !== 1) return;
    const state = useEditorStore.getState();
    const currentPage = selectCurrentPage(state);
    const vp = viewportRef.current;
    if (!currentPage || !vp) return;

    // 让正在编辑的输入框失焦（提交并同步属性面板），避免 preventDefault 后焦点滞留导致快捷键失效
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && isEditableTarget(active)) active.blur();

    const screen = viewportPoint(e);
    const canvasPoint = screenToCanvas(screen, { scale: state.scale, offset: state.offset });
    const target = e.target as Element | null;

    // 1) 平移：空格 + 左键 / 抓手工具 / 鼠标中键
    if (spaceRef.current || state.activeTool === 'hand' || e.button === 1) {
      dragRef.current = { kind: 'pan', pointerId: e.pointerId, startScreen: screen, startOffset: state.offset };
      vp.setPointerCapture(e.pointerId);
      setPanning(true);
      e.preventDefault();
      return;
    }

    // 2) 缩放手柄（仅单选时出现）
    const handleEl = target?.closest?.('[data-handle]');
    if (handleEl) {
      const handle = handleEl.getAttribute('data-handle') as ResizeHandle | null;
      const layerId = handleEl.getAttribute('data-layer-id');
      const layer = currentPage.layers.find((l) => l.id === layerId);
      const flags = layer ? effectiveLayerFlags(currentPage, layer) : null;
      if (handle && layer && flags && !flags.locked && layer.type !== 'group') {
        const origin: RectPreview = { x: layer.x, y: layer.y, width: layer.width, height: layer.height };
        dragRef.current = { kind: 'resize', pointerId: e.pointerId, start: canvasPoint, handle, layerId: layer.id, origin, rect: origin };
        vp.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
      return;
    }

    // 3) 命中图层（编组成员选择整组）
    const layerEl = target?.closest?.('[data-layer-id]');
    if (layerEl) {
      const layerId = layerEl.getAttribute('data-layer-id') ?? '';
      const layer = currentPage.layers.find((l) => l.id === layerId);
      if (!layer) return;
      const flags = effectiveLayerFlags(currentPage, layer);
      if (!flags.visible || flags.locked || layer.type === 'group') return; // 组图层无视觉，不直接命中
      const selectId = layer.parentId ?? layerId;

      if (e.shiftKey) {
        const next = state.selectedLayerIds.includes(selectId)
          ? state.selectedLayerIds.filter((id) => id !== selectId)
          : [...state.selectedLayerIds, selectId];
        state.select(next);
        e.preventDefault();
        return;
      }

      let ids: string[];
      if (state.selectedLayerIds.includes(selectId)) {
        ids = state.selectedLayerIds;
      } else {
        state.select([selectId]);
        ids = [selectId];
      }

      const movable = new Set(expandGroupSelection(currentPage, ids));
      // 编组图层自身也随成员一起移动，保持包围盒一致
      for (const id of ids) {
        const selected = currentPage.layers.find((l) => l.id === id);
        if (selected?.type === 'group') movable.add(id);
      }
      const origins: RectLike[] = currentPage.layers
        .filter((l) => movable.has(l.id) && effectiveLayerFlags(currentPage, l).visible && !effectiveLayerFlags(currentPage, l).locked)
        .map((l) => ({ id: l.id, x: l.x, y: l.y, width: l.width, height: l.height }));
      if (origins.length === 0) return;

      dragRef.current = {
        kind: 'move',
        pointerId: e.pointerId,
        start: canvasPoint,
        ids: origins.map((o) => o.id ?? ''),
        origins,
        dx: 0,
        dy: 0,
      };
      vp.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }

    // 4) 空白处：框选（不按 Shift 先清空选中）
    if (!e.shiftKey) state.select([]);
    dragRef.current = {
      kind: 'marquee',
      pointerId: e.pointerId,
      start: canvasPoint,
      current: canvasPoint,
      additiveIds: e.shiftKey ? state.selectedLayerIds : [],
      moved: false,
    };
    vp.setPointerCapture(e.pointerId);
    setMarquee(null);
    e.preventDefault();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const state = useEditorStore.getState();
    const screen = viewportPoint(e);
    const canvasPoint = screenToCanvas(screen, { scale: state.scale, offset: state.offset });

    if (drag.kind === 'pan') {
      state.setView(state.scale, {
        x: drag.startOffset.x + (screen.x - drag.startScreen.x),
        y: drag.startOffset.y + (screen.y - drag.startScreen.y),
      });
      return;
    }

    if (drag.kind === 'marquee') {
      drag.current = canvasPoint;
      const raw = normalizeRect(drag.start, canvasPoint);
      if (raw.width > 1 || raw.height > 1) {
        drag.moved = true;
        setMarquee(raw);
      }
      return;
    }

    if (drag.kind === 'move') {
      const currentPage = selectCurrentPage(state);
      if (!currentPage) return;
      let rawDx = canvasPoint.x - drag.start.x;
      let rawDy = canvasPoint.y - drag.start.y;

      // Shift：锁定单轴（位移更大的轴生效）
      let lockAxis: 'x' | 'y' | null = null;
      if (e.shiftKey) {
        lockAxis = Math.abs(rawDx) >= Math.abs(rawDy) ? 'x' : 'y';
        if (lockAxis === 'x') rawDy = 0;
        else rawDx = 0;
      }
      if (Math.abs(rawDx) < 0.01 && Math.abs(rawDy) < 0.01) return;

      const bbox = unionOf(drag.origins);
      const moving: RectLike = { x: bbox.x + rawDx, y: bbox.y + rawDy, width: bbox.width, height: bbox.height };
      const movingIds = new Set(drag.origins.map((o) => o.id ?? ''));
      const others: RectLike[] = currentPage.layers
        .filter((l) => l.visible && !movingIds.has(l.id))
        .map((l) => ({ id: l.id, x: l.x, y: l.y, width: l.width, height: l.height }));
      const snap = computeSnap(moving, others, currentPage.artboard, state.scale, {
        snapX: lockAxis !== 'y',
        snapY: lockAxis !== 'x',
      });
      drag.dx = rawDx + snap.dx;
      drag.dy = rawDy + snap.dy;
      setGuides(snap.guides);
      setPreview({ kind: 'move', ids: drag.ids, dx: drag.dx, dy: drag.dy });
      return;
    }

    if (drag.kind === 'resize') {
      const currentPage = selectCurrentPage(state);
      if (!currentPage) return;
      const dx = canvasPoint.x - drag.start.x;
      const dy = canvasPoint.y - drag.start.y;
      const o = drag.origin;
      const h = drag.handle;
      let x = o.x;
      let y = o.y;
      let width = o.width;
      let height = o.height;
      if (h.includes('e')) width = o.width + dx;
      if (h.includes('s')) height = o.height + dy;
      if (h.includes('w')) {
        const right = o.x + o.width;
        x = o.x + dx;
        width = right - x;
      }
      if (h.includes('n')) {
        const bottom = o.y + o.height;
        y = o.y + dy;
        height = bottom - y;
      }
      // 尺寸最小 1：拉过对边时固定对边
      if (width < 1) {
        if (h.includes('w')) x = o.x + o.width - 1;
        width = 1;
      }
      if (height < 1) {
        if (h.includes('n')) y = o.y + o.height - 1;
        height = 1;
      }
      drag.rect = { x: round1(x), y: round1(y), width: round1(width), height: round1(height) };
      setPreview({ kind: 'resize', layerId: drag.layerId, rect: drag.rect });
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    finishDrag(e.pointerId);
    const state = useEditorStore.getState();
    const currentPage = selectCurrentPage(state);

    if (drag.kind === 'pan') {
      setPanning(false);
      return;
    }

    if (drag.kind === 'marquee') {
      setMarquee(null);
      if (!drag.moved || !currentPage) return;
      const rect = normalizeRect(drag.start, drag.current);
      const hits = layersInRect(currentPage, rect).map((l) => l.parentId ?? l.id);
      state.select([...drag.additiveIds, ...hits]);
      return;
    }

    if (drag.kind === 'move') {
      setPreview(null);
      setGuides([]);
      if (Math.abs(drag.dx) > 0.001 || Math.abs(drag.dy) > 0.001) {
        state.dispatch(createMoveLayersCommand(drag.ids, drag.dx, drag.dy, { name: '移动图层' }));
      }
      return;
    }

    if (drag.kind === 'resize') {
      setPreview(null);
      const o = drag.origin;
      const r = drag.rect;
      if (r.x !== o.x || r.y !== o.y || r.width !== o.width || r.height !== o.height) {
        state.dispatch(createUpdateLayerCommand(drag.layerId, { x: r.x, y: r.y, width: r.width, height: r.height }, { name: '缩放图层' }));
      }
    }
  };

  const onPointerCancel = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    finishDrag(e.pointerId);
    setPreview(null);
    setGuides([]);
    setMarquee(null);
    setPanning(false);
  };

  const cursor = panning ? 'grabbing' : spacePressed || activeTool === 'hand' ? 'grab' : 'default';

  return (
    <div
      id={CANVAS_VIEWPORT_ID}
      ref={setRefs}
      data-testid="canvas-viewport"
      data-over={isOver ? 'true' : undefined}
      className={cn('relative min-w-0 flex-1 select-none overflow-hidden')}
      style={{
        cursor,
        backgroundColor: isOver ? (dark ? '#1B2A44' : '#EAF3FF') : dark ? '#121014' : '#F6F7F9',
        backgroundImage: isOver ? undefined : `radial-gradient(${dark ? 'rgba(120,110,140,0.35)' : 'rgba(148, 163, 184, 0.35)'} 1px, transparent 1px)`,
        backgroundSize: '20px 20px',
        touchAction: 'none',
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      {page ? (
        <div
          className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white/90 px-2 py-1 text-[11px] text-zinc-500 shadow-sm backdrop-blur"
          data-testid="canvas-page-badge"
        >
          <span className="max-w-[180px] truncate font-medium text-zinc-700">{page.name}</span>
          <span className="text-zinc-300">·</span>
          <span className="tabular-nums">
            {page.artboard.width} × {page.artboard.height}
          </span>
        </div>
      ) : null}
      {page ? (
        <div
          data-testid="canvas-world"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transformOrigin: '0 0',
            willChange: 'transform',
          }}
        >
          <div style={{ position: 'absolute', left: 0, top: 0, width: artboardW, height: artboardH }}>
            <div
              ref={artboardRef}
              data-testid={ARTBOARD_TEST_ID}
              data-artboard-id={page.id}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: artboardW,
                height: artboardH,
                background: projectTokens.colors.surface,
                overflow: 'hidden',
                boxShadow: dark
                  ? '0 2px 8px rgba(0,0,0,0.5), 0 16px 40px rgba(0,0,0,0.35)'
                  : '0 2px 6px rgba(16,24,40,0.06), 0 12px 32px rgba(16,24,40,0.08)',
              }}
            >
              {page.layers.map((layer) => {
                if (layer.type === 'group') return null;
                const rectOverride = preview?.kind === 'resize' && preview.layerId === layer.id ? preview.rect : null;
                const moveDelta =
                  preview?.kind === 'move' && preview.ids.includes(layer.id) ? { dx: preview.dx, dy: preview.dy } : null;
                const parentHidden = layer.parentId ? groupById.get(layer.parentId)?.visible === false : false;
                const displayLayer = parentHidden ? { ...layer, visible: false } : layer;
                return (
                  <LayerView
                    key={layer.id}
                    layer={displayLayer}
                    styleMode={styleMode}
                    assets={projectFile?.assets}
                    tokens={projectTokens}
                    rectOverride={rectOverride}
                    moveDelta={moveDelta}
                    zeroRadius={mergedIds.has(layer.id)}
                  />
                );
              })}
            </div>

            {page.layers.length === 0 ? (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                  zIndex: 5,
                }}
              >
                <span
                  style={{
                    padding: '10px 16px',
                    border: '1.5px dashed #C9CDD4',
                    borderRadius: 10,
                    color: '#86909C',
                    background: 'rgba(255,255,255,0.8)',
                    fontSize: Math.max(12, 14 / Math.max(scale, 0.2)),
                    letterSpacing: 0.2,
                  }}
                >
                  从左侧组件库拖入组件到画板
                </span>
              </div>
            ) : null}

            <SelectionBox selectedLayers={selectedLayers} scale={scale} getRect={effectiveRect} />
            <SmartGuides guides={guides} scale={scale} />

            {marquee ? (
              <div
                data-testid="marquee"
                style={{
                  position: 'absolute',
                  left: marquee.x,
                  top: marquee.y,
                  width: marquee.width,
                  height: marquee.height,
                  border: `${1 / scale}px solid #1677FF`,
                  background: 'rgba(22,119,255,0.08)',
                  boxSizing: 'border-box',
                  pointerEvents: 'none',
                  zIndex: 35,
                }}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-zinc-400">请选择或新建一个页面</div>
      )}
    </div>
  );
}