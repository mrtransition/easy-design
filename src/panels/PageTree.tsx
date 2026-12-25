import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import type { CollisionDetection, DragEndEvent } from '@dnd-kit/core';
import {
  Bookmark,
  ChevronDown,
  FileText,
  Folder,
  FolderCog,
  FolderOpen,
  FolderPlus,
  GripVertical,
  LayoutTemplate,
  Plus,
  Sparkles,
  SquareStack,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  createAddFolderCommand,
  createAddPageCommand,
  createAddUserTemplatePageCommand,
  createDeleteFolderCommand,
  createDeletePageCommand,
  createMoveFolderCommand,
  createMovePageIntoFolderCommand,
  createMovePageNearCommand,
  createRenameFolderCommand,
  createRenamePageCommand,
  createReorderFolderCommand,
} from '../domain/commands/registry';
import { createFolder, createPage } from '../domain/factory';
import { buildPageTree, descendantFolderIds } from '../domain/folderTree';
import type { PageTreeNode } from '../domain/folderTree';
import { buildPageTemplate, PAGE_TEMPLATES } from '../domain/pageTemplates';
import type { PageTemplateKind } from '../domain/pageTemplates';
import { instantiateUserTemplate } from '../domain/userTemplates';
import { normalPages } from '../domain/queries';
import { listUserTemplates } from '../storage/templateLibrary';
import type { UserTemplateDef } from '../storage/templateLibrary';
import type { Page, PageFolder, Project } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { cn } from '../ui/cn';
import { toastSuccess, toastWarning } from '../ui/Toast';
import { SkeletonDialog } from '../app/SkeletonDialog';
import { TemplateManagerDialog } from './TemplateManagerDialog';

/** 碰撞检测：多个可放置目标重叠时取面积最小（最内层）的，页面行优先于根区域。 */
const innermostCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (hits.length <= 1) return hits;
  const areas = new Map<string, number>();
  for (const container of args.droppableContainers) {
    const rect = container.rect.current;
    areas.set(String(container.id), rect ? rect.width * rect.height : Number.POSITIVE_INFINITY);
  }
  return hits
    .slice()
    .sort((a, b) => (areas.get(String(a.id)) ?? Infinity) - (areas.get(String(b.id)) ?? Infinity));
};

function countPagesOf(node: PageTreeNode): number {
  if (node.type === 'page') return 1;
  return node.children.reduce((a, c) => a + countPagesOf(c), 0);
}

// ---------------------------------------------------------------------------

interface PageRowProps {
  page: Page;
  depth: number;
  isActive: boolean;
  onSwitch: (pageId: string) => void;
  onRename: (pageId: string, name: string) => void;
  onDelete: (page: Page) => void;
}

function PageRow({ page, depth, isActive, onSwitch, onRename, onDelete }: PageRowProps) {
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
      style={{ paddingLeft: 8 + depth * 14 }}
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
        title="拖拽排序（拖到文件夹行 = 移入）"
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

// ---------------------------------------------------------------------------

interface FolderRowProps {
  node: PageTreeNode;
  folder: PageFolder;
  expanded: boolean;
  pageCount: number;
  onToggle: (folderId: string) => void;
  onRename: (folderId: string, name: string) => void;
  onDelete: (folder: PageFolder) => void;
  onAddPage: (folderId: string) => void;
}

function FolderRow({ node, folder, expanded, pageCount, onToggle, onRename, onDelete, onAddPage }: FolderRowProps) {
  const { setNodeRef: setDragRef, attributes, listeners, isDragging } = useDraggable({
    id: `folder-drag:${folder.id}`,
    data: { folderId: folder.id },
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `folder-drop:${folder.id}`,
    data: { folderId: folder.id, intent: 'into' },
  });
  const { setNodeRef: setInsertRef, isOver: isInsertOver } = useDroppable({
    id: `folder-insert:${folder.id}`,
    data: { folderId: folder.id, intent: 'insert' },
  });

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(folder.name);
  const cancelRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    setDraft(folder.name);
    cancelRef.current = false;
    const el = inputRef.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, [editing, folder.name]);

  const commit = (): void => {
    if (!cancelRef.current) {
      const name = draft.trim();
      if (name && name !== folder.name) onRename(folder.id, name);
    }
    setEditing(false);
  };

  return (
    <li
      ref={setDropRef}
      data-testid={`folder-row-${folder.id}`}
      data-expanded={expanded ? 'true' : 'false'}
      style={{ paddingLeft: 8 + node.depth * 14 }}
      className={cn(
        'group relative flex min-h-[32px] items-center gap-1.5 rounded-md px-2 py-2 text-[13px] font-medium text-zinc-700',
        expanded ? 'bg-zinc-50' : 'hover:bg-zinc-100',
        isDragging && 'opacity-40',
        isOver && 'bg-blue-50 ring-1 ring-blue-400',
      )}
      title="拖到行下半部 = 移入其中；拖到上半部 = 插到之前（排序）；双击重命名"
    >
      {/* 上半区插入带：放到行的上半 = 在此之前插入（同级排序） */}
      <span
        ref={setInsertRef}
        aria-hidden="true"
        className={cn(
          'absolute inset-x-0 top-0 z-10 h-1/2',
          isInsertOver && 'border-t-2 border-blue-400',
        )}
      />
      <button
        ref={setDragRef}
        type="button"
        aria-label={`拖拽移动文件夹 ${folder.name}`}
        title="拖拽：放到文件夹下半部 = 移入；放到上半部 = 插到之前（同级排序）"
        className="shrink-0 cursor-grab touch-none rounded p-0.5 text-zinc-300 transition-colors hover:text-zinc-500 active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} />
      </button>

      <button
        type="button"
        aria-label={`${expanded ? '收起' : '展开'}文件夹 ${folder.name}`}
        aria-expanded={expanded}
        onClick={() => onToggle(folder.id)}
        className="shrink-0 rounded p-0.5 text-zinc-400 transition-colors hover:bg-zinc-200 hover:text-zinc-600"
      >
        <ChevronDown size={14} className={cn('transition-transform', !expanded && '-rotate-90')} />
      </button>

      {expanded ? (
        <FolderOpen size={14} className="shrink-0 text-amber-500" />
      ) : (
        <Folder size={14} className="shrink-0 text-amber-500" />
      )}

      {editing ? (
        <input
          ref={inputRef}
          aria-label="文件夹名称"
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
          title={`${folder.name}（双击重命名）`}
          onClick={() => onToggle(folder.id)}
          onDoubleClick={() => setEditing(true)}
          className="min-w-0 flex-1 truncate text-left"
        >
          {folder.name}
        </button>
      )}

      <span className="shrink-0 rounded bg-zinc-200/70 px-1 text-[10px] leading-4 text-zinc-500" title={`${pageCount} 个页面`}>
        {pageCount}
      </span>

      {!editing ? (
        <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            aria-label={`在文件夹 ${folder.name} 中新增页面`}
            title="在此文件夹中新增页面（子页面）"
            onClick={() => onAddPage(folder.id)}
            className="rounded p-0.5 text-zinc-400 transition-colors hover:bg-zinc-200 hover:text-blue-600"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            aria-label={`删除文件夹 ${folder.name}`}
            title="删除文件夹（内容上移一级）"
            onClick={() => onDelete(folder)}
            className="rounded p-0.5 text-zinc-400 transition-colors hover:bg-zinc-200 hover:text-red-500"
          >
            <Trash2 size={13} />
          </button>
        </span>
      ) : null}
    </li>
  );
}

// ---------------------------------------------------------------------------

/** 根级放置区域：必须作为 DndContext 的子组件渲染（useDroppable 依赖 enclosing context）。
 * 拖到列表空白处 = 移出到根级；拖到具体行 = 行内逻辑（见 onDragEnd）。 */
function TreeRootDrop({ children }: { children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({
    id: 'page-tree-root',
    data: { root: true },
  });
  return (
    <ul
      ref={setNodeRef}
      data-testid="page-tree-list"
      className={cn(
        'min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-2',
        isOver && 'rounded-md ring-1 ring-blue-300',
      )}
    >
      {children}
    </ul>
  );
}

/** 页面树：文件夹（文件概念）+ 子页面层级；支持切换、双击重命名、拖拽收纳与排序、删除。 */
export function PageTree() {
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  const currentPageId = useEditorStore((s) => s.currentPageId);
  const collapsedFolders = useEditorStore((s) => s.collapsedFolders);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [tplOpen, setTplOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [skeletonOpen, setSkeletonOpen] = useState(false);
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

  const tree = useMemo(() => (project ? buildPageTree(project) : []), [project]);

  /** 树 → 扁平行序列（文件夹收起时跳过其子级） */
  const rows = useMemo(() => {
    const out: Array<{ node: PageTreeNode; expanded: boolean; pageCount: number }> = [];
    const walk = (nodes: PageTreeNode[]): void => {
      for (const node of nodes) {
        if (node.type === 'page') {
          out.push({ node, expanded: false, pageCount: 0 });
          continue;
        }
        const expanded = !collapsedFolders.includes(node.id);
        out.push({ node, expanded, pageCount: countPagesOf(node) });
        if (expanded) walk(node.children);
      }
    };
    walk(tree);
    return out;
  }, [tree, collapsedFolders]);

  // 根级放置区域已拆为 TreeRootDrop 子组件（在 DndContext 内渲染才能注册为本上下文的 droppable）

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

  const addFolder = (): void => {
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj) return;
    const count = (proj.folders ?? []).length + 1;
    state.dispatch(createAddFolderCommand(createFolder(`文件夹 ${count}`)));
    toastSuccess('已新建文件夹，可拖入页面或双击重命名');
  };

  const addPageInFolder = (folderId: string): void => {
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj) return;
    const count = proj.pages.filter((p) => p.kind === 'page').length + 1;
    const page = createPage('page', proj.artboardType, { name: `页面 ${count}` });
    page.parentId = folderId;
    state.dispatch(createAddPageCommand(page));
    state.setCurrentPage(page.id);
    if (state.collapsedFolders.includes(folderId)) state.toggleFolderExpanded(folderId);
  };

  const rename = (pageId: string, name: string): void => {
    useEditorStore.getState().dispatch(createRenamePageCommand(pageId, name));
  };

  const renameFolder = (folderId: string, name: string): void => {
    useEditorStore.getState().dispatch(createRenameFolderCommand(folderId, name));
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

  const removeFolder = (folder: PageFolder): void => {
    const ok = window.confirm(`确定删除文件夹「${folder.name}」吗？其中的页面与子文件夹会上移一级，不会被删除。`);
    if (!ok) return;
    useEditorStore.getState().dispatch(createDeleteFolderCommand(folder.id));
  };

  const onDragEnd = (event: DragEndEvent): void => {
    const activeData = event.active.data.current as { pageId?: string; folderId?: string } | undefined;
    const overData = event.over?.data.current as
      | { pageId?: string; folderId?: string; root?: boolean; intent?: 'insert' | 'into' }
      | undefined;
    if (!activeData || !overData || !event.over) return;
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj) return;
    const expand = (folderId: string): void => {
      if (state.collapsedFolders.includes(folderId)) state.toggleFolderExpanded(folderId);
    };

    if (activeData.pageId) {
      const pageId = activeData.pageId;
      if (overData.folderId) {
        if (overData.folderId === pageId) return;
        state.dispatch(createMovePageIntoFolderCommand(pageId, overData.folderId));
        expand(overData.folderId);
      } else if (overData.pageId) {
        if (overData.pageId === pageId) return;
        state.dispatch(createMovePageNearCommand(pageId, overData.pageId));
      } else if (overData.root) {
        state.dispatch(createMovePageIntoFolderCommand(pageId, null));
      }
      return;
    }

    if (activeData.folderId) {
      const folderId = activeData.folderId;
      const folders = proj.folders ?? [];
      let targetParent: string | null | undefined;
      let reorderOver: string | undefined;
      if (overData.folderId) {
        if (overData.folderId === folderId) return;
        const self = folders.find((f) => f.id === folderId);
        const over = folders.find((f) => f.id === overData.folderId);
        // 上半区（insert 意图）→ 同级就近插入排序（非同级则忽略）
        // 下半区（into 意图 / 未指定）→ 移入目标文件夹
        const sameLevel = !!self && !!over && (self.parentId ?? undefined) === (over.parentId ?? undefined);
        if (overData.intent === 'insert' && sameLevel) {
          reorderOver = overData.folderId;
        } else if (overData.intent === 'insert') {
          // 非同级插入：落到目标所在层级（成为其同级，插到其前面）
          const overParent = over?.parentId ?? null;
          if (overParent === folderId) return;
          if (overParent && descendantFolderIds(folders, folderId).has(overParent)) {
            toastWarning('不能把文件夹移入它自己的子文件夹');
            return;
          }
          targetParent = overParent;
        } else {
          // 防环：不能移入自身或后代文件夹
          if (descendantFolderIds(folders, folderId).has(overData.folderId)) {
            toastWarning('不能把文件夹移入它自己的子文件夹');
            return;
          }
          targetParent = overData.folderId;
        }
      } else if (overData.pageId) {
        const parent = proj.pages.find((p) => p.id === overData.pageId)?.parentId ?? null;
        if (parent === folderId) return;
        if (parent && descendantFolderIds(folders, folderId).has(parent)) {
          toastWarning('不能把文件夹移入它自己的子文件夹');
          return;
        }
        targetParent = parent;
      } else if (overData.root) {
        targetParent = null;
      }
      if (reorderOver) {
        state.dispatch(createReorderFolderCommand(folderId, reorderOver));
        return;
      }
      if (targetParent === undefined) return;
      // 移动后同步数组位置到该层末尾，保证树内顺序稳定
      state.dispatch(createMoveFolderCommand(folderId, targetParent));
      if (targetParent) expand(targetParent);
    }
  };

  const folderCount = (project as Project).folders?.length ?? 0;

  return (
    <section
      className="flex h-full min-h-0 flex-col overflow-hidden bg-white"
      data-testid="page-tree"
    >
      <header className="shrink-0 border-b border-zinc-100 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <h2 className="flex shrink-0 items-baseline gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            页面
            <span className="text-[10px] font-normal text-zinc-400">
              ({project.pages.length}
              {folderCount > 0 ? ` · ${folderCount} 夹` : ''})
            </span>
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
                  <div className="mt-1 flex items-center gap-1 border-t border-zinc-100 px-3 pb-1 pt-2 text-[10px] font-medium text-zinc-400">
                    <Sparkles size={10} />
                    文字生成
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="page-skeleton-generate"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-blue-50"
                    onClick={() => {
                      setTplOpen(false);
                      setSkeletonOpen(true);
                    }}
                  >
                    <Sparkles size={14} className="text-blue-500" />
                    <span className="whitespace-nowrap text-xs font-medium text-blue-600">文字生成页面骨架</span>
                  </button>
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
              data-testid="add-folder"
              onClick={addFolder}
              title="新建文件夹（把页面拖入即成子页面）"
              className="flex h-6 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
            >
              <FolderPlus size={12} />
              文件夹
            </button>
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

      <DndContext sensors={sensors} collisionDetection={innermostCollision} onDragEnd={onDragEnd}>
        <TreeRootDrop>
          {rows.length === 0 ? (
            <li className="px-2 py-6 text-center text-[11px] text-zinc-400">还没有页面，点击上方「页面」新增</li>
          ) : null}
          {rows.map(({ node, expanded, pageCount }) =>
            node.type === 'folder' ? (
              <FolderRow
                key={node.id}
                node={node}
                folder={node.folder!}
                expanded={expanded}
                pageCount={pageCount}
                onToggle={(id) => useEditorStore.getState().toggleFolderExpanded(id)}
                onRename={renameFolder}
                onDelete={removeFolder}
                onAddPage={addPageInFolder}
              />
            ) : (
              <PageRow
                key={node.id}
                page={node.page!}
                depth={node.depth}
                isActive={node.id === currentPageId}
                onSwitch={(id) => useEditorStore.getState().setCurrentPage(id)}
                onRename={rename}
                onDelete={remove}
              />
            ),
          )}
        </TreeRootDrop>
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
      <SkeletonDialog open={skeletonOpen} onClose={() => setSkeletonOpen(false)} project={project} />
    </section>
  );
}
