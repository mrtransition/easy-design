import type { CSSProperties } from 'react';
import { borderOf, LOFI_INK, parseItems, resolveStyle } from './theme';
import type { RendererProps } from './types';

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function ListRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const itemCount = toInt(layer.props.itemCount, 4, 3, 10);
  const labels = parseItems(layer.props.labels, itemCount, '列表项');
  const itemHeight = toInt(layer.props.itemHeight, 44, 24, 200);
  const showDivider = layer.props.showDivider !== false;
  const avatar = Math.max(12, Math.min(32, itemHeight - 12));
  const bar = (width: string): CSSProperties => ({
    height: 8,
    width,
    borderRadius: s.lofi ? 0 : 4,
    background: s.lofi ? '#FFFFFF' : '#E5E6EB',
    border: s.lofi ? `1.5px solid ${LOFI_INK}` : 'none',
    boxSizing: 'border-box',
  });

  const root: CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.fill ?? '#FFFFFF',
    border: borderOf(s),
    borderRadius: s.radius,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    boxSizing: 'border-box',
  };

  return (
    <div style={root}>
      {Array.from({ length: itemCount }, (_, i) => (
        <div
          key={i}
          data-item-index={i}
          style={{
            height: itemHeight,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '0 14px',
            boxSizing: 'border-box',
            borderBottom: showDivider && i < itemCount - 1 ? (s.lofi ? `1.5px solid ${LOFI_INK}` : '1px solid #EEF0F3') : 'none',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: avatar,
              height: avatar,
              borderRadius: s.lofi ? 0 : 8,
              background: s.lofi ? '#FFFFFF' : '#E8F1FF',
              border: s.lofi ? `1.5px solid ${LOFI_INK}` : 'none',
              boxSizing: 'border-box',
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, minWidth: 0, overflow: 'hidden' }}>
            <div
              style={{
                fontSize: Math.max(11, Math.min(14, Math.round(itemHeight * 0.3))),
                fontWeight: 500,
                color: s.lofi ? LOFI_INK : '#1D2129',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {labels[i]}
            </div>
            <div style={bar(`${34 + (i % 2) * 12}%`)} />
          </div>
        </div>
      ))}
    </div>
  );
}