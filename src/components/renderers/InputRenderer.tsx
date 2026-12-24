import type { CSSProperties } from 'react';
import { borderOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function InputRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    padding: '0 12px',
    background: s.fill ?? '#FFFFFF',
    border: borderOf(s),
    borderRadius: s.radius,
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    color: s.lofi ? '#666666' : '#86909C',
    boxSizing: 'border-box',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
  };
  return <div style={style}>{s.placeholder || '请输入内容'}</div>;
}