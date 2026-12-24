import type { CSSProperties } from 'react';
import { justifyOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function TextRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: justifyOf(s.textAlign),
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    fontWeight: s.fontWeight,
    color: s.color,
    lineHeight: 1.35,
    whiteSpace: 'pre-wrap',
    overflow: 'hidden',
    wordBreak: 'break-word',
    boxSizing: 'border-box',
  };
  return (
    <div style={style}>
      <span style={{ width: '100%', textAlign: s.textAlign }}>{s.text}</span>
    </div>
  );
}