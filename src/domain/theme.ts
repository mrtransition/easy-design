import type {
  DesignTokens,
  M3ColorRole,
  M3Palette,
  ProjectTheme,
  ProjectThemePatch,
  ThemeContrast,
  ThemeFont,
  ThemeMode,
  ThemeMotion,
  ThemeShape,
} from './types';

// ---------------------------------------------------------------------------
// 颜色工具：种子色 → Material 3 色板（CIE L* 色调 + 角色色度，sRGB 裁剪）
// ---------------------------------------------------------------------------

type Lab = { L: number; a: number; b: number };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((v) => Math.round(clamp01(v / 255) * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

const lin = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const gam = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

const WHITE = [0.95047, 1, 1.08883];
const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fInv = (t: number): number => (t > 0.2069 ? t ** 3 : (t - 16 / 116) / 7.787);

function rgbToLab(r: number, g: number, b: number): Lab {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / WHITE[0];
  const y = (R * 0.2126 + G * 0.7152 + B * 0.0722) / WHITE[1];
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / WHITE[2];
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

function labToRgb(lab: Lab): [number, number, number] | null {
  const fy = (lab.L + 16) / 116;
  const fx = lab.a / 500 + fy;
  const fz = fy - lab.b / 200;
  const x = fInv(fx) * WHITE[0];
  const y = fInv(fy) * WHITE[1];
  const z = fInv(fz) * WHITE[2];
  const R = x * 3.2406 + y * -1.5372 + z * -0.4986;
  const G = x * -0.9689 + y * 1.8758 + z * 0.0415;
  const B = x * 0.0557 + y * -0.204 + z * 1.057;
  const out = [R, G, B].map(gam);
  if (out.some((v) => v < -0.002 || v > 1.002)) return null;
  return out.map((v) => clamp01(v) * 255) as [number, number, number];
}

function labToLch(lab: Lab): { L: number; C: number; h: number } {
  const C = Math.hypot(lab.a, lab.b);
  let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L: lab.L, C, h };
}

/** 指定 CIE 明度 / 色度 / 色相的颜色，色度超出 sRGB 时逐步降低 */
export function tone(L: number, C: number, h: number): string {
  const rad = (h * Math.PI) / 180;
  let c = C;
  for (let i = 0; i < 40; i += 1) {
    const rgb = labToRgb({ L, a: c * Math.cos(rad), b: c * Math.sin(rad) });
    if (rgb) return rgbToHex(rgb[0], rgb[1], rgb[2]);
    c *= 0.88;
  }
  const gray = labToRgb({ L, a: 0, b: 0 }) ?? [128, 128, 128];
  return rgbToHex(gray[0], gray[1], gray[2]);
}

export const DEFAULT_SEED = '#1677FF';

type Tones = Record<
  | 'primary'
  | 'onPrimary'
  | 'primaryContainer'
  | 'onPrimaryContainer'
  | 'inversePrimary'
  | 'secondary'
  | 'onSecondary'
  | 'secondaryContainer'
  | 'onSecondaryContainer'
  | 'tertiary'
  | 'onTertiary'
  | 'tertiaryContainer'
  | 'onTertiaryContainer'
  | 'surface'
  | 'surfaceContainerLow'
  | 'surfaceContainer'
  | 'surfaceContainerHigh'
  | 'surfaceContainerHighest'
  | 'onSurface'
  | 'onSurfaceVariant'
  | 'outline'
  | 'outlineVariant'
  | 'inverseSurface'
  | 'inverseOnSurface',
  number
>;

const LIGHT_TONES: Tones = {
  primary: 40, onPrimary: 100, primaryContainer: 90, onPrimaryContainer: 10, inversePrimary: 80,
  secondary: 40, onSecondary: 100, secondaryContainer: 90, onSecondaryContainer: 10,
  tertiary: 40, onTertiary: 100, tertiaryContainer: 90, onTertiaryContainer: 10,
  surface: 98, surfaceContainerLow: 96, surfaceContainer: 94, surfaceContainerHigh: 92, surfaceContainerHighest: 90,
  onSurface: 10, onSurfaceVariant: 30, outline: 50, outlineVariant: 80, inverseSurface: 20, inverseOnSurface: 95,
};

const DARK_TONES: Tones = {
  primary: 80, onPrimary: 20, primaryContainer: 30, onPrimaryContainer: 90, inversePrimary: 40,
  secondary: 80, onSecondary: 20, secondaryContainer: 30, onSecondaryContainer: 90,
  tertiary: 80, onTertiary: 20, tertiaryContainer: 30, onTertiaryContainer: 90,
  surface: 6, surfaceContainerLow: 10, surfaceContainer: 12, surfaceContainerHigh: 17, surfaceContainerHighest: 22,
  onSurface: 90, onSurfaceVariant: 80, outline: 60, outlineVariant: 30, inverseSurface: 90, inverseOnSurface: 20,
};

function tonesFor(dark: boolean, contrast: ThemeContrast): Tones {
  const t = { ...(dark ? DARK_TONES : LIGHT_TONES) };
  if (contrast === 'medium') {
    t.secondary = dark ? 85 : 30;
    if (dark) {
      Object.assign(t, { primary: 85, onPrimaryContainer: 95, onSecondaryContainer: 95, onTertiaryContainer: 95, onSurfaceVariant: 85, outline: 70, outlineVariant: 50 });
    } else {
      Object.assign(t, { primary: 30, onPrimaryContainer: 20, onSecondaryContainer: 20, onTertiaryContainer: 20, onSurfaceVariant: 25, outline: 40, outlineVariant: 65 });
    }
  } else if (contrast === 'high') {
    t.secondary = dark ? 95 : 20;
    if (dark) {
      Object.assign(t, { primary: 95, onPrimary: 0, primaryContainer: 80, onPrimaryContainer: 0, secondaryContainer: 80, onSecondaryContainer: 0, tertiaryContainer: 80, onTertiaryContainer: 0, onSurface: 100, onSurfaceVariant: 95, outline: 90, outlineVariant: 90 });
    } else {
      Object.assign(t, { primary: 20, primaryContainer: 30, onPrimaryContainer: 100, secondaryContainer: 30, onSecondaryContainer: 100, tertiaryContainer: 30, onTertiaryContainer: 100, onSurface: 0, onSurfaceVariant: 10, outline: 20, outlineVariant: 20 });
    }
  }
  return t;
}

const ERROR_LIGHT = { error: '#B3261E', onError: '#FFFFFF', errorContainer: '#F9DEDC', onErrorContainer: '#410E0B' };
const ERROR_DARK = { error: '#F2B8B5', onError: '#601410', errorContainer: '#8C1D18', onErrorContainer: '#F9DEDC' };

/** 由种子色生成完整 M3 色板（明暗 + 三档对比度） */
export function schemeFromSeed(
  seedHex: string,
  opts: { dark?: boolean; contrast?: ThemeContrast } = {},
): M3Palette {
  const parsed = hexToRgb(seedHex);
  const rgb = parsed ?? [22, 119, 255];
  const lch = labToLch(rgbToLab(rgb[0], rgb[1], rgb[2]));
  const h = lch.h;
  const primaryC = Math.max(36, Math.min(lch.C, 60));
  const secondaryC = primaryC / 3;
  const tertiaryH = (h + 60) % 360;
  const tertiaryC = primaryC / 2;
  const neutralC = 3;
  const neutralVarC = 7;
  const P = (L: number): string => tone(L, primaryC, h);
  const S = (L: number): string => tone(L, secondaryC, h);
  const T = (L: number): string => tone(L, tertiaryC, tertiaryH);
  const N = (L: number): string => tone(L, neutralC, h);
  const NV = (L: number): string => tone(L, neutralVarC, h);
  const k = tonesFor(!!opts.dark, opts.contrast ?? 'standard');
  return {
    seed: parsed ? rgbToHex(rgb[0], rgb[1], rgb[2]) : DEFAULT_SEED,
    primary: P(k.primary),
    onPrimary: P(k.onPrimary),
    primaryContainer: P(k.primaryContainer),
    onPrimaryContainer: P(k.onPrimaryContainer),
    inversePrimary: P(k.inversePrimary),
    secondary: S(k.secondary),
    onSecondary: S(k.onSecondary),
    secondaryContainer: S(k.secondaryContainer),
    onSecondaryContainer: S(k.onSecondaryContainer),
    tertiary: T(k.tertiary),
    onTertiary: T(k.onTertiary),
    tertiaryContainer: T(k.tertiaryContainer),
    onTertiaryContainer: T(k.onTertiaryContainer),
    ...(opts.dark ? ERROR_DARK : ERROR_LIGHT),
    surface: N(k.surface),
    surfaceContainerLow: N(k.surfaceContainerLow),
    surfaceContainer: N(k.surfaceContainer),
    surfaceContainerHigh: N(k.surfaceContainerHigh),
    surfaceContainerHighest: N(k.surfaceContainerHighest),
    onSurface: N(k.onSurface),
    onSurfaceVariant: NV(k.onSurfaceVariant),
    outline: NV(k.outline),
    outlineVariant: NV(k.outlineVariant),
    inverseSurface: N(k.inverseSurface),
    inverseOnSurface: N(k.inverseOnSurface),
  };
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
}

// ---------------------------------------------------------------------------
// 主题定义与派生
// ---------------------------------------------------------------------------

export const DEFAULT_THEME: ProjectTheme = {
  seed: DEFAULT_SEED,
  mode: 'light',
  contrast: 'standard',
  shape: 'standard',
  font: 'system',
  motion: 'standard',
  preset: 'blue',
};

export interface ThemePreset {
  key: string;
  label: string;
  seed: string;
  description: string;
}

/** 7 套内置 M3 预设主题（仅种子色不同，其余档位可继续调整） */
export const THEME_PRESETS: ThemePreset[] = [
  { key: 'blue', label: '星蓝', seed: '#1677FF', description: '默认科技蓝，适合后台与工具类产品' },
  { key: 'violet', label: '紫罗兰', seed: '#6750A4', description: 'Material 3 基准紫，通用性强' },
  { key: 'teal', label: '青瓷', seed: '#006A6A', description: '冷静青绿，适合医疗与数据产品' },
  { key: 'amber', label: '琥珀', seed: '#C25E00', description: '暖橙强调，适合运营与营销页面' },
  { key: 'rose', label: '玫瑰', seed: '#9C4059', description: '柔和玫红，适合内容与生活类产品' },
  { key: 'forest', label: '森野', seed: '#3F6B3F', description: '自然森绿，适合教育与环保主题' },
  { key: 'indigo', label: '夜靛', seed: '#3D5AFE', description: '高饱和靛青，适合移动端品牌页' },
];

export const THEME_MODES: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

export const THEME_CONTRASTS: { value: ThemeContrast; label: string }[] = [
  { value: 'standard', label: '标准' },
  { value: 'medium', label: '增强' },
  { value: 'high', label: '最高' },
];

export const THEME_SHAPES: { value: ThemeShape; label: string; description: string }[] = [
  { value: 'square', label: '直角', description: '0 圆角，偏工程感' },
  { value: 'standard', label: '标准', description: '8 / 12 / 16，M3 默认' },
  { value: 'full', label: '全圆', description: '胶囊与药丸形，Expressive' },
];

export const THEME_FONTS: { value: ThemeFont; label: string }[] = [
  { value: 'system', label: '系统' },
  { value: 'rounded', label: '圆体' },
  { value: 'serif', label: '衬线' },
  { value: 'mono', label: '等宽' },
];

export const THEME_MOTIONS: { value: ThemeMotion; label: string; description: string }[] = [
  { value: 'none', label: '无动效', description: '关闭页面转场与状态动画' },
  { value: 'standard', label: '标准', description: 'M3 标准时长与曲线' },
  { value: 'expressive', label: '强调', description: '更长、更有弹性的动效' },
];

export const FONT_FAMILIES: Record<ThemeFont, string> = {
  system:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Arial, sans-serif',
  rounded: '"SF Pro Rounded", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif',
  serif: '"Songti SC", "Noto Serif SC", "Source Han Serif SC", Georgia, "Times New Roman", serif',
  mono: '"JetBrains Mono", "SF Mono", Consolas, "Courier New", monospace',
};

/** 把工程里可能不完整的 theme 补全为完整主题 */
export function themeOf(project: { theme?: ProjectTheme } | null | undefined): ProjectTheme {
  const raw = project?.theme;
  if (!raw) return DEFAULT_THEME;
  return {
    seed: isHexColor(raw.seed) ? raw.seed.toUpperCase() : DEFAULT_THEME.seed,
    mode: raw.mode === 'dark' ? 'dark' : 'light',
    contrast: raw.contrast === 'medium' || raw.contrast === 'high' ? raw.contrast : 'standard',
    shape: raw.shape === 'square' || raw.shape === 'full' ? raw.shape : 'standard',
    font: raw.font === 'rounded' || raw.font === 'serif' || raw.font === 'mono' ? raw.font : 'system',
    motion: raw.motion === 'none' || raw.motion === 'expressive' ? raw.motion : 'standard',
    ...(raw.preset ? { preset: raw.preset } : {}),
  };
}

export function mergeTheme(base: ProjectTheme | undefined, patch: ProjectThemePatch): ProjectTheme {
  const current = base ?? DEFAULT_THEME;
  const next: ProjectTheme = { ...current, ...patch };
  if (patch.seed && !isHexColor(patch.seed)) next.seed = current.seed;
  if (patch.preset === undefined && patch.seed !== undefined && patch.seed.toUpperCase() !== current.seed.toUpperCase()) {
    delete next.preset;
  }
  return themeOf({ theme: next });
}

const SHAPE_RADIUS: Record<ThemeShape, DesignTokens['radius']> = {
  square: { sm: 0, md: 0, lg: 0 },
  standard: { sm: 8, md: 12, lg: 16 },
  full: { sm: 12, md: 24, lg: 999 },
};

export function themeRadius(theme: ProjectTheme): DesignTokens['radius'] {
  return { ...SHAPE_RADIUS[theme.shape] };
}

export function themeFontFamily(theme: ProjectTheme): string {
  return FONT_FAMILIES[theme.font];
}

/** 主题派生的设计 Token：M3 色板映射到原有 9 色槽位，形状映射圆角 */
export function tokensFromTheme(theme: ProjectTheme): DesignTokens {
  const p = schemeFromSeed(theme.seed, { dark: theme.mode === 'dark', contrast: theme.contrast });
  return {
    colors: {
      primary: p.primary,
      success: theme.mode === 'dark' ? '#6DD68A' : '#00B42A',
      warning: theme.mode === 'dark' ? '#FFB86B' : '#D25F00',
      danger: p.error,
      text: p.onSurface,
      textSecondary: p.onSurfaceVariant,
      border: p.outlineVariant,
      surface: p.surface,
      background: p.surfaceContainerLow,
    },
    radius: themeRadius(theme),
    fontSize: { sm: 12, md: 14, lg: 16 },
    fontFamily: themeFontFamily(theme),
  };
}

/** 主题对应的 CSS 自定义属性（编辑器画布 / 预览外壳共享） */
export function themeCssVars(theme: ProjectTheme): Record<string, string> {
  const p = schemeFromSeed(theme.seed, { dark: theme.mode === 'dark', contrast: theme.contrast });
  const vars: Record<string, string> = {
    '--m3-seed': theme.seed,
    '--m3-font': themeFontFamily(theme),
    '--m3-radius-sm': `${themeRadius(theme).sm}px`,
    '--m3-radius-md': `${themeRadius(theme).md}px`,
    '--m3-radius-lg': `${themeRadius(theme).lg}px`,
    '--m3-motion-duration': `${motionDuration(theme)}ms`,
    '--m3-motion-easing': motionEasing(theme),
  };
  for (const [role, value] of Object.entries(p)) {
    if (role === 'seed') continue;
    vars[`--m3-${role.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`] = value;
  }
  return vars;
}

export function motionDuration(theme: ProjectTheme): number {
  if (theme.motion === 'none') return 0;
  return theme.motion === 'expressive' ? 460 : 260;
}

export function motionEasing(theme: ProjectTheme): string {
  if (theme.motion === 'expressive') return 'cubic-bezier(0.2, 1.25, 0.3, 1)';
  return 'cubic-bezier(0.2, 0, 0, 1)';
}

export type { M3ColorRole };
