import type { CSSProperties } from 'react';
import { borderOf, justifyOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function ButtonRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: justifyOf(s.textAlign),
    background: s.fill ?? 'transparent',
    color: s.color,
    border: borderOf(s),
    borderRadius: s.radius,
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    fontWeight: s.fontWeight,
    padding: '0 10px',
    boxSizing: 'border-box',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
  };
  return (
    <div style={style}>
      <span style={{ width: '100%', textAlign: s.textAlign, overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.text}</span>
    </div>
  );
}