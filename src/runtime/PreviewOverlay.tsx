import { Smartphone, Monitor, Tablet, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEVICE_LABELS, DEVICE_ORDER } from '../domain/responsive';
import type { DeviceKind, ProjectFile } from '../domain/types';
import { cn } from '../ui/cn';
import { PreviewApp } from './PreviewApp';

type PreviewDeviceChoice = DeviceKind | 'auto';

const DEVICE_ICONS: Record<DeviceKind, typeof Smartphone> = {
  phone: Smartphone,
  pad: Tablet,
  pc: Monitor,
};

export interface PreviewOverlayProps {
  file: ProjectFile;
  onExit: () => void;
  /** 编辑器当前页：预览从这里开始，而不是固定从项目第一页开始 */
  initialPageId?: string;
}

/**
 * 编辑器内预览：全屏覆盖、只读快照、Esc 退出。
 * 顶部工具条可在不修改数据的前提下切换预览设备（跟随页面 / 手机 / 平板 / PC），
 * 便于同一份草图快速检查多端效果。
 */
export function PreviewOverlay({ file, onExit, initialPageId }: PreviewOverlayProps) {
  const [snapshot] = useState<ProjectFile>(file);
  const [device, setDevice] = useState<PreviewDeviceChoice>('auto');

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onExit();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onExit]);

  return (
    <div className="fixed inset-0 z-50" data-testid="preview-overlay">
      <PreviewApp file={snapshot} previewDevice={device === 'auto' ? null : device} initialPageId={initialPageId} />

      <div className="absolute right-4 top-4 z-10 flex flex-wrap items-center justify-end gap-2">
        <span className="hidden rounded-full bg-black/70 px-3 py-1.5 text-xs text-white lg:inline">
          预览模式 · 点击元素体验交互
        </span>

        <div
          className="flex items-center gap-0.5 rounded-full bg-white/95 p-1 shadow-md ring-1 ring-black/5"
          role="group"
          aria-label="预览设备"
        >
          <button
            type="button"
            data-testid="preview-device-auto"
            aria-pressed={device === 'auto'}
            title="按每个页面自身设定的设备预览"
            onClick={() => setDevice('auto')}
            className={cn(
              'flex h-7 items-center gap-1 rounded-full px-2.5 text-xs transition-colors',
              device === 'auto' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100',
            )}
          >
            跟随页面
          </button>
          {DEVICE_ORDER.map((d) => {
            const Icon = DEVICE_ICONS[d];
            const active = device === d;
            return (
              <button
                key={d}
                type="button"
                data-testid={`preview-device-${d}`}
                aria-pressed={active}
                title={`以${DEVICE_LABELS[d]}尺寸与外壳预览（不改动草图数据）`}
                onClick={() => setDevice(d)}
                className={cn(
                  'flex h-7 items-center gap-1 rounded-full px-2.5 text-xs transition-colors',
                  active ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100',
                )}
              >
                <Icon size={13} />
                {DEVICE_LABELS[d]}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1 rounded-full bg-black/80 px-4 py-2 text-sm text-white transition-colors hover:bg-black"
        >
          <X size={14} />
          退出预览 (Esc)
        </button>
      </div>
    </div>
  );
}