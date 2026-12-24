import { useDraggable } from '@dnd-kit/core';
import { Image, LayoutPanelTop, List, PanelTop, RectangleHorizontal, Square, Star, TextCursorInput, Type } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { COMPONENT_LIST } from '../components/catalog';
import type { ComponentMeta } from '../components/catalog';
import { cn } from '../ui/cn';

const ICONS: Record<string, LucideIcon> = {
  Square,
  Type,
  RectangleHorizontal,
  TextCursorInput,
  Image,
  List,
  PanelTop,
  LayoutPanelTop,
  Star,
};

function DraggableItem({ meta }: { meta: ComponentMeta }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `catalog:${meta.type}`,
    data: { type: meta.type },
  });
  const Icon = ICONS[meta.icon] ?? Square;
  return (
    <button
      ref={setNodeRef}
      type="button"
      data-testid={`catalog-${meta.type}`}
      title={`拖拽「${meta.label}」到画板`}
      className={cn(
        'flex h-[60px] cursor-grab touch-none select-none flex-col items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 active:cursor-grabbing',
        isDragging && 'opacity-40',
      )}
      {...attributes}
      {...listeners}
    >
      <Icon size={18} strokeWidth={1.8} />
      <span>{meta.label}</span>
    </button>
  );
}

/** 左侧组件面板：9 类内置组件，拖拽到画板生成图层（@dnd-kit/core）。 */
export function ComponentPanel() {
  return (
    <section className="flex shrink-0 flex-col border-b border-zinc-200">
      <header className="flex items-center justify-between px-4 pb-1 pt-3">
        <h2 className="text-xs font-semibold tracking-wide text-zinc-500">组件库</h2>
        <span className="text-[11px] text-zinc-400">拖拽到画板</span>
      </header>
      <div className="grid grid-cols-3 gap-2 px-3 pb-3 pt-2">
        {COMPONENT_LIST.map((meta) => (
          <DraggableItem key={meta.type} meta={meta} />
        ))}
      </div>
    </section>
  );
}