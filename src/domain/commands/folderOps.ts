import { descendantFolderIds } from '../folderTree';
import type { PageFolder } from '../types';
import type { Command } from './registry';

/**
 * 页面树文件夹命令（schema 1.3）：
 * 新建 / 重命名 / 删除（子级上移一级）/ 移动页面（入夹、出夹、就近排序）/ 移动文件夹（防环）。
 * 全部经 dispatch 进入撤销栈。
 */

export function createAddFolderCommand(folder: PageFolder): Command {
  return {
    name: '新建文件夹',
    apply(draft) {
      if (!draft.folders) draft.folders = [];
      draft.folders.push(folder);
    },
  };
}

export function createRenameFolderCommand(folderId: string, name: string): Command {
  return {
    name: '重命名文件夹',
    coalesceKey: `folder-name:${folderId}`,
    apply(draft) {
      const folder = (draft.folders ?? []).find((f) => f.id === folderId);
      if (folder && name.trim()) folder.name = name;
    },
  };
}

/** 删除文件夹：其中的页面与子文件夹上移一级，不会被一并删除。 */
export function createDeleteFolderCommand(folderId: string): Command {
  return {
    name: '删除文件夹',
    apply(draft) {
      const folders = draft.folders ?? [];
      const folder = folders.find((f) => f.id === folderId);
      if (!folder) return;
      const parent = folder.parentId;
      for (const f of folders) {
        if (f.parentId === folderId) {
          if (parent) f.parentId = parent;
          else delete f.parentId;
        }
      }
      for (const p of draft.pages) {
        if (p.parentId === folderId) {
          if (parent) p.parentId = parent;
          else delete p.parentId;
        }
      }
      draft.folders = folders.filter((f) => f.id !== folderId);
    },
  };
}

/** 移动页面到文件夹（null = 移出到根级）；数组位置排到该层最后，树内显示在末尾。 */
export function createMovePageIntoFolderCommand(pageId: string, folderId: string | null): Command {
  return {
    name: folderId === null ? '移出文件夹' : '移入文件夹',
    apply(draft) {
      const idx = draft.pages.findIndex((p) => p.id === pageId);
      if (idx < 0) return;
      if (folderId === null) {
        delete draft.pages[idx].parentId;
        return;
      }
      if (!(draft.folders ?? []).some((f) => f.id === folderId)) return;
      draft.pages[idx].parentId = folderId;
      const siblings = draft.pages.filter((p) => p.parentId === folderId && p.id !== pageId);
      const last = siblings[siblings.length - 1];
      if (last) {
        const [moved] = draft.pages.splice(idx, 1);
        const to = draft.pages.findIndex((p) => p.id === last.id);
        draft.pages.splice(to + 1, 0, moved);
      }
    },
  };
}

/** 拖拽页面到另一页面行：成为其同级邻居（继承目标 parentId），数组中排到目标之前。 */
export function createMovePageNearCommand(pageId: string, overPageId: string): Command {
  return {
    name: '页面排序',
    apply(draft) {
      const over = draft.pages.find((p) => p.id === overPageId);
      const from = draft.pages.findIndex((p) => p.id === pageId);
      if (!over || from < 0 || pageId === overPageId) return;
      const [moved] = draft.pages.splice(from, 1);
      if (over.parentId) moved.parentId = over.parentId;
      else delete moved.parentId;
      const to = draft.pages.findIndex((p) => p.id === overPageId);
      draft.pages.splice(to, 0, moved);
    },
  };
}

/** 移动文件夹到另一文件夹（null = 根级）；目标是自身或其后代时忽略（防环）。
 *  数组位置同步移到目标层级现有成员之后，保证树内显示顺序稳定。 */
export function createMoveFolderCommand(folderId: string, parentId: string | null): Command {
  return {
    name: parentId === null ? '移出文件夹' : '移动文件夹',
    apply(draft) {
      const folders = draft.folders ?? [];
      const folder = folders.find((f) => f.id === folderId);
      if (!folder) return;
      if (parentId === null) {
        if (folder.parentId === undefined) return;
        delete folder.parentId;
      } else {
        if (parentId === folderId) return;
        const banned = descendantFolderIds(folders, folderId);
        if (banned.has(parentId)) return;
        if (!folders.some((f) => f.id === parentId)) return;
        if (folder.parentId === parentId) return;
        folder.parentId = parentId;
      }
      // 数组位置移到该层最后一个成员之后（同层显示顺序 = 数组相对顺序）
      const from = folders.findIndex((f) => f.id === folderId);
      if (from < 0) return;
      const [moved] = folders.splice(from, 1);
      let insertAt = folders.length;
      for (let i = folders.length - 1; i >= 0; i -= 1) {
        const f = folders[i];
        const fp = f.parentId ?? undefined;
        if (fp === (moved.parentId ?? undefined)) {
          insertAt = i + 1;
          break;
        }
      }
      folders.splice(insertAt, 0, moved);
    },
  };
}

/** 同级排序：把 folderId 移动到同级 overFolderId 的位置（folders 数组顺序即同级显示顺序）。 */
export function createReorderFolderCommand(folderId: string, overFolderId: string): Command {
  return {
    name: '文件夹排序',
    apply(draft) {
      if (folderId === overFolderId) return;
      const folders = draft.folders ?? [];
      const self = folders.find((f) => f.id === folderId);
      const over = folders.find((f) => f.id === overFolderId);
      if (!self || !over) return;
      if ((self.parentId ?? undefined) !== (over.parentId ?? undefined)) return; // 非同级不排序
      const from = folders.findIndex((f) => f.id === folderId);
      const [moved] = folders.splice(from, 1);
      const to = folders.findIndex((f) => f.id === overFolderId);
      folders.splice(to, 0, moved);
    },
  };
}
