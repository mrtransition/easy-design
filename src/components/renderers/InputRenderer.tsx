import type { CSSProperties } from 'react';
import { ErrorIcon, fieldState } from './state';
import { resolveStyle } from './theme';
import type { RendererProps } from './types';

export function InputRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const disabled = layer.props.disabled === true;
  const error = layer.props.error === true;
  const fs = fieldState(s, { disabled, error, tokens });
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '0 12px',
    background: fs.background ?? '#FFFFFF',
    border: fs.border,
    borderRadius: s.radius,
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    color: fs.disabled ? fs.t.colors.textSecondary : s.lofi ? '#666666' : '#86909C',
    boxSizing: 'border-box',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    cursor: disabled ? 'not-allowed' : undefined,
  };
  return (
    <div style={style}>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {s.placeholder || '请输入内容'}
      </span>
      <ErrorIcon show={error} color={fs.t.colors.danger} />
      {fs.disabled ? <span style={{ fontSize: 10, color: fs.t.colors.textSecondary }}>禁用</span> : null}
    </div>
  );
}
