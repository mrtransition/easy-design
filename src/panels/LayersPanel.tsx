import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FolderOpen,
  Lock,
  LockOpen,
  SquareStack,
  Ungroup,
  Layers as LayersIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  createGroupLayersCommand,
  createMoveLayerCommand,
  createUngroupLayersCommand,
  createUpdateLayerCommand,
} from '../domain/commands/registry';
import { COMPONENT_CATALOG } from '../components/catalog';
import { groupMembers } from '../domain/queries';
import type { Layer, Page } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { selectCurrentPage, selectSelectedLayers } from '../store/selectors';
import { cn } from '../ui/cn';
import { toastWarning } from '../ui/Toast';

interface Row {
  layer: Layer;
  depth: number;
  childCount?: number;
}

function rowsOf(page: Page, expanded: Set<string>): Row[] {
  const rows: Row[] = [];
  const top = [...page.layers].reverse().filter((l) => !l.parentId);
  for (const layer of top) {
    if (layer.type === 'group') {
      const children = groupMembers(page, layer.id).filter((l) => l.id !== layer.id);
      rows.push({ layer, depth: 0, childCount: children.length });
      if (expanded.has(layer.id)) {
        for (const child of [...children].reverse()) rows.push({ layer: child, depth: 1 });
      }
    } else {
      rows.push({ layer, depth: 0 });
    }
  }
  return rows;
}

/** 图层面板：当前页图层树（含编组），支持选中、重命名、显隐、锁定、拖拽排序、编组 / 解组。 */
export function LayersPanel() {
  const page = useEditorStore(selectCurrentPage);
  const selected = useEditorStore(selectSelectedLayers);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const rows = useMemo(() => (page ? rowsOf(page, expanded) : []), [page, expanded]);
  const selectedIds = new Set(selected.map((l) => l.id));

  if (!page) return null;

  const selectLayer = (id: string, additive = false): void => {
    const state = useEditorStore.getState();
    if (additive) {
      const next = state.selectedLayerIds.includes(id)
        ? state.selectedLayerIds.filter((v) => v !== id)
        : [...state.selectedLayerIds, id];
      state.select(next);
      return;
    }
    state.select([id]);
  };

  const toggleFlag = (layer: Layer, key: 'visible' | 'locked'): void => {
    useEditorStore
      .getState()
      .dispatch(createUpdateLayerCommand(layer.id, { [key]: !layer[key] }, { name: key === 'visible' ? '切换可见' : '切换锁定' }));
  };

  const commitRename = (layer: Layer): void => {
    const name = draftName.trim();
    if (name && name !== layer.name) {
      useEditorStore.getState().dispatch(createUpdateLayerCommand(layer.id, { name }, { name: '重命名图层' }));
    }
    setEditing(null);
  };

  const groupSelected = (): void => {
    const ids = selected.filter((l) => !l.locked && l.type !== 'group').map((l) => l.id);
    if (ids.length < 2) {
      toastWarning('请至少选中两个图层再编组');
      return;
    }
    const command = createGroupLayersCommand(page.id, ids);
    useEditorStore.getState().dispatch(command);
    if (command.groupId) {
      useEditorStore.getState().select([command.groupId]);
      setExpanded((prev) => new Set(prev).add(command.groupId as string));
    }
  };

  const ungroupSelected = (): void => {
    const ids = selected.filter((l) => l.type === 'group').map((l) => l.id);
    if (ids.length === 0) {
      toastWarning('请先选中一个编组');
      return;
    }
    useEditorStore.getState().dispatch(createUngroupLayersCommand(ids));
    useEditorStore.getState().select([]);
  };

  const onDrop = (target: Layer): void => {
    if (!dragId || dragId === target.id) {
      setDragId(null);
      setOverId(null);
      return;
    }
    const source = page.layers.find((l) => l.id === dragId);
    const targetTop = !target.parentId;
    if (!source || source.parentId || !targetTop) {
      setDragId(null);
      setOverId(null);
      return;
    }
    const position = overId === target.id ? 'after' : 'before';
    useEditorStore.getState().dispatch(createMoveLayerCommand(page.id, dragId, target.id, position));
    setDragId(null);
    setOverId(null);
  };

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white" data-testid="layers-panel">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2">
        <h2 className="flex items-baseline gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          <LayersIcon size={12} />
          图层
          <span className="text-[10px] font-normal text-zinc-400">({page.layers.length})</span>
        </h2>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            data-testid="layer-group"
            title="编组（Ctrl/⌘+G）"
            onClick={groupSelected}
            className="flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
          >
            <FolderOpen size={12} />
            编组
          </button>
          <button
            type="button"
            data-testid="layer-ungroup"
            title="解组（Ctrl/⌘+Shift+G）"
            onClick={ungroupSelected}
            className="flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-blue-600"
          >
            <Ungroup size={12} />
            解组
          </button>
        </div>
      </header>

      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {rows.map(({ layer, depth, childCount }) => {
          const active = selectedIds.has(layer.id);
          const isGroup = layer.type === 'group';
          const isOpen = expanded.has(layer.id);
          return (
            <li
              key={layer.id}
              draggable={!layer.parentId}
              onDragStart={() => setDragId(layer.id)}
              onDragOver={(e) => {
                if (dragId && dragId !== layer.id) {
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setOverId(e.clientY > rect.top + rect.height / 2 ? layer.id : `${layer.id}:before`);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                onDrop(layer);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              data-testid={`layer-row-${layer.id}`}
              data-active={active ? 'true' : 'false'}
              className={cn(
                'group flex min-h-[30px] items-center gap-1 rounded-md pr-1.5 text-[12px] transition-colors',
                active ? 'bg-blue-50 text-blue-700' : 'text-zinc-700 hover:bg-zinc-50',
                depth > 0 && 'ml-3',
                overId === layer.id && 'border-b-2 border-blue-400',
                overId === `${layer.id}:before` && 'border-t-2 border-blue-400',
                dragId === layer.id && 'opacity-40',
              )}
              style={{ paddingLeft: depth * 10 + 6 }}
            >
              {isGroup ? (
                <button
                  type="button"
                  aria-label={isOpen ? '收起编组' : '展开编组'}
                  onClick={() =>
                    setExpanded((prev) => {
                      const next = new Set(prev);
                      if (next.has(layer.id)) next.delete(layer.id);
                      else next.add(layer.id);
                      return next;
                    })
                  }
                  className="shrink-0 rounded p-0.5 text-zinc-400 hover:text-zinc-700"
                >
                  {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
              ) : null}
              {isGroup ? <SquareStack size={12} className="shrink-0 text-violet-500" /> : null}
              {editing === layer.id ? (
                <input
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={() => commitRename(layer)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(layer);
                    if (e.key === 'Escape') setEditing(null);
                  }}
                  className="h-6 min-w-0 flex-1 rounded border border-blue-300 px-1 text-[12px] outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={(e) => selectLayer(layer.id, e.shiftKey)}
                  onDoubleClick={() => {
                    setEditing(layer.id);
                    setDraftName(layer.name);
                  }}
                  title={`${layer.name}${isGroup ? `（${childCount ?? 0} 个成员）` : ` · ${COMPONENT_CATALOG[layer.type].label}`}`}
                  className="min-w-0 flex-1 truncate text-left"
                >
                  {layer.name}
                  {isGroup ? <span className="ml-1 text-[10px] text-zinc-400">组</span> : null}
                </button>
              )}
              <button
                type="button"
                aria-label={layer.visible ? '隐藏' : '显示'}
                title={layer.visible ? '隐藏' : '显示'}
                onClick={() => toggleFlag(layer, 'visible')}
                className={cn(
                  'shrink-0 rounded p-0.5 transition-colors hover:bg-zinc-200',
                  layer.visible ? 'text-zinc-300 group-hover:text-zinc-500' : 'text-blue-500',
                )}
              >
                {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
              <button
                type="button"
                aria-label={layer.locked ? '解锁' : '锁定'}
                title={layer.locked ? '解锁' : '锁定'}
                onClick={() => toggleFlag(layer, 'locked')}
                className={cn(
                  'shrink-0 rounded p-0.5 transition-colors hover:bg-zinc-200',
                  layer.locked ? 'text-amber-500' : 'text-zinc-300 group-hover:text-zinc-500',
                )}
              >
                {layer.locked ? <Lock size={12} /> : <LockOpen size={12} />}
              </button>
            </li>
          );
        })}
        {rows.length === 0 ? <li className="px-4 py-6 text-center text-[11px] text-zinc-400">当前页还没有图层</li> : null}
      </ul>
    </section>
  );
}
