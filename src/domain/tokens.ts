import type { DesignTokens, DesignTokensPatch, Layer, LayerStyle, Project, ProjectTheme } from './types';
import { themeFontFamily, themeOf, tokensFromTheme } from './theme';

export const DEFAULT_TOKENS: DesignTokens = {
  colors: {
    primary: '#1677FF',
    success: '#00B42A',
    warning: '#D25F00',
    danger: '#F53F3F',
    text: '#1D2129',
    textSecondary: '#86909C',
    border: '#D9D9D9',
    surface: '#FFFFFF',
    background: '#F5F7FA',
  },
  radius: { sm: 4, md: 6, lg: 8 },
  fontSize: { sm: 12, md: 14, lg: 16 },
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Arial, sans-serif',
};

/**
 * 把项目上可能不完整的 tokens 补全为完整 Token 表。
 * schema 1.2 起：项目带 theme 时先按种子色生成 M3 色板作为基底，再叠加 tokens 补丁；
 * 旧工程（无 theme）继续使用 DEFAULT_TOKENS。
 */
export function tokensOf(project: Pick<Project, 'tokens'> & Partial<Pick<Project, 'theme'>> | null | undefined): DesignTokens {
  const patch = project?.tokens;
  const theme = project?.theme ? themeOf(project) : null;
  const base = theme ? tokensFromTheme(theme) : DEFAULT_TOKENS;
  if (!patch) return base;
  return {
    colors: { ...base.colors, ...(patch.colors ?? {}) },
    radius: { ...base.radius, ...(patch.radius ?? {}) },
    fontSize: { ...base.fontSize, ...(patch.fontSize ?? {}) },
    fontFamily: patch.fontFamily ?? (theme ? themeFontFamily(theme) : base.fontFamily),
  };
}

/** 合并 Token 补丁（供命令/设置面板使用，缺省键保留原值）。 */
export function mergeTokens(
  base: DesignTokensPatch | undefined,
  patch: DesignTokensPatch,
  theme?: ProjectTheme,
): DesignTokensPatch {
  const current = tokensOf(theme ? { tokens: base, theme } : { tokens: base });
  return {
    colors: { ...current.colors, ...(patch.colors ?? {}) },
    radius: { ...current.radius, ...(patch.radius ?? {}) },
    fontSize: { ...current.fontSize, ...(patch.fontSize ?? {}) },
    fontFamily: patch.fontFamily ?? current.fontFamily,
  };
}

const FILL_MAP: Record<string, keyof DesignTokens['colors']> = {
  '#1677FF': 'primary',
  '#00B42A': 'success',
  '#D25F00': 'warning',
  '#F53F3F': 'danger',
  '#FFFFFF': 'surface',
  '#F5F7FA': 'background',
  '#D9D9D9': 'border',
};

const STROKE_MAP: Record<string, keyof DesignTokens['colors']> = {
  '#1677FF': 'primary',
  '#D9D9D9': 'border',
  '#E5E6EB': 'border',
};

const COLOR_MAP: Record<string, keyof DesignTokens['colors']> = {
  '#1677FF': 'primary',
  '#00B42A': 'success',
  '#F53F3F': 'danger',
  '#1D2129': 'text',
  '#86909C': 'textSecondary',
};

function colorWithToken(value: string | undefined, tokens: DesignTokens): string | undefined {
  if (!value) return value;
  const key = value.startsWith('token:') ? value.slice(6) : null;
  if (key) {
    const parts = key.split('.');
    if (parts.length === 2 && parts[0] === 'colors') {
      const color = tokens.colors[parts[1] as keyof DesignTokens['colors']];
      if (color) return color;
    }
    return value;
  }
  return value;
}

function mapColor(
  value: string | undefined,
  map: Record<string, keyof DesignTokens['colors']>,
  tokens: DesignTokens,
): string | undefined {
  if (!value) return value;
  const resolved = colorWithToken(value, tokens);
  if (!resolved) return resolved;
  const upper = resolved.toUpperCase();
  const tokenKey = map[upper];
  // 仅当当前 Token 值仍为原始默认色时才替换，避免把用户自定义颜色误映射
  if (tokenKey && DEFAULT_TOKENS.colors[tokenKey].toUpperCase() === upper) {
    return tokens.colors[tokenKey];
  }
  return resolved;
}

export function resolveTokenStyle(style: LayerStyle, tokens: DesignTokens): LayerStyle {
  const next: LayerStyle = { ...style };
  next.fill = mapColor(style.fill, FILL_MAP, tokens);
  next.stroke = mapColor(style.stroke, STROKE_MAP, tokens);
  next.color = mapColor(style.color, COLOR_MAP, tokens);
  if (typeof style.radius === 'number') {
    if (style.radius === 4) next.radius = tokens.radius.sm;
    else if (style.radius === 6) next.radius = tokens.radius.md;
    else if (style.radius === 8) next.radius = tokens.radius.lg;
  }
  if (typeof style.fontSize === 'number') {
    if (style.fontSize === 12) next.fontSize = tokens.fontSize.sm;
    else if (style.fontSize === 14) next.fontSize = tokens.fontSize.md;
    else if (style.fontSize === 16) next.fontSize = tokens.fontSize.lg;
  }
  if (!style.fontFamily && tokens.fontFamily) next.fontFamily = tokens.fontFamily;
  return next;
}

/** 渲染前解析 Token：只影响展示，不改写图层数据。 */
export function resolveLayerTokens(layer: Layer, tokens: DesignTokens): Layer {
  const style = resolveTokenStyle(layer.style, tokens);
  const tokensUnchanged =
    style.fill === layer.style.fill &&
    style.stroke === layer.style.stroke &&
    style.color === layer.style.color &&
    style.radius === layer.style.radius &&
    style.fontSize === layer.style.fontSize &&
    style.fontFamily === layer.style.fontFamily;
  return tokensUnchanged ? layer : { ...layer, style };
}

export function resolveLayersTokens(layers: Layer[], tokens: DesignTokens): Layer[] {
  return layers.map((l) => resolveLayerTokens(l, tokens));
}

export { colorWithToken };
