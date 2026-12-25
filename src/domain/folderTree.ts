import type { Page, PageFolder, Project } from './types';

/**
 * 页面树（schema 1.3）：文件夹（文件概念）+ 子页面。
 *
 * 顺序模型：每层先显示该层文件夹（按 folders 数组顺序），再显示该层页面（按 pages 数组顺序）。
 * pages 数组顺序保持「全局同级排序」语义：同 parentId 的页面按数组相对顺序显示，
 * 页面移动 / 排序命令只改 parentId 与数组顺序，导出与跳转链路不受影响。
 */

export interface PageTreeNode {
  type: 'folder' | 'page';
  id: string;
  /** 显示名（文件夹名或页面名） */
  name: string;
  folder?: PageFolder;
  page?: Page;
  children: PageTreeNode[];
  depth: number;
}

function childrenOf(
  folders: PageFolder[],
  pages: Page[],
  parentId: string | undefined,
  depth: number,
): PageTreeNode[] {
  const childFolders = folders.filter((f) => (f.parentId ?? undefined) === parentId);
  const childPages = pages.filter((p) => (p.parentId ?? undefined) === parentId);
  return [
    ...childFolders.map<PageTreeNode>((folder) => ({
      type: 'folder',
      id: folder.id,
      name: folder.name,
      folder,
      children: childrenOf(folders, pages, folder.id, depth + 1),
      depth,
    })),
    ...childPages.map<PageTreeNode>((page) => ({
      type: 'page',
      id: page.id,
      name: page.name,
      page,
      children: [],
      depth,
    })),
  ];
}

/** 构建页面树：根级文件夹在前、页面在后，逐层递归。悬空 parentId 在 schema 校验时已清理。 */
export function buildPageTree(project: Pick<Project, 'pages' | 'folders'>): PageTreeNode[] {
  return childrenOf(project.folders ?? [], project.pages, undefined, 0);
}

/** 文件夹的全部后代 id（含自身），用于移动文件夹时防环。 */
export function descendantFolderIds(folders: PageFolder[], folderId: string): Set<string> {
  const out = new Set<string>([folderId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of folders) {
      if (f.parentId && out.has(f.parentId) && !out.has(f.id)) {
        out.add(f.id);
        changed = true;
      }
    }
  }
  return out;
}

/** 页面所在文件夹的名称路径（从根到直接父级），根级页面返回空数组。 */
export function folderPathOf(project: Pick<Project, 'pages' | 'folders'>, pageId: string): string[] {
  const page = project.pages.find((p) => p.id === pageId);
  if (!page || !page.parentId) return [];
  const folders = project.folders ?? [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: string[] = [];
  let cur = byId.get(page.parentId);
  let guard = 0;
  while (cur && guard < 64) {
    path.unshift(cur.name);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    guard += 1;
  }
  return path;
}

/** 下拉显示名：带文件夹路径前缀（无文件夹时与页面名相同）。 */
export function pageLabelWithFolder(project: Pick<Project, 'pages' | 'folders'>, pageId: string, name: string): string {
  const path = folderPathOf(project, pageId);
  return path.length > 0 ? `${path.join(' / ')} / ${name}` : name;
}
