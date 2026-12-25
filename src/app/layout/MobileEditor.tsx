import { ArrowLeft, Layers, Play, Save, Settings2, SquareStack, X } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Canvas } from '../../canvas/Canvas';
import { COMPONENT_CATALOG, COMPONENT_LIST } from '../../components/catalog';
import { createAddLayerCommand } from '../../domain/commands/registry';
import { createLayer } from '../../domain/factory';
import { nextLayerSeq } from '../../domain/queries';
import type { LayerType } from '../../domain/types';
import { InspectorPanel } from '../../panels/InspectorPanel';
import { PageTree } from '../../panels/PageTree';
import { useEditorStore } from '../../store/editorStore';
import { selectCurrentPage, selectStyleMode } from '../../store/selectors';
import { cn } from '../../ui/cn';
import { toastSuccess } from '../../ui/Toast';

type SheetKind = 'components' | 'pages' | 'props';

const SHEET_LABELS: Record<SheetKind, string> = {
  components: '添加组件',
  pages: '页面',
  props: '属性',
};

/**
 * 移动端简易编辑器（< 768px）：画布单屏显示，隐藏侧边栏；
 * 底部弹出面板完成组件添加、属性编辑、页面切换，保留新建页面 / 拖拽 / 属性 / 预览 / 保存。
 */
export function MobileEditor({ onExit, onSave, onPreview }: { onExit: () => void; onSave: () => void; onPreview: () => void }) {
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  const page = useEditorStore(selectCurrentPage);
  const styleMode = useEditorStore(selectStyleMode);
  const dirty = useEditorStore((s) => s.dirty);
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [query, setQuery] = useState('');

  if (!project || !page) return null;

  const keyword = query.trim().toLowerCase();
  const components = COMPONENT_LIST.filter((meta) => !keyword || meta.label.toLowerCase().includes(keyword) || meta.type.includes(keyword));

  const addComponent = (type: LayerType): void => {
    const state = useEditorStore.getState();
    const current = selectCurrentPage(state);
    if (!current) return;
    const meta = COMPONENT_CATALOG[type];
    const width = Math.min(meta.defaultSize.width, current.artboard.width - 24);
    const height = Math.min(meta.defaultSize.height, current.artboard.height - 24);
    const layer = createLayer(type, {
      seq: nextLayerSeq(current, type),
      x: Math.round((current.artboard.width - width) / 2),
      y: Math.round((current.artboard.height - height) / 2),
      width,
      height,
    });
    state.dispatch(createAddLayerCommand(current.id, layer));
    state.select([layer.id]);
    setSheet(null);
    toastSuccess(`已添加「${meta.label}」，可在「属性」中调整`);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F4F5F7]" data-testid="mobile-editor">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-2">
        <button type="button" onClick={onExit} aria-label="返回项目列表" className="flex h-8 items-center gap-0.5 rounded px-1 text-xs text-zinc-600">
          <ArrowLeft size={15} />
          项目
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-zinc-800">{project.name}</div>
          <div className="truncate text-[10px] text-zinc-400">
            {page.name} · {page.artboard.width}×{page.artboard.height}
            {dirty ? ' · 未保存' : ''}
          </div>
        </div>
        <button type="button" onClick={onPreview} aria-label="预览" className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-zinc-600">
          <Play size={14} />
          预览
        </button>
        <button type="button" onClick={onSave} aria-label="保存" className="flex h-8 items-center gap-1 rounded-md bg-blue-600 px-2.5 text-xs text-white">
          <Save size={14} />
          保存
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <Canvas />
        <div className="pointer-events-none absolute left-2 top-2 rounded bg-white/85 px-2 py-0.5 text-[10px] text-zinc-500 ring-1 ring-black/5">
          {styleMode === 'lofi' ? '线框' : '高保真'} · 双指缩放 / 拖拽画布
        </div>
      </div>

      <nav className="flex h-14 shrink-0 items-stretch border-t border-zinc-200 bg-white" aria-label="移动端工具栏">
        <MobileTab icon={<SquareStack size={18} />} label="组件" active={sheet === 'components'} onClick={() => setSheet(sheet === 'components' ? null : 'components')} />
        <MobileTab icon={<Layers size={18} />} label="页面" active={sheet === 'pages'} onClick={() => setSheet(sheet === 'pages' ? null : 'pages')} />
        <MobileTab icon={<Settings2 size={18} />} label="属性" active={sheet === 'props'} onClick={() => setSheet(sheet === 'props' ? null : 'props')} />
        <MobileTab icon={<Play size={18} />} label="预览" onClick={onPreview} />
      </nav>

      {sheet ? (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/25" onClick={() => setSheet(null)}>
          <div
            className="flex max-h-[70vh] min-h-[40vh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-100 px-4">
              <span className="text-xs font-semibold text-zinc-700">{SHEET_LABELS[sheet]}</span>
              <button type="button" aria-label="关闭面板" onClick={() => setSheet(null)} className="rounded p-1 text-zinc-400">
                <X size={16} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {sheet === 'components' ? (
                <div className="space-y-2 p-3">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索组件，如 按钮 / 列表 / 表格"
                    className="h-9 w-full rounded-md border border-zinc-200 px-3 text-xs outline-none focus:border-blue-500"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    {components.map((meta) => (
                      <button
                        key={meta.type}
                        type="button"
                        onClick={() => addComponent(meta.type)}
                        className="flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-1 text-[11px] text-zinc-600 active:bg-blue-50"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded bg-zinc-100 text-[10px] text-zinc-500">
                          {meta.label.slice(0, 1)}
                        </span>
                        <span className="w-full truncate text-center">{meta.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {sheet === 'pages' ? <PageTree /> : null}
              {sheet === 'props' ? <InspectorPanel /> : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MobileTab({ icon, label, active, onClick }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] transition-colors',
        active ? 'text-blue-600' : 'text-zinc-500',
      )}
    >
      {icon}
      {label}
    </button>
  );
}
