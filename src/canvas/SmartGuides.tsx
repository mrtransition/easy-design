import type { Guide } from './snapping';

export interface SmartGuidesProps {
  guides: Guide[];
  /** 画布缩放：线宽按 1/scale 换算，保证屏幕上始终是 1px */
  scale?: number;
}

/** 吸附辅助线：1px 洋红线，长度覆盖对齐两端。 */
export function SmartGuides({ guides, scale = 1 }: SmartGuidesProps) {
  if (guides.length === 0) return null;
  const thickness = 1 / (scale > 0 ? scale : 1);
  return (
    <div data-testid="smart-guides" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 30 }}>
      {guides.map((g, i) =>
        g.axis === 'x' ? (
          <div
            key={`x-${i}`}
            data-guide-axis="x"
            style={{
              position: 'absolute',
              left: g.position,
              top: g.from,
              width: thickness,
              height: Math.max(0, g.to - g.from),
              background: '#FF3B9A',
              transform: `translateX(${-thickness / 2}px)`,
            }}
          />
        ) : (
          <div
            key={`y-${i}`}
            data-guide-axis="y"
            style={{
              position: 'absolute',
              top: g.position,
              left: g.from,
              height: thickness,
              width: Math.max(0, g.to - g.from),
              background: '#FF3B9A',
              transform: `translateY(${-thickness / 2}px)`,
            }}
          />
        ),
      )}
    </div>
  );
}