import type { CSSProperties } from 'react';
import type { Layer } from '../domain/types';
import type { RectPreview } from './LayerView';

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const RESIZE_HANDLES: { name: ResizeHandle; cursor: string; fx: number; fy: number }[] = [
  { name: 'nw', cursor: 'nwse-resize', fx: 0, fy: 0 },
  { name: 'n', cursor: 'ns-resize', fx: 0.5, fy: 0 },
  { name: 'ne', cursor: 'nesw-resize', fx: 1, fy: 0 },
  { name: 'e', cursor: 'ew-resize', fx: 1, fy: 0.5 },
  { name: 'se', cursor: 'nwse-resize', fx: 1, fy: 1 },
  { name: 's', cursor: 'ns-resize', fx: 0.5, fy: 1 },
  { name: 'sw', cursor: 'nesw-resize', fx: 0, fy: 1 },
  { name: 'w', cursor: 'ew-resize', fx: 0, fy: 0.5 },
];

export interface SelectionBoxProps {
  selectedLayers: Layer[];
  scale: number;
  /** 取图层当前显示矩形（拖拽/缩放预览时与画布同步移动） */
  getRect: (layer: Layer) => RectPreview;
}

/**
 * 选中框覆盖层（位于画板之外、覆盖在画板上方，不进入 PNG 导出）。
 * - 单选：蓝色外框 + 8 个缩放手柄
 * - 多选：各图层细框 + 并集外框
 */
export function SelectionBox({ selectedLayers, scale, getRect }: SelectionBoxProps) {
  const visible = selectedLayers.filter((l) => l.visible);
  if (visible.length === 0) return null;

  const line = 1 / (scale > 0 ? scale : 1);
  const handleSize = 8 / (scale > 0 ? scale : 1);
  const rects = visible.map((l) => ({ layer: l, rect: getRect(l) }));

  const minX = Math.min(...rects.map((r) => r.rect.x));
  const minY = Math.min(...rects.map((r) => r.rect.y));
  const maxX = Math.max(...rects.map((r) => r.rect.x + r.rect.width));
  const maxY = Math.max(...rects.map((r) => r.rect.y + r.rect.height));
  const union: RectPreview = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };

  const single = rects.length === 1 && !rects[0].layer.locked && rects[0].layer.type !== 'group';
  const boxStyle: CSSProperties = {
    position: 'absolute',
    border: `${line}px solid #1677FF`,
    boxSizing: 'border-box',
    pointerEvents: 'none',
  };

  return (
    <div data-testid="selection-overlay" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 40 }}>
      {rects.length > 1
        ? rects.map(({ layer, rect }) => (
            <div
              key={layer.id}
              data-testid="selection-item"
              style={{ ...boxStyle, left: rect.x, top: rect.y, width: rect.width, height: rect.height, borderColor: 'rgba(22,119,255,0.55)' }}
            />
          ))
        : null}

      <div
        data-testid="selection-box"
        style={{
          ...boxStyle,
          left: union.x,
          top: union.y,
          width: union.width,
          height: union.height,
          borderWidth: rects.length > 1 ? `${line}px` : `${line}px`,
        }}
      />

      {single
        ? RESIZE_HANDLES.map((h) => (
            <div
              key={h.name}
              data-handle={h.name}
              data-layer-id={visible[0].id}
              style={{
                position: 'absolute',
                left: union.x + union.width * h.fx,
                top: union.y + union.height * h.fy,
                width: handleSize,
                height: handleSize,
                marginLeft: -handleSize / 2,
                marginTop: -handleSize / 2,
                background: '#FFFFFF',
                border: `${1.5 / (scale > 0 ? scale : 1)}px solid #1677FF`,
                borderRadius: 2 / (scale > 0 ? scale : 1),
                boxSizing: 'border-box',
                cursor: h.cursor,
                pointerEvents: 'auto',
              }}
            />
          ))
        : null}

      <div
        data-testid="selection-size"
        style={{
          position: 'absolute',
          left: union.x,
          top: union.y + union.height + 6 / (scale > 0 ? scale : 1),
          padding: `${2 / (scale > 0 ? scale : 1)}px ${6 / (scale > 0 ? scale : 1)}px`,
          background: '#1677FF',
          color: '#FFFFFF',
          fontSize: 11 / (scale > 0 ? scale : 1),
          lineHeight: 1.4,
          borderRadius: 3 / (scale > 0 ? scale : 1),
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {Math.round(union.width)} × {Math.round(union.height)}
      </div>
    </div>
  );
}