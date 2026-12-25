import { ChevronLeft } from 'lucide-react';
import type { CSSProperties } from 'react';
import { LOFI_INK, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function NavbarRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const showBack = layer.props.showBack !== false;
  const showTitle = layer.props.showTitle !== false;
  const bottomStroke = s.lofi ? `1.5px solid ${LOFI_INK}` : `1px solid ${layer.style.stroke ?? '#EEF0F3'}`;

  const root: CSSProperties = {
    position: 'relative',
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: s.fill ?? '#FFFFFF',
    borderBottom: bottomStroke,
    boxShadow: s.lofi || layer.props.shadow === false ? 'none' : '0 1px 2px rgba(16, 24, 40, 0.05)',
    fontFamily: s.fontFamily,
    color: s.color,
    boxSizing: 'border-box',
    overflow: 'hidden',
  };

  return (
    <div style={root}>
      {showBack ? (
        <span style={{ position: 'absolute', left: 12, top: 0, bottom: 0, display: 'flex', alignItems: 'center' }}>
          <ChevronLeft size={20} color={s.color} strokeWidth={2.2} />
        </span>
      ) : null}
      {showTitle ? (
        <span
          style={{
            maxWidth: '72%',
            fontSize: s.fontSize,
            fontWeight: s.fontWeight,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {s.text}
        </span>
      ) : null}
    </div>
  );
}