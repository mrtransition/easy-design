import { Database, FolderOpen, HardDrive } from 'lucide-react';
import { useState } from 'react';
import { useStorageSettings } from '../storage/storageSettings';
import type { StorageLocationKind } from '../storage/storageLocation';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { cn } from '../ui/cn';
import { toastSuccess, toastWarning } from '../ui/Toast';

/**
 * 默认存储位置设置弹窗：
 * - 浏览器本地库（IndexedDB，默认）：数据在浏览器用户数据中，换设备 / 清数据会丢失
 * - 自定义文件夹：授权本机目录，工程以 .lproto 文件直接读写磁盘（可备份 / 同步盘）
 */
export function StorageLocationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pref = useStorageSettings((s) => s.pref);
  const folderReady = useStorageSettings((s) => s.folderReady);
  const folderSupported = useStorageSettings((s) => s.folderSupported);
  const permissionPending = useStorageSettings((s) => s.permissionPending);
  const setLocation = useStorageSettings((s) => s.setLocation);
  const selectFolder = useStorageSettings((s) => s.selectFolder);
  const requestPermission = useStorageSettings((s) => s.requestPermission);
  const [busy, setBusy] = useState(false);

  const current: StorageLocationKind = pref.kind;

  const pick = async (kind: StorageLocationKind): Promise<void> => {
    setBusy(true);
    try {
      if (kind === 'folder') {
        const ok = folderReady ? true : await selectFolder();
        if (!ok && !folderReady) {
          toastWarning('未选择目录或未授权，仍使用浏览器本地库');
          return;
        }
        await setLocation('folder');
        toastSuccess(`已切换默认存储到文件夹「${useStorageSettings.getState().pref.folderName ?? ''}」`);
      } else {
        await setLocation('idb');
        toastSuccess('已切换默认存储到浏览器本地库');
      }
    } finally {
      setBusy(false);
    }
  };

  const options: Array<{
    kind: StorageLocationKind;
    title: string;
    desc: string;
    Icon: typeof Database;
  }> = [
    {
      kind: 'idb',
      title: '浏览器本地库（默认）',
      desc: '数据保存在本机浏览器的 IndexedDB（lproto 库）中；清除浏览器数据或换设备会丢失，需靠导出 .lproto 备份',
      Icon: Database,
    },
    {
      kind: 'folder',
      title: '自定义文件夹',
      desc: folderReady
        ? `工程以 .lproto 文件直接读写目录「${pref.folderName ?? ''}」；文件可见、可备份或放入同步盘`
        : '授权本机目录后，工程以 .lproto 文件直接读写磁盘目录；文件可见、可备份（需 Chrome / Edge）',
      Icon: FolderOpen,
    },
  ];

  return (
    <Dialog open={open} onClose={onClose} title="默认存储位置" width={520}>
      <div className="space-y-2.5" data-testid="storage-location-dialog">
        {options.map(({ kind, title, desc, Icon }) => {
          const active = current === kind;
          return (
            <button
              key={kind}
              type="button"
              data-testid={`storage-option-${kind}`}
              aria-pressed={active}
              disabled={busy || (kind === 'folder' && !folderSupported)}
              onClick={() => void pick(kind)}
              className={cn(
                'w-full rounded-lg border p-3.5 text-left transition-colors',
                active ? 'border-blue-400 bg-blue-50/70' : 'border-zinc-200 bg-white hover:border-blue-300 hover:bg-zinc-50',
                kind === 'folder' && !folderSupported && 'cursor-not-allowed opacity-50',
              )}
            >
              <div className="flex items-center gap-2">
                <Icon size={15} className={active ? 'text-blue-600' : 'text-zinc-400'} />
                <span className="text-sm font-medium text-zinc-800">{title}</span>
                {active ? (
                  <span className="ml-auto rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white">当前</span>
                ) : null}
              </div>
              <p className="mt-1.5 text-xs leading-5 text-zinc-500">{desc}</p>
              {kind === 'folder' && !folderSupported ? (
                <p className="mt-1 text-[11px] text-amber-600">当前浏览器不支持目录选择（需 Chrome / Edge）</p>
              ) : null}
            </button>
          );
        })}

        {current === 'folder' && permissionPending ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3">
            <p className="text-xs leading-5 text-amber-700">
              目录权限已过期，重新授权后才能继续读写「{pref.folderName ?? ''}」
            </p>
            <Button size="sm" onClick={() => void requestPermission()}>
              重新授权
            </Button>
          </div>
        ) : null}

        <p className="flex items-start gap-1.5 px-1 pt-1 text-[11px] leading-5 text-zinc-400">
          <HardDrive size={12} className="mt-1 shrink-0" />
          切换只影响之后的新保存与工作台列表来源；原存储中的工程不会自动迁移，可分别打开后另存到新位置。
        </p>
      </div>
    </Dialog>
  );
}
