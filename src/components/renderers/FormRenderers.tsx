import { Calendar, Check, ChevronDown, Minus, Plus, Search } from 'lucide-react';
import type { CSSProperties } from 'react';
import { ErrorIcon, fieldState } from './state';
import { LOFI_INK, parseList, resolveStyle } from './theme';
import type { RendererProps } from './types';

function toBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function SelectRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const fs = fieldState(s, { disabled: layer.props.disabled === true, error: layer.props.error === true, tokens });
  const options = parseList(layer.props.labels);
  const selected = options[Math.max(0, Math.min(parseInt(String(layer.props.selectedIndex ?? 0), 10) || 0, options.length - 1))];
  const color = fs.error ? fs.t.colors.danger : fs.disabled ? fs.t.colors.textSecondary : s.lofi ? LOFI_INK : s.color;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        padding: '0 10px',
        background: fs.background,
        border: fs.border,
        borderRadius: s.radius,
        color,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        boxSizing: 'border-box',
        overflow: 'hidden',
        cursor: fs.disabled ? 'not-allowed' : undefined,
      }}
    >
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
        {selected ?? (s.placeholder || '请选择')}
      </span>
      <ErrorIcon show={fs.error} color={fs.t.colors.danger} />
      <ChevronDown size={14} color={color} style={{ flexShrink: 0 }} />
    </div>
  );
}

export function TextareaRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const fs = fieldState(s, { disabled: layer.props.disabled === true, error: layer.props.error === true, tokens });
  const color = fs.error ? fs.t.colors.danger : fs.disabled ? fs.t.colors.textSecondary : s.lofi ? LOFI_INK : s.color;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: '10px 12px',
        background: fs.background,
        border: fs.border,
        borderRadius: s.radius,
        color,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        boxSizing: 'border-box',
        overflow: 'hidden',
        whiteSpace: 'pre-wrap',
        cursor: fs.disabled ? 'not-allowed' : undefined,
      }}
    >
      {s.placeholder || '请输入内容'}
    </div>
  );
}

export function SwitchRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const checked = toBool(layer.props.checked, true);
  const disabled = layer.props.disabled === true;
  const onColor = s.lofi ? s.color : s.fill;
  const track: CSSProperties = {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    background: checked ? onColor : '#E5E6EB',
    border: s.lofi ? `1.5px solid ${s.stroke ?? LOFI_INK}` : 'none',
    position: 'relative',
    transition: 'background .15s',
    boxSizing: 'border-box',
    opacity: disabled ? 0.55 : 1,
    cursor: disabled ? 'not-allowed' : undefined,
  };
  return (
    <div style={track} data-state={disabled ? 'disabled' : checked ? 'checked' : 'unchecked'}>
      <div
        style={{
          position: 'absolute',
          top: s.lofi ? 2 : 3,
          left: checked ? 'calc(100% - 21px)' : 3,
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: '#FFFFFF',
          border: s.lofi ? `1.5px solid ${LOFI_INK}` : 'none',
          boxShadow: disabled || s.lofi ? 'none' : '0 1px 3px rgba(0,0,0,.2)',
          transition: 'left .15s',
          boxSizing: 'border-box',
        }}
      />
    </div>
  );
}

export function CheckboxRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const checked = toBool(layer.props.checked, false);
  const disabled = layer.props.disabled === true;
  const active = s.lofi ? LOFI_INK : s.color || '#1677FF';
  const box: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    background: checked ? active : 'transparent',
    border: `${s.strokeWidth ?? 1}px solid ${checked ? active : (s.stroke ?? '#D9D9D9')}`,
    color: checked ? (s.lofi ? '#FFFFFF' : '#FFFFFF') : s.color,
    boxSizing: 'border-box',
    opacity: disabled ? 0.55 : 1,
    cursor: disabled ? 'not-allowed' : undefined,
  };
  return (
    <div style={box} data-state={disabled ? 'disabled' : checked ? 'checked' : 'unchecked'}>
      {checked ? <Check size={14} strokeWidth={3} /> : null}
    </div>
  );
}

export function RadioRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const checked = toBool(layer.props.checked, false);
  const disabled = layer.props.disabled === true;
  const active = s.lofi ? LOFI_INK : s.color || '#1677FF';
  const box: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '50%',
    background: 'transparent',
    border: `${s.strokeWidth ?? 1}px solid ${checked ? active : (s.stroke ?? '#D9D9D9')}`,
    boxSizing: 'border-box',
    opacity: disabled ? 0.55 : 1,
    cursor: disabled ? 'not-allowed' : undefined,
  };
  return (
    <div style={box} data-state={disabled ? 'disabled' : checked ? 'checked' : 'unchecked'}>
      {checked ? (
        <span
          style={{
            width: '55%',
            height: '55%',
            borderRadius: '50%',
            background: active,
          }}
        />
      ) : null}
    </div>
  );
}

export function DateRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const fs = fieldState(s, { disabled: layer.props.disabled === true, error: layer.props.error === true, tokens });
  const color = fs.error ? fs.t.colors.danger : fs.disabled ? fs.t.colors.textSecondary : s.lofi ? LOFI_INK : s.color;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0 10px',
        background: fs.background,
        border: fs.border,
        borderRadius: s.radius,
        color,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        boxSizing: 'border-box',
        overflow: 'hidden',
        cursor: fs.disabled ? 'not-allowed' : undefined,
      }}
    >
      <Calendar size={15} color={color} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
        {s.placeholder || '请选择日期'}
      </span>
      <ErrorIcon show={fs.error} color={fs.t.colors.danger} />
      <ChevronDown size={13} color={color} style={{ flexShrink: 0 }} />
    </div>
  );
}

export function NumberRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const fs = fieldState(s, { disabled: layer.props.disabled === true, error: layer.props.error === true, tokens });
  const color = fs.error ? fs.t.colors.danger : fs.disabled ? fs.t.colors.textSecondary : s.lofi ? LOFI_INK : s.color;
  const divider = s.lofi ? LOFI_INK : '#EEF0F3';
  const stepBtn: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: '100%',
    flexShrink: 0,
    color,
    opacity: fs.disabled ? 0.6 : 1,
  };
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        background: fs.background,
        border: fs.border,
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
        cursor: fs.disabled ? 'not-allowed' : undefined,
      }}
    >
      <span style={{ ...stepBtn, borderRight: `1px solid ${divider}` }}>
        <Minus size={14} color={color} />
      </span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color, fontSize: s.fontSize, fontFamily: s.fontFamily }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.placeholder || '0'}</span>
        <ErrorIcon show={fs.error} color={fs.t.colors.danger} />
      </span>
      <span style={{ ...stepBtn, borderLeft: `1px solid ${divider}` }}>
        <Plus size={14} color={color} />
      </span>
    </div>
  );
}

export function SearchRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const fs = fieldState(s, { disabled: layer.props.disabled === true, error: layer.props.error === true, tokens });
  const color = fs.error ? fs.t.colors.danger : fs.disabled ? fs.t.colors.textSecondary : s.lofi ? LOFI_INK : s.color;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0 14px',
        background: fs.background,
        border: fs.border,
        borderRadius: s.radius,
        color,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        boxSizing: 'border-box',
        overflow: 'hidden',
        cursor: fs.disabled ? 'not-allowed' : undefined,
      }}
    >
      <Search size={15} color={color} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
        {s.placeholder || '搜索'}
      </span>
      <ErrorIcon show={fs.error} color={fs.t.colors.danger} />
    </div>
  );
}

export { toInt };
