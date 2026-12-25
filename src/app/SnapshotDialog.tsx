import { History, RotateCcw, Save } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ProjectFile } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { activeAdapter } from '../storage';
import type { SnapshotMeta } from '../storage';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { formatDateTime } from '../ui/format';
import { inputCls } from '../ui/styles';
import { toastError, toastSuccess } from '../ui/Toast';

export interface SnapshotDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  onRestored?: () => void;
}

/**
 * 快照与回滚：每项目最多 10 条（超出淘汰最旧，由 StorageAdapter 保证）。
 * 回滚会覆盖本地工程并把快照内容重新载入编辑器。
 */
export function SnapshotDialog({ open, onClose, projectId, onRestored }: SnapshotDialogProps) {
  const [list, setList] = useState<SnapshotMeta[]>([]);
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      const items = await activeAdapter().listSnapshots(projectId);
      setList(items);
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (open) {
      setLabel('');
      void refresh();
    }
  }, [open, refresh]);

  const saveSnapshot = async (): Promise<void> => {
    if (busy) return;
    try {
      setBusy(true);
      const editor = useEditorStore.getState();
      let file: ProjectFile;
      if (editor.projectFile && editor.projectFile.project.id === projectId) {
        file = editor.projectFile;
      } else {
        file = await activeAdapter().readProject(projectId);
      }
      const name = label.trim() || `快照 ${list.length + 1}`;
      await activeAdapter().saveSnapshot(projectId, name, file);
      setLabel('');
      toastSuccess(`已保存快照「${name}」`);
      await refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  const restore = async (snap: SnapshotMeta): Promise<void> => {
    if (busy) return;
    const ok = window.confirm(`确定回滚到快照「${snap.label}」吗？当前项目内容会被覆盖（不影响已有快照）。`);
    if (!ok) return;
    try {
      setBusy(true);
      const file = await activeAdapter().restoreSnapshot(projectId, snap.id);
      await activeAdapter().writeProject(file);
      const editor = useEditorStore.getState();
      if (editor.projectFile && editor.projectFile.project.id === projectId) {
        editor.loadProject(file);
      }
      toastSuccess(`已回滚到快照「${snap.label}」`);
      onRestored?.();
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="快照与回滚" width={560}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs text-zinc-500" htmlFor="snapshot-label">
            快照名称（可选）
          </label>
          <div className="flex items-center gap-2">
            <input
              id="snapshot-label"
              className={inputCls}
              value={label}
              maxLength={40}
              placeholder={`快照 ${list.length + 1}`}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveSnapshot();
              }}
            />
            <Button variant="primary" onClick={() => void saveSnapshot()} disabled={busy} data-testid="save-snapshot">
              <Save size={14} />
              保存快照
            </Button>
          </div>
          <p className="text-[11px] leading-5 text-zinc-400">每个项目最多保留 10 条快照，超出后自动淘汰最旧的一条。</p>
        </div>

        <div>
          <h4 className="mb-2 text-xs font-semibold text-zinc-500">历史快照（{list.length}）</h4>
          {loading ? (
            <p className="py-8 text-center text-xs text-zinc-400">正在读取快照…</p>
          ) : list.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 py-8 text-center text-xs text-zinc-400">
              <History size={20} className="mx-auto mb-2 text-zinc-300" />
              还没有快照，保存一个快照后可随时回滚
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200" data-testid="snapshot-list">
              {list.map((snap) => (
                <li key={snap.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-zinc-800">{snap.label}</p>
                    <p className="text-[11px] text-zinc-400">{formatDateTime(snap.createdAt)}</p>
                  </div>
                  <Button size="sm" onClick={() => void restore(snap)} disabled={busy} data-testid={`restore-${snap.id}`}>
                    <RotateCcw size={13} />
                    回滚
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}