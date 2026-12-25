import type { Layer } from '../../domain/types';

/**
 * ECharts 图表组件的 option 逻辑（纯数据、零依赖，可在渲染器 / AI 提示词 / 单测中复用）。
 *
 * 组件形态：单一 chart 图层 + 8 种图表类型；属性面板可切换类型、标题、图例与提示框，
 * 并支持「自定义 option JSON」深度合并覆盖默认演示数据（纯 JSON，不支持函数）。
 */

export const CHART_TYPE_OPTIONS = [
  { value: 'bar', label: '柱状图' },
  { value: 'line', label: '折线图' },
  { value: 'area', label: '面积图' },
  { value: 'pie', label: '饼图' },
  { value: 'scatter', label: '散点图' },
  { value: 'radar', label: '雷达图' },
  { value: 'gauge', label: '仪表盘' },
  { value: 'funnel', label: '漏斗图' },
] as const;

export type ChartTypeValue = (typeof CHART_TYPE_OPTIONS)[number]['value'];

export const CHART_TYPE_VALUES: readonly ChartTypeValue[] = CHART_TYPE_OPTIONS.map((o) => o.value);

/** 默认调色盘（第一个颜色在渲染时由主题 primary 替换） */
export const CHART_PALETTE = ['#14C9C9', '#F7BA1E', '#7265E6', '#34C75A', '#FA541C', '#13C2C2'];

const AXIS_TYPES: readonly ChartTypeValue[] = ['bar', 'line', 'area', 'scatter'];

export function isChartTypeValue(value: unknown): value is ChartTypeValue {
  return typeof value === 'string' && (CHART_TYPE_VALUES as readonly string[]).includes(value);
}

export function chartTypeLabel(value: string): string {
  return CHART_TYPE_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

// ---------------------------------------------------------------------------
// 默认演示 option（官方示例风格，数据贴合常见业务报表场景）
// ---------------------------------------------------------------------------

const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月'];

export function defaultOptionFor(type: ChartTypeValue): Record<string, unknown> {
  switch (type) {
    case 'bar':
      return {
        tooltip: { trigger: 'axis' },
        legend: undefined,
        grid: { left: 40, right: 16, top: 32, bottom: 28, containLabel: false },
        xAxis: { type: 'category', data: [...MONTHS] },
        yAxis: { type: 'value' },
        series: [{ name: '销量', type: 'bar', data: [120, 200, 150, 80, 270, 310], barMaxWidth: 28 }],
      };
    case 'line':
      return {
        tooltip: { trigger: 'axis' },
        grid: { left: 40, right: 16, top: 32, bottom: 28 },
        xAxis: { type: 'category', data: [...MONTHS] },
        yAxis: { type: 'value' },
        series: [{ name: '访问量', type: 'line', smooth: true, data: [150, 230, 224, 218, 135, 147] }],
      };
    case 'area':
      return {
        tooltip: { trigger: 'axis' },
        grid: { left: 40, right: 16, top: 32, bottom: 28 },
        xAxis: { type: 'category', data: [...MONTHS] },
        yAxis: { type: 'value' },
        series: [
          {
            name: '订单量',
            type: 'line',
            smooth: true,
            areaStyle: { opacity: 0.25 },
            data: [140, 212, 266, 204, 169, 246],
          },
        ],
      };
    case 'pie':
      return {
        tooltip: { trigger: 'item' },
        legend: { bottom: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11 } },
        series: [
          {
            name: '访问来源',
            type: 'pie',
            radius: ['42%', '68%'],
            center: ['50%', '46%'],
            label: { fontSize: 11 },
            data: [
              { name: '搜索引擎', value: 1048 },
              { name: '直接访问', value: 735 },
              { name: '邮件营销', value: 580 },
              { name: '联盟广告', value: 484 },
              { name: '视频广告', value: 300 },
            ],
          },
        ],
      };
    case 'scatter':
      return {
        tooltip: { trigger: 'item' },
        grid: { left: 40, right: 20, top: 24, bottom: 28 },
        xAxis: { type: 'value', name: '曝光' },
        yAxis: { type: 'value', name: '转化' },
        series: [
          {
            name: '投放效果',
            type: 'scatter',
            symbolSize: 10,
            data: [
              [161, 51], [167, 57], [179, 62], [181, 65], [188, 72],
              [199, 78], [205, 84], [214, 88], [220, 95], [236, 102],
            ],
          },
        ],
      };
    case 'radar':
      return {
        tooltip: { trigger: 'item' },
        legend: { bottom: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11 } },
        radar: {
          indicator: [
            { name: '销售', max: 100 },
            { name: '管理', max: 100 },
            { name: '技术', max: 100 },
            { name: '客服', max: 100 },
            { name: '研发', max: 100 },
          ],
          radius: '62%',
          center: ['50%', '50%'],
        },
        series: [
          {
            name: '能力评估',
            type: 'radar',
            areaStyle: { opacity: 0.25 },
            data: [{ name: '本季得分', value: [90, 72, 85, 60, 88] }],
          },
        ],
      };
    case 'gauge':
      return {
        tooltip: { trigger: 'item' },
        series: [
          {
            name: '目标完成率',
            type: 'gauge',
            center: ['50%', '58%'],
            radius: '86%',
            startAngle: 210,
            endAngle: -30,
            min: 0,
            max: 100,
            progress: { show: true, width: 12 },
            axisLine: { lineStyle: { width: 12 } },
            axisTick: { show: false },
            splitLine: { length: 8, lineStyle: { width: 2 } },
            axisLabel: { distance: 18, fontSize: 10 },
            detail: { valueAnimation: true, fontSize: 22, offsetCenter: [0, '62%'] },
            data: [{ value: 72, name: '完成率' }],
          },
        ],
      };
    case 'funnel':
      return {
        tooltip: { trigger: 'item' },
        legend: undefined,
        series: [
          {
            name: '转化漏斗',
            type: 'funnel',
            left: '8%',
            top: 24,
            bottom: 16,
            width: '84%',
            sort: 'descending',
            gap: 4,
            label: { fontSize: 11 },
            data: [
              { name: '展现', value: 100 },
              { name: '点击', value: 80 },
              { name: '访问', value: 60 },
              { name: '咨询', value: 40 },
              { name: '成交', value: 20 },
            ],
          },
        ],
      };
  }
}

// ---------------------------------------------------------------------------
// option 组装与自定义 JSON 合并
// ---------------------------------------------------------------------------

/** 深合并：override 覆盖 base；对象递归合并，数组与标量直接替换。返回新对象。 */
export function deepMergeOption(base: Record<string, unknown>, override: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const prev = out[key];
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      prev !== null &&
      typeof prev === 'object' &&
      !Array.isArray(prev)
    ) {
      out[key] = deepMergeOption(prev as Record<string, unknown>, value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** 解析自定义 option JSON 文本；非法或不是对象时返回 null（渲染回退默认演示数据）。 */
export function parseOptionJson(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export interface ResolvedChart {
  type: ChartTypeValue;
  option: Record<string, unknown>;
  /** 是否成功合并了自定义 option JSON */
  custom: boolean;
}

/**
 * 组装图层的完整 ECharts option：
 * 默认演示 option + 标题 / 图例 / 提示框开关 + 主题色 + 自定义 JSON（深合并，优先级最高）。
 */
export function resolveChartOption(layer: Layer, primary?: string): ResolvedChart {
  const p = layer.props;
  const type: ChartTypeValue = isChartTypeValue(p.chartType) ? p.chartType : 'bar';
  let option = defaultOptionFor(type);

  // 主题色：默认调色盘第一个槽位替换为主题 primary，用户自定义 color 时会被覆盖
  if (primary) option.color = [primary, ...CHART_PALETTE];

  const title = typeof p.title === 'string' ? p.title.trim() : '';
  if (title) {
    option.title = { ...(option.title as Record<string, unknown> | undefined), text: title };
  }

  if (p.legend === false) delete option.legend;
  if (p.tooltip === false) delete option.tooltip;

  const custom = parseOptionJson(p.optionJson);
  if (custom) option = deepMergeOption(option, custom);

  return { type, option, custom: custom !== null };
}

// ---------------------------------------------------------------------------
// option 数据提取（SVG 草图与 AI 提示词摘要共用）
// ---------------------------------------------------------------------------

export interface SeriesInfo {
  name?: string;
  type?: string;
  data: unknown;
}

export function seriesOf(option: Record<string, unknown>): SeriesInfo[] {
  const series = option.series;
  if (!Array.isArray(series)) return [];
  return series.filter(
    (s): s is Record<string, unknown> => s !== null && typeof s === 'object' && !Array.isArray(s),
  ).map((s) => ({ name: typeof s.name === 'string' ? s.name : undefined, type: typeof s.type === 'string' ? s.type : undefined, data: s.data }));
}

/** 一维数值序列：兼容 [120, 200] 与 [{ value: 120 }] 与 { value } 单对象 */
export function numberSeries(data: unknown): number[] {
  const out: number[] = [];
  const push = (v: unknown): void => {
    if (typeof v === 'number' && Number.isFinite(v)) out.push(v);
    else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      const value = (v as Record<string, unknown>).value;
      if (typeof value === 'number' && Number.isFinite(value)) out.push(value);
    }
  };
  if (Array.isArray(data)) data.forEach(push);
  else push(data);
  return out;
}

/** 二维散点序列：[[x, y], ...] */
export function pairSeries(data: unknown): Array<[number, number]> {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (d): d is [number, number] =>
      Array.isArray(d) && d.length >= 2 && typeof d[0] === 'number' && typeof d[1] === 'number',
  );
}

export function categoryOf(option: Record<string, unknown>): string[] {
  const axis = option.xAxis;
  if (Array.isArray(axis)) {
    const first = axis.find((a) => a && typeof a === 'object' && Array.isArray((a as Record<string, unknown>).data));
    return first ? ((first as Record<string, unknown>).data as unknown[]).filter((v): v is string => typeof v === 'string') : [];
  }
  if (axis !== null && typeof axis === 'object' && Array.isArray((axis as Record<string, unknown>).data)) {
    return ((axis as Record<string, unknown>).data as unknown[]).filter((v): v is string => typeof v === 'string');
  }
  return [];
}

/** 图例 / 名称类数据（饼图、漏斗、雷达等多系列标签） */
export function legendNamesOf(option: Record<string, unknown>): string[] {
  const legend = option.legend;
  const fromLegend =
    legend !== null && typeof legend === 'object' && Array.isArray((legend as Record<string, unknown>).data)
      ? ((legend as Record<string, unknown>).data as unknown[]).filter((v): v is string => typeof v === 'string')
      : [];
  if (fromLegend.length > 0) return fromLegend;
  const out: string[] = [];
  for (const s of seriesOf(option)) {
    if (Array.isArray(s.data)) {
      for (const d of s.data) {
        if (d !== null && typeof d === 'object' && !Array.isArray(d) && typeof (d as Record<string, unknown>).name === 'string') {
          out.push((d as Record<string, unknown>).name as string);
        }
      }
    }
  }
  return out;
}

/** 雷达图数值序列：兼容 series.data[0].value = [90, 72, ...] 与直接数组两种写法 */
export function radarValuesOf(option: Record<string, unknown>): number[] {
  const s = seriesOf(option)[0];
  if (!s || !Array.isArray(s.data)) return [];
  const first = s.data[0];
  if (first !== null && typeof first === 'object' && !Array.isArray(first)) {
    const value = (first as Record<string, unknown>).value;
    if (Array.isArray(value)) return value.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  }
  return numberSeries(s.data);
}

/** 该图表类型是否使用直角坐标系（决定 tooltip 默认 trigger 与草图坐标轴绘制） */
export function chartUsesAxis(type: string): boolean {
  return (AXIS_TYPES as readonly string[]).includes(type);
}
