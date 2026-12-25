import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import {
  Archive,
  Blocks,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  Download,
  FileCode2,
  FileDown,
  FileText,
  Hand,
  History,
  ImageDown,
  Layers,
  Link2,
  Maximize,
  Moon,
  MousePointer2,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Redo2,
  Save,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Undo2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CANVAS_VIEWPORT_ID, Canvas } from '../../canvas/Canvas';
import { screenToCanvas, zoomAt } from '../../canvas/coords';
import { COMPONENT_CATALOG } from '../../components/catalog';
import {
  createAddLayerCommand,
  createAddLayersCommand,
  createSetStyleModeCommand,
  createSetThemeCommand,
  createTidyPageCommand,
} from '../../domain/commands/registry';
import { createId, createLayer } from '../../domain/factory';
import { nextLayerSeq } from '../../domain/queries';
import { MAX_LAYERS_PER_PAGE } from '../../domain/schema';
import { themeCssVars, themeOf } from '../../domain/theme';
import type { CustomComponentDef, Layer, LayerType, StyleMode } from '../../domain/types';
import { ComponentPanel } from '../../panels/ComponentPanel';
import { InspectorPanel } from '../../panels/InspectorPanel';
import { InteractionPanel } from '../../panels/InteractionPanel';
import { LayersPanel } from '../../panels/LayersPanel';
import { PageTree } from '../../panels/PageTree';
import { ThemePanel } from '../../panels/ThemePanel';
import { PreviewOverlay } from '../../runtime/PreviewOverlay';
import { listCustomComponents } from '../../storage/componentLibrary';
import { useEditorStore } from '../../store/editorStore';
import { useHistoryStore } from '../../store/historyStore';
import { selectCurrentPage, selectStyleMode } from '../../store/selectors';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { toastSuccess, toastWarning } from '../../ui/Toast';
import {
  copyAiPrompt,
  exportCurrentDeliveryPackage,
  exportCurrentHtmlSketch,
  exportCurrentLproto,
  exportCurrentOfflineBundle,
  exportCurrentPagePng,
  saveCurrentToLocal,
} from '../projectActions';
import { navigate } from '../routes';
import { SHORTCUTS, useEditorShortcuts } from '../shortcuts/registry';
import { SnapshotDialog } from '../SnapshotDialog';
import { MobileEditor } from './MobileEditor';

const STYLE_MODES: { value: StyleMode; label: string }[] = [
  { value: 'hifi', label: '高保真' },
  { value: 'lofi', label: '线框' },
];

const LEFT_MIN = 240;
const LEFT_MAX = 420;
const RIGHT_MIN = 280;
const RIGHT_MAX = 480;
const RAIL_WIDTH = 44;

type LeftTab = 'components' | 'pages' | 'layers';
type RightTab = 'inspector' | 'interaction' | 'theme';

interface LayoutPrefs {
  leftWidth: number;
  rightWidth: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  leftTab: LeftTab;
  rightTab: RightTab;
}

const LAYOUT_KEY = 'easy-design:editor-layout:v2';
const DEFAULT_PREFS: LayoutPrefs = {
  leftWidth: 280,
  rightWidth: 340,
  leftCollapsed: false,
  rightCollapsed: false,
  leftTab: 'components',
  rightTab: 'inspector',
};

function loadPrefs(): LayoutPrefs {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<LayoutPrefs>;
    const leftTab: LeftTab = parsed.leftTab === 'pages' || parsed.leftTab === 'layers' ? parsed.leftTab : 'components';
    const rightTab: RightTab =
      parsed.rightTab === 'interaction' || parsed.rightTab === 'theme' ? parsed.rightTab : 'inspector';
    return {
      leftWidth: Math.min(LEFT_MAX, Math.max(LEFT_MIN, Number(parsed.leftWidth) || DEFAULT_PREFS.leftWidth)),
      rightWidth: Math.min(RIGHT_MAX, Math.max(RIGHT_MIN, Number(parsed.rightWidth) || DEFAULT_PREFS.rightWidth)),
      leftCollapsed: Boolean(parsed.leftCollapsed),
      rightCollapsed: Boolean(parsed.rightCollapsed),
      leftTab,
      rightTab,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function useCompactLayout(): boolean {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const onChange = (): void => setCompact(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return compact;
}

const LEFT_TABS: { key: LeftTab; label: string; Icon: typeof Blocks }[] = [
  { key: 'components', label: '组件', Icon: Blocks },
  { key: 'pages', label: '页面', Icon: FileText },
  { key: 'layers', label: '图层', Icon: Layers },
];

const RIGHT_TABS: { key: RightTab; label: string; Icon: typeof SlidersHorizontal }[] = [
  { key: 'inspector', label: '属性', Icon: SlidersHorizontal },
  { key: 'interaction', label: '交互', Icon: Link2 },
  { key: 'theme', label: '主题', Icon: Palette },
];

/**
 * 编辑器壳：顶部工具栏 + 左侧（组件 / 页面 / 图层 Tab）+ 中间画布 + 右侧（属性 / 交互 / 主题 Tab）。
 * 两侧栏均可收起（仅图标栏）与拖拽调整宽度，布局偏好持久化到 localStorage；
 * 宽度 < 768px 时进入移动端简易模式（单屏画布 + 底部弹出面板）。
 */
export function EditorLayout() {
  useEditorShortcuts();
  const compact = useCompactLayout();

  const projectFile = useEditorStore((s) => s.projectFile);
  const project = projectFile?.project ?? null;
  const currentPage = useEditorStore(selectCurrentPage);
  const scale = useEditorStore((s) => s.scale);
  const activeTool = useEditorStore((s) => s.activeTool);
  const dirty = useEditorStore((s) => s.dirty);
  const previewing = useEditorStore((s) => s.previewing);
  const styleMode = useEditorStore(selectStyleMode);
  const selectedCount = useEditorStore((s) => s.selectedLayerIds.length);
  const undoLen = useHistoryStore((s) => s.undoStack.length);
  const redoLen = useHistoryStore((s) => s.redoStack.length);

  const [prefs, setPrefs] = useState<LayoutPrefs>(loadPrefs);
  const [dragState, setDragState] = useState<
    { kind: 'builtin'; type: LayerType } | { kind: 'custom'; def: CustomComponentDef } | null
  >(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const dragPointerRef = useRef<{ x: number; y: number } | null>(null);
  const stopDragPointerRef = useRef<(() => void) | null>(null);
  const prevSelectedRef = useRef(0);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const theme = themeOf(project);

  useEffect(() => () => stopDragPointerRef.current?.(), []);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(prefs));
    } catch {
      /* 本地存储不可用时忽略 */
    }
  }, [prefs]);

  useEffect(() => {
    if (selectedCount > 0 && prevSelectedRef.current === 0) {
      setPrefs((p) => ({ ...p, rightTab: 'inspector', rightCollapsed: false }));
    }
    prevSelectedRef.current = selectedCount;
  }, [selectedCount]);

  // 桌面 ↔ 移动端布局切换时画布视口尺寸变化，重新适配视图
  useEffect(() => {
    useEditorStore.getState().requestFit();
  }, [compact]);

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

  const toggleDark = (): void => {
    useEditorStore.getState().dispatch(createSetThemeCommand({ mode: theme.mode === 'dark' ? 'light' : 'dark' }));
  };

  const tidy = (): void => {
    const state = useEditorStore.getState();
    const page = selectCurrentPage(state);
    if (!page) return;
    const command = createTidyPageCommand(page.id);
    state.dispatch(command);
    if (command.changed > 0) toastSuccess(`已按 8dp 栅格一键排版，${command.changed} 个图层调整（可撤销）`);
    else toastSuccess('当前页布局已符合 8dp 栅格规范');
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
      state.select(instances.filter((l) => !l.parentId).map((l) => l.id));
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

  const runExport = (fn: () => Promise<void> | void): void => {
    setExportOpen(false);
    void fn();
  };

  const runPrompt = (scope: 'page' | 'project', lang: 'zh' | 'en'): void => {
    setExportOpen(false);
    void copyAiPrompt(scope, lang);
  };

  const dragLabel = dragState ? (dragState.kind === 'custom' ? dragState.def.name : COMPONENT_CATALOG[dragState.type].label) : null;

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
      {compact ? (
        <MobileEditor
          onExit={exitToWorkbench}
          onSave={() => void saveCurrentToLocal()}
          onPreview={() => useEditorStore.getState().setPreviewing(true)}
        />
      ) : (
        <div
          className="flex h-screen flex-col overflow-hidden bg-[#F4F5F7] text-zinc-800"
          data-testid="editor-layout"
          data-theme-mode={theme.mode}
          style={themeCssVars(theme) as CSSProperties}
        >
          {/* 顶部工具栏 */}
          <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-zinc-200 bg-white px-3">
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

            {/* 中：画布工具 / 历史 / 视图 / 一键排版 */}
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

              <Button size="sm" data-testid="tidy-button" onClick={tidy} title="一键排版：通栏贴边 / 悬浮归位 / 列表等距 / 8dp 对齐">
                <Wand2 size={14} />
                一键排版
              </Button>
            </div>

            {/* 右：风格 / 主题 / 辅助 / 导出 / 保存 / 预览 */}
            <div className="flex min-w-0 flex-1 shrink-0 items-center justify-end gap-0.5">
              <div
                className="hidden items-center rounded-md bg-zinc-100/80 p-0.5 text-xs xl:flex"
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

              <IconButton label={theme.mode === 'dark' ? '切换浅色主题' : '切换深色主题'} data-testid="toggle-dark" onClick={toggleDark}>
                {theme.mode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </IconButton>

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
                    className="absolute right-0 top-9 z-30 w-72 overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-xl"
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
                      data-testid="export-delivery"
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-50"
                      onClick={() => runExport(exportCurrentDeliveryPackage)}
                    >
                      <Archive size={15} className="text-zinc-400" />
                      <span>
                        <span className="block font-medium">一键交付包 .zip</span>
                        <span className="block text-[11px] text-zinc-400">草图 HTML + AI 提示词（中/英）+ 交互说明 + README，直接投喂 AI / 开发</span>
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
                    <div className="mt-1 border-t border-zinc-100 px-3 pb-1 pt-2">
                      <p className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                        <Sparkles size={12} />
                        AI 提示词（本地生成 · 零网络）
                      </p>
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { scope: 'page' as const, lang: 'zh' as const, label: '当前页 · 中文' },
                          { scope: 'project' as const, lang: 'zh' as const, label: '全项目 · 中文' },
                          { scope: 'page' as const, lang: 'en' as const, label: 'Current · EN' },
                          { scope: 'project' as const, lang: 'en' as const, label: 'Project · EN' },
                        ].map((item) => (
                          <button
                            key={`${item.scope}-${item.lang}`}
                            type="button"
                            role="menuitem"
                            data-testid={`export-prompt-${item.scope}-${item.lang}`}
                            onClick={() => runPrompt(item.scope, item.lang)}
                            className="rounded border border-zinc-200 px-2 py-1.5 text-[11px] text-zinc-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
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

          {/* 主体：左栏 | 画布 | 右栏 */}
          <div className="flex min-h-0 flex-1">
            <aside
              className="flex shrink-0 flex-col overflow-hidden border-r border-zinc-200 bg-white"
              style={{ width: prefs.leftCollapsed ? RAIL_WIDTH : prefs.leftWidth }}
              data-testid="editor-left-dock"
            >
              {prefs.leftCollapsed ? (
                <div className="flex flex-col items-center gap-1 py-2">
                  {LEFT_TABS.map(({ key, label, Icon }) => (
                    <IconButton
                      key={key}
                      label={label}
                      data-testid={`left-rail-${key}`}
                      className="h-8 w-8"
                      onClick={() => setPrefs((p) => ({ ...p, leftCollapsed: false, leftTab: key }))}
                    >
                      <Icon size={16} />
                    </IconButton>
                  ))}
                  <div className="my-1 h-px w-6 bg-zinc-200" />
                  <IconButton label="展开侧栏" className="h-8 w-8" onClick={() => setPrefs((p) => ({ ...p, leftCollapsed: false }))}>
                    <PanelLeftOpen size={16} />
                  </IconButton>
                </div>
              ) : (
                <>
                  <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-zinc-200 px-1.5">
                    {LEFT_TABS.map(({ key, label, Icon }) => (
                      <button
                        key={key}
                        type="button"
                        data-testid={`left-tab-${key}`}
                        aria-pressed={prefs.leftTab === key}
                        onClick={() => setPrefs((p) => ({ ...p, leftTab: key }))}
                        className={cn(
                          'flex h-7 flex-1 items-center justify-center gap-1 rounded-md text-[11px] transition-colors',
                          prefs.leftTab === key ? 'bg-blue-50 font-medium text-blue-700' : 'text-zinc-500 hover:bg-zinc-100',
                        )}
                      >
                        <Icon size={13} />
                        {label}
                      </button>
                    ))}
                    <IconButton
                      label="收起侧栏"
                      data-testid="left-collapse"
                      className="h-7 w-7"
                      onClick={() => setPrefs((p) => ({ ...p, leftCollapsed: true }))}
                    >
                      <PanelLeftClose size={14} />
                    </IconButton>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    {prefs.leftTab === 'components' ? <ComponentPanel /> : null}
                    {prefs.leftTab === 'pages' ? <PageTree /> : null}
                    {prefs.leftTab === 'layers' ? <LayersPanel /> : null}
                  </div>
                </>
              )}
            </aside>

            {!prefs.leftCollapsed ? (
              <SplitterX
                size={prefs.leftWidth}
                min={LEFT_MIN}
                max={LEFT_MAX}
                onChange={(v) => setPrefs((p) => ({ ...p, leftWidth: v }))}
              />
            ) : null}

            <Canvas />

            {!prefs.rightCollapsed ? (
              <SplitterX
                size={prefs.rightWidth}
                min={RIGHT_MIN}
                max={RIGHT_MAX}
                onChange={(v) => setPrefs((p) => ({ ...p, rightWidth: v }))}
              />
            ) : null}

            <aside
              className="flex shrink-0 flex-col overflow-hidden border-l border-zinc-200 bg-white"
              style={{ width: prefs.rightCollapsed ? RAIL_WIDTH : prefs.rightWidth }}
              data-testid="editor-right-dock"
            >
              {prefs.rightCollapsed ? (
                <div className="flex flex-col items-center gap-1 py-2">
                  {RIGHT_TABS.map(({ key, label, Icon }) => (
                    <IconButton
                      key={key}
                      label={label}
                      data-testid={`right-rail-${key}`}
                      className="h-8 w-8"
                      onClick={() => setPrefs((p) => ({ ...p, rightCollapsed: false, rightTab: key }))}
                    >
                      <Icon size={16} />
                    </IconButton>
                  ))}
                  <div className="my-1 h-px w-6 bg-zinc-200" />
                  <IconButton label="展开侧栏" className="h-8 w-8" onClick={() => setPrefs((p) => ({ ...p, rightCollapsed: false }))}>
                    <PanelRightOpen size={16} />
                  </IconButton>
                </div>
              ) : (
                <>
                  <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-zinc-200 px-1.5">
                    {RIGHT_TABS.map(({ key, label, Icon }) => (
                      <button
                        key={key}
                        type="button"
                        data-testid={`right-tab-${key}`}
                        aria-pressed={prefs.rightTab === key}
                        onClick={() => setPrefs((p) => ({ ...p, rightTab: key }))}
                        className={cn(
                          'flex h-7 flex-1 items-center justify-center gap-1 rounded-md text-[11px] transition-colors',
                          prefs.rightTab === key ? 'bg-blue-50 font-medium text-blue-700' : 'text-zinc-500 hover:bg-zinc-100',
                        )}
                      >
                        <Icon size={13} />
                        {label}
                      </button>
                    ))}
                    <IconButton
                      label="收起侧栏"
                      data-testid="right-collapse"
                      className="h-7 w-7"
                      onClick={() => setPrefs((p) => ({ ...p, rightCollapsed: true }))}
                    >
                      <PanelRightClose size={14} />
                    </IconButton>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    {prefs.rightTab === 'inspector' ? <InspectorPanel /> : null}
                    {prefs.rightTab === 'interaction' ? <InteractionPanel embedded /> : null}
                    {prefs.rightTab === 'theme' ? <ThemePanel /> : null}
                  </div>
                </>
              )}
            </aside>
          </div>
        </div>
      )}

      <DragOverlay dropAnimation={null}>
        {dragLabel ? (
          <div className="flex h-[60px] w-[76px] items-center justify-center rounded-lg border border-blue-400 bg-blue-50 text-xs font-medium text-blue-600 shadow-lg">
            {dragLabel}
          </div>
        ) : null}
      </DragOverlay>

      {previewing ? (
        <PreviewOverlay
          file={projectFile}
          initialPageId={currentPage.id}
          onExit={() => useEditorStore.getState().setPreviewing(false)}
        />
      ) : null}

      <SnapshotDialog open={snapshotOpen} onClose={() => setSnapshotOpen(false)} projectId={project.id} />

      <Dialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} title="快捷键" width={520}>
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

/** 宽度拖拽分隔条（复用 Splitter 的键盘可访问能力，仅暴露左右宽度场景） */
function SplitterX({ size, min, max, onChange }: { size: number; min: number; max: number; onChange: (v: number) => void }) {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ coord: number; size: number } | null>(null);

  useEffect(() => {
    if (!dragging) return undefined;
    const onMove = (e: PointerEvent): void => {
      const start = startRef.current;
      if (!start) return;
      const next = Math.max(min, Math.min(max, Math.round(start.size + (e.clientX - start.coord))));
      onChange(next);
    };
    const onUp = (): void => {
      startRef.current = null;
      setDragging(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging, min, max, onChange]);

  return (
    <div
      role="separator"
      aria-label="调整侧栏宽度"
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={size}
      tabIndex={0}
      data-testid="splitter-horizontal"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        startRef.current = { coord: e.clientX, size };
        setDragging(true);
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 48 : 16;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          onChange(Math.max(min, Math.min(max, size + (e.key === 'ArrowRight' ? step : -step))));
        }
      }}
      className={cn(
        'group relative z-10 h-full w-[3px] shrink-0 cursor-col-resize touch-none select-none bg-zinc-200/70 transition-colors hover:bg-blue-400 focus-visible:bg-blue-500 focus-visible:outline-none',
        dragging && 'bg-blue-500',
      )}
    >
      <span className="pointer-events-none absolute left-1/2 top-1/2 h-8 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-400/70 opacity-0 transition-opacity group-hover:opacity-100" />
    </div>
  );
}
