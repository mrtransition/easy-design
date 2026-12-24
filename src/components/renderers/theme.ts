import type { LayerStyle, StyleMode } from '../../domain/types';

export interface ResolvedStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius: number;
  text: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  textAlign: 'left' | 'center' | 'right';
  placeholder: string;
  fontFamily: string;
  lofi: boolean;
}

export const LOFI_FONT = '"Comic Sans MS", "Comic Neue", "Segoe Print", cursive';
export const DEFAULT_FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Arial, sans-serif';

export const LOFI_INK = '#333333';

/**
 * 把图层样式解析为渲染样式。lofi 模式只影响渲染、不改数据：
 * 填充 → #FFFFFF、描边 1.5px #333、圆角归零、字体 Comic Sans MS 回退 cursive。
 */
export function resolveStyle(style: LayerStyle, mode: StyleMode): ResolvedStyle {
  const lofi = mode === 'lofi';
  return {
    fill: lofi ? '#FFFFFF' : style.fill,
    stroke: lofi ? LOFI_INK : style.stroke,
    strokeWidth: lofi ? 1.5 : style.strokeWidth,
    radius: lofi ? 0 : Math.max(0, style.radius ?? 0),
    text: style.text ?? '',
    fontSize: style.fontSize ?? 14,
    fontWeight: style.fontWeight ?? 400,
    color: lofi ? LOFI_INK : (style.color ?? '#1D2129'),
    textAlign: style.textAlign ?? 'left',
    placeholder: style.placeholder ?? '',
    fontFamily: lofi ? LOFI_FONT : DEFAULT_FONT,
    lofi,
  };
}

export function borderOf(s: ResolvedStyle): string {
  return s.stroke && (s.strokeWidth ?? 0) > 0 ? `${s.strokeWidth}px solid ${s.stroke}` : 'none';
}

export function justifyOf(align: 'left' | 'center' | 'right'): string {
  if (align === 'center') return 'center';
  if (align === 'right') return 'flex-end';
  return 'flex-start';
}