import type { CSSProperties } from 'react';
import { borderOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function CardRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const level = typeof layer.props.elevation === 'number' ? Math.max(0, Math.min(3, layer.props.elevation)) : 1;
  const shadow = layer.props.shadow !== false && !s.lofi && level > 0;
  const shadowByLevel = [
    'none',
    '0 1px 2px rgba(16, 24, 40, 0.06), 0 2px 8px rgba(16, 24, 40, 0.06)',
    '0 2px 4px rgba(16, 24, 40, 0.08), 0 8px 20px rgba(16, 24, 40, 0.08)',
    '0 4px 8px rgba(16, 24, 40, 0.1), 0 16px 36px rgba(16, 24, 40, 0.12)',
  ];
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.fill ?? '#FFFFFF',
    border: borderOf(s),
    borderRadius: s.radius,
    boxSizing: 'border-box',
    boxShadow: shadow ? shadowByLevel[level] : 'none',
  };
  return <div style={style} />;
}