import { useMemo } from 'react';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { buildDiagram, diagramDemoOf } from './diagram/diagramDsl';
import type { DiagramBox, DiagramKind } from './diagram/diagramDsl';
import { LOFI_INK, borderOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

const KINDS: readonly DiagramKind[] = ['mindmap', 'flowchart', 'swimlane'];

/**
 * 结构图渲染器（脑图 / 流程图 / 泳道图）：
 * 文本 DSL → 自动布局 → 纯 SVG 绘制。天然零脚本，HTML 草图 / PNG / 离线包全兼容；
 * 内容为空时回退演示数据，保证拖入即有内容。
 * 定位为辅助设计工具，不参与 AI 提示词导出（见 ADR-005）。
 */
export function DiagramRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const kind: DiagramKind = KINDS.includes(layer.type as DiagramKind) ? (layer.type as DiagramKind) : 'mindmap';
  const content = typeof layer.props.content === 'string' ? layer.props.content : '';
  const layout = useMemo(() => buildDiagram(kind, content || diagramDemoOf(kind)), [kind, content]);

  const ink = s.lofi ? LOFI_INK : t.colors.text;
  const accent = s.lofi ? LOFI_INK : t.colors.primary;
  const lineColor = s.lofi ? LOFI_INK : t.colors.textSecondary;
  const borderColor = s.lofi ? LOFI_INK : t.colors.border;
  const bandColor = s.lofi ? '#FFFFFF' : t.colors.background;
  const markerId = `dg-arrow-${layer.id}`;

  const frameStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.fill,
    border: borderOf(s),
    borderRadius: s.radius,
    overflow: 'hidden',
    boxSizing: 'border-box',
  };

  const renderBox = (b: DiagramBox, i: number): JSX.Element => {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const rx = b.shape === 'stadium' ? b.h / 2 : kind === 'mindmap' ? 6 : 4;
    const isRoot = b.variant === 'root';
    const isTint = b.variant === 'tint';
    const stroke = isRoot ? accent : borderColor;
    const fill = isRoot ? accent : isTint ? accent : s.fill;
    const fillOpacity = isTint ? 0.14 : 1;
    const textColor = isRoot ? '#FFFFFF' : ink;
    const shapeEl =
      b.shape === 'diamond' ? (
        <path
          d={`M ${cx} ${b.y} L ${b.x + b.w} ${cy} L ${cx} ${b.y + b.h} L ${b.x} ${cy} Z`}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={isRoot ? 0 : 1.2}
        />
      ) : (
        <rect
          x={b.x}
          y={b.y}
          width={b.w}
          height={b.h}
          rx={rx}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={isRoot ? 0 : 1.2}
        />
      );
    return (
      <g key={`b${i}`}>
        {shapeEl}
        <text
          x={cx}
          y={cy}
          fontSize={kind === 'mindmap' ? 11 : 11}
          fontWeight={isRoot ? 600 : 400}
          fill={textColor}
          textAnchor="middle"
          dominantBaseline="middle"
          fontFamily={s.fontFamily}
        >
          {b.label}
        </text>
      </g>
    );
  };

  return (
    <div style={frameStyle} data-testid="diagram-layer" data-diagram-kind={kind}>
      <svg
        data-testid="diagram-svg"
        data-diagram-dsl={JSON.stringify(content)}
        viewBox={`0 0 ${Math.max(60, layout.width)} ${Math.max(40, layout.height)}`}
        preserveAspectRatio="xMidYMid meet"
        width="100%"
        height="100%"
        style={{ display: 'block' }}
      >
        <defs>
          <marker id={markerId} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill={lineColor} />
          </marker>
        </defs>

        {layout.zones.map((z, i) => {
          if (z.role === 'laneBand') {
            return (
              <rect
                key={`zb${i}`}
                x={z.x}
                y={z.y}
                width={z.w}
                height={z.h}
                fill={bandColor}
                fillOpacity={0.55}
                stroke={borderColor}
                strokeWidth={0.8}
              />
            );
          }
          return (
            <g key={`zh${i}`}>
              <rect x={z.x} y={z.y} width={z.w} height={z.h} fill={bandColor} stroke={borderColor} strokeWidth={0.8} />
              <text
                x={z.x + z.w / 2}
                y={z.y + z.h / 2}
                fontSize={10}
                fontWeight={500}
                fill={ink}
                textAnchor="middle"
                dominantBaseline="middle"
                fontFamily={s.fontFamily}
              >
                {z.label}
              </text>
            </g>
          );
        })}

        {layout.edges.map((e, i) => (
          <g key={`e${i}`}>
            <path d={e.d} fill="none" stroke={lineColor} strokeWidth={1.3} markerEnd={`url(#${markerId})`} />
            {e.label && e.lx !== undefined && e.ly !== undefined ? (
              <text
                x={e.lx}
                y={e.ly}
                fontSize={10}
                fill={ink}
                textAnchor={e.anchor === 'middle' ? 'middle' : 'start'}
                fontFamily={s.fontFamily}
              >
                {e.label}
              </text>
            ) : null}
          </g>
        ))}

        {layout.boxes.map(renderBox)}
      </svg>
    </div>
  );
}
