import {
  Bell,
  ChevronRight,
  FileText,
  Folder,
  Heart,
  Home,
  Menu,
  Search,
  Settings,
  Star,
  User,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { LOFI_INK, borderOf, parseItems, resolveStyle } from './theme';
import type { RendererProps } from './types';

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function BreadcrumbRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const items = toInt(layer.props.items, 3, 2, 6);
  const labels = parseItems(layer.props.labels, items, '页面');
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        color: s.color,
        fontSize: s.fontSize,
        fontFamily: s.fontFamily,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: items }, (_, i) => (
        <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
          {i > 0 ? <span style={{ color: s.lofi ? LOFI_INK : '#C9CDD4' }}>/</span> : null}
          <span style={{ color: i === items - 1 ? (s.lofi ? LOFI_INK : t.colors.text) : (s.lofi ? LOFI_INK : t.colors.textSecondary) }}>
            {labels[i]}
          </span>
        </span>
      ))}
    </div>
  );
}

export function PaginationRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const total = toInt(layer.props.total, 10, 2, 20);
  const current = Math.min(toInt(layer.props.current, 1, 1, 20), total);
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  const visible = Math.min(total, 5);
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        background: s.fill,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        boxSizing: 'border-box',
        padding: '0 6px',
        overflow: 'hidden',
      }}
    >
      <span style={{ fontSize: 12, color: s.lofi ? LOFI_INK : t.colors.textSecondary, padding: '0 4px', whiteSpace: 'nowrap' }}>
        共 {total} 页
      </span>
      {Array.from({ length: visible }, (_, i) => {
        const page = i + 1;
        const on = page === current;
        return (
          <span
            key={page}
            data-page-index={page}
            data-active={on ? 'true' : 'false'}
            style={{
              cursor: 'pointer',
              minWidth: 24,
              height: 24,
              padding: '0 6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 4,
              fontSize: 12,
              background: on ? primary : 'transparent',
              color: on ? '#FFFFFF' : s.lofi ? LOFI_INK : t.colors.textSecondary,
              fontWeight: on ? 600 : 400,
              boxSizing: 'border-box',
            }}
          >
            {page}
          </span>
        );
      })}
    </div>
  );
}

export function StepsRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const steps = toInt(layer.props.steps, 3, 2, 6);
  const labels = parseItems(layer.props.labels, steps, '步骤');
  const current = Math.min(toInt(layer.props.current, 1, 0, 6), steps - 1);
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', boxSizing: 'border-box', overflow: 'hidden' }}>
      {Array.from({ length: steps }, (_, i) => {
        const done = i < current;
        const on = i === current;
        const badgeBg = s.lofi
          ? on
            ? LOFI_INK
            : '#FFFFFF'
          : on
            ? primary
            : done
              ? `color-mix(in srgb, ${primary} 22%, transparent)`
              : t.colors.background;
        const badgeColor = s.lofi ? (on ? '#FFFFFF' : LOFI_INK) : on ? '#FFFFFF' : done ? primary : t.colors.textSecondary;
        const badgeBorder = s.lofi ? `1.5px solid ${LOFI_INK}` : 'none';
        const lineColor = s.lofi ? LOFI_INK : done ? primary : t.colors.border;
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span
                style={{
                  width: 22,
                  height: 22,
                  flexShrink: 0,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 600,
                  background: badgeBg,
                  color: badgeColor,
                  border: badgeBorder,
                  boxSizing: 'border-box',
                }}
              >
                {done ? '✓' : i + 1}
              </span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: on ? 600 : 400,
                  color: s.lofi ? LOFI_INK : on ? t.colors.text : t.colors.textSecondary,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {labels[i]}
              </span>
            </div>
            {i < steps - 1 ? (
              <span
                style={{
                  flex: 1,
                  height: 2,
                  margin: '0 8px',
                  background: lineColor,
                  opacity: done ? 1 : s.lofi ? 1 : 0.4,
                  minWidth: 12,
                }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function TimelineRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const items = toInt(layer.props.items, 3, 2, 6);
  const labels = parseItems(layer.props.labels, items, '事件');
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 0,
        background: s.fill,
        border: s.lofi ? `${s.strokeWidth ?? 1.5}px solid ${LOFI_INK}` : borderOf(s),
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: items }, (_, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, position: 'relative', paddingBottom: i < items - 1 ? 14 : 0 }}>
          <span style={{ position: 'absolute', left: 4, top: 6, bottom: -4, width: 2, background: s.lofi ? LOFI_INK : t.colors.border }} />
          <span
            style={{
              position: 'relative',
              zIndex: 1,
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: i === 0 || s.lofi ? primary : `color-mix(in srgb, ${primary} 40%, #FFFFFF)`,
              flexShrink: 0,
              marginTop: 2,
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: s.lofi ? LOFI_INK : t.colors.text }}>{labels[i]}</p>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: s.lofi ? LOFI_INK : t.colors.textSecondary }}>
              2026-12-{String(21 + i).slice(-2)} 10:{String(20 + i).padStart(2, '0')}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

const TAB_ICONS: LucideIcon[] = [Home, Search, Heart, Bell, User];

export function BottomTabRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const items = toInt(layer.props.items, 4, 2, 5);
  const active = Math.min(toInt(layer.props.activeIndex, 0, 0, 4), items - 1);
  const platform = typeof layer.props.platform === 'string' ? layer.props.platform : 'ios';
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  const idle = s.lofi ? LOFI_INK : s.color || t.colors.textSecondary;
  const borderTop = s.lofi ? `1.5px solid ${LOFI_INK}` : borderOf({ ...s, stroke: s.stroke ?? t.colors.border, strokeWidth: s.strokeWidth ?? 1, fill: s.fill, radius: s.radius });
  const defaultLabels = ['首页', '搜索', '收藏', '消息', '我的'];
  const labels = parseItems(layer.props.labels ?? defaultLabels, items, '标签');
  const iconSize = Math.max(14, Math.min(22, Math.round(layer.height * 0.36)));
  return (
    <div
      data-platform={platform}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'stretch',
        background: s.fill,
        borderTop: borderTop === 'none' ? `1px solid ${s.stroke ?? t.colors.border}` : borderTop,
        boxShadow: !s.lofi && platform === 'android' ? '0 -1px 6px rgba(0,0,0,.08)' : 'none',
        borderRadius: s.radius,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: items }, (_, i) => {
        const Icon = TAB_ICONS[i % TAB_ICONS.length];
        const on = i === active;
        const color = on ? primary : idle;
        return (
          <div
            key={i}
            data-tab-index={i}
            data-active={on ? 'true' : 'false'}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              padding: '4px 2px',
              color,
              boxSizing: 'border-box',
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: platform === 'android' && on && !s.lofi ? '2px 12px' : 0,
                borderRadius: 999,
                background: platform === 'android' && on && !s.lofi ? `color-mix(in srgb, ${primary} 16%, transparent)` : 'transparent',
              }}
            >
              <Icon size={iconSize} strokeWidth={on ? 2.4 : 2} color="currentColor" />
            </span>
            <span style={{ fontSize: Math.max(9, Math.min(12, Math.round(layer.height * 0.19))), fontWeight: on ? 600 : 400, whiteSpace: 'nowrap' }}>
              {labels[i]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const SIDEBAR_ICONS: LucideIcon[] = [Home, Folder, FileText, Star, Settings, User, Bell, Menu];

export function SidebarRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const items = toInt(layer.props.items, 5, 2, 8);
  const labels = parseItems(layer.props.labels, items, '菜单');
  const active = Math.min(toInt(layer.props.activeIndex, 0, 0, 7), items - 1);
  const title = typeof layer.props.title === 'string' && layer.props.title ? layer.props.title : '导航菜单';
  const platform = typeof layer.props.platform === 'string' ? layer.props.platform : 'web';
  const primary = s.lofi ? LOFI_INK : t.colors.primary;
  const idle = s.lofi ? LOFI_INK : s.color || t.colors.textSecondary;
  const pad = platform === 'ios' ? 8 : 0;
  return (
    <div
      data-platform={platform}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: s.fill,
        border: s.lofi ? `1.5px solid ${LOFI_INK}` : borderOf({ ...s, stroke: s.stroke ?? t.colors.border, strokeWidth: s.strokeWidth ?? 1, fill: s.fill, radius: s.radius }),
        borderRadius: s.radius,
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
          padding: `0 ${14 - pad}px`,
          fontSize: 14,
          fontWeight: 700,
          color: s.lofi ? LOFI_INK : t.colors.text,
          borderBottom: s.lofi ? `1.5px solid ${LOFI_INK}` : `1px solid ${t.colors.border}`,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {title}
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: platform === 'ios' ? 4 : 0, padding: `${pad}px 0`, overflow: 'hidden' }}>
        {Array.from({ length: items }, (_, i) => {
          const Icon = SIDEBAR_ICONS[i % SIDEBAR_ICONS.length];
          const on = i === active;
          return (
            <div
              key={i}
              data-item-index={i}
              data-active={on ? 'true' : 'false'}
              style={{
                height: 36,
                margin: platform === 'ios' ? '0 8px' : 0,
                padding: `0 ${12 - pad}px`,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: on ? primary : idle,
                fontWeight: on ? 600 : 400,
                fontSize: 13,
                background: on && !s.lofi ? t.colors.background : 'transparent',
                borderLeft: on && platform !== 'ios' ? `3px solid ${primary}` : '3px solid transparent',
                borderRadius: platform === 'ios' ? 8 : 0,
                boxSizing: 'border-box',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
              }}
            >
              <Icon size={16} color="currentColor" style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{labels[i]}</span>
              {on ? <ChevronRight size={14} color="currentColor" style={{ flexShrink: 0, opacity: 0.7 }} /> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
