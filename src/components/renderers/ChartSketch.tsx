import {
  legendNamesOf,
  numberSeries,
  pairSeries,
  radarValuesOf,
  seriesOf,
} from './chartOption';

/**
 * 图表 SVG 线框（零 JavaScript）：
 * 草图风格（lofi）与 HTML 草图导出使用，用纯 SVG 画出与 ECharts option 同构的示意图，
 * 并把完整 option JSON 附在 data-echarts-option 属性上，便于开发 / AI 直接取用。
 */
export function ChartSketchSvg({
  option,
  width,
  height,
  ink,
  accent,
  fontFamily,
}: {
  option: Record<string, unknown>;
  width: number;
  height: number;
  ink: string;
  accent: string;
  fontFamily: string;
}) {
  const series = seriesOf(option);
  const first = series[0];
  const rawType = first?.type ?? 'bar';
  const hasAreaStyle = first !== undefined && (first as { areaStyle?: unknown } | undefined)?.areaStyle !== undefined;
  const type = rawType === 'line' && hasAreaStyle ? 'area' : rawType;

  const optionJson = JSON.stringify(option);

  const titleText =
    option.title !== null && typeof option.title === 'object' && !Array.isArray(option.title)
      ? (option.title as Record<string, unknown>).text
      : undefined;
  const title = typeof titleText === 'string' ? titleText : '';
  const legendNames = legendNamesOf(option);
  const showLegend = option.legend !== undefined && legendNames.length > 0;

  const padX = 10;
  const top = title ? 30 : 12;
  const legendH = showLegend ? 18 : 0;
  const bodyW = Math.max(20, width - padX * 2);
  const bodyH = Math.max(20, height - top - legendH - 12);
  const bodyY = top;

  const numbers = numberSeries(first?.data);
  const pairs = pairSeries(first?.data);

  function body(): JSX.Element {
    switch (type) {
      case 'bar':
        return <BarSketch w={bodyW} h={bodyH} numbers={numbers} ink={ink} accent={accent} />;
      case 'line':
        return <LineSketch w={bodyW} h={bodyH} numbers={numbers} ink={ink} accent={accent} area={false} />;
      case 'area':
        return <LineSketch w={bodyW} h={bodyH} numbers={numbers} ink={ink} accent={accent} area />;
      case 'pie':
        return <PieSketch w={bodyW} h={bodyH} option={option} ink={ink} accent={accent} showLabels={!showLegend} />;
      case 'scatter':
        return <ScatterSketch w={bodyW} h={bodyH} pairs={pairs} ink={ink} accent={accent} />;
      case 'radar':
        return <RadarSketch w={bodyW} h={bodyH} option={option} ink={ink} accent={accent} />;
      case 'gauge':
        return <GaugeSketch w={bodyW} h={bodyH} numbers={numbers} ink={ink} accent={accent} />;
      case 'funnel':
        return <FunnelSketch w={bodyW} h={bodyH} numbers={numbers} labels={legendNames} ink={ink} accent={accent} />;
      default:
        return <BarSketch w={bodyW} h={bodyH} numbers={numbers} ink={ink} accent={accent} />;
    }
  }

  return (
    <svg
      data-testid="chart-sketch-svg"
      data-chart-type={type}
      data-echarts-option={optionJson}
      width="100%"
      height="100%"
      viewBox={`0 0 ${width} ${height}`}
      style={{ display: 'block' }}
    >
      {title ? (
        <text x={padX} y={18} fontSize={12} fontWeight={600} fill={ink} fontFamily={fontFamily}>
          {title}
        </text>
      ) : null}
      <g transform={`translate(${padX}, ${bodyY})`}>{body()}</g>
      {showLegend ? (
        <g transform={`translate(${padX}, ${height - legendH - 2})`}>
          {legendNames.slice(0, 6).map((name, i) => {
            const shown = legendNames.slice(0, 6);
            const x = i * (bodyW / Math.max(1, shown.length));
            return (
              <g key={`${name}-${i}`} transform={`translate(${x}, 0)`}>
                <rect x={0} y={3} width={8} height={8} fill={accent} opacity={Math.max(0.2, 0.85 - i * 0.12)} />
                <text x={12} y={11} fontSize={10} fill={ink} opacity={0.8} fontFamily={fontFamily}>
                  {name}
                </text>
              </g>
            );
          })}
        </g>
      ) : null}
    </svg>
  );
}

// ---------------------------------------------------------------------------

function BarSketch({ w, h, numbers, ink, accent }: { w: number; h: number; numbers: number[]; ink: string; accent: string }) {
  const n = Math.max(1, numbers.length);
  const max = Math.max(1, ...numbers);
  const axisY = h - 4;
  const plotH = axisY - 8;
  const slot = w / n;
  const barW = Math.min(34, slot * 0.55);
  return (
    <>
      {[0, 1, 2].map((i) => (
        <line
          key={i}
          x1={0}
          x2={w}
          y1={8 + (plotH * i) / 3}
          y2={8 + (plotH * i) / 3}
          stroke={ink}
          strokeWidth={0.8}
          opacity={0.25}
          strokeDasharray="3 3"
        />
      ))}
      {numbers.map((v, i) => {
        const bh = Math.max(2, (v / max) * plotH);
        const x = i * slot + (slot - barW) / 2;
        return <rect key={i} x={x} y={axisY - bh} width={barW} height={bh} fill={accent} opacity={0.75} stroke={ink} strokeWidth={0.8} />;
      })}
      <line x1={0} x2={w} y1={axisY} y2={axisY} stroke={ink} strokeWidth={1.2} />
    </>
  );
}

function LineSketch({
  w,
  h,
  numbers,
  ink,
  accent,
  area,
}: {
  w: number;
  h: number;
  numbers: number[];
  ink: string;
  accent: string;
  area: boolean;
}) {
  const n = Math.max(2, numbers.length);
  const max = Math.max(1, ...numbers);
  const axisY = h - 4;
  const plotH = axisY - 8;
  const step = w / (n - 1);
  const pts = numbers.map((v, i) => {
    const x = i * step;
    const y = axisY - Math.max(2, (v / max) * plotH);
    return { x, y };
  });
  const points = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return (
    <>
      {[0, 1, 2].map((i) => (
        <line
          key={i}
          x1={0}
          x2={w}
          y1={8 + (plotH * i) / 3}
          y2={8 + (plotH * i) / 3}
          stroke={ink}
          strokeWidth={0.8}
          opacity={0.25}
          strokeDasharray="3 3"
        />
      ))}
      {area && pts.length > 1 ? <polygon points={`0,${axisY} ${points} ${w},${axisY}`} fill={accent} opacity={0.18} /> : null}
      <polyline points={points} fill="none" stroke={accent} strokeWidth={1.8} strokeLinejoin="round" />
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={2.4} fill="#ffffff" stroke={ink} strokeWidth={1} />
      ))}
      <line x1={0} x2={w} y1={axisY} y2={axisY} stroke={ink} strokeWidth={1.2} />
    </>
  );
}

function PieSketch({
  w,
  h,
  option,
  ink,
  accent,
  showLabels,
}: {
  w: number;
  h: number;
  option: Record<string, unknown>;
  ink: string;
  accent: string;
  showLabels: boolean;
}) {
  const series = seriesOf(option);
  const data = Array.isArray(series[0]?.data) ? (series[0].data as unknown[]) : [];
  const values = numberSeries(data);
  const names = data
    .map((d) => (d !== null && typeof d === 'object' && !Array.isArray(d) ? (d as Record<string, unknown>).name : undefined))
    .filter((v): v is string => typeof v === 'string');
  const cx = w / 2;
  const cy = h / 2;
  const rOuter = Math.min(w, h) / 2 - (showLabels ? 14 : 4);
  const rInner = rOuter * 0.55;
  const total = values.reduce((a, b) => a + b, 0) || 1;
  let angle = -Math.PI / 2;
  const segs: Array<{ d: string; midAngle: number }> = [];
  values.forEach((v) => {
    const sweep = (v / total) * Math.PI * 2;
    const a0 = angle;
    const a1 = angle + sweep;
    angle = a1;
    const large = sweep > Math.PI ? 1 : 0;
    const x0o = cx + rOuter * Math.cos(a0);
    const y0o = cy + rOuter * Math.sin(a0);
    const x1o = cx + rOuter * Math.cos(a1);
    const y1o = cy + rOuter * Math.sin(a1);
    const x1i = cx + rInner * Math.cos(a1);
    const y1i = cy + rInner * Math.sin(a1);
    const x0i = cx + rInner * Math.cos(a0);
    const y0i = cy + rInner * Math.sin(a0);
    segs.push({
      d: `M ${x0o.toFixed(2)} ${y0o.toFixed(2)} A ${rOuter} ${rOuter} 0 ${large} 1 ${x1o.toFixed(2)} ${y1o.toFixed(2)} L ${x1i.toFixed(2)} ${y1i.toFixed(2)} A ${rInner} ${rInner} 0 ${large} 0 ${x0i.toFixed(2)} ${y0i.toFixed(2)} Z`,
      midAngle: (a0 + a1) / 2,
    });
  });
  return (
    <>
      {segs.map((s, i) => (
        <path key={i} d={s.d} fill={accent} fillOpacity={Math.max(0.15, 0.85 - i * 0.13)} stroke={ink} strokeWidth={0.8} />
      ))}
      {showLabels
        ? segs.map((s, i) => {
            const lr = (rOuter + rInner) / 2 + 12;
            const tx = cx + lr * Math.cos(s.midAngle);
            const ty = cy + lr * Math.sin(s.midAngle);
            return (
              <text
                key={`t${i}`}
                x={tx}
                y={ty}
                fontSize={9}
                fill={ink}
                opacity={0.8}
                textAnchor={tx > cx ? 'start' : 'end'}
                dominantBaseline="middle"
              >
                {names[i] ?? ''}
              </text>
            );
          })
        : null}
    </>
  );
}

function ScatterSketch({ w, h, pairs, ink, accent }: { w: number; h: number; pairs: Array<[number, number]>; ink: string; accent: string }) {
  const axisY = h - 4;
  const plotH = axisY - 8;
  const xs = pairs.map((p) => p[0]);
  const ys = pairs.map((p) => p[1]);
  const minX = Math.min(...xs, 0);
  const maxX = Math.max(...xs, 1);
  const minY = Math.min(...ys, 0);
  const maxY = Math.max(...ys, 1);
  return (
    <>
      {[0, 1, 2].map((i) => (
        <line
          key={i}
          x1={0}
          x2={w}
          y1={8 + (plotH * i) / 3}
          y2={8 + (plotH * i) / 3}
          stroke={ink}
          strokeWidth={0.8}
          opacity={0.25}
          strokeDasharray="3 3"
        />
      ))}
      {pairs.map((p, i) => {
        const x = maxX === minX ? w / 2 : ((p[0] - minX) / (maxX - minX)) * (w - 12) + 6;
        const y = axisY - (maxY === minY ? plotH / 2 : ((p[1] - minY) / (maxY - minY)) * plotH);
        return <circle key={i} cx={x} cy={y} r={4} fill={accent} fillOpacity={0.7} stroke={ink} strokeWidth={0.8} />;
      })}
      <line x1={0} x2={w} y1={axisY} y2={axisY} stroke={ink} strokeWidth={1.2} />
      <line x1={0} x2={0} y1={8} y2={axisY} stroke={ink} strokeWidth={1.2} />
    </>
  );
}

function RadarSketch({ w, h, option, ink, accent }: { w: number; h: number; option: Record<string, unknown>; ink: string; accent: string }) {
  const radar = option.radar;
  const indicator =
    radar !== null && typeof radar === 'object' && Array.isArray((radar as Record<string, unknown>).indicator)
      ? ((radar as Record<string, unknown>).indicator as unknown[]).filter(
          (v): v is { name?: unknown } => v !== null && typeof v === 'object',
        )
      : [];
  const count = Math.max(3, indicator.length);
  const values = radarValuesOf(option);
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) / 2 - 14;
  const pointAt = (i: number, radius: number): { x: number; y: number } => {
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  };
  const ringPolygon = (radius: number): string =>
    Array.from({ length: count }, (_, i) => {
      const p = pointAt(i, radius);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');
  const dataPolygon = values
    .slice(0, count)
    .map((v, i) => {
      const p = pointAt(i, Math.max(0.08, Math.min(1, v / 100)) * r);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <>
      {[0.33, 0.66, 1].map((f) => (
        <polygon key={f} points={ringPolygon(r * f)} fill="none" stroke={ink} strokeWidth={0.8} opacity={0.35} />
      ))}
      {Array.from({ length: count }, (_, i) => {
        const p = pointAt(i, r);
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={ink} strokeWidth={0.8} opacity={0.35} />;
      })}
      {dataPolygon ? <polygon points={dataPolygon} fill={accent} fillOpacity={0.22} stroke={accent} strokeWidth={1.6} /> : null}
      {indicator.slice(0, count).map((ind, i) => {
        const p = pointAt(i, r + 10);
        const name = typeof ind.name === 'string' ? ind.name : '';
        return (
          <text key={i} x={p.x} y={p.y} fontSize={9} fill={ink} opacity={0.8} textAnchor="middle" dominantBaseline="middle">
            {name}
          </text>
        );
      })}
    </>
  );
}

function GaugeSketch({ w, h, numbers, ink, accent }: { w: number; h: number; numbers: number[]; ink: string; accent: string }) {
  const value = numbers[0] ?? 72;
  const cx = w / 2;
  const cy = h * 0.74;
  const r = Math.min(w / 2, h * 0.72) - 6;
  const startAngle = Math.PI * 0.75; // 135°
  const endAngle = Math.PI * 2.25; // 405°（即 -45°）
  const ratio = Math.max(0, Math.min(1, value / 100));
  const polar = (angle: number, radius: number): { x: number; y: number } => ({
    x: cx + radius * Math.cos(angle),
    y: cy - radius * Math.sin(angle),
  });
  const a0 = polar(startAngle, r);
  const a1 = polar(endAngle, r);
  const needleAngle = startAngle + (endAngle - startAngle) * ratio;
  const needle = polar(needleAngle, r - 8);
  const arcLen = Math.PI * r * 1.5;
  const arcPath = `M ${a0.x.toFixed(1)} ${a0.y.toFixed(1)} A ${r} ${r} 0 0 1 ${a1.x.toFixed(1)} ${a1.y.toFixed(1)}`;
  return (
    <>
      <path d={arcPath} fill="none" stroke={ink} strokeWidth={8} opacity={0.16} strokeLinecap="round" />
      <path
        d={arcPath}
        fill="none"
        stroke={accent}
        strokeWidth={8}
        opacity={0.85}
        strokeDasharray={`${(ratio * arcLen).toFixed(1)} ${arcLen * 2}`}
        strokeLinecap="round"
      />
      <line x1={cx} y1={cy} x2={needle.x} y2={needle.y} stroke={ink} strokeWidth={1.6} />
      <circle cx={cx} cy={cy} r={3} fill={ink} />
      <text x={cx} y={cy + r * 0.5} fontSize={14} fontWeight={600} fill={ink} textAnchor="middle">
        {Math.round(value)}
      </text>
    </>
  );
}

function FunnelSketch({
  w,
  h,
  numbers,
  labels,
  ink,
  accent,
}: {
  w: number;
  h: number;
  numbers: number[];
  labels: string[];
  ink: string;
  accent: string;
}) {
  const n = Math.max(1, numbers.length);
  const max = Math.max(1, ...numbers);
  const slotH = h / (n + 0.4);
  const barH = Math.max(6, slotH - 4);
  return (
    <>
      {numbers.map((v, i) => {
        const bw = Math.max(24, (v / max) * w * 0.9);
        const x = (w - bw) / 2;
        const y = i * slotH;
        return (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={bw}
              height={barH}
              rx={3}
              fill={accent}
              fillOpacity={Math.max(0.15, 0.85 - i * 0.13)}
              stroke={ink}
              strokeWidth={0.8}
            />
            {labels[i] ? (
              <text x={w / 2} y={y + barH / 2} fontSize={9} fill={ink} textAnchor="middle" dominantBaseline="middle">
                {labels[i]}
              </text>
            ) : null}
          </g>
        );
      })}
    </>
  );
}
