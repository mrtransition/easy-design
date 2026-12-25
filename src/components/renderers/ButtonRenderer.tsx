import type { CSSProperties } from 'react';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { Spinner } from './state';
import { borderOf, justifyOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function ButtonRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const disabled = layer.props.disabled === true;
  const loading = layer.props.loading === true;
  const inactive = disabled || loading;
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: justifyOf(s.textAlign),
    gap: 6,
    background: s.lofi ? s.fill : inactive ? t.colors.background : s.fill,
    color: s.lofi ? s.color : inactive ? t.colors.textSecondary : s.color,
    border: s.lofi ? borderOf(s) : inactive ? 'none' : borderOf(s),
    borderRadius: s.radius,
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    fontWeight: s.fontWeight,
    letterSpacing: 0.15,
    padding: `0 ${Math.max(12, Math.min(24, Math.round(layer.height * 0.42)))}px`,
    boxSizing: 'border-box',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    cursor: disabled ? 'not-allowed' : loading ? 'progress' : undefined,
    transition: 'background-color 160ms cubic-bezier(.2,0,0,1), color 160ms cubic-bezier(.2,0,0,1)',
  };
  return (
    <div style={style}>
      {loading ? <Spinner size={Math.max(10, Math.min(14, s.fontSize))} color="currentColor" /> : null}
      <span style={{ width: '100%', textAlign: s.textAlign, overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {s.text}
      </span>
    </div>
  );
}
