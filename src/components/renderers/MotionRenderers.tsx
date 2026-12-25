import type { CSSProperties } from 'react';
import type { RendererProps } from './types';

const KEYFRAMES = `
@keyframes ed-morph{0%{border-radius:26%;transform:rotate(0deg) scale(.9)}33%{border-radius:50%;transform:rotate(120deg) scale(1)}66%{border-radius:16%;transform:rotate(240deg) scale(.86)}100%{border-radius:26%;transform:rotate(360deg) scale(.9)}}
@keyframes ed-wave{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}
@keyframes ed-ring{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}
`;

/** 形变加载指示器：M3 Expressive 的 squircle ↔ circle 形变；纯 CSS 动画，导出静态 HTML 亦可见。 */
export function MorphLoadingRenderer({ layer, styleMode }: RendererProps) {
  const color = styleMode === 'lofi' ? '#333333' : (layer.style.color ?? layer.style.fill ?? '#1677FF');
  const speed = typeof layer.props.speed === 'number' && layer.props.speed > 0 ? layer.props.speed : 1;
  const size = Math.min(layer.width, layer.height);
  const box: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
  return (
    <div style={box}>
      <style>{KEYFRAMES}</style>
      <span
        style={{
          width: Math.max(12, size * 0.62),
          height: Math.max(12, size * 0.62),
          background: color,
          borderRadius: Math.max(0, layer.style.radius ?? 8),
          opacity: styleMode === 'lofi' ? 0.85 : (layer.style.opacity ?? 100) / 100,
          animation: `ed-morph ${1.6 / speed}s cubic-bezier(.2,.9,.2,1) infinite`,
          display: 'block',
        }}
      />
    </div>
  );
}

/** 波浪进度：线性轨道内滚动波浪，或圆形环 + 波浪填充；数值来自 props.value。 */
export function WaveProgressRenderer({ layer, styleMode, tokens }: RendererProps) {
  const color = styleMode === 'lofi' ? '#333333' : (layer.style.color ?? tokens?.colors.primary ?? '#1677FF');
  const track = styleMode === 'lofi' ? '#FFFFFF' : (tokens?.colors.background ?? '#F5F7FA');
  const value = Math.max(0, Math.min(100, typeof layer.props.value === 'number' ? layer.props.value : 60));
  const showLabel = layer.props.showLabel !== false;
  const circular = layer.props.shape === 'circular';
  const radius = Math.max(0, layer.style.radius ?? 12);

  if (circular) {
    const size = Math.max(24, Math.min(layer.width, layer.height));
    const stroke = Math.max(4, size * 0.12);
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const dash = (c * value) / 100;
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <style>{KEYFRAMES}</style>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block' }}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${c - dash}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dasharray 300ms ease' }}
          />
        </svg>
        {showLabel ? (
          <span style={{ position: 'absolute', fontSize: Math.max(10, size * 0.18), fontWeight: 600, color, fontFamily: 'inherit' }}>
            {Math.round(value)}%
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
      <style>{KEYFRAMES}</style>
      <div
        style={{
          position: 'relative',
          flex: 1,
          height: '100%',
          minHeight: 8,
          background: track,
          borderRadius: radius,
          overflow: 'hidden',
          border: styleMode === 'lofi' ? '1.5px solid #333333' : 'none',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${value}%`,
            background: color,
            opacity: 0.18,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${value}%`,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: '50%',
              width: '200%',
              height: '160%',
              transform: 'translateY(-50%)',
              animation: 'ed-wave 2.2s linear infinite',
            }}
          >
            <svg width="100%" height="100%" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 20 Q 25 2 50 20 T 100 20 T 150 20 T 200 20 V 40 H 0 Z" fill={color} fillOpacity={0.55} />
            </svg>
          </div>
        </div>
      </div>
      {showLabel ? (
        <span style={{ fontSize: 12, fontWeight: 600, color, fontVariantNumeric: 'tabular-nums' }}>{Math.round(value)}%</span>
      ) : null}
    </div>
  );
}
