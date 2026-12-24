import type { CSSProperties } from 'react';
import { borderOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function RectRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.fill ?? 'transparent',
    border: borderOf(s),
    borderRadius: s.radius,
    boxSizing: 'border-box',
  };
  return <div style={style} />;
}