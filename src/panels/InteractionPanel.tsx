import { Link2, Trash2 } from 'lucide-react';
import { createRemoveInteractionCommand, createUpsertInteractionCommand } from '../domain/commands/registry';
import { createInteraction } from '../domain/factory';
import { pageLabelWithFolder } from '../domain/folderTree';
import { findLayerInteraction, firstPageId } from '../domain/queries';
import type { Action, Interaction, TransitionKind } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { selectSelectedLayers } from '../store/selectors';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { selectCls } from '../ui/styles';
import { toastWarning } from '../ui/Toast';

const ACTION_LABELS: Record<Action['type'], string> = {
  gotoPage: '跳转到页面',
  openPopup: '打开弹窗',
  closePopup: '关闭弹窗',
  goBack: '返回上一页',
};

const ACTION_ORDER: Action['type'][] = ['gotoPage', 'openPopup', 'closePopup', 'goBack'];

const TRANSITION_LABELS: Record<TransitionKind, string> = {
  none: '无动画',
  'slide-left': '向左滑入（新页从右侧进入）',
  'slide-right': '向右滑入（新页从左侧进入）',
  'slide-up': '向上滑入（新页从底部进入）',
  'slide-down': '向下滑入（新页从顶部进入）',
  fade: '淡入',
  zoom: '放大淡入',
};

const TRANSITION_ORDER: TransitionKind[] = ['none', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'fade', 'zoom'];

function summarize(interaction: Interaction, pages: { id: string; name: string }[]): string {
  const a = interaction.action;
  const nameOf = (id: string | undefined): string => pages.find((p) => p.id === id)?.name ?? '（已不存在的页面）';
  switch (a.type) {
    case 'gotoPage':
      return `点击 → 跳转到「${nameOf(a.targetPageId)}」`;
    case 'openPopup':
      return `点击 → 打开弹窗「${nameOf(a.targetPageId)}」`;
    case 'closePopup':
      return a.targetPageId ? `点击 → 关闭弹窗「${nameOf(a.targetPageId)}」` : '点击 → 关闭栈顶弹窗';
    case 'goBack':
      return '点击 → 返回上一页';
  }
}

/**
 * 交互面板：为单选图层配置 click 交互（4 种动作）。
 * 目标下拉只列合法目标：gotoPage 只列普通页面，openPopup 只列弹窗；一个图层最多一条 click 交互。
 */
export function InteractionPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const selected = useEditorStore(selectSelectedLayers);
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  if (!project) return null;

  const single = selected.length === 1 ? selected[0] : null;
  const interaction = single ? findLayerInteraction(project, single.id) : undefined;
  const normalPages = project.pages.filter((p) => p.kind === 'page');
  const popups = project.pages.filter((p) => p.kind === 'popup');

  const save = (next: Interaction): void => {
    useEditorStore.getState().dispatch(createUpsertInteractionCommand(next));
  };

  const setActionType = (type: Action['type']): void => {
    if (!single) return;
    const id = interaction?.id ?? createInteraction(single.id, { type: 'goBack' }).id;
    let action: Action;
    if (type === 'gotoPage') {
      const target = firstPageId(project);
      if (!target) {
        toastWarning('请先创建一个普通页面');
        return;
      }
      action = { type: 'gotoPage', targetPageId: target };
    } else if (type === 'openPopup') {
      if (popups.length === 0) {
        toastWarning('还没有弹窗，请先在页面树中新增弹窗');
        return;
      }
      action = { type: 'openPopup', targetPageId: popups[0].id };
    } else if (type === 'closePopup') {
      action = { type: 'closePopup' };
    } else {
      action = { type: 'goBack' };
    }
    save({ id, sourceLayerId: single.id, trigger: 'click', action, transition: interaction?.transition ?? 'none' });
  };

  const setTarget = (targetId: string): void => {
    if (!interaction) return;
    const a = interaction.action;
    if (a.type === 'gotoPage') save({ ...interaction, action: { type: 'gotoPage', targetPageId: targetId } });
    else if (a.type === 'openPopup') save({ ...interaction, action: { type: 'openPopup', targetPageId: targetId } });
    else if (a.type === 'closePopup') {
      save({ ...interaction, action: targetId ? { type: 'closePopup', targetPageId: targetId } : { type: 'closePopup' } });
    }
  };

  const action = interaction?.action;

  return (
    <div
      className={cn(
        'flex flex-col overflow-y-auto bg-white',
        embedded ? 'min-h-0 flex-1 border-t-0' : 'max-h-[45%] shrink-0 border-t border-zinc-200',
      )}
      data-testid="interaction-panel"
    >
      <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between bg-white px-4 py-2.5">
        <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          交互
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-normal normal-case tracking-normal text-zinc-500">
            点击
          </span>
        </h2>
        <span className="text-[11px] text-zinc-400">触发方式：点击</span>
      </header>

      {!single ? (
        <p className="px-4 pb-4 text-xs leading-5 text-zinc-400">
          {selected.length > 1
            ? '请单选一个图层来配置点击交互。'
            : '选中一个图层后，可为其配置点击交互：跳转页面、打开弹窗、关闭弹窗或返回上一页。'}
        </p>
      ) : !interaction ? (
        <div className="space-y-2 px-4 pb-4">
          <p className="text-xs leading-5 text-zinc-500">「{single.name}」尚未绑定交互，预览时点击不会触发任何动作。</p>
          <Button variant="primary" size="sm" data-testid="add-interaction" onClick={() => single && setActionType('gotoPage')}>
            <Link2 size={13} />
            添加点击交互
          </Button>
        </div>
      ) : (
        <div className="space-y-3 px-4 pb-4">
          <label className="block space-y-1">
            <span className="text-xs text-zinc-500">点击后执行</span>
            <select
              className={selectCls}
              aria-label="交互动作类型"
              data-testid="interaction-type"
              value={action?.type ?? 'gotoPage'}
              onChange={(e) => setActionType(e.target.value as Action['type'])}
            >
              {ACTION_ORDER.map((t) => (
                <option key={t} value={t}>
                  {ACTION_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          {action?.type === 'gotoPage' ? (
            <label className="block space-y-1">
              <span className="text-xs text-zinc-500">目标页面</span>
              <select
                className={selectCls}
                aria-label="目标页面"
                data-testid="interaction-target"
                value={action.targetPageId}
                onChange={(e) => setTarget(e.target.value)}
              >
                {normalPages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pageLabelWithFolder(project, p.id, p.name)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {action?.type === 'openPopup' ? (
            <label className="block space-y-1">
              <span className="text-xs text-zinc-500">目标弹窗</span>
              <select
                className={selectCls}
                aria-label="目标弹窗"
                data-testid="interaction-target"
                value={action.targetPageId}
                onChange={(e) => setTarget(e.target.value)}
              >
                {popups.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pageLabelWithFolder(project, p.id, p.name)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {action?.type === 'closePopup' ? (
            <label className="block space-y-1">
              <span className="text-xs text-zinc-500">关闭哪个弹窗</span>
              <select
                className={selectCls}
                aria-label="关闭的弹窗"
                data-testid="interaction-target"
                value={action.targetPageId ?? ''}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">关闭栈顶弹窗（最近打开的）</option>
                {popups.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pageLabelWithFolder(project, p.id, p.name)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="block space-y-1">
            <span className="text-xs text-zinc-500">页面转场</span>
            <select
              className={selectCls}
              aria-label="页面转场"
              data-testid="interaction-transition"
              value={interaction.transition ?? 'none'}
              onChange={(e) => save({ ...interaction, transition: e.target.value as TransitionKind })}
            >
              {TRANSITION_ORDER.map((t) => (
                <option key={t} value={t}>
                  {TRANSITION_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          <p className="rounded-md bg-zinc-50 px-2.5 py-2 text-[11px] leading-5 text-zinc-500" data-testid="interaction-summary">
            {summarize(interaction, project.pages)}
          </p>

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">每层仅一条点击交互，修改会覆盖旧配置</span>
            <Button
              variant="danger"
              size="sm"
              data-testid="remove-interaction"
              onClick={() => single && useEditorStore.getState().dispatch(createRemoveInteractionCommand(single.id))}
            >
              <Trash2 size={13} />
              删除交互
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}