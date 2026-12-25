import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { Bookmark, ChevronDown, FileText, FolderCog, GripVertical, LayoutTemplate, Plus, SquareStack, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createAddPageCommand,
  createAddUserTemplatePageCommand,
  createDeletePageCommand,
  createRenamePageCommand,
  createReorderPagesCommand,
} from '../domain/commands/registry';
import { createPage } from '../domain/factory';
import { buildPageTemplate, PAGE_TEMPLATES } from '../domain/pageTemplates';
import type { PageTemplateKind } from '../domain/pageTemplates';
import { instantiateUserTemplate } from '../domain/userTemplates';
import { normalPages } from '../domain/queries';
import { listUserTemplates } from '../storage/templateLibrary';
import type { UserTemplateDef } from '../storage/templateLibrary';
import type { Page } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { cn } from '../ui/cn';
import { toastSuccess, toastWarning } from '../ui/Toast';
import { TemplateManagerDialog } from './TemplateManagerDialog';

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
        'group relative flex min-h-[32px] items-center gap-1.5 rounded-md px-2 py-2 text-[13px]',
        isActive ? 'bg-blue-50 font-medium text-blue-700' : 'text-zinc-700 hover:bg-zinc-100',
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
  const [tplOpen, setTplOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [managerNonce, setManagerNonce] = useState(0);
  const tplRef = useRef<HTMLDivElement>(null);

  // 用户自定义模板：下拉打开时刷新一次（刚保存的模板即时出现），管理器关闭后也刷新
  const [userTemplates, setUserTemplates] = useState<UserTemplateDef[]>([]);
  useEffect(() => {
    setUserTemplates(listUserTemplates());
  }, [tplOpen, managerNonce]);
  const maxUserTemplates = 6;
  const shownUserTemplates = useMemo(() => userTemplates.slice(0, maxUserTemplates), [userTemplates]);

  useEffect(() => {
    if (!tplOpen) return undefined;
    const onDown = (e: PointerEvent): void => {
      if (tplRef.current && !tplRef.current.contains(e.target as Node)) setTplOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [tplOpen]);

  if (!project) return null;

  const addTemplate = (kind: PageTemplateKind): void => {
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj) return;
    const page = buildPageTemplate(kind, proj);
    state.dispatch(createAddPageCommand(page));
    state.setCurrentPage(page.id);
    setTplOpen(false);
    toastSuccess(`已添加「${page.name}」页面模板，可继续修改文案与样式`);
  };

  const addUserTemplate = (tpl: UserTemplateDef): void => {
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj) return;
    const { page, interactions } = instantiateUserTemplate(tpl, proj);
    state.dispatch(createAddUserTemplatePageCommand(page, interactions));
    state.setCurrentPage(page.id);
    setTplOpen(false);
    toastSuccess(`已应用自定义模板「${tpl.name}」，新增页面可继续修改`);
  };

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
    <section
      className="flex h-full min-h-0 flex-col overflow-hidden bg-white"
      data-testid="page-tree"
    >
      <header className="shrink-0 border-b border-zinc-100 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <h2 className="flex shrink-0 items-baseline gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            页面
            <span className="text-[10px] font-normal text-zinc-400">({project.pages.length})</span>
          </h2>
          <div className="flex flex-wrap items-center gap-0.5">
            <div className="relative" ref={tplRef}>
              <button
                type="button"
                data-testid="page-template-toggle"
                aria-haspopup="menu"
                aria-expanded={tplOpen}
                title="从页面模板新增（登录 / 列表 / 表单）"
                onClick={() => setTplOpen((v) => !v)}
                className="flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
              >
                <LayoutTemplate size={12} />
                模板
                <ChevronDown size={10} className={tplOpen ? 'rotate-180' : ''} />
              </button>
              {tplOpen ? (
                <div
                  role="menu"
                  data-testid="page-template-menu"
                  className="absolute left-0 top-full z-30 mt-1 max-h-[60vh] min-w-max overflow-y-auto rounded-lg border border-zinc-200 bg-white py-1 shadow-xl"
                >
                  {PAGE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.kind}
                      type="button"
                      role="menuitem"
                      data-testid={`page-template-${tpl.kind}`}
                      className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left transition-colors hover:bg-blue-50"
                      onClick={() => addTemplate(tpl.kind)}
                    >
                      <span className="w-full whitespace-nowrap text-xs font-medium text-zinc-700">{tpl.label}</span>
                      <span className="w-full whitespace-nowrap text-[10px] text-zinc-400" title={tpl.description}>
                        {tpl.description}
                      </span>
                    </button>
                  ))}
                  {shownUserTemplates.length > 0 ? (
                    <>
                      <div className="mt-1 flex items-center gap-1 border-t border-zinc-100 px-3 pb-1 pt-2 text-[10px] font-medium text-zinc-400">
                        <Bookmark size={10} />
                        自定义模板
                      </div>
                      {shownUserTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          role="menuitem"
                          data-testid={`page-user-template-${tpl.id}`}
                          className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left transition-colors hover:bg-blue-50"
                          onClick={() => addUserTemplate(tpl)}
                        >
                          <span className="w-full whitespace-nowrap text-xs font-medium text-zinc-700">{tpl.name}</span>
                          <span className="w-full whitespace-nowrap text-[10px] text-zinc-400" title={tpl.description}>
                            {tpl.description || `${tpl.category} · ${tpl.layers.length} 图层`}
                          </span>
                        </button>
                      ))}
                      {userTemplates.length > maxUserTemplates ? (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="page-template-more"
                          className="w-full whitespace-nowrap px-3 py-1.5 text-left text-[11px] text-blue-600 transition-colors hover:bg-blue-50"
                          onClick={() => {
                            setTplOpen(false);
                            setManagerOpen(true);
                          }}
                        >
                          还有 {userTemplates.length - maxUserTemplates} 个，打开模板管理查看
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              data-testid="template-manager-toggle"
              aria-label="模板管理"
              title="模板管理（保存 / 应用自定义模板）"
              onClick={() => {
                setTplOpen(false);
                setManagerOpen(true);
                setManagerNonce((n) => n + 1);
              }}
              className="flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
            >
              <FolderCog size={12} />
              管理
            </button>
            <div className="mx-0.5 h-4 w-px shrink-0 bg-zinc-200" />
            <button
              type="button"
              data-testid="add-page"
              onClick={() => addPage('page')}
              title="新增页面"
              className="flex h-6 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
            >
              <Plus size={12} />
              页面
            </button>
            <button
              type="button"
              data-testid="add-popup"
              onClick={() => addPage('popup')}
              title="新增弹窗"
              className="flex h-6 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
            >
              <Plus size={12} />
              弹窗
            </button>
          </div>
        </div>
      </header>

      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-2">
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
      {managerOpen ? (
        <TemplateManagerDialog
          open
          onClose={() => {
            setManagerOpen(false);
            setManagerNonce((n) => n + 1); // 关闭后刷新下拉中的自定义模板
          }}
        />
      ) : null}
    </section>
  );
}