import {
  Copy,
  FolderOpen,
  HardDrive,
  History,
  LayoutDashboard,
  Layers,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Smartphone,
  Tablet,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent } from 'react';
import { errorMessage } from '../domain/errors';
import {
  ARTBOARD_PRESETS,
  ARTBOARD_TYPE_ORDER,
  cloneProjectFile,
  createProjectFile,
  createTemplateProjectFile,
} from '../domain/factory';
import type { ArtboardType, ProjectFile } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { fileAdapter, activeAdapter, useStorageSettings } from '../storage';
import type { OpenedProject, ProjectMeta } from '../storage';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { Dialog } from '../ui/Dialog';
import { formatDateTime } from '../ui/format';
import { inputCls } from '../ui/styles';
import { toastError, toastSuccess, toastWarning } from '../ui/Toast';
import { navigate } from './routes';
import { SnapshotDialog } from './SnapshotDialog';
import { StorageLocationDialog } from './StorageLocationDialog';

const TYPE_ICONS: Record<ArtboardType, LucideIcon> = {
  mobile: Smartphone,
  pad: Tablet,
  web: Monitor,
  admin: LayoutDashboard,
};

const TYPE_LABELS: Record<ArtboardType, string> = {
  mobile: '手机',
  pad: '平板',
  web: 'PC 网页',
  admin: 'PC 后台',
};

const TYPE_HINTS: Record<ArtboardType, string> = {
  mobile: 'App / 小程序',
  pad: '平板竖屏',
  web: '官网 / 营销页',
  admin: '中后台系统',
};

// ---------------------------------------------------------------------------

interface ProjectCardProps {
  meta: ProjectMeta;
  onOpen: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (meta: ProjectMeta) => void;
  onDelete: (meta: ProjectMeta) => void;
  onSnapshot: (meta: ProjectMeta) => void;
}

function ProjectCard({ meta, onOpen, onRename, onDuplicate, onDelete, onSnapshot }: ProjectCardProps) {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(meta.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!renaming) return;
    setDraft(meta.name);
    const el = inputRef.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, [renaming, meta.name]);

  const startRename = (): void => setRenaming(true);
  const commit = (): void => {
    if (renaming) {
      const name = draft.trim();
      if (name && name !== meta.name) onRename(meta.id, name);
    }
    setRenaming(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setRenaming(false);
    }
  };

  return (
    <article
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
      data-testid={`project-card-${meta.id}`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <Layers size={20} />
        </div>
        <div className="min-w-0 flex-1">
          {renaming ? (
            <input
              ref={inputRef}
              aria-label="项目名称"
              className={cn(inputCls, 'h-7 text-sm')}
              value={draft}
              maxLength={60}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={onKeyDown}
            />
          ) : (
            <button
              type="button"
              onClick={() => onOpen(meta.id)}
              title={meta.name}
              className="block w-full truncate text-left text-sm font-semibold text-zinc-900 transition-colors hover:text-blue-600"
            >
              {meta.name}
            </button>
          )}
          <p className="mt-1 text-xs text-zinc-400">
            {meta.pageCount} 个页面 · 更新于 {formatDateTime(meta.updatedAt)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Button variant="primary" size="sm" data-testid={`open-${meta.id}`} onClick={() => onOpen(meta.id)}>
          打开
        </Button>
        <Button size="sm" variant="ghost" title="重命名" data-testid={`rename-${meta.id}`} onClick={startRename}>
          <Pencil size={13} />
          重命名
        </Button>
        <Button size="sm" variant="ghost" title="复制项目" data-testid={`duplicate-${meta.id}`} onClick={() => onDuplicate(meta)}>
          <Copy size={13} />
          复制
        </Button>
        <Button size="sm" variant="ghost" title="快照与回滚" data-testid={`snapshot-${meta.id}`} onClick={() => onSnapshot(meta)}>
          <History size={13} />
          快照
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title="删除项目"
          aria-label={`删除 ${meta.name}`}
          data-testid={`delete-${meta.id}`}
          className="ml-auto text-red-500 hover:bg-red-50 hover:text-red-600"
          onClick={() => onDelete(meta)}
        >
          <Trash2 size={13} />
        </Button>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------

/** 工作台：本地项目列表、新建（3 种画板模板）、打开 .lproto、重命名 / 复制 / 删除、快照与回滚。 */
export function Workbench() {
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<ArtboardType>('mobile');
  const [useTemplate, setUseTemplate] = useState(true);
  const [busy, setBusy] = useState(false);

  const [snapshotProject, setSnapshotProject] = useState<ProjectMeta | null>(null);
  const [storageOpen, setStorageOpen] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setLoading(true);
      const list = await activeAdapter().listProjects();
      setProjects(list);
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // 初始化存储位置设置（恢复授权目录 / 校验权限），位置变化时重刷列表
  const storagePref = useStorageSettings((s) => s.pref.kind);
  const folderReady = useStorageSettings((s) => s.folderReady);
  useEffect(() => {
    void useStorageSettings.getState().init();
  }, []);
  useEffect(() => {
    void refresh();
  }, [storagePref, folderReady, refresh]);

  const openById = async (id: string): Promise<void> => {
    try {
      const file = await activeAdapter().readProject(id);
      useEditorStore.getState().loadProject(file);
      navigate('editor');
    } catch (err) {
      toastError(err);
    }
  };

  const acceptOpened = async (opened: OpenedProject): Promise<void> => {
    for (const w of opened.warnings) toastWarning(w.message);
    try {
      await activeAdapter().writeProject(opened.file);
    } catch (err) {
      toastWarning(`本地缓存写入失败（${errorMessage(err)}），仍可继续编辑并导出`);
    }
    useEditorStore.getState().loadProject(opened.file);
    navigate('editor');
  };

  const openLocalFile = async (): Promise<void> => {
    try {
      const opened = await fileAdapter.openProjectWithDialog();
      if (!opened) return;
      await acceptOpened(opened);
    } catch (err) {
      toastError(err);
    }
  };

  const onDropFile = async (e: DragEvent<HTMLDivElement>): Promise<void> => {
    e.preventDefault();
    setDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    try {
      const opened = await fileAdapter.openProjectFromBlob(file, file.name || '未命名.lproto');
      await acceptOpened(opened);
    } catch (err) {
      toastError(err);
    }
  };

  const createProject = async (): Promise<void> => {
    if (busy) return;
    try {
      setBusy(true);
      const name = newName.trim() || '未命名项目';
      const file = useTemplate ? createTemplateProjectFile(name, newType) : createProjectFile(name, newType);
      await activeAdapter().writeProject(file);
      setCreating(false);
      setNewName('');
      useEditorStore.getState().loadProject(file);
      navigate('editor');
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  const renameProject = async (id: string, name: string): Promise<void> => {
    try {
      const file = await activeAdapter().readProject(id);
      const next: ProjectFile = { ...file, project: { ...file.project, name, updatedAt: new Date().toISOString() } };
      await activeAdapter().writeProject(next);
      const editor = useEditorStore.getState();
      if (editor.projectFile?.project.id === id) editor.markSaved(next);
      await refresh();
      toastSuccess(`已重命名为「${name}」`);
    } catch (err) {
      toastError(err);
    }
  };

  const duplicateProject = async (meta: ProjectMeta): Promise<void> => {
    try {
      const file = await activeAdapter().readProject(meta.id);
      const copy = cloneProjectFile(file, { newId: true, name: `${file.project.name} 副本` });
      const now = new Date().toISOString();
      copy.project.createdAt = now;
      copy.project.updatedAt = now;
      await activeAdapter().writeProject(copy);
      await refresh();
      toastSuccess('已复制项目');
    } catch (err) {
      toastError(err);
    }
  };

  const deleteProject = async (meta: ProjectMeta): Promise<void> => {
    const ok = window.confirm(`确定删除项目「${meta.name}」吗？此操作不可撤销，本地工程与快照会一并删除。`);
    if (!ok) return;
    try {
      await activeAdapter().deleteProject(meta.id);
      await refresh();
      toastSuccess('已删除项目');
    } catch (err) {
      toastError(err);
    }
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>): void => {
    if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      setDraggingFile(true);
    }
  };
  const onDragLeave = (e: DragEvent<HTMLDivElement>): void => {
    if (e.relatedTarget === null || e.currentTarget === e.target) setDraggingFile(false);
  };

  const TypeIcon = TYPE_ICONS[newType];

  return (
    <div
      className="min-h-screen bg-[#F4F5F7] text-zinc-800"
      data-testid="workbench"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(e) => void onDropFile(e)}
    >
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Layers size={20} />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-6 text-zinc-900">轻量原型工具</h1>
              <p className="text-xs text-zinc-500">本地优先 · 拖拽搭建 · 离线演示</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button data-testid="open-lproto" onClick={() => void openLocalFile()}>
              <FolderOpen size={15} />
              打开工程文件
            </Button>
            <Button
              variant="ghost"
              data-testid="storage-location-toggle"
              onClick={() => setStorageOpen(true)}
              title="默认存储位置设置（浏览器本地库 / 自定义文件夹）"
            >
              <HardDrive size={15} />
              存储
            </Button>
            <Button
              variant="primary"
              data-testid="new-project"
              onClick={() => {
                setNewName('');
                setNewType('mobile');
                setUseTemplate(true);
                setCreating(true);
              }}
            >
              <Plus size={15} />
              新建项目
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">本地项目</h2>
            <p className="mt-0.5 text-xs text-zinc-500" data-testid="storage-location-hint">
              {useStorageSettings.getState().pref.kind === 'folder'
                ? `工程以 .lproto 文件保存在目录「${useStorageSettings.getState().pref.folderName ?? ''}」中，数据不上传网络`
                : '工程保存在本机浏览器（IndexedDB）中，数据不会上传网络'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-zinc-400" data-testid="project-count">
              {projects.length} 个项目
            </span>
            <button
              type="button"
              title="刷新列表"
              aria-label="刷新列表"
              onClick={() => void refresh()}
              className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-200 hover:text-zinc-700"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="project-loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[132px] animate-pulse rounded-xl border border-zinc-200 bg-white" />
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-6 text-center">
            <p className="text-sm text-red-700">{loadError}</p>
            <Button size="sm" className="mt-3" onClick={() => void refresh()}>
              重试
            </Button>
          </div>
        ) : projects.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-200 bg-white/60 px-6 py-16 text-center"
            data-testid="empty-state"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-500">
              <Plus size={24} />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">还没有项目</h3>
            <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
              从手机、平板或 PC（网页 / 后台）模板新建项目（自带可直接预览的示例页面），也可以把已有的 .lproto 工程文件拖到这里打开。
            </p>
            <div className="mt-4 flex items-center gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  setNewName('');
                  setNewType('mobile');
                  setUseTemplate(true);
                  setCreating(true);
                }}
              >
                <Plus size={15} />
                新建项目
              </Button>
              <Button onClick={() => void openLocalFile()}>
                <FolderOpen size={15} />
                打开工程文件
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="project-grid">
            {projects.map((meta) => (
              <ProjectCard
                key={meta.id}
                meta={meta}
                onOpen={(id) => void openById(id)}
                onRename={(id, name) => void renameProject(id, name)}
                onDuplicate={(m) => void duplicateProject(m)}
                onDelete={(m) => void deleteProject(m)}
                onSnapshot={(m) => setSnapshotProject(m)}
              />
            ))}
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-6 pb-8 text-[11px] leading-5 text-zinc-400">
        提示：可以把 .lproto 工程文件直接拖到本页面打开；编辑中未保存离开会有二次确认。导出入口在编辑器右上角「导出」。
      </footer>

      {draggingFile ? (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-600/10 ring-2 ring-inset ring-blue-500">
          <div className="rounded-xl border-2 border-dashed border-blue-500 bg-white px-8 py-6 text-center shadow-xl">
            <Upload size={26} className="mx-auto mb-2 text-blue-500" />
            <p className="text-sm font-medium text-blue-700">松开鼠标，打开 .lproto 工程文件</p>
          </div>
        </div>
      ) : null}

      {/* 新建项目对话框 */}
      <Dialog
        open={creating}
        onClose={() => setCreating(false)}
        title="新建项目"
        width={620}
        footer={
          <>
            <Button onClick={() => setCreating(false)}>取消</Button>
            <Button variant="primary" disabled={busy} data-testid="confirm-create-project" onClick={() => void createProject()}>
              创建并打开
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-zinc-500">项目名称</span>
            <input
              className={inputCls}
              autoFocus
              maxLength={60}
              placeholder="未命名项目"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void createProject();
                }
              }}
              data-testid="new-project-name"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs text-zinc-500">画板类型（手机 / 平板 / PC）</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="画板类型">
              {ARTBOARD_TYPE_ORDER.map((type) => {
                const Icon = TYPE_ICONS[type];
                const preset = ARTBOARD_PRESETS[type];
                const active = newType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    data-testid={`artboard-type-${type}`}
                    onClick={() => setNewType(type)}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors',
                      active ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-200' : 'border-zinc-200 bg-white hover:border-zinc-300',
                    )}
                  >
                    <Icon size={18} className={active ? 'text-blue-600' : 'text-zinc-500'} />
                    <span className={cn('text-xs font-semibold', active ? 'text-blue-700' : 'text-zinc-800')}>
                      {TYPE_LABELS[type]}
                    </span>
                    <span className="text-[11px] leading-4 text-zinc-400">
                      {preset.width} × {preset.height}
                    </span>
                    <span className="text-[11px] leading-4 text-zinc-400">{TYPE_HINTS[type]}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-400">
              {ARTBOARD_PRESETS[newType].label}：{ARTBOARD_PRESETS[newType].description}
            </p>
            <p className="text-[11px] leading-5 text-zinc-400">
              创建后可在页面属性里随时切换页面设备（手机 / 平板 / PC），切换时会按锚点自动适配图层布局；预览时可临时切换设备查看多端效果。
            </p>
          </div>

          <label className="flex items-start gap-2 rounded-lg bg-zinc-50 px-3 py-2.5 text-xs text-zinc-600">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={useTemplate}
              onChange={(e) => setUseTemplate(e.target.checked)}
              data-testid="use-template"
            />
            <span>
              使用示例模板
              <span className="block text-[11px] leading-4 text-zinc-400">
                自带示例页面与点击交互（跳转、弹窗、返回），创建后可直接预览；取消勾选则创建空白项目。
              </span>
            </span>
          </label>

          <div className="flex items-center gap-2 rounded-lg border border-dashed border-zinc-200 px-3 py-2 text-[11px] text-zinc-400">
            <TypeIcon size={14} />
            将创建：{TYPE_LABELS[newType]} · {ARTBOARD_PRESETS[newType].width} × {ARTBOARD_PRESETS[newType].height}
            {newType === 'mobile' ? ' · 手机设备' : newType === 'pad' ? ' · 平板设备' : ' · PC 设备'}
            {useTemplate ? ' · 含示例内容' : ' · 空白'}
          </div>
        </div>
      </Dialog>

      {snapshotProject ? (
        <SnapshotDialog
          open
          onClose={() => setSnapshotProject(null)}
          projectId={snapshotProject.id}
          onRestored={() => void refresh()}
        />
      ) : null}
      {storageOpen ? <StorageLocationDialog open onClose={() => setStorageOpen(false)} /> : null}
    </div>
  );
}