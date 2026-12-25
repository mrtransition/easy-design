import { fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createAddFolderCommand,
  createDeleteFolderCommand,
  createMoveFolderCommand,
  createMovePageIntoFolderCommand,
  createMovePageNearCommand,
  createRenameFolderCommand,
  createReorderFolderCommand,
} from '../src/domain/commands/registry';
import { createFolder, createPage, createProjectFile } from '../src/domain/factory';
import { buildPageTree, descendantFolderIds, folderPathOf, pageLabelWithFolder } from '../src/domain/folderTree';
import { CURRENT_SCHEMA_VERSION, migrate } from '../src/domain/migration';
import { validateProjectFile } from '../src/domain/schema';
import type { Page, PageFolder, Project, ProjectFile } from '../src/domain/types';
import { buildHtmlSketch } from '../src/exporter/htmlSketch';
import { buildAiPrompt } from '../src/exporter/prompt';
import { PageTree } from '../src/panels/PageTree';
import { useEditorStore } from '../src/store/editorStore';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function folderedFile(): ProjectFile {
  const file = createProjectFile('层级工程', 'admin');
  const p1 = file.project.pages[0];
  const p2 = createPage('page', 'admin', { name: '登录页' });
  const p3 = createPage('page', 'admin', { name: '列表页' });
  const popup = createPage('popup', 'admin', { name: '确认弹窗' });
  const f1 = createFolder('需求', undefined);
  const f2 = createFolder('登录流程', f1.id);
  p2.parentId = f1.id;
  p3.parentId = f2.id;
  popup.parentId = f1.id;
  file.project.folders = [f1, f2];
  file.project.pages.push(p2, p3, popup);
  p1.name = '首页';
  return file;
}

describe('页面文件夹 · schema 1.3 与迁移', () => {
  it('当前版本为 1.3；folders 与 page.parentId 通过校验', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe('1.3');
    const file = folderedFile();
    const result = validateProjectFile(clone(file));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.file.project.folders?.length).toBe(2);
      expect(result.file.project.pages.find((p) => p.name === '列表页')?.parentId).toBeDefined();
      expect(result.warnings).toEqual([]);
    }
  });

  it('1.2 旧工程迁移到 1.3：补空 folders，行为不变', () => {
    const legacy = clone(createProjectFile('旧工程', 'mobile')) as unknown as { schemaVersion: string; project: Project };
    legacy.schemaVersion = '1.2';
    delete legacy.project.folders;
    const migrated = migrate(legacy) as ProjectFile;
    expect(migrated.schemaVersion).toBe('1.3');
    expect(migrated.project.folders).toEqual([]);
    expect(migrated.project.pages[0].parentId).toBeUndefined();
    const result = validateProjectFile(migrated);
    expect(result.ok).toBe(true);
  });

  it('校验清理：页面 / 文件夹悬空 parentId 视为根级，重复文件夹 id 去重，父链环被打破', () => {
    const file = folderedFile();
    const raw = clone(file) as unknown as { project: Project };
    // 悬空：页面指向不存在的文件夹
    (raw.project.pages[0] as Page).parentId = 'fld_missing';
    // 重复 id
    const dup = { ...raw.project.folders![0], name: '重复夹' };
    raw.project.folders!.push(dup);
    // 环：f1 → f2 → f1
    raw.project.folders!.find((f) => f.id === (raw.project.folders as PageFolder[])[0].id)!.parentId = (raw.project.folders as PageFolder[])[1].id;

    const result = validateProjectFile(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.file.project.pages[0].parentId).toBeUndefined();
      const names = result.file.project.folders!.map((f) => f.name);
      expect(names).toEqual(['需求', '登录流程']); // 重复夹被去除
      // 环至少被打破（f1 或 f2 之一回到根级）
      const f1 = result.file.project.folders!.find((f) => f.name === '需求')!;
      const f2 = result.file.project.folders!.find((f) => f.name === '登录流程')!;
      expect(f1.parentId === undefined || f2.parentId === undefined).toBe(true);
    }
  });
});

describe('页面文件夹 · 树工具', () => {
  it('buildPageTree：每层文件夹在前、页面在后，逐层递归', () => {
    const file = folderedFile();
    const tree = buildPageTree(file.project);
    expect(tree.map((n) => n.type)).toEqual(['folder', 'page']);
    expect(tree[0].folder!.name).toBe('需求');
    expect(tree[1].page!.name).toBe('首页');
    const level2 = tree[0].children;
    expect(level2.map((n) => n.type)).toEqual(['folder', 'page', 'page']);
    expect(level2.map((n) => n.name)).toEqual(['登录流程', '登录页', '确认弹窗']);
    expect(level2[0].children[0].page!.name).toBe('列表页');
    expect(level2[0].children[0].depth).toBe(2);
  });

  it('folderPathOf / pageLabelWithFolder / descendantFolderIds', () => {
    const file = folderedFile();
    const listPage = file.project.pages.find((p) => p.name === '列表页')!;
    expect(folderPathOf(file.project, listPage.id)).toEqual(['需求', '登录流程']);
    expect(pageLabelWithFolder(file.project, listPage.id, '列表页')).toBe('需求 / 登录流程 / 列表页');
    expect(folderPathOf(file.project, file.project.pages[0].id)).toEqual([]);
    const f1 = file.project.folders![0];
    const f2 = file.project.folders![1];
    expect([...descendantFolderIds(file.project.folders!, f1.id)].sort()).toEqual([f1.id, f2.id].sort());
  });
});

describe('页面文件夹 · 命令与撤销', () => {
  beforeEach(() => {
    useEditorStore.getState().closeProject();
  });

  function dispatch(cmd: ReturnType<typeof createAddFolderCommand>): void {
    useEditorStore.getState().dispatch(cmd);
  }

  function project(): Project {
    return useEditorStore.getState().projectFile!.project;
  }

  it('新建 / 重命名 / 删除（子级上移一级）可撤销', () => {
    useEditorStore.getState().loadProject(folderedFile());
    const f3 = createFolder('新夹');
    dispatch(createAddFolderCommand(f3));
    expect(project().folders!.some((f) => f.id === f3.id)).toBe(true);

    dispatch(createRenameFolderCommand(f3.id, '设计稿'));
    expect(project().folders!.find((f) => f.id === f3.id)?.name).toBe('设计稿');

    // 删除父夹：子夹与页面上移一级，不删除内容
    const f1 = project().folders!.find((f) => f.name === '需求')!;
    dispatch(createDeleteFolderCommand(f1.id));
    expect(project().folders!.map((f) => f.name)).toEqual(['登录流程', '设计稿']);
    const login = project().pages.find((p) => p.name === '登录页')!;
    expect(login.parentId).toBeUndefined();
    const sub = project().folders!.find((f2) => f2.name === '登录流程')!;
    expect(sub.parentId).toBeUndefined();
    const listPage = project().pages.find((p) => p.name === '列表页')!;
    expect(listPage.parentId).toBe(sub.id);

    useEditorStore.getState().undo();
    expect(project().folders!.map((f) => f.name)).toEqual(['需求', '登录流程', '设计稿']);
    expect(project().pages.find((p) => p.name === '登录页')!.parentId).toBe(f1.id);
  });

  it('移入 / 移出 / 就近排序：同层顺序与树一致，均可撤销', () => {
    useEditorStore.getState().loadProject(folderedFile());
    const home = project().pages.find((p) => p.name === '首页')!;
    const f1 = project().folders!.find((f) => f.name === '需求')!;
    const login = project().pages.find((p) => p.name === '登录页')!;

    dispatch(createMovePageIntoFolderCommand(home.id, f1.id));
    expect(project().pages.find((p) => p.id === home.id)?.parentId).toBe(f1.id);

    dispatch(createMovePageNearCommand(home.id, login.id));
    const updated = project();
    const homeIdx = updated.pages.findIndex((p) => p.id === home.id);
    const loginIdx = updated.pages.findIndex((p) => p.id === login.id);
    expect(homeIdx).toBe(loginIdx - 1);
    expect(updated.pages[homeIdx].parentId).toBe(f1.id);

    dispatch(createMovePageIntoFolderCommand(home.id, null));
    expect(project().pages.find((p) => p.id === home.id)?.parentId).toBeUndefined();

    useEditorStore.getState().undo();
    expect(project().pages.find((p) => p.id === home.id)?.parentId).toBe(f1.id);
  });

  it('移动文件夹：可移入其他夹；移入自身后代被拒绝', () => {
    useEditorStore.getState().loadProject(folderedFile());
    const f1 = project().folders!.find((f) => f.name === '需求')!;
    const f2 = project().folders!.find((f) => f.name === '登录流程')!;
    dispatch(createMoveFolderCommand(f1.id, f2.id)); // 父移入子 → 无效
    expect(project().folders!.find((f) => f.id === f1.id)?.parentId).toBeUndefined();

    const other = createFolder('归档');
    dispatch(createAddFolderCommand(other));
    dispatch(createMoveFolderCommand(f2.id, other.id));
    expect(project().folders!.find((f) => f.id === f2.id)?.parentId).toBe(other.id);
    useEditorStore.getState().undo();
    expect(project().folders!.find((f) => f.id === f2.id)?.parentId).toBe(f1.id);
  });

  it('同级排序：根级与夹内均可重排（插到目标之前），非同级忽略，可撤销', () => {
    useEditorStore.getState().loadProject(folderedFile());
    // 初始根级顺序：需求、登录流程（夹内），再加 甲、乙 → [需求, 登录流程, 甲, 乙]
    const a = createFolder('甲');
    const b = createFolder('乙');
    dispatch(createAddFolderCommand(a));
    dispatch(createAddFolderCommand(b));
    const f1 = project().folders!.find((f) => f.name === '需求')!;
    // 乙拖到 需求 之前（根级）
    dispatch(createReorderFolderCommand(b.id, f1.id));
    expect(project().folders!.map((f) => f.name)).toEqual(['乙', '需求', '登录流程', '甲']);
    // 甲拖到 乙 之前 → 交换
    dispatch(createReorderFolderCommand(a.id, b.id));
    expect(project().folders!.map((f) => f.name)).toEqual(['甲', '乙', '需求', '登录流程']);
    // 乙拖到 甲 之前 → 交换回来
    dispatch(createReorderFolderCommand(b.id, a.id));
    expect(project().folders!.map((f) => f.name)).toEqual(['乙', '甲', '需求', '登录流程']);

    // 夹内排序：在「需求」里加 丙，把 丙拖到 登录流程 之前
    const c = createFolder('丙', project().folders!.find((f) => f.name === '需求')!.id);
    dispatch(createAddFolderCommand(c));
    const f2 = project().folders!.find((f) => f.name === '登录流程')!;
    dispatch(createReorderFolderCommand(c.id, f2.id));
    expect(project().folders!.map((f) => f.name)).toEqual(['乙', '甲', '需求', '丙', '登录流程']);
    expect(project().folders!.find((f) => f.name === '丙')!.parentId).toBe(f1.id);

    // 非同级忽略：乙（根级）拖到 登录流程（需求的子夹）→ 不排序
    dispatch(createReorderFolderCommand(project().folders!.find((f) => f.name === '乙')!.id, f2.id));
    expect(project().folders!.map((f) => f.name)).toEqual(['乙', '甲', '需求', '丙', '登录流程']);

    useEditorStore.getState().undo();
    expect(project().folders!.map((f) => f.name)).toEqual(['乙', '甲', '需求', '登录流程', '丙']);
  });
});

describe('页面文件夹 · 面板与导出', () => {
  beforeEach(() => {
    useEditorStore.getState().closeProject();
    localStorage.clear();
  });

  it('PageTree 渲染层级树：文件夹行、缩进、展开收起、新建文件夹', () => {
    useEditorStore.getState().loadProject(folderedFile());
    const { container } = render(<PageTree />);
    const folderRow = container.querySelector('[data-testid^="folder-row-"]');
    expect(folderRow).not.toBeNull();
    expect(container.textContent).toContain('需求');
    expect(container.textContent).toContain('登录流程'); // 默认展开显示子级

    // 收起后子级隐藏
    const f1 = useEditorStore.getState().projectFile!.project.folders![0];
    const chevron = container.querySelector(`[aria-label*="收起文件夹 需求"]`) ?? container.querySelector(`[aria-label^="展开文件夹"]`);
    fireEvent.click(chevron!);
    expect(container.textContent).not.toContain('登录流程');
    expect(useEditorStore.getState().collapsedFolders).toContain(f1.id);

    // 再次展开
    fireEvent.click(chevron!);
    expect(container.textContent).toContain('登录流程');

    // 新建文件夹按钮
    fireEvent.click(container.querySelector('[data-testid="add-folder"]')!);
    expect(useEditorStore.getState().projectFile!.project.folders!.length).toBe(3);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().projectFile!.project.folders!.length).toBe(2);
  });

  it('HTML 草图目录与 AI 提示词带文件夹路径', () => {
    const file = folderedFile();
    const { html } = buildHtmlSketch(file);
    expect(html).toContain('需求 / 登录流程 / 列表页');

    const pageId = file.project.pages.find((p) => p.name === '列表页')!.id;
    const zh = buildAiPrompt(file, { lang: 'zh', platform: 'web', scope: 'project' });
    expect(zh).toContain('（位于 需求 / 登录流程）');
    expect(zh).toContain(`### 页面 3：列表页`);
    const en = buildAiPrompt(file, { lang: 'en', platform: 'web', scope: 'project' });
    expect(en).toContain('(in 需求 / 登录流程)');
    void pageId;
  });
});
