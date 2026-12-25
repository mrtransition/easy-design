import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { COMPONENT_CATALOG, LAYER_TYPES } from '../src/components/catalog';
import { ChartSketchSvg } from '../src/components/renderers/ChartSketch';
import {
  CHART_TYPE_VALUES,
  chartTypeLabel,
  defaultOptionFor,
  deepMergeOption,
  numberSeries,
  pairSeries,
  parseOptionJson,
  radarValuesOf,
  resolveChartOption,
  seriesOf,
} from '../src/components/renderers/chartOption';
import { LayerRenderer } from '../src/components/renderers';
import { createLayer, createProjectFile } from '../src/domain/factory';
import { validateProjectFile } from '../src/domain/schema';
import { buildHtmlSketch } from '../src/exporter/htmlSketch';
import { buildAiPrompt } from '../src/exporter/prompt';
import type { ProjectFile } from '../src/domain/types';

describe('ECharts 图表组件 · 目录与 schema', () => {
  it('组件目录包含 chart，归入数据分类并提供 8 种图表类型', () => {
    expect(LAYER_TYPES).toContain('chart');
    const meta = COMPONENT_CATALOG.chart;
    expect(meta.label).toBe('图表');
    expect(meta.category).toBe('图表');
    expect(meta.defaultProps).toEqual({ chartType: 'bar', title: '', legend: true, tooltip: true, optionJson: '' });
    const typeField = meta.propFields.find((f) => f.key === 'chartType');
    expect(typeField?.kind).toBe('select');
    expect(typeField?.options?.map((o) => o.value)).toEqual([...CHART_TYPE_VALUES]);
    const jsonField = meta.propFields.find((f) => f.key === 'optionJson');
    expect(jsonField?.kind).toBe('textarea');
    expect(jsonField?.validate).toBe('json');
  });

  it('chart 图层通过 schema 校验，.lproto 往返合法', () => {
    const file = createProjectFile('图表工程', 'admin');
    file.project.pages[0].layers.push(createLayer('chart', { x: 40, y: 88, width: 480, height: 300 }));
    const result = validateProjectFile(JSON.parse(JSON.stringify(file)));
    expect(result.ok).toBe(true);
    if (result.ok) {
      const chart = result.file.project.pages[0].layers.find((l) => l.type === 'chart');
      expect(chart?.props.chartType).toBe('bar');
    }
  });
});

describe('ECharts 图表组件 · option 组装', () => {
  it('8 种图表类型都有非空演示 series', () => {
    for (const type of CHART_TYPE_VALUES) {
      const option = defaultOptionFor(type);
      const series = seriesOf(option);
      expect(series.length, `${type} 应有 series`).toBeGreaterThan(0);
      expect(series[0]?.type).toBe(type === 'area' ? 'line' : type);
      const data = series[0]?.data;
      const points = numberSeries(data).length + pairSeries(data).length + radarValuesOf(option).length;
      expect(points, `${type} 应有数据点`).toBeGreaterThan(0);
    }
  });

  it('resolveChartOption：默认柱状图 + 标题注入 + 图例开关', () => {
    const layer = createLayer('chart', { props: { chartType: 'bar', title: '月度销量' } });
    const resolved = resolveChartOption(layer);
    expect(resolved.type).toBe('bar');
    expect(resolved.custom).toBe(false);
    expect((resolved.option.title as { text: string }).text).toBe('月度销量');
    expect(resolved.option.legend).toBeUndefined();
    expect(resolved.option.tooltip).toEqual({ trigger: 'axis' });
    expect((resolved.option.series as unknown[]).length).toBe(1);

    const noLegend = resolveChartOption(createLayer('chart', { props: { chartType: 'pie', legend: false, tooltip: false } }));
    expect(noLegend.option.legend).toBeUndefined();
    expect(noLegend.option.tooltip).toBeUndefined();
    expect((noLegend.option.series as { data: { name: string }[] }[])[0].data[0].name).toBe('搜索引擎');
  });

  it('自定义 option JSON 深合并覆盖默认；非法 JSON 回退默认', () => {
    const json = JSON.stringify({ series: [{ type: 'bar', data: [9, 8, 7] }], xAxis: { data: ['一', '二', '三'] } });
    const layer = createLayer('chart', { props: { chartType: 'bar', optionJson: json } });
    const resolved = resolveChartOption(layer);
    expect(resolved.custom).toBe(true);
    expect(numberSeries(seriesOf(resolved.option)[0]?.data)).toEqual([9, 8, 7]);
    const axis = resolved.option.xAxis as { data: string[] };
    expect(axis.data).toEqual(['一', '二', '三']);
    expect(resolved.option.grid).toBeDefined(); // 未覆盖的默认项保留

    const bad = resolveChartOption(createLayer('chart', { props: { chartType: 'line', optionJson: '{oops' } }));
    expect(bad.custom).toBe(false);
    expect(seriesOf(bad.option)[0]?.type).toBe('line');
    expect(parseOptionJson('[1,2]')).toBeNull();
    expect(parseOptionJson('  ')).toBeNull();
  });

  it('deepMergeOption：对象递归、数组与标量整体替换', () => {
    const merged = deepMergeOption({ a: { b: 1, c: 2 }, arr: [1, 2, 3] }, { a: { b: 9 }, arr: [5] });
    expect(merged).toEqual({ a: { b: 9, c: 2 }, arr: [5] });
  });

  it('数据提取工具：数值 / 散点对 / 雷达值', () => {
    expect(numberSeries([{ value: 3 }, 5, { value: 'x' }])).toEqual([3, 5]);
    expect(pairSeries([[1, 2], [3, 4], [5]])).toEqual([[1, 2], [3, 4]]);
    const radarOption = defaultOptionFor('radar');
    expect(radarValuesOf(radarOption)).toEqual([90, 72, 85, 60, 88]);
    expect(chartTypeLabel('gauge')).toBe('仪表盘');
    expect(chartTypeLabel('unknown')).toBe('unknown');
  });
});

describe('ECharts 图表组件 · 渲染', () => {
  it('草图模式（lofi 与 staticSketch）渲染零脚本 SVG 线框并附完整 option', () => {
    const layer = createLayer('chart', { width: 320, height: 240, props: { chartType: 'pie', title: '访问来源' } });
    const { container: c1 } = render(<LayerRenderer layer={layer} styleMode="lofi" />);
    const svg1 = c1.querySelector('[data-testid="chart-sketch-svg"]')!;
    expect(svg1).not.toBeNull();
    expect(svg1.getAttribute('data-chart-type')).toBe('pie');
    expect(svg1.getAttribute('data-echarts-option')).toContain('"series"');
    expect(svg1.querySelector('path')).not.toBeNull();

    const { container: c2 } = render(<LayerRenderer layer={layer} styleMode="hifi" staticSketch />);
    expect(c2.querySelector('[data-testid="chart-sketch-svg"]')).not.toBeNull();
  });

  it('ChartSketchSvg 各类型均可绘制（不抛错且有图形元素）', () => {
    for (const type of CHART_TYPE_VALUES) {
      const option = resolveChartOption(createLayer('chart', { props: { chartType: type, title: '示例' } })).option;
      const { container } = render(
        <ChartSketchSvg option={option} width={320} height={240} ink="#333333" accent="#1677FF" fontFamily="sans-serif" />,
      );
      const svg = container.querySelector('svg')!;
      expect(svg, `${type} 应渲染 svg`).not.toBeNull();
      expect(svg.children.length, `${type} 应有图形内容`).toBeGreaterThan(0);
      expect(svg.getAttribute('data-echarts-option')).toContain('"series"');
    }
  });

  it('高保真模式在无 canvas 环境下自动回退线框，不抛异常', () => {
    const layer = createLayer('chart', { props: { chartType: 'line' } });
    const { container } = render(<LayerRenderer layer={layer} styleMode="hifi" />);
    expect(container.querySelector('[data-testid="chart-layer"]')).not.toBeNull();
  });
});

describe('ECharts 图表组件 · 导出', () => {
  function chartFile(): ProjectFile {
    const file = createProjectFile('图表工程', 'admin');
    file.project.pages[0].layers.push(
      createLayer('chart', {
        x: 40,
        y: 88,
        width: 480,
        height: 300,
        name: '销量图表',
        props: { chartType: 'bar', title: '月度销量' },
      }),
    );
    return file;
  }

  it('HTML 草图：图表以静态 SVG 呈现并内嵌 option JSON，零 script 标签', () => {
    const { html } = buildHtmlSketch(chartFile());
    expect(html).toContain('data-echarts-option');
    expect(html).toContain('&quot;series&quot;');
    expect(html.toLowerCase()).not.toContain('<script');
  });

  it('AI 提示词：输出图表类型、标题、系列与数据规模，自定义 option 有附注', () => {
    const file = chartFile();
    const zh = buildAiPrompt(file, { lang: 'zh', platform: 'web', scope: 'page', pageId: file.project.pages[0].id });
    expect(zh).toContain('ECharts 图表类型：柱状图（bar）');
    expect(zh).toContain('标题「月度销量」');
    expect(zh).toContain('1 个系列、6 个数据点');
    expect(zh).toContain('维度「1月 / 2月 / 3月 / 4月 / 5月 / 6月」');

    file.project.pages[0].layers[0].props.optionJson = JSON.stringify({ series: [{ type: 'bar', data: [1, 2, 3] }] });
    const zh2 = buildAiPrompt(file, { lang: 'zh', platform: 'web', scope: 'page', pageId: file.project.pages[0].id });
    expect(zh2).toContain('已合并自定义 option JSON');

    const en = buildAiPrompt(file, { lang: 'en', platform: 'web', scope: 'page', pageId: file.project.pages[0].id });
    expect(en).toContain('ECharts 柱状图 (bar)');
    expect(en).toContain('custom option JSON merged');
  });
});
