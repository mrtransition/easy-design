import { Star } from 'lucide-react';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { LOFI_INK, borderOf, parseItems, parseList, resolveStyle } from './theme';
import type { RendererProps } from './types';

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function toNum(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function parseWeights(value: unknown, count: number): number[] {
  const items = parseList(value);
  return Array.from({ length: count }, (_, i) => {
    const n = Number(items[i]);
    return Number.isFinite(n) && n > 0 ? Math.max(0.3, Math.min(8, n)) : 1;
  });
}

export function TableRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const columns = toInt(layer.props.columns, 3, 2, 8);
  const rows = toInt(layer.props.rows, 4, 2, 10);
  const rowHeight = toInt(layer.props.rowHeight, 34, 24, 64);
  const headerList = parseList(layer.props.headers);
  const effectiveHeaders = headerList.length > 0 ? headerList : parseList(layer.props.labels);
  const headers = parseItems(effectiveHeaders, columns, '列');
  const actions = parseList(layer.props.actions);
  const hasActions = actions.length > 0;
  const actionCol = columns - 1;
  const hasColumnWidths = parseList(layer.props.columnWidths).length > 0;
  const weights = hasColumnWidths
    ? parseWeights(layer.props.columnWidths, columns)
    : Array.from({ length: columns }, (_, c) => (hasActions && c === actionCol ? 1.6 : 1));
  const headerBg =
    typeof layer.props.headerBg === 'string'
      ? layer.props.headerBg
      : s.lofi
        ? '#FFFFFF'
        : t.colors.background;
  const line = s.lofi ? LOFI_INK : t.colors.border;
  const softLine = s.lofi ? LOFI_INK : '#EEF0F3';
  const headerColor = s.lofi ? LOFI_INK : t.colors.textSecondary;
  const cellColor = s.lofi ? LOFI_INK : t.colors.textSecondary;
  const actionColor = s.lofi ? LOFI_INK : t.colors.primary;

  const header = (
    <div style={{ display: 'flex', background: headerBg, borderBottom: `1px solid ${softLine}` }}>
      {Array.from({ length: columns }, (_, c) => (
        <div
          key={c}
          data-table-header={c}
          style={{
            flex: weights[c],
            minWidth: 0,
            padding: '8px 10px',
            fontSize: 12,
            fontWeight: 600,
            color: headerColor,
            borderRight: c < columns - 1 ? `1px solid ${softLine}` : 'none',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          }}
        >
          {hasActions && c === actionCol && !effectiveHeaders[c] ? '操作' : headers[c]}
        </div>
      ))}
    </div>
  );

  const body = Array.from({ length: rows }, (_, r) => (
    <div key={r} data-row-index={r} style={{ display: 'flex', borderBottom: r < rows - 1 ? `1px solid ${softLine}` : 'none' }}>
      {Array.from({ length: columns }, (_, c) => (
        <div
          key={c}
          style={{
            flex: weights[c],
            minWidth: 0,
            height: rowHeight,
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 12,
            color: hasActions && c === actionCol ? actionColor : cellColor,
            borderRight: c < columns - 1 ? `1px solid ${softLine}` : 'none',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          }}
        >
          {hasActions && c === actionCol ? (
            actions.slice(0, 3).map((label, i) => (
              <span
                key={i}
                data-action-index={i}
                data-action-label={label}
                style={{ cursor: 'pointer', flexShrink: 0, fontWeight: 500, color: actionColor }}
              >
                {label}
              </span>
            ))
          ) : (
            r * columns + c + 1
          )}
        </div>
      ))}
    </div>
  ));

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: s.fill,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${line}` : borderOf(s),
        borderRadius: s.radius,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
      }}
    >
      {header}
      <div style={{ flex: 1, overflow: 'hidden' }}>{body}</div>
    </div>
  );
}

export function TabsRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const items = toInt(layer.props.items, 3, 2, 6);
  const labels = parseItems(layer.props.labels, items, '标签');
  const active = Math.min(toInt(layer.props.activeIndex, 0, 0, 5), items - 1);
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  const idle = s.lofi ? LOFI_INK : t.colors.textSecondary;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        background: s.fill,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: items }, (_, i) => {
        const on = i === active;
        return (
          <div
            key={i}
            data-tab-index={i}
            data-active={on ? 'true' : 'false'}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: s.fontSize,
              fontWeight: on ? 600 : 400,
              color: on ? primary : idle,
              borderBottom: on ? `2px solid ${primary}` : '2px solid transparent',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
            }}
          >
            {labels[i]}
          </div>
        );
      })}
    </div>
  );
}

export function TagRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const text = typeof layer.props.text === 'string' ? layer.props.text : '标签';
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: s.fill,
        color: s.color,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        fontSize: 12,
        fontWeight: 500,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {text}
    </div>
  );
}

export function AvatarRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const initial = typeof layer.props.initial === 'string' && layer.props.initial ? layer.props.initial : 'A';
  const textColor = s.lofi ? LOFI_INK : s.color && s.color !== '#1D2129' ? s.color : t.colors.primary;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: s.fill,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${LOFI_INK}` : undefined,
        borderRadius: '50%',
        color: textColor,
        fontSize: Math.max(10, Math.min(18, Math.floor(Math.min(layer.width, layer.height) * 0.42))),
        fontWeight: 600,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {initial.slice(0, 1)}
    </div>
  );
}

export function BadgeRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const dot = layer.props.dot === true;
  const count = toInt(layer.props.count, 3, 0, 99);
  const bg = s.fill || t.colors.danger;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
      {dot ? (
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: bg }} />
      ) : (
        <span
          style={{
            minWidth: 16,
            height: 16,
            padding: '0 4px',
            borderRadius: 999,
            background: bg,
            color: '#FFFFFF',
            fontSize: 10,
            fontWeight: 600,
            lineHeight: '16px',
            textAlign: 'center',
            boxSizing: 'border-box',
          }}
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </div>
  );
}

export function StatsRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const label = typeof layer.props.label === 'string' ? layer.props.label : '指标';
  const value = typeof layer.props.value === 'string' ? layer.props.value : '0';
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 6,
        background: s.fill,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <span style={{ fontSize: 13, color: s.lofi ? LOFI_INK : t.colors.textSecondary }}>{label}</span>
      <span style={{ fontSize: 26, fontWeight: 700, color: s.lofi ? LOFI_INK : t.colors.text, lineHeight: 1.2 }}>
        {value}
      </span>
    </div>
  );
}

export function ProgressRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const percent = toNum(layer.props.percent, 60);
  const clamped = Math.max(0, Math.min(100, percent));
  const bar = s.lofi ? LOFI_INK : t.colors.primary;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: s.fill,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${LOFI_INK}` : undefined,
        borderRadius: s.radius,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ width: `${clamped}%`, height: '100%', background: bar, borderRadius: s.radius }} />
    </div>
  );
}

export function RateRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const max = toInt(layer.props.max, 5, 3, 5);
  const value = Math.max(0, Math.min(max, toNum(layer.props.value, 3)));
  const iconSize = Math.max(12, Math.min(18, Math.floor(Math.min(layer.width, layer.height) * 0.9)));
  const color = s.lofi ? LOFI_INK : s.color || t.colors.warning;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 4, color, overflow: 'hidden' }}>
      {Array.from({ length: max }, (_, i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} style={{ position: 'relative', width: iconSize, height: iconSize, flexShrink: 0 }}>
            <Star size={iconSize} color={color} fill="none" strokeWidth={2} style={{ position: 'absolute', inset: 0 }} />
            <span style={{ position: 'absolute', inset: 0, width: `${fill * 100}%`, overflow: 'hidden' }}>
              <Star size={iconSize} color={color} fill={color} strokeWidth={0} />
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function SliderRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const value = toNum(layer.props.value, 50);
  const clamped = Math.max(0, Math.min(100, value));
  const active = s.lofi ? LOFI_INK : t.colors.primary;
  const knobBg = s.lofi ? '#FFFFFF' : t.colors.surface;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', boxSizing: 'border-box' }}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 6,
          borderRadius: 999,
          background: s.lofi ? '#FFFFFF' : s.fill,
          border: s.lofi ? `1.5px solid ${LOFI_INK}` : undefined,
          boxSizing: 'border-box',
        }}
      >
        <div style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${clamped}%`, borderRadius: 999, background: active }} />
        <div
          style={{
            position: 'absolute',
            left: `calc(${clamped}% - 9px)`,
            top: '50%',
            marginTop: -9,
            width: 18,
            height: 18,
            borderRadius: '50%',
            background: knobBg,
            border: `2px solid ${active}`,
            boxShadow: s.lofi ? 'none' : '0 1px 3px rgba(0,0,0,.2)',
            boxSizing: 'border-box',
          }}
        />
      </div>
    </div>
  );
}
