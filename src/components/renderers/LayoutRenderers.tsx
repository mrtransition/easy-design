import { AlertTriangle, Images, Inbox, Minus, Plus, Upload, X } from 'lucide-react';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { LOFI_INK, borderOf, parseItems, resolveStyle } from './theme';
import type { RendererProps } from './types';

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function toText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}

export function CollapseRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const title = toText(layer.props.title, '面板标题');
  const expanded = layer.props.expanded !== false;
  return (
    <div
      data-expanded={expanded ? 'true' : 'false'}
      style={{
        width: '100%',
        height: '100%',
        background: s.fill,
        border: s.lofi ? `1.5px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        data-collapse-toggle="true"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 14px',
          height: 40,
          flexShrink: 0,
          cursor: 'pointer',
          borderBottom: expanded ? `1px solid ${s.lofi ? LOFI_INK : '#EEF0F3'}` : 'none',
          background: s.lofi ? '#FFFFFF' : t.colors.background,
          color: s.lofi ? LOFI_INK : t.colors.text,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600, color: s.lofi ? LOFI_INK : t.colors.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {title}
        </span>
        {expanded ? (
          <Minus size={14} color={s.lofi ? LOFI_INK : t.colors.textSecondary} style={{ flexShrink: 0 }} />
        ) : (
          <Plus size={14} color={s.lofi ? LOFI_INK : t.colors.textSecondary} style={{ flexShrink: 0 }} />
        )}
      </div>
      {expanded ? (
        <div style={{ flex: 1, padding: 12, fontSize: 13, color: s.lofi ? LOFI_INK : t.colors.textSecondary, lineHeight: 1.6, overflow: 'hidden' }}>
          这里是折叠面板的内容区域，可在属性面板修改标题与样式。
        </div>
      ) : null}
    </div>
  );
}

export function ModalRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const title = toText(layer.props.title, '提示');
  const content = toText(layer.props.content, '这是一段弹窗内容，用于确认或提示用户操作。');
  const confirmText = toText(layer.props.confirmText, '确定');
  const cancelText = toText(layer.props.cancelText, '取消');
  const platform = typeof layer.props.platform === 'string' ? layer.props.platform : 'web';
  const open = layer.props.open !== false;
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  const radius = Math.max(s.radius, platform === 'ios' ? 14 : 8);
  if (!open) {
    return (
      <div
        data-modal-open="false"
        data-modal-reopen="true"
        title="点击重新打开弹窗"
        style={{
          width: '100%',
          height: '100%',
          border: `1px dashed ${s.lofi ? LOFI_INK : t.colors.border}`,
          borderRadius: radius,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: s.lofi ? LOFI_INK : t.colors.textSecondary,
          fontSize: 12,
          background: s.lofi ? '#FFFFFF' : t.colors.background,
          opacity: 0.7,
          cursor: 'pointer',
        }}
      >
        弹窗已关闭（点击重新打开）
      </div>
    );
  }
  return (
    <div
      data-platform={platform}
      data-modal-open="true"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: s.fill,
        border: s.lofi ? `1.5px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: radius,
        boxShadow: s.lofi ? 'none' : '0 8px 24px rgba(0, 0, 0, .12)',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          height: 44,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: platform === 'ios' ? 'center' : 'space-between',
          padding: '0 14px',
          borderBottom: s.lofi ? `1.5px solid ${LOFI_INK}` : `1px solid ${t.colors.border}`,
          color: s.lofi ? LOFI_INK : t.colors.text,
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        {platform !== 'ios' ? (
          <X size={16} color={s.lofi ? LOFI_INK : t.colors.textSecondary} style={{ flexShrink: 0 }} data-modal-close="true" />
        ) : null}
      </div>
      <div style={{ flex: 1, minHeight: 0, padding: '14px 16px', fontSize: 13, lineHeight: 1.6, color: s.lofi ? LOFI_INK : t.colors.textSecondary, overflow: 'hidden', textAlign: platform === 'ios' ? 'center' : 'left' }}>
        {content}
      </div>
      <div style={{ flexShrink: 0, display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '10px 14px', borderTop: s.lofi ? `1.5px solid ${LOFI_INK}` : `1px solid ${t.colors.border}` }}>
        <span
          data-modal-cancel="true"
          style={{
            minWidth: 56,
            height: 30,
            padding: '0 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: platform === 'ios' ? 999 : 4,
            border: s.lofi ? `1.5px solid ${LOFI_INK}` : `1px solid ${t.colors.border}`,
            background: '#FFFFFF',
            color: s.lofi ? LOFI_INK : t.colors.text,
            fontSize: 13,
            boxSizing: 'border-box',
          }}
        >
          {cancelText}
        </span>
        <span
          data-modal-confirm="true"
          style={{
            minWidth: 56,
            height: 30,
            padding: '0 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: platform === 'ios' ? 999 : 4,
            background: primary,
            border: `1px solid ${primary}`,
            color: s.lofi ? '#FFFFFF' : '#FFFFFF',
            fontSize: 13,
            fontWeight: 500,
            boxSizing: 'border-box',
          }}
        >
          {confirmText}
        </span>
      </div>
    </div>
  );
}

export function EmptyRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const text = toText(layer.props.text, '暂无数据');
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        background: s.fill,
        border: s.lofi ? `1.5px dashed ${LOFI_INK}` : undefined,
        borderRadius: s.radius,
        color: s.color,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <Inbox size={30} color={s.lofi ? LOFI_INK : '#C9CDD4'} strokeWidth={1.6} />
      <span style={{ fontSize: 13, color: s.lofi ? LOFI_INK : t.colors.textSecondary }}>{text}</span>
    </div>
  );
}

export function SkeletonRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const rows = toInt(layer.props.rows, 3, 1, 6);
  const bar = s.fill && s.fill !== '#FFFFFF' ? s.fill : t.colors.border;
  return (
    <div style={{ width: '100%', height: '100%', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, background: 'transparent', boxSizing: 'border-box', overflow: 'hidden' }}>
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          style={{
            height: r === 0 ? 18 : 12,
            borderRadius: s.radius,
            background: s.lofi ? '#FFFFFF' : bar,
            border: s.lofi ? `1.5px solid ${LOFI_INK}` : undefined,
            opacity: r === 0 ? 1 : 0.7,
            width: r === rows - 1 ? '60%' : '100%',
            boxSizing: 'border-box',
          }}
        />
      ))}
    </div>
  );
}

const ALERT_TONES: Record<string, keyof typeof DEFAULT_TOKENS.colors> = {
  info: 'primary',
  success: 'success',
  warning: 'warning',
  error: 'danger',
};

export function AlertRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const type = toText(layer.props.type, 'info');
  const tone = t.colors[ALERT_TONES[type] ?? 'primary'];
  const title = toText(layer.props.title, '提示');
  const bg = s.lofi ? '#FFFFFF' : `color-mix(in srgb, ${tone} 12%, #FFFFFF)`;
  const color = s.lofi ? LOFI_INK : tone;
  const borderColor = s.lofi ? LOFI_INK : `color-mix(in srgb, ${tone} 34%, #FFFFFF)`;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '0 14px',
        background: bg,
        border: `${s.lofi ? 1.5 : (s.strokeWidth ?? 1)}px solid ${borderColor}`,
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <AlertTriangle size={16} color={color} style={{ flexShrink: 0 }} />
      <span style={{ fontSize: 13, fontWeight: 500, color, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
    </div>
  );
}

export function DividerRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const color = s.fill && s.fill !== '#FFFFFF' ? s.fill : s.lofi ? LOFI_INK : t.colors.border;
  return <div style={{ width: '100%', height: '100%', background: s.lofi ? LOFI_INK : s.fill ?? color, borderRadius: s.radius, boxSizing: 'border-box' }} />;
}

export function CarouselRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const slides = toInt(layer.props.slides, 3, 2, 6);
  const active = Math.min(Math.max(0, Math.round(Number(layer.props.activeIndex ?? 0) || 0)), slides - 1);
  const labels = parseItems(layer.props.labels, slides, '轮播图');
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: s.fill,
        border: s.lofi ? `1.5px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          margin: 12,
          borderRadius: Math.min(8, s.radius),
          background: s.lofi ? '#FFFFFF' : t.colors.background,
          border: `1px solid ${s.lofi ? LOFI_INK : t.colors.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: s.lofi ? LOFI_INK : t.colors.textSecondary,
          fontSize: 13,
          boxSizing: 'border-box',
        }}
      >
        <Images size={22} color={s.lofi ? LOFI_INK : '#C9CDD4'} />
        <span style={{ marginLeft: 6 }}>{labels[active]}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: '0 12px 12px' }}>
        {Array.from({ length: slides }, (_, i) => (
          <span
            key={i}
            style={{
              width: i === 0 ? 16 : 6,
              height: 6,
              borderRadius: 999,
              background: i === 0 ? primary : s.lofi ? LOFI_INK : t.colors.border,
              opacity: i === 0 || s.lofi ? 1 : 0.8,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function UploadRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const text = toText(layer.props.text, '点击上传');
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        background: s.fill,
        border: `1.5px dashed ${s.lofi ? LOFI_INK : t.colors.border}`,
        borderRadius: s.radius,
        color: s.lofi ? LOFI_INK : s.color || t.colors.textSecondary,
        fontSize: 13,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <Upload size={22} color={s.lofi ? LOFI_INK : t.colors.textSecondary} />
      <span>{text}</span>
    </div>
  );
}

export function TreeRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const depth = toInt(layer.props.depth, 2, 1, 4);
  const rowCount = 2 + depth;
  const labels = parseItems(layer.props.labels, rowCount, '节点');
  const rows = Array.from({ length: rowCount }, (_, i) => i);
  const textColor = s.lofi ? LOFI_INK : t.colors.textSecondary;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: '10px 12px',
        background: s.fill,
        border: s.lofi ? `1.5px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {rows.map((i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 26, fontSize: 13, color: textColor }}>
          <span style={{ width: 8 + i * 14, flexShrink: 0 }} />
          <span style={{ color: s.lofi ? LOFI_INK : t.colors.textSecondary }}>▸</span>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export function TooltipRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const text = toText(layer.props.text, '提示');
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 10px',
        background: s.fill,
        border: s.lofi ? `1.5px solid ${LOFI_INK}` : undefined,
        borderRadius: s.radius,
        color: s.lofi ? LOFI_INK : s.color || t.colors.surface,
        fontSize: 12,
        boxSizing: 'border-box',
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
      }}
      title={text}
    >
      {text}
    </div>
  );
}
