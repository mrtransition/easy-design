import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, FunnelChart, GaugeChart, LineChart, PieChart, RadarChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { resolveChartOption } from './chartOption';
import { ChartSketchSvg } from './ChartSketch';
import { LOFI_INK, borderOf, resolveStyle } from './theme';
import type { RendererProps } from './types';

// 按需注册：8 种图表系列 + 标题 / 图例 / 提示框 / 直角网格 / 极坐标组件 + Canvas 渲染器
echarts.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  RadarChart,
  GaugeChart,
  FunnelChart,
  GridComponent,
  LegendComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer,
]);

/** 环境探测：无 2D canvas（jsdom 测试环境等）时跳过 ECharts，直接用 SVG 线框 */
function canvasSupported(): boolean {
  try {
    return !!document.createElement('canvas').getContext('2d');
  } catch {
    return false;
  }
}

/**
 * ECharts 图表图层渲染器：
 * - 高保真（hifi）：真实 ECharts Canvas 渲染，预览中可悬浮查看提示框；
 * - 草图（lofi）与 HTML 草图导出（staticSketch）：零脚本 SVG 线框；
 * - ECharts 初始化失败（无 canvas 环境等）自动回退 SVG 线框，保证任何环境下都有内容。
 */
export function ChartRenderer({ layer, styleMode, tokens, staticSketch }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  const resolved = useMemo(
    () => resolveChartOption(layer, t.colors.primary),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      layer.props.chartType,
      layer.props.title,
      layer.props.legend,
      layer.props.tooltip,
      layer.props.optionJson,
      t.colors.primary,
    ],
  );

  const asSketch = staticSketch === true || s.lofi || failed;

  useEffect(() => {
    if (asSketch) return;
    if (!canvasSupported()) {
      setFailed(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    let instance: echarts.EChartsType | null = null;
    try {
      instance = echarts.init(el);
    } catch {
      setFailed(true);
      return;
    }
    try {
      instance.setOption(resolved.option, true);
    } catch {
      /* 非法 option（如自定义 JSON 结构错误）时保持空画布，草图导出仍会附默认内容 */
    }
    const observer = new ResizeObserver(() => {
      instance?.resize();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      try {
        instance?.dispose();
      } catch {
        /* 容器已随分支切换脱离文档时忽略 dispose 异常 */
      }
    };
  }, [resolved.option, asSketch]);

  const frameStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.fill,
    border: borderOf(s),
    borderRadius: s.radius,
    overflow: 'hidden',
    boxSizing: 'border-box',
  };

  if (asSketch) {
    return (
      <div style={frameStyle} data-testid="chart-layer">
        <ChartSketchSvg
          option={resolved.option}
          width={Math.max(40, layer.width)}
          height={Math.max(40, layer.height)}
          ink={s.lofi ? LOFI_INK : t.colors.textSecondary}
          accent={s.lofi ? LOFI_INK : t.colors.primary}
          fontFamily={s.fontFamily}
        />
      </div>
    );
  }

  // ECharts 挂载在专用内层空 div 上（React 不在其中管理任何子节点）：
  // echarts dispose 会清空容器 innerHTML，与 React 管理的 DOM 隔离可避免 removeChild 冲突。
  return (
    <div style={frameStyle} data-testid="chart-layer" data-chart-type={resolved.type}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
