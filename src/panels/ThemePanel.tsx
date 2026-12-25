import { RotateCcw, Sparkles } from 'lucide-react';
import { createSetThemeCommand } from '../domain/commands/registry';
import {
  DEFAULT_THEME,
  THEME_CONTRASTS,
  THEME_FONTS,
  THEME_MODES,
  THEME_MOTIONS,
  THEME_PRESETS,
  THEME_SHAPES,
  schemeFromSeed,
  themeOf,
} from '../domain/theme';
import type { M3ColorRole, ProjectThemePatch, ThemeContrast, ThemeFont, ThemeMode, ThemeMotion, ThemeShape } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { ColorField } from '../ui/ColorField';
import { cn } from '../ui/cn';
import { panelSectionCls } from '../ui/styles';

const PALETTE_ROLES: { role: M3ColorRole; label: string }[] = [
  { role: 'primary', label: '主色' },
  { role: 'primaryContainer', label: '主色容器' },
  { role: 'secondary', label: '次色' },
  { role: 'tertiary', label: '第三色' },
  { role: 'error', label: '错误色' },
  { role: 'surface', label: '表面' },
  { role: 'surfaceContainerHigh', label: '容器' },
  { role: 'onSurface', label: '正文' },
  { role: 'onSurfaceVariant', label: '次要文字' },
  { role: 'outline', label: '描边' },
  { role: 'outlineVariant', label: '弱描边' },
];

function Segment<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: readonly { value: T; label: string; description?: string }[];
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          title={o.description ?? o.label}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 rounded-md border px-2 text-[11px] transition-colors',
            value === o.value
              ? 'border-blue-400 bg-blue-50 font-medium text-blue-700'
              : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 右侧主题面板：7 套 M3 预设、种子色、明暗 / 对比度 / 形状 / 字体 / 动效档位。 */
export function ThemePanel() {
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  if (!project) return null;
  const theme = themeOf(project);
  const palette = schemeFromSeed(theme.seed, { dark: theme.mode === 'dark', contrast: theme.contrast });

  const patch = (next: ProjectThemePatch, key: string): void => {
    useEditorStore.getState().dispatch(createSetThemeCommand(next, { coalesceKey: `theme:${key}` }));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="theme-panel">
      <header className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-2.5">
        <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          <Sparkles size={13} />
          主题
        </h2>
        <span className="text-[10px] text-zinc-400">Material 3</span>
      </header>

      <section className={cn(panelSectionCls, 'space-y-2.5')}>
        <h3 className="text-xs font-semibold text-zinc-500">预设主题</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {THEME_PRESETS.map((preset) => {
            const active = theme.preset === preset.key || theme.seed.toUpperCase() === preset.seed.toUpperCase();
            const swatch = schemeFromSeed(preset.seed, { dark: false });
            return (
              <button
                key={preset.key}
                type="button"
                data-testid={`theme-preset-${preset.key}`}
                aria-pressed={active}
                title={preset.description}
                onClick={() => patch({ seed: preset.seed, preset: preset.key }, `preset-${preset.key}`)}
                className={cn(
                  'flex items-center gap-2 rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors',
                  active ? 'border-blue-400 bg-blue-50 text-blue-700' : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                )}
              >
                <span
                  className="h-5 w-5 shrink-0 rounded-full"
                  style={{ background: `linear-gradient(135deg, ${swatch.primary} 55%, ${swatch.tertiary} 55%)` }}
                />
                <span className="truncate">{preset.label}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-5 text-zinc-400">选择预设或输入任意种子色，自动生成全套 M3 色板；旧 9 色 Token 会自动映射到主色 / 中性色。</p>
      </section>

      <section className={cn(panelSectionCls, 'space-y-2.5')}>
        <h3 className="text-xs font-semibold text-zinc-500">种子色与模式</h3>
        <ColorField
          ariaLabel="主题种子色"
          value={theme.seed}
          onChange={(v) => patch({ seed: v.toUpperCase() }, 'seed')}
        />
        <Segment<ThemeMode>
          ariaLabel="明暗模式"
          value={theme.mode}
          options={THEME_MODES}
          onChange={(v) => patch({ mode: v }, 'mode')}
        />
        <div className="space-y-1">
          <span className="text-[11px] text-zinc-400">对比度</span>
          <Segment<ThemeContrast>
            ariaLabel="对比度"
            value={theme.contrast}
            options={THEME_CONTRASTS}
            onChange={(v) => patch({ contrast: v }, 'contrast')}
          />
        </div>
      </section>

      <section className={cn(panelSectionCls, 'space-y-2.5')}>
        <h3 className="text-xs font-semibold text-zinc-500">形状 · 字体 · 动效</h3>
        <div className="space-y-1">
          <span className="text-[11px] text-zinc-400">形状</span>
          <Segment<ThemeShape>
            ariaLabel="形状等级"
            value={theme.shape}
            options={THEME_SHAPES}
            onChange={(v) => patch({ shape: v }, 'shape')}
          />
        </div>
        <div className="space-y-1">
          <span className="text-[11px] text-zinc-400">字体</span>
          <Segment<ThemeFont>
            ariaLabel="字体家族"
            value={theme.font}
            options={THEME_FONTS}
            onChange={(v) => patch({ font: v }, 'font')}
          />
        </div>
        <div className="space-y-1">
          <span className="text-[11px] text-zinc-400">动效</span>
          <Segment<ThemeMotion>
            ariaLabel="动效等级"
            value={theme.motion}
            options={THEME_MOTIONS}
            onChange={(v) => patch({ motion: v }, 'motion')}
          />
        </div>
      </section>

      <section className={cn(panelSectionCls, 'space-y-2')}>
        <h3 className="text-xs font-semibold text-zinc-500">当前色板</h3>
        <div className="grid grid-cols-4 gap-1.5">
          {PALETTE_ROLES.map(({ role, label }) => (
            <div key={role} className="flex flex-col items-center gap-1" title={`${label} ${palette[role]}`}>
              <span
                className="h-7 w-full rounded-md border border-black/5"
                style={{ background: palette[role] }}
              />
              <span className="w-full truncate text-center text-[10px] text-zinc-400">{label}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="px-4 py-3">
        <button
          type="button"
          className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-blue-600"
          onClick={() => patch({ ...DEFAULT_THEME }, 'reset')}
        >
          <RotateCcw size={12} />
          恢复默认主题
        </button>
      </div>
    </div>
  );
}
