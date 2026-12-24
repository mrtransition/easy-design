import type { CSSProperties } from 'react';
import { borderOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function CardRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const shadow = layer.props.shadow !== false && !s.lofi;
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.fill ?? '#FFFFFF',
    border: borderOf(s),
    borderRadius: s.radius,
    boxSizing: 'border-box',
    boxShadow: shadow ? '0 2px 8px rgba(16, 24, 40, 0.08)' : 'none',
  };
  return <div style={style} />;
}