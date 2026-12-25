import { useDraggable } from '@dnd-kit/core';
import {
  AlertTriangle,
  AppWindow,
  ArrowRight,
  Award,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronsRight,
  Circle,
  Download,
  GitBranch,
  Hash,
  Images,
  Inbox,
  LayoutGrid,
  LayoutPanelTop,
  List,
  ListOrdered,
  Loader2,
  MessageSquare,
  Minus,
  Network,
  PanelLeft,
  PanelTop,
  Plus,
  RectangleHorizontal,
  Rows3,
  Search,
  SlidersHorizontal,
  Square,
  SquareStack,
  Star,
  Table,
  Tag,
  TextCursorInput,
  ToggleRight,
  Trash2,
  TrendingUp,
  Type,
  Upload,
  User,
  Waves,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { COMPONENT_CATALOG, COMPONENT_LIST } from '../components/catalog';
import type { ComponentCategory, ComponentMeta } from '../components/catalog';
import { LayerRenderer } from '../components/renderers';
import { createSetStyleModeCommand, createUpdateTokensCommand } from '../domain/commands/registry';
import { createLayer } from '../domain/factory';
import { tokensOf } from '../domain/tokens';
import type { CustomComponentDef, DesignTokens, Layer, StyleMode } from '../domain/types';
import { downloadBlob } from '../exporter/download';
import {
  addCustomComponent,
  buildComponentPackage,
  findDuplicateCustomComponents,
  importCustomComponents,
  listCustomComponents,
  listFavorites,
  parseComponentPackage,
  removeCustomComponent,
  saveFavorites,
  serializeComponentPackage,
} from '../storage/componentLibrary';
import type { DuplicateImportStrategy } from '../storage/componentLibrary';
import { useEditorStore } from '../store/editorStore';
import { selectCurrentPage, selectSelectedLayers, selectStyleMode } from '../store/selectors';
import { toastError, toastSuccess, toastWarning } from '../ui/Toast';

const ICONS: Record<string, LucideIcon> = {
  Square,
  Type,
  RectangleHorizontal,
  TextCursorInput,
  Image: Square,
  List,
  PanelTop,
  LayoutPanelTop,
  Star,
  ChevronDown,
  ToggleRight,
  Circle,
  Calendar,
  Hash,
  Search,
  Table,
  Tag,
  User,
  Award,
  BarChart3,
  TrendingUp,
  SlidersHorizontal,
  ChevronsRight,
  ListOrdered,
  ArrowRight,
  GitBranch,
  PanelLeft,
  Inbox,
  SquareStack,
  AlertTriangle,
  Minus,
  Images,
  Upload,
  MessageSquare,
  LayoutGrid,
  AppWindow,
  Loader2,
  Waves,
  Network,
  Workflow,
  Rows3,
};

const CATEGORY_ORDER: ComponentCategory[] = ['基础', '表单', '数据', '导航', '反馈', '图表'];

const THUMB_W = 112;
const THUMB_H = 44;

function LayerThumb({
  layers,
  width,
  height,
  styleMode,
  tokens,
}: {
  layers: Layer[];
  width: number;
  height: number;
  styleMode: StyleMode;
  tokens: DesignTokens;
}) {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const scale = Math.min(THUMB_W / safeW, THUMB_H / safeH);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative h-11 w-full overflow-hidden rounded-md border border-zinc-100 bg-zinc-50/80"
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: safeW,
          height: safeH,
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {layers.map((layer) => (
          <div
            key={layer.id}
            style={{
              position: 'absolute',
              left: layer.x,
              top: layer.y,
              width: layer.width,
              height: layer.height,
              transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
              opacity: Math.max(0, Math.min(1, (layer.style.opacity ?? 100) / 100)),
              display: layer.visible ? 'block' : 'none',
              boxSizing: 'border-box',
            }}
          >
            <LayerRenderer layer={layer} styleMode={styleMode} tokens={tokens} />
          </div>
        ))}
      </div>
    </div>
  );
}

function FavoriteButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={`${active ? '取消收藏' : '收藏'}${label}`}
      aria-pressed={active}
      title={active ? '取消收藏' : '收藏'}
      data-favorite={active ? 'true' : 'false'}
      className="absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-md bg-white/80 text-zinc-300 transition-colors hover:bg-amber-50 hover:text-amber-500"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <Star size={11} fill={active ? '#F59E0B' : 'none'} color={active ? '#F59E0B' : 'currentColor'} />
    </button>
  );
}

function DraggableItem({
  meta,
  styleMode,
  tokens,
  favorite,
  onToggleFavorite,
}: {
  meta: ComponentMeta;
  styleMode: StyleMode;
  tokens: DesignTokens;
  favorite: boolean;
  onToggleFavorite: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `catalog:${meta.type}`,
    data: { type: meta.type },
  });
  const Icon = ICONS[meta.icon] ?? Square;
  const sampleLayer = useMemo(() => createLayer(meta.type, { seq: 1 }), [meta.type]);
  return (
    <div
      ref={setNodeRef}
      data-testid={`catalog-${meta.type}`}
      title={`拖拽「${meta.label}」到画板`}
      className={`relative flex min-h-[76px] cursor-grab touch-none select-none flex-col items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-1.5 pb-1.5 pt-2 text-[11px] text-zinc-600 shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-600 active:cursor-grabbing ${
        isDragging ? 'opacity-40' : ''
      }`}
      {...attributes}
      {...listeners}
    >
      <FavoriteButton active={favorite} onClick={onToggleFavorite} label={meta.label} />
      <LayerThumb layers={[sampleLayer]} width={sampleLayer.width} height={sampleLayer.height} styleMode={styleMode} tokens={tokens} />
      <span className="flex w-full min-w-0 items-center justify-center gap-1 px-0.5">
        <Icon size={11} strokeWidth={1.8} className="shrink-0 text-zinc-400" />
        <span className="truncate">{meta.label}</span>
      </span>
    </div>
  );
}

function CustomDraggableItem({
  def,
  styleMode,
  tokens,
  favorite,
  onToggleFavorite,
  onDelete,
}: {
  def: CustomComponentDef;
  styleMode: StyleMode;
  tokens: DesignTokens;
  favorite: boolean;
  onToggleFavorite: () => void;
  onDelete: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `custom:${def.id}`,
    data: { customId: def.id },
  });
  return (
    <div
      ref={setNodeRef}
      data-testid={`catalog-custom-${def.id}`}
      title={`拖拽自定义组件「${def.name}」到画板`}
      className={`relative flex min-h-[76px] cursor-grab touch-none select-none flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-violet-200 bg-violet-50/40 px-1.5 pb-1.5 pt-2 text-[11px] text-violet-700 shadow-sm transition-colors hover:border-violet-400 hover:bg-violet-50 active:cursor-grabbing ${
        isDragging ? 'opacity-40' : ''
      }`}
      {...attributes}
      {...listeners}
    >
      <FavoriteButton active={favorite} onClick={onToggleFavorite} label={def.name} />
      <button
        type="button"
        aria-label={`删除自定义组件 ${def.name}`}
        title="删除自定义组件"
        className="absolute left-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-md bg-white/80 text-violet-300 transition-colors hover:bg-red-50 hover:text-red-500"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
      >
        <Trash2 size={11} />
      </button>
      <LayerThumb layers={def.layers} width={def.width} height={def.height} styleMode={styleMode} tokens={tokens} />
      <span className="w-full truncate px-0.5 text-center">{def.name}</span>
    </div>
  );
}

/**
 * 左侧组件库：分类浏览 + 搜索 + 收藏 + 缩略图 + 自定义组件 + 组件包导入导出。
 * 支持一键切换 简约 / 草图 风格；所有自定义数据仅保存在本机 localStorage。
 */
export function ComponentPanel() {
  const styleMode = useEditorStore(selectStyleMode);
  const tokenPatch = useEditorStore((s) => s.projectFile?.project.tokens);
  const theme = useEditorStore((s) => s.projectFile?.project.theme);
  const tokens = useMemo(() => tokensOf({ tokens: tokenPatch, theme }), [tokenPatch, theme]);
  const [query, setQuery] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => listFavorites());
  const [custom, setCustom] = useState<CustomComponentDef[]>(() => listCustomComponents());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const keyword = query.trim().toLowerCase();

  const toggleFavorite = (key: string): void => {
    setFavorites((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      saveFavorites(next);
      return next;
    });
  };

  const refreshCustom = (): void => setCustom(listCustomComponents());

  const onSaveSelection = (): void => {
    const state = useEditorStore.getState();
    const page = selectCurrentPage(state);
    const selected = selectSelectedLayers(state);
    if (!page || selected.length === 0) {
      toastWarning('请先在画布中选中要保存为组件的图层');
      return;
    }
    const ids = new Set(selected.map((l) => l.id));
    const ordered = page.layers.filter((l) => ids.has(l.id));
    if (ordered.length === 0) return;
    const minX = Math.min(...ordered.map((l) => l.x));
    const minY = Math.min(...ordered.map((l) => l.y));
    const maxX = Math.max(...ordered.map((l) => l.x + l.width));
    const maxY = Math.max(...ordered.map((l) => l.y + l.height));
    const fallbackName = ordered.length === 1 ? ordered[0].name : `自定义组件 ${custom.length + 1}`;
    const input = window.prompt('自定义组件名称（仅保存在本机，可导出为组件包分享）', fallbackName);
    if (input === null) return;
    const normalized = ordered.map((l) => {
      const copy = JSON.parse(JSON.stringify(l)) as Layer;
      copy.x = l.x - minX;
      copy.y = l.y - minY;
      return copy;
    });
    try {
      const def = addCustomComponent({
        name: input.trim() || fallbackName,
        category: '自定义',
        width: maxX - minX,
        height: maxY - minY,
        layers: normalized,
      });
      refreshCustom();
      toastSuccess(`已保存自定义组件「${def.name}」，可直接拖入画板`);
    } catch (err) {
      toastError(err);
    }
  };

  const onDeleteCustom = (def: CustomComponentDef): void => {
    if (!window.confirm(`删除自定义组件「${def.name}」？`)) return;
    removeCustomComponent(def.id);
    setFavorites((prev) => {
      const next = prev.filter((k) => k !== `custom:${def.id}`);
      saveFavorites(next);
      return next;
    });
    refreshCustom();
    toastSuccess('已删除自定义组件');
  };

  const onExportPackage = (): void => {
    try {
      const components = listCustomComponents();
      const projectTokens = useEditorStore.getState().projectFile?.project.tokens;
      if (components.length === 0 && !projectTokens) {
        toastWarning('还没有可导出的自定义组件或 Token');
        return;
      }
      const pkg = buildComponentPackage(components, projectTokens);
      const blob = new Blob([serializeComponentPackage(pkg)], { type: 'application/json;charset=utf-8' });
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `easy-design-components-${stamp}.json`);
      toastSuccess(`已导出组件包（${components.length} 个自定义组件${projectTokens ? ' + Token' : ''}）`);
    } catch (err) {
      toastError(err);
    }
  };

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { components, tokens: importedTokens } = parseComponentPackage(text);
      const duplicates = findDuplicateCustomComponents(components);
      let strategy: DuplicateImportStrategy = 'overwrite';
      if (duplicates.length > 0) {
        const names = duplicates.slice(0, 3).map((c) => `「${c.name}」`).join('、');
        const more = duplicates.length > 3 ? ` 等 ${duplicates.length} 项` : '';
        const overwrite = window.confirm(
          `检测到 ${duplicates.length} 个同分组同名自定义组件：${names}${more}。\n确定 = 覆盖已有组件；取消 = 跳过重复项（其余组件仍会导入）。`,
        );
        strategy = overwrite ? 'overwrite' : 'skip';
      }
      const written = importCustomComponents(components, strategy);
      if (importedTokens) {
        useEditorStore.getState().dispatch(createUpdateTokensCommand(importedTokens));
      }
      refreshCustom();
      const dupNote = duplicates.length > 0
        ? `（${strategy === 'overwrite' ? '覆盖' : '跳过'} ${duplicates.length} 个重复项）`
        : '';
      toastSuccess(`已导入 ${written.length} 个自定义组件${dupNote}${importedTokens ? '，并应用组件包 Token' : ''}`);
    } catch (err) {
      toastError(err);
    }
  };

  const visibleCustom = custom.filter((c) => {
    if (favOnly && !favorites.includes(`custom:${c.id}`)) return false;
    if (!keyword) return true;
    return `${c.name} ${c.category ?? '自定义'} 自定义`.toLowerCase().includes(keyword);
  });

  // 自定义组件按 category 分组，保持首次出现顺序，默认分组排最后
  const customGroups: { category: string; items: CustomComponentDef[] }[] = [];
  for (const def of visibleCustom) {
    const category = def.category || '自定义';
    let group = customGroups.find((g) => g.category === category);
    if (!group) {
      group = { category, items: [] };
      customGroups.push(group);
    }
    group.items.push(def);
  }
  customGroups.sort((a, b) => Number(a.category === '自定义') - Number(b.category === '自定义'));

  const grouped = CATEGORY_ORDER.map((category) => ({
    category,
    items: COMPONENT_LIST.filter((m) => {
      if ((m.category ?? '基础') !== category) return false;
      if (favOnly && !favorites.includes(`type:${m.type}`)) return false;
      if (!keyword) return true;
      return `${m.label} ${m.type} ${m.category ?? '基础'}`.toLowerCase().includes(keyword);
    }),
  })).filter((g) => g.items.length > 0);

  const totalCount = COMPONENT_LIST.length + custom.length;
  const hasResults = customGroups.length > 0 || grouped.length > 0;

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="component-panel">
      <div className="shrink-0 space-y-2 border-b border-zinc-100 px-3 pb-2.5 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-baseline gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            组件库
            <span className="text-[10px] font-normal text-zinc-400">({totalCount})</span>
          </h2>
          <button
            type="button"
            data-testid="save-custom-component"
            title="把画布中选中的图层另存为本地自定义组件"
            className="inline-flex h-6 items-center gap-1 rounded-md bg-blue-50 px-2 text-[11px] font-medium text-blue-600 transition-colors hover:bg-blue-100"
            onClick={onSaveSelection}
          >
            <Plus size={11} />
            存为组件
          </button>
        </div>

        <div className="relative">
          <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            aria-label="搜索组件"
            data-testid="component-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索组件（中文 / 英文类型）"
            className="h-7 w-full rounded-md border border-zinc-200 bg-white pl-6 pr-[52px] text-xs text-zinc-700 outline-none transition-colors placeholder:text-zinc-400 focus:border-blue-400 focus:ring-1 focus:ring-blue-100"
          />
          <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
            <button
              type="button"
              data-testid="import-package"
              title="导入组件包 JSON（自定义组件 + Token）"
              aria-label="导入组件包"
              className="flex h-5 w-5 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-blue-600"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={12} />
            </button>
            <button
              type="button"
              data-testid="export-package"
              title="导出组件包 JSON（自定义组件 + 当前 Token）"
              aria-label="导出组件包"
              className="flex h-5 w-5 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-blue-600"
              onClick={onExportPackage}
            >
              <Download size={12} />
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="package-file-input"
            onChange={(e) => void onImportFile(e)}
          />
        </div>

        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1" role="group" aria-label="组件筛选">
            <button
              type="button"
              aria-pressed={!favOnly}
              data-testid="filter-all"
              onClick={() => setFavOnly(false)}
              className={`h-5 rounded px-2 text-[11px] transition-colors ${
                !favOnly ? 'bg-zinc-800 text-white' : 'bg-zinc-100 text-zinc-500 hover:text-zinc-700'
              }`}
            >
              全部
            </button>
            <button
              type="button"
              aria-pressed={favOnly}
              data-testid="filter-favorites"
              onClick={() => setFavOnly(true)}
              className={`inline-flex h-5 items-center gap-1 rounded px-2 text-[11px] transition-colors ${
                favOnly ? 'bg-amber-500 text-white' : 'bg-zinc-100 text-zinc-500 hover:text-zinc-700'
              }`}
            >
              <Star size={10} fill={favOnly ? '#FFFFFF' : 'none'} />
              收藏
            </button>
          </div>
          <div className="flex items-center rounded bg-zinc-100 p-0.5 text-[10px]" role="group" aria-label="一键切换风格">
            <button
              type="button"
              aria-pressed={styleMode === 'hifi'}
              data-testid="panel-style-hifi"
              title="切换为简约 / 高保真风格"
              onClick={() => {
                if (styleMode !== 'hifi') useEditorStore.getState().dispatch(createSetStyleModeCommand('hifi'));
              }}
              className={`h-5 rounded px-1.5 transition-colors ${
                styleMode === 'hifi' ? 'bg-white text-blue-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'
              }`}
            >
              简约
            </button>
            <button
              type="button"
              aria-pressed={styleMode === 'lofi'}
              data-testid="panel-style-lofi"
              title="切换为手绘草图风格（不改数据）"
              onClick={() => {
                if (styleMode !== 'lofi') useEditorStore.getState().dispatch(createSetStyleModeCommand('lofi'));
              }}
              className={`h-5 rounded px-1.5 transition-colors ${
                styleMode === 'lofi' ? 'bg-white text-blue-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'
              }`}
            >
              草图
            </button>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3 pt-2.5">
        {!hasResults ? (
          <div className="rounded-lg border border-dashed border-zinc-200 px-3 py-6 text-center text-[11px] leading-5 text-zinc-400">
            {favOnly ? '还没有符合条件的收藏组件，点击组件右上角星标收藏。' : '未找到匹配的组件，试试其他关键词。'}
          </div>
        ) : null}

        {customGroups.map(({ category, items }) => (
          <div key={category} data-testid={`custom-group-${category}`}>
            <p className="mb-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-500">
              {category}（{items.length}）· 仅存本机
            </p>
            <div className="grid grid-cols-2 gap-2">
              {items.map((def) => (
                <CustomDraggableItem
                  key={def.id}
                  def={def}
                  styleMode={styleMode}
                  tokens={tokens}
                  favorite={favorites.includes(`custom:${def.id}`)}
                  onToggleFavorite={() => toggleFavorite(`custom:${def.id}`)}
                  onDelete={() => onDeleteCustom(def)}
                />
              ))}
            </div>
          </div>
        ))}

        {grouped.map(({ category, items }) => (
          <div key={category} data-testid={`category-${category}`}>
            <p className="mb-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              {category}（{items.length}）
            </p>
            <div className="grid grid-cols-2 gap-2">
              {items.map((meta) => (
                <DraggableItem
                  key={meta.type}
                  meta={meta}
                  styleMode={styleMode}
                  tokens={tokens}
                  favorite={favorites.includes(`type:${meta.type}`)}
                  onToggleFavorite={() => toggleFavorite(`type:${meta.type}`)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export { COMPONENT_CATALOG };
