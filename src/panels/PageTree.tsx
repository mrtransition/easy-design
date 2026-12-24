import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { FileText, GripVertical, Plus, SquareStack, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  createAddPageCommand,
  createDeletePageCommand,
  createRenamePageCommand,
  createReorderPagesCommand,
} from '../domain/commands/registry';
import { createPage } from '../domain/factory';
import { normalPages } from '../domain/queries';
import type { Page } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { cn } from '../ui/cn';
import { toastWarning } from '../ui/Toast';

interface PageRowProps {
  page: Page;
  isActive: boolean;
  onSwitch: (pageId: string) => void;
  onRename: (pageId: string, name: string) => void;
  onDelete: (page: Page) => void;
}

function PageRow({ page, isActive, onSwitch, onRename, onDelete }: PageRowProps) {
  const { setNodeRef: setDragRef, attributes, listeners, isDragging } = useDraggable({
    id: `page-drag:${page.id}`,
    data: { pageId: page.id },
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `page-drop:${page.id}`,
    data: { pageId: page.id },
  });

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(page.name);
  const cancelRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    setDraft(page.name);
    cancelRef.current = false;
    const el = inputRef.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, [editing, page.name]);

  const commit = (): void => {
    if (!cancelRef.current) {
      const name = draft.trim();
      if (name && name !== page.name) onRename(page.id, name);
    }
    setEditing(false);
  };

  return (
    <li
      ref={setDropRef}
      data-testid={`page-row-${page.id}`}
      data-active={isActive ? 'true' : 'false'}
      className={cn(
        'group relative flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-sm',
        isActive ? 'bg-blue-50 text-blue-700' : 'text-zinc-700 hover:bg-zinc-100',
        isDragging && 'opacity-40',
        isOver && 'ring-1 ring-blue-400',
      )}
    >
      <button
        ref={setDragRef}
        type="button"
        aria-label={`拖拽排序 ${page.name}`}
        title="拖拽排序"
        className="shrink-0 cursor-grab touch-none rounded p-0.5 text-zinc-300 transition-colors hover:text-zinc-500 active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} />
      </button>

      {page.kind === 'popup' ? (
        <SquareStack size={14} className="shrink-0 opacity-70" />
      ) : (
        <FileText size={14} className="shrink-0 opacity-70" />
      )}

      {editing ? (
        <input
          ref={inputRef}
          aria-label="页面名称"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancelRef.current = true;
              setEditing(false);
            }
          }}
          className="h-6 min-w-0 flex-1 rounded border border-blue-300 bg-white px-1.5 text-sm text-zinc-800 outline-none"
        />
      ) : (
        <button
          type="button"
          title={`${page.name}（双击重命名）`}
          onClick={() => onSwitch(page.id)}
          onDoubleClick={() => setEditing(true)}
          className="min-w-0 flex-1 truncate text-left"
        >
          {page.name}
        </button>
      )}

      {page.kind === 'popup' ? (
        <span className="shrink-0 rounded bg-zinc-200/70 px-1 text-[10px] leading-4 text-zinc-500">弹窗</span>
      ) : null}

      {!editing ? (
        <button
          type="button"
          aria-label={`删除 ${page.name}`}
          title="删除页面"
          onClick={() => onDelete(page)}
          className="shrink-0 rounded p-0.5 text-zinc-400 opacity-0 transition-opacity hover:bg-zinc-200 hover:text-red-500 group-hover:opacity-100 focus:opacity-100"
        >
          <Trash2 size={13} />
        </button>
      ) : null}
    </li>
  );
}

/** 页面树：全部页面 + 弹窗；支持切换、双击重命名、拖拽排序、删除（级联清理交互）。 */
export function PageTree() {
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  const currentPageId = useEditorStore((s) => s.currentPageId);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  if (!project) return null;

  const addPage = (kind: 'page' | 'popup'): void => {
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj) return;
    const count = proj.pages.filter((p) => p.kind === kind).length + 1;
    const page = createPage(kind, proj.artboardType, { name: kind === 'popup' ? `弹窗 ${count}` : `页面 ${count}` });
    state.dispatch(createAddPageCommand(page));
    state.setCurrentPage(page.id);
  };

  const rename = (pageId: string, name: string): void => {
    useEditorStore.getState().dispatch(createRenamePageCommand(pageId, name));
  };

  const remove = (page: Page): void => {
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj) return;
    if (page.kind === 'page' && normalPages(proj).length <= 1) {
      toastWarning('至少保留一个普通页面');
      return;
    }
    const ok = window.confirm(`确定删除「${page.name}」吗？该页上的图层及指向它的交互会一并删除。`);
    if (!ok) return;
    state.dispatch(createDeletePageCommand(page.id));
  };

  const onDragEnd = (event: DragEndEvent): void => {
    const activeId = event.active.data.current?.pageId as string | undefined;
    const overId = event.over?.data.current?.pageId as string | undefined;
    if (activeId && overId && activeId !== overId) {
      useEditorStore.getState().dispatch(createReorderPagesCommand(activeId, overId));
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col" data-testid="page-tree">
      <header className="flex items-center justify-between px-4 pb-1 pt-3">
        <h2 className="text-xs font-semibold tracking-wide text-zinc-500">页面（{project.pages.length}）</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="add-page"
            onClick={() => addPage('page')}
            title="新增页面"
            className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
          >
            <Plus size={12} />
            页面
          </button>
          <button
            type="button"
            data-testid="add-popup"
            onClick={() => addPage('popup')}
            title="新增弹窗"
            className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
          >
            <Plus size={12} />
            弹窗
          </button>
        </div>
      </header>

      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          {project.pages.map((page) => (
            <PageRow
              key={page.id}
              page={page}
              isActive={page.id === currentPageId}
              onSwitch={(id) => useEditorStore.getState().setCurrentPage(id)}
              onRename={rename}
              onDelete={remove}
            />
          ))}
        </ul>
      </DndContext>
    </section>
  );
}