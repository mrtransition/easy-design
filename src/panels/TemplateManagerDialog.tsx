import { BookmarkPlus, LayoutTemplate, Pencil, Search, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { createAddUserTemplatePageCommand, instantiateUserTemplate } from '../domain/userTemplates';
import { tokensOf } from '../domain/tokens';
import type { Layer, StyleMode } from '../domain/types';
import { downloadBlob } from '../exporter/download';
import {
  buildTemplatePackage,
  findDuplicateUserTemplates,
  importUserTemplates,
  listUserTemplates,
  parseTemplatePackage,
  removeUserTemplate,
  saveUserTemplate,
  serializeTemplatePackage,
} from '../storage/templateLibrary';
import type { DuplicateTemplateStrategy, UserTemplateDef } from '../storage/templateLibrary';
import { useEditorStore } from '../store/editorStore';
import { selectCurrentPage } from '../store/selectors';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { inputCls } from '../ui/styles';
import { toastError, toastSuccess, toastWarning } from '../ui/Toast';
import { LayerRenderer } from '../components/renderers';

const THUMB_W = 132;
const THUMB_H = 76;

function TemplateThumb({
  layers,
  width,
  height,
  styleMode,
}: {
  layers: Layer[];
  width: number;
  height: number;
  styleMode: StyleMode;
}) {
  const tokens = useMemo(() => tokensOf({}), []);
  const scale = Math.min(THUMB_W / Math.max(1, width), THUMB_H / Math.max(1, height));
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative h-[76px] w-full overflow-hidden rounded-md border border-zinc-100 bg-zinc-50"
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width,
          height,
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

interface TemplateManagerDialogProps {
  open: boolean;
  onClose: () => void;
}

/** 模板管理器：把当前页面存为本地模板，按分组/关键词浏览、重命名、删除、应用为新页面。 */
export function TemplateManagerDialog({ open, onClose }: TemplateManagerDialogProps) {
  const styleMode = useEditorStore((s) => s.projectFile?.project.styleMode ?? 'hifi');
  const [templates, setTemplates] = useState<UserTemplateDef[]>(() => listUserTemplates());
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('全部');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = (): void => {
    setTemplates(listUserTemplates());
  };

  const categories = useMemo(() => {
    const seen: string[] = [];
    for (const t of templates) {
      const c = t.category || '我的模板';
      if (!seen.includes(c)) seen.push(c);
    }
    return ['全部', ...seen];
  }, [templates]);

  const keyword = query.trim().toLowerCase();
  const visible = templates.filter((t) => {
    if (category !== '全部' && (t.category || '我的模板') !== category) return false;
    if (!keyword) return true;
    return `${t.name} ${t.category} ${t.description}`.toLowerCase().includes(keyword);
  });

  const saveCurrentPage = (): void => {
    const state = useEditorStore.getState();
    const page = selectCurrentPage(state);
    const project = state.projectFile?.project;
    if (!page || !project) {
      toastWarning('当前没有可保存的页面');
      return;
    }
    const defaultName = `${page.name} 模板`;
    const name = window.prompt('模板名称（仅保存在本机）', defaultName);
    if (name === null) return;
    const group = window.prompt('模板分组（可留空，默认「我的模板」）', '我的模板');
    if (group === null) return;
    try {
      const saved = saveUserTemplate({
        name: name.trim() || defaultName,
        category: group.trim() || '我的模板',
        description: `${project.name} · ${page.layers.length} 个图层`,
        artboard: { ...page.artboard },
        layers: JSON.parse(JSON.stringify(page.layers)) as Layer[],
        interactions: project.interactions.filter((it) => page.layers.some((l) => l.id === it.sourceLayerId)),
      });
      refresh();
      toastSuccess(`已保存模板「${saved.name}」`);
    } catch (err) {
      toastError(err);
    }
  };

  const applyTemplate = (tpl: UserTemplateDef): void => {
    const state = useEditorStore.getState();
    const project = state.projectFile?.project;
    if (!project) return;
    const { page, interactions } = instantiateUserTemplate(tpl, project);
    state.dispatch(createAddUserTemplatePageCommand(page, interactions));
    state.setCurrentPage(page.id);
    toastSuccess(`已应用模板「${tpl.name}」，新增页面可继续修改`);
    onClose();
  };

  const startRename = (tpl: UserTemplateDef): void => {
    setEditingId(tpl.id);
    setDraftName(tpl.name);
    setDraftCategory(tpl.category);
  };

  const commitRename = (): void => {
    if (!editingId) return;
    const tpl = templates.find((t) => t.id === editingId);
    if (tpl) {
      const name = draftName.trim();
      const cat = draftCategory.trim() || '我的模板';
      if (!name) toastWarning('模板名称不能为空');
      else if (name !== tpl.name || cat !== tpl.category) {
        saveUserTemplate({ ...tpl, name, category: cat });
        refresh();
        toastSuccess('已更新模板');
      }
    }
    setEditingId(null);
  };

  const deleteTemplate = (tpl: UserTemplateDef): void => {
    if (!window.confirm(`删除模板「${tpl.name}」？此操作不可撤销。`)) return;
    removeUserTemplate(tpl.id);
    refresh();
    toastSuccess('已删除模板');
  };

  const exportPackage = (): void => {
    if (templates.length === 0) {
      toastWarning('还没有可导出的模板');
      return;
    }
    const blob = new Blob([serializeTemplatePackage(buildTemplatePackage(templates))], {
      type: 'application/json;charset=utf-8',
    });
    downloadBlob(blob, `easy-design-templates-${new Date().toISOString().slice(0, 10)}.json`);
    toastSuccess(`已导出 ${templates.length} 个模板`);
  };

  const importFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = parseTemplatePackage(await file.text());
      if (parsed.length === 0) {
        toastWarning('模板包中没有可用模板');
        return;
      }
      const duplicates = findDuplicateUserTemplates(parsed);
      let strategy: DuplicateTemplateStrategy = 'keep';
      if (duplicates.length > 0) {
        const names = duplicates.slice(0, 3).map((t) => `「${t.name}」`).join('、');
        const more = duplicates.length > 3 ? ` 等 ${duplicates.length} 项` : '';
        const overwrite = window.confirm(
          `检测到 ${duplicates.length} 个同分组同名模板：${names}${more}。\n确定 = 覆盖已有模板；取消 = 跳过重复项（其余模板仍会导入）。`,
        );
        strategy = overwrite ? 'overwrite' : 'skip';
      }
      const written = importUserTemplates(parsed, strategy);
      refresh();
      const dupNote = duplicates.length > 0 ? `（${strategy === 'overwrite' ? '覆盖' : '跳过'} ${duplicates.length} 个重复项）` : '';
      toastSuccess(`已导入 ${written.length} 个模板${dupNote}`);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="模板管理"
      width={720}
      footer={
        <>
          <Button onClick={exportPackage}>导出模板包</Button>
          <Button onClick={() => fileInputRef.current?.click()}>导入模板包</Button>
          <Button variant="primary" onClick={saveCurrentPage} data-testid="save-as-template">
            <BookmarkPlus size={14} />
            将当前页存为模板
          </Button>
        </>
      }
    >
      <div className="space-y-3" data-testid="template-manager">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              aria-label="搜索模板"
              data-testid="template-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索模板名称 / 分组 / 说明"
              className={`${inputCls} h-8 pl-7 text-xs`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="模板分组筛选">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                data-testid={`template-category-${c}`}
                onClick={() => setCategory(c)}
                className={`h-7 rounded-md px-2 text-[11px] transition-colors ${
                  category === c ? 'bg-zinc-800 text-white' : 'bg-zinc-100 text-zinc-500 hover:text-zinc-700'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="template-file-input"
            onChange={(e) => void importFile(e)}
          />
        </div>

        <p className="text-[11px] leading-5 text-zinc-400">
          模板与当前工程均保存在本机，不会上传网络。点击「应用」会把模板作为新页面加入当前项目（可撤销）。
        </p>

        {visible.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-10 text-center text-xs leading-6 text-zinc-400">
            {templates.length === 0
              ? '还没有自定义模板。点击右下角「将当前页存为模板」即可创建第一个模板。'
              : '没有匹配的模板，试试其他关键词或分组。'}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2" data-testid="template-grid">
            {visible.map((tpl) => (
              <article
                key={tpl.id}
                data-testid={`template-card-${tpl.id}`}
                className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-3 shadow-sm"
              >
                <TemplateThumb
                  layers={tpl.layers}
                  width={tpl.artboard.width}
                  height={tpl.artboard.height}
                  styleMode={styleMode}
                />
                {editingId === tpl.id ? (
                  <div className="space-y-1.5">
                    <input
                      aria-label="模板名称"
                      autoFocus
                      maxLength={40}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        else if (e.key === 'Escape') setEditingId(null);
                      }}
                      className={`${inputCls} h-7 text-xs`}
                    />
                    <input
                      aria-label="模板分组"
                      maxLength={20}
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        else if (e.key === 'Escape') setEditingId(null);
                      }}
                      className={`${inputCls} h-7 text-xs`}
                    />
                    <div className="flex gap-1">
                      <Button size="sm" variant="primary" onClick={commitRename}>保存</Button>
                      <Button size="sm" onClick={() => setEditingId(null)}>取消</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate text-xs font-semibold text-zinc-900" title={tpl.name}>{tpl.name}</h4>
                        <p className="mt-0.5 truncate text-[10px] text-zinc-400">
                          {tpl.category} · {tpl.layers.length} 图层 · {tpl.artboard.width}×{tpl.artboard.height}
                        </p>
                      </div>
                      <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600">
                        <LayoutTemplate size={10} className="mr-0.5 inline" />
                        模板
                      </span>
                    </div>
                    {tpl.description ? (
                      <p className="line-clamp-1 text-[10px] text-zinc-400" title={tpl.description}>{tpl.description}</p>
                    ) : null}
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="primary" data-testid={`apply-template-${tpl.id}`} onClick={() => applyTemplate(tpl)}>
                        应用
                      </Button>
                      <Button size="sm" variant="ghost" title="编辑名称与分组" data-testid={`rename-template-${tpl.id}`} onClick={() => startRename(tpl)}>
                        <Pencil size={12} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="删除模板"
                        aria-label={`删除模板 ${tpl.name}`}
                        data-testid={`delete-template-${tpl.id}`}
                        className="ml-auto text-red-500 hover:bg-red-50 hover:text-red-600"
                        onClick={() => deleteTemplate(tpl)}
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
