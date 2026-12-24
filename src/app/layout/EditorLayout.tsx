import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import {
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  Download,
  FileCode2,
  FileDown,
  Hand,
  History,
  ImageDown,
  Maximize,
  MousePointer2,
  Package,
  Play,
  Redo2,
  Save,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CANVAS_VIEWPORT_ID, Canvas } from '../../canvas/Canvas';
import { screenToCanvas, zoomAt } from '../../canvas/coords';
import { COMPONENT_CATALOG } from '../../components/catalog';
import { createAddLayerCommand, createAddLayersCommand, createSetStyleModeCommand } from '../../domain/commands/registry';
import { createId, createLayer } from '../../domain/factory';
import { nextLayerSeq } from '../../domain/queries';
import { MAX_LAYERS_PER_PAGE } from '../../domain/schema';
import type { CustomComponentDef, Layer, LayerType, StyleMode } from '../../domain/types';
import { ComponentPanel } from '../../panels/ComponentPanel';
import { InspectorPanel } from '../../panels/InspectorPanel';
import { InteractionPanel } from '../../panels/InteractionPanel';
import { PageTree } from '../../panels/PageTree';
import { PreviewOverlay } from '../../runtime/PreviewOverlay';
import { listCustomComponents } from '../../storage/componentLibrary';
import { useEditorStore } from '../../store/editorStore';
import { useHistoryStore } from '../../store/historyStore';
import { selectCurrentPage, selectStyleMode } from '../../store/selectors';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { Splitter } from '../../ui/Splitter';
import { toastWarning } from '../../ui/Toast';
import {
  exportCurrentHtmlSketch,
  exportCurrentLproto,
  exportCurrentOfflineBundle,
  exportCurrentPagePng,
  saveCurrentToLocal,
} from '../projectActions';
import { navigate } from '../routes';
import { SHORTCUTS, useEditorShortcuts } from '../shortcuts/registry';
import { SnapshotDialog } from '../SnapshotDialog';

const STYLE_MODES: { value: StyleMode; label: string }[] = [
  { value: 'hifi', label: '高保真' },
  { value: 'lofi', label: '线框' },
];

const LEFT_MIN = 220;
const LEFT_MAX = 420;
const RIGHT_MIN = 260;
const RIGHT_MAX = 460;
const PAGE_MIN = 180;
const PAGE_MAX = 560;

/**
 * 编辑器壳：顶部工具栏 + 左侧组件库 + 中间画布 + 右侧（属性 / 交互、页面树）。
 * 页面树独立置于右下分区，与组件库不再共用一列；两侧栏宽及页面区高度均可拖拽调整。
 * DndContext 负责「组件库 → 画布」拖拽；页面树内部有自己的 DndContext（用于排序）。
 */
export function EditorLayout() {
  useEditorShortcuts();

  const projectFile = useEditorStore((s) => s.projectFile);
  const project = projectFile?.project ?? null;
  const currentPage = useEditorStore(selectCurrentPage);
  const scale = useEditorStore((s) => s.scale);
  const activeTool = useEditorStore((s) => s.activeTool);
  const dirty = useEditorStore((s) => s.dirty);
  const previewing = useEditorStore((s) => s.previewing);
  const styleMode = useEditorStore(selectStyleMode);
  const undoLen = useHistoryStore((s) => s.undoStack.length);
  const redoLen = useHistoryStore((s) => s.redoStack.length);

  const [dragState, setDragState] = useState<
    { kind: 'builtin'; type: LayerType } | { kind: 'custom'; def: CustomComponentDef } | null
  >(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(280);
  const [rightWidth, setRightWidth] = useState(320);
  const [pageHeight, setPageHeight] = useState(260);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const dragPointerRef = useRef<{ x: number; y: number } | null>(null);
  const stopDragPointerRef = useRef<(() => void) | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  useEffect(() => () => stopDragPointerRef.current?.(), []);

  useEffect(() => {
    if (!exportOpen) return undefined;
    const onDown = (e: PointerEvent): void => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) setExportOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [exportOpen]);

  if (!projectFile || !project || !currentPage) return null;

  const exitToWorkbench = (): void => {
    const state = useEditorStore.getState();
    if (state.dirty && !window.confirm('当前项目有未保存的修改，确定离开编辑吗？未保存的内容将丢失。')) return;
    state.closeProject();
    setExportOpen(false);
    navigate('workbench');
  };

  const zoomBy = (dir: 1 | -1): void => {
    const state = useEditorStore.getState();
    const rect = document.getElementById(CANVAS_VIEWPORT_ID)?.getBoundingClientRect();
    const pointer = rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 0, y: 0 };
    const next = Math.round((state.scale + dir * 0.1) * 100) / 100;
    const view = zoomAt({ scale: state.scale, offset: state.offset }, pointer, next);
    state.setView(view.scale, view.offset);
  };

  const resetZoom = (): void => {
    const state = useEditorStore.getState();
    const rect = document.getElementById(CANVAS_VIEWPORT_ID)?.getBoundingClientRect();
    const pointer = rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 0, y: 0 };
    const view = zoomAt({ scale: state.scale, offset: state.offset }, pointer, 1);
    state.setView(view.scale, view.offset);
  };

  const changeStyleMode = (mode: StyleMode): void => {
    if (mode !== styleMode) useEditorStore.getState().dispatch(createSetStyleModeCommand(mode));
  };

  const stopTrackingPointer = (): void => {
    stopDragPointerRef.current?.();
    stopDragPointerRef.current = null;
  };

  const startTrackingPointer = (event: DragStartEvent): void => {
    stopTrackingPointer();
    const activator = event.activatorEvent as { clientX?: number; clientY?: number };
    dragPointerRef.current = {
      x: typeof activator.clientX === 'number' ? activator.clientX : 0,
      y: typeof activator.clientY === 'number' ? activator.clientY : 0,
    };
    const onPointer = (e: PointerEvent): void => {
      dragPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointermove', onPointer, true);
    window.addEventListener('pointerup', onPointer, true);
    window.addEventListener('pointercancel', onPointer, true);
    stopDragPointerRef.current = () => {
      window.removeEventListener('pointermove', onPointer, true);
      window.removeEventListener('pointerup', onPointer, true);
      window.removeEventListener('pointercancel', onPointer, true);
    };
  };

  const onDragStart = (event: DragStartEvent): void => {
    startTrackingPointer(event);
    const data = event.active.data.current;
    const customId = data?.customId as string | undefined;
    if (customId) {
      const def = listCustomComponents().find((c) => c.id === customId);
      setDragState(def ? { kind: 'custom', def } : null);
      return;
    }
    const type = data?.type as LayerType | undefined;
    setDragState(type ? { kind: 'builtin', type } : null);
  };

  const onDragCancel = (): void => {
    stopTrackingPointer();
    dragPointerRef.current = null;
    setDragState(null);
  };

  const onDragEnd = (event: DragEndEvent): void => {
    const data = event.active.data.current;
    const type = data?.type as LayerType | undefined;
    const customId = data?.customId as string | undefined;
    stopTrackingPointer();
    const pointer = dragPointerRef.current;
    dragPointerRef.current = null;
    setDragState(null);
    if (!type && !customId) return;
    const state = useEditorStore.getState();
    const page = selectCurrentPage(state);
    if (!page) return;

    const vp = document.getElementById(CANVAS_VIEWPORT_ID)?.getBoundingClientRect();
    if (!vp || vp.width === 0 || vp.height === 0) return;

    if (!pointer) return;
    const pointerScreen = { x: pointer.x - vp.left, y: pointer.y - vp.top };
    // 松手位置不在画布视口内：取消
    if (pointerScreen.x < 0 || pointerScreen.y < 0 || pointerScreen.x > vp.width || pointerScreen.y > vp.height) return;

    if (page.layers.length >= MAX_LAYERS_PER_PAGE) {
      toastWarning('当前页元素过多，建议拆分为多个页面');
      return;
    }

    const canvasPoint = screenToCanvas(pointerScreen, { scale: state.scale, offset: state.offset });

    if (customId) {
      const def = listCustomComponents().find((c) => c.id === customId);
      if (!def || def.layers.length === 0) {
        toastWarning('未找到该自定义组件，可能已被删除');
        return;
      }
      const room = MAX_LAYERS_PER_PAGE - page.layers.length;
      if (def.layers.length > room) {
        toastWarning('当前页剩余元素空间不足，请拆分页面后再拖入');
        return;
      }
      const baseX = Math.round(
        Math.min(Math.max(0, canvasPoint.x - def.width / 2), Math.max(0, page.artboard.width - def.width)),
      );
      const baseY = Math.round(
        Math.min(Math.max(0, canvasPoint.y - def.height / 2), Math.max(0, page.artboard.height - def.height)),
      );
      const instances: Layer[] = def.layers.map((l) => {
        const copy = JSON.parse(JSON.stringify(l)) as Layer;
        copy.id = createId('l');
        copy.x = baseX + l.x;
        copy.y = baseY + l.y;
        return copy;
      });
      state.dispatch(createAddLayersCommand(page.id, instances, { name: `添加自定义组件「${def.name}」` }));
      state.select(instances.map((l) => l.id));
      return;
    }

    if (!type) return;
    const meta = COMPONENT_CATALOG[type];
    const width = meta.defaultSize.width;
    const height = meta.defaultSize.height;
    // 以指针为中心落点，并尽量留在画板内
    const x = Math.round(Math.min(Math.max(0, canvasPoint.x - width / 2), Math.max(0, page.artboard.width - width)));
    const y = Math.round(Math.min(Math.max(0, canvasPoint.y - height / 2), Math.max(0, page.artboard.height - height)));

    const layer = createLayer(type, { seq: nextLayerSeq(page, type), x, y });
    state.dispatch(createAddLayerCommand(page.id, layer));
    state.select([layer.id]);
  };

  const runExport = (fn: () => Promise<void>): void => {
    setExportOpen(false);
    void fn();
  };

  const dragLabel = dragState ? (dragState.kind === 'custom' ? dragState.def.name : COMPONENT_CATALOG[dragState.type].label) : null;

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
      <div className="flex h-screen flex-col overflow-hidden bg-[#F4F5F7] text-zinc-800" data-testid="editor-layout">
        {/* 顶部工具栏 */}
        <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-zinc-200 bg-white px-3">
          {/* 左：返回 + 项目信息 */}
          <button
            type="button"
            onClick={exitToWorkbench}
            data-testid="back-to-workbench"
            className="flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            title="返回项目列表"
          >
            <ChevronLeft size={16} />
            项目
          </button>
          <div className="h-5 w-px shrink-0 bg-zinc-200" />

          <div className="flex min-w-0 flex-1 items-center gap-2 pl-1">
            <span className="min-w-0 truncate text-sm font-semibold text-zinc-900" title={project.name}>
              {project.name}
            </span>
            {dirty ? (
              <span className="flex shrink-0 items-center gap-1 text-[11px] text-amber-600" data-testid="dirty-indicator">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                未保存
              </span>
            ) : (
              <span className="shrink-0 text-[11px] text-zinc-400" data-testid="saved-indicator">
                已保存
              </span>
            )}
          </div>

          {/* 中：画布工具 / 历史 / 视图 */}
          <div className="flex shrink-0 items-center gap-0.5">
            <div className="flex items-center rounded-md bg-zinc-100/80 p-0.5" role="group" aria-label="画布工具">
              <IconButton
                label="选择工具（V）"
                active={activeTool === 'select'}
                data-testid="tool-select"
                className="h-7 w-7"
                onClick={() => useEditorStore.getState().setActiveTool('select')}
              >
                <MousePointer2 size={15} />
              </IconButton>
              <IconButton
                label="抓手工具（空格 + 拖拽可临时平移）"
                active={activeTool === 'hand'}
                data-testid="tool-hand"
                className="h-7 w-7"
                onClick={() => useEditorStore.getState().setActiveTool('hand')}
              >
                <Hand size={15} />
              </IconButton>
            </div>

            <div className="mx-1 h-5 w-px shrink-0 bg-zinc-200" />

            <IconButton
              label="撤销 (Ctrl/⌘+Z)"
              disabled={undoLen === 0}
              data-testid="undo-button"
              onClick={() => useEditorStore.getState().undo()}
            >
              <Undo2 size={16} />
            </IconButton>
            <IconButton
              label="重做 (Ctrl/⌘+Shift+Z)"
              disabled={redoLen === 0}
              data-testid="redo-button"
              onClick={() => useEditorStore.getState().redo()}
            >
              <Redo2 size={16} />
            </IconButton>

            <div className="mx-1 h-5 w-px shrink-0 bg-zinc-200" />

            <div className="flex items-center rounded-md bg-zinc-100/80 p-0.5">
              <IconButton label="缩小 (Ctrl/⌘+滚轮)" data-testid="zoom-out" className="h-7 w-7" onClick={() => zoomBy(-1)}>
                <ZoomOut size={15} />
              </IconButton>
              <button
                type="button"
                className="h-7 min-w-[44px] rounded px-1 text-center text-xs tabular-nums text-zinc-600 transition-colors hover:bg-white hover:text-zinc-900"
                title="点击恢复 100%"
                data-testid="zoom-value"
                onClick={resetZoom}
              >
                {Math.round(scale * 100)}%
              </button>
              <IconButton label="放大 (Ctrl/⌘+滚轮)" data-testid="zoom-in" className="h-7 w-7" onClick={() => zoomBy(1)}>
                <ZoomIn size={15} />
              </IconButton>
              <IconButton
                label="适应画布"
                data-testid="zoom-fit"
                className="h-7 w-7"
                onClick={() => useEditorStore.getState().requestFit()}
              >
                <Maximize size={15} />
              </IconButton>
            </div>

            <div className="mx-1 h-5 w-px shrink-0 bg-zinc-200" />

            <div
              className="flex shrink-0 items-center rounded-md bg-zinc-100/80 p-0.5 text-xs"
              role="group"
              aria-label="风格模式"
            >
              {STYLE_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={styleMode === m.value}
                  data-testid={`style-${m.value}`}
                  title={m.value === 'lofi' ? '切换为手绘线框风格（只改渲染不改数据）' : '切换为高保真风格'}
                  onClick={() => changeStyleMode(m.value)}
                  className={cn(
                    'h-7 rounded px-2 transition-colors',
                    styleMode === m.value ? 'bg-white text-blue-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 右：辅助 / 导出 / 保存 / 预览 */}
          <div className="flex min-w-0 flex-1 shrink-0 items-center justify-end gap-0.5">
            <IconButton label="快捷键" data-testid="shortcuts-button" onClick={() => setShortcutsOpen(true)}>
              <CircleHelp size={16} />
            </IconButton>
            <IconButton label="快照与回滚" data-testid="snapshot-button" onClick={() => setSnapshotOpen(true)}>
              <History size={16} />
            </IconButton>

            <div className="mx-0.5 h-5 w-px shrink-0 bg-zinc-200" />

            <div className="relative" ref={exportMenuRef}>
              <Button
                data-testid="export-menu-button"
                aria-haspopup="menu"
                aria-expanded={exportOpen}
                onClick={() => setExportOpen((v) => !v)}
              >
                <Download size={14} />
                导出
                <ChevronDown size={13} />
              </Button>
              {exportOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-9 z-30 w-64 overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="export-lproto"
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-50"
                    onClick={() => runExport(exportCurrentLproto)}
                  >
                    <FileDown size={15} className="text-zinc-400" />
                    <span>
                      <span className="block font-medium">导出工程文件 .lproto</span>
                      <span className="block text-[11px] text-zinc-400">可再次编辑，包含图片资源</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="export-offline"
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-50"
                    onClick={() => runExport(exportCurrentOfflineBundle)}
                  >
                    <Package size={15} className="text-zinc-400" />
                    <span>
                      <span className="block font-medium">导出离线演示包 .zip</span>
                      <span className="block text-[11px] text-zinc-400">解压后双击 index.html 即可演示</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="export-html-sketch"
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-50"
                    onClick={() => {
                      setExportOpen(false);
                      exportCurrentHtmlSketch();
                    }}
                  >
                    <FileCode2 size={15} className="text-zinc-400" />
                    <span>
                      <span className="block font-medium">导出 HTML 草图 .html</span>
                      <span className="block text-[11px] text-zinc-400">静态单文件 · 全部页面 + 设备外壳，便于截图或交给 AI 做高保真</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="export-png"
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-50"
                    onClick={() => runExport(exportCurrentPagePng)}
                  >
                    <ImageDown size={15} className="text-zinc-400" />
                    <span>
                      <span className="block font-medium">导出当前页 PNG</span>
                      <span className="block text-[11px] text-zinc-400">2 倍尺寸，不含选中框与辅助线</span>
                    </span>
                  </button>
                </div>
              ) : null}
            </div>

            <Button data-testid="save-button" onClick={() => void saveCurrentToLocal()} title="保存到本地 (Ctrl/⌘+S)">
              <Save size={14} />
              {dirty ? '保存*' : '保存'}
            </Button>
            <Button
              variant="primary"
              data-testid="preview-button"
              onClick={() => useEditorStore.getState().setPreviewing(true)}
              title="进入预览 (P)"
            >
              <Play size={14} />
              预览
            </Button>
          </div>
        </header>

        {/* 主体：组件库 | 画布 | 属性与页面 */}
        <div className="flex min-h-0 flex-1">
          <aside
            className="flex shrink-0 flex-col overflow-hidden bg-white"
            style={{ width: leftWidth }}
            data-testid="editor-left-dock"
          >
            <ComponentPanel />
          </aside>

          <Splitter
            direction="x"
            label="调整组件库宽度"
            size={leftWidth}
            min={LEFT_MIN}
            max={LEFT_MAX}
            onChange={setLeftWidth}
          />

          <Canvas />

          <Splitter
            direction="x"
            label="调整右侧面板宽度"
            size={rightWidth}
            min={RIGHT_MIN}
            max={RIGHT_MAX}
            onChange={setRightWidth}
          />

          <aside
            className="flex shrink-0 flex-col overflow-hidden bg-white"
            style={{ width: rightWidth }}
            data-testid="editor-right-dock"
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <InspectorPanel />
              <InteractionPanel />
            </div>
            <Splitter
              direction="y"
              label="调整页面树高度"
              size={pageHeight}
              min={PAGE_MIN}
              max={PAGE_MAX}
              onChange={setPageHeight}
            />
            <div style={{ height: pageHeight }} className="flex shrink-0 flex-col overflow-hidden">
              <PageTree />
            </div>
          </aside>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragLabel ? (
          <div className="flex h-[60px] w-[76px] items-center justify-center rounded-lg border border-blue-400 bg-blue-50 text-xs font-medium text-blue-600 shadow-lg">
            {dragLabel}
          </div>
        ) : null}
      </DragOverlay>

      {previewing ? (
        <PreviewOverlay file={projectFile} onExit={() => useEditorStore.getState().setPreviewing(false)} />
      ) : null}

      <SnapshotDialog open={snapshotOpen} onClose={() => setSnapshotOpen(false)} projectId={project.id} />

      <Dialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} title="快捷键" width={500}>
        <ul className="divide-y divide-zinc-100 text-sm">
          {SHORTCUTS.map((s) => (
            <li key={s.keys} className="flex items-center justify-between gap-4 py-2">
              <span className="text-zinc-600">{s.label}</span>
              <kbd className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600">{s.keys}</kbd>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] leading-5 text-zinc-400">
          拖拽：从左侧组件库拖入画板；拖拽图层移动，拖拽选中框手柄缩放；Shift 加选 / 减选，拖拽空白处框选；Shift + 拖拽锁定单轴。
        </p>
      </Dialog>
    </DndContext>
  );
}