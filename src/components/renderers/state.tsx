import { AlertCircle } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { DesignTokens, Layer } from '../../domain/types';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { borderOf } from './theme';
import type { ResolvedStyle } from './theme';
import type { InteractionState } from './types';

/** 无 CSS keyframes 依赖的加载指示器（HTML/SVG 均可动画） */
export function Spinner({ size = 14, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0, display: 'block' }}>
      <circle cx="12" cy="12" r="9" stroke={color} strokeOpacity={0.25} strokeWidth={2.5} />
      <path d="M21 12a9 9 0 0 0-9-9" stroke={color} strokeWidth={2.5} strokeLinecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite" />
      </path>
    </svg>
  );
}

export function tokensOrDefault(tokens?: DesignTokens): DesignTokens {
  return tokens ?? DEFAULT_TOKENS;
}

export interface FieldStateOptions {
  disabled?: boolean;
  error?: boolean;
  tokens?: DesignTokens;
}

/** 表单类控件的禁用/错误状态视觉，不改原始图层数据 */
export function fieldState(s: ResolvedStyle, { disabled = false, error = false, tokens }: FieldStateOptions): {
  style: ResolvedStyle;
  border: string;
  background: string | undefined;
  disabled: boolean;
  error: boolean;
  t: DesignTokens;
} {
  const t = tokensOrDefault(tokens);
  const background = disabled ? (s.lofi ? '#FFFFFF' : t.colors.background) : s.fill;
  const stroke = error ? (s.lofi ? '#F53F3F' : t.colors.danger) : s.stroke;
  const style: ResolvedStyle = { ...s, fill: background, stroke };
  return { style, border: borderOf(style), background, disabled, error, t };
}

export function DisabledHint({ show, color, style }: { show: boolean; color: string; style?: CSSProperties }) {
  if (!show) return null;
  return <span style={{ fontSize: 10, color, opacity: 0.8, whiteSpace: 'nowrap', ...style }}>禁用</span>;
}

export function ErrorIcon({ show, color }: { show: boolean; color: string }) {
  if (!show) return null;
  return <AlertCircle size={14} color={color} style={{ flexShrink: 0 }} />;
}

/** 合并图层状态预设（hover / focus / pressed）：只覆盖样式，不改写图层数据。 */
export function applyInteractionState(layer: Layer, state: InteractionState | undefined): Layer {
  if (!state) return layer;
  const patch = layer.states?.[state];
  if (!patch) return layer;
  return { ...layer, style: { ...layer.style, ...patch } };
}

/** 状态加载中：在组件上方叠加 M3 圆形加载层。 */
export function LoadingOverlay({ color }: { color: string }) {
  return (
    <div
      data-state="loading"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(255,255,255,0.72)',
        borderRadius: 'inherit',
        zIndex: 2,
      }}
    >
      <Spinner size={16} color={color} />
    </div>
  );
}
