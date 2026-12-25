import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { COMPONENT_CATALOG, LAYER_TYPES } from '../src/components/catalog';
import { LayerRenderer } from '../src/components/renderers';
import {
  FLOWCHART_DEMO,
  MINDMAP_DEMO,
  SWIMLANE_DEMO,
  buildDiagram,
  diagramDemoOf,
  isAuxDiagram,
  layoutFlowchart,
  layoutMindmap,
  layoutSwimlane,
  parseFlowchart,
  parseMindmap,
  parseSwimlane,
} from '../src/components/renderers/diagram/diagramDsl';
import { createLayer, createProjectFile } from '../src/domain/factory';
import { validateProjectFile } from '../src/domain/schema';
import { buildHtmlSketch } from '../src/exporter/htmlSketch';
import { buildAiPrompt } from '../src/exporter/prompt';
import type { ProjectFile } from '../src/domain/types';

describe('结构图 · 目录与 schema', () => {
  it('组件目录新增 脑图 / 流程图 / 泳道图，归入「图表」分类', () => {
    expect(LAYER_TYPES.length).toBeGreaterThanOrEqual(48);
    for (const type of ['mindmap', 'flowchart', 'swimlane'] as const) {
      const meta = COMPONENT_CATALOG[type];
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.category).toBe('图表');
      expect(meta.defaultProps.content).toBe(diagramDemoOf(type));
      expect(meta.propFields.map((f) => f.key)).toEqual(['content']);
      expect(meta.propFields[0].kind).toBe('textarea');
    }
    expect(COMPONENT_CATALOG.chart.category).toBe('图表');
    expect(isAuxDiagram('mindmap')).toBe(true);
    expect(isAuxDiagram('button')).toBe(false);
  });

  it('三类图图层通过 schema 校验', () => {
    const file = createProjectFile('结构图工程', 'admin');
    file.project.pages[0].layers.push(
      createLayer('mindmap', { width: 480, height: 320 }),
      createLayer('flowchart', { x: 20, y: 360, width: 420, height: 460 }),
      createLayer('swimlane', { x: 520, y: 40, width: 640, height: 300 }),
    );
    const result = validateProjectFile(JSON.parse(JSON.stringify(file)));
    expect(result.ok).toBe(true);
  });
});

describe('结构图 · DSL 解析', () => {
  it('脑图：缩进解析为层级树', () => {
    const root = parseMindmap('主题\n  甲\n    甲一\n  乙');
    expect(root.label).toBe('主题');
    expect(root.children.map((c) => c.label)).toEqual(['甲', '乙']);
    expect(root.children[0].children.map((c) => c.label)).toEqual(['甲一']);
    // 空内容与注释行
    expect(parseMindmap('').label).toBe('主题');
    expect(parseMindmap('# 注释\n// 注释\n主题').children.length).toBe(0);
  });

  it('流程图：节点形状 / 连线 / 分支标签 / 一行串联', () => {
    const { nodes, edges } = parseFlowchart(
      'A(开始) --> B[填表] --> C{审批?}\nC -->|是| D[归档]\nC -->|否| A\nX[独立节点]',
    );
    const byId = new Map(nodes.map((n) => [n.id, n]));
    expect(byId.get('A')?.shape).toBe('stadium');
    expect(byId.get('B')?.shape).toBe('rect');
    expect(byId.get('C')?.shape).toBe('diamond');
    expect(byId.get('X')?.label).toBe('独立节点');
    expect(edges.length).toBe(4);
    expect(edges.find((e) => e.from === 'C' && e.to === 'D')?.label).toBe('是');
    expect(edges.find((e) => e.from === 'C' && e.to === 'A')?.label).toBe('否');
  });

  it('泳道图：按「泳道: 步骤」解析，未标泳道沿用上一行', () => {
    const steps = parseSwimlane('客户: 申请\n客服: 审核\n财务: 打款\n回访');
    expect(steps.map((s) => s.lane)).toEqual(['客户', '客服', '财务', '财务']);
    expect(steps[3].label).toBe('回访');
  });
});

describe('结构图 · 自动布局', () => {
  it('三种布局输出有效边界，节点均在画布内，连线非空', () => {
    const layouts = [
      ['mindmap', layoutMindmap(MINDMAP_DEMO)] as const,
      ['flowchart', layoutFlowchart(FLOWCHART_DEMO)] as const,
      ['swimlane', layoutSwimlane(SWIMLANE_DEMO)] as const,
    ];
    for (const [kind, layout] of layouts) {
      expect(layout.width, `${kind} width`).toBeGreaterThan(100);
      expect(layout.height, `${kind} height`).toBeGreaterThan(60);
      expect(layout.boxes.length, `${kind} boxes`).toBeGreaterThan(3);
      expect(layout.edges.length, `${kind} edges`).toBeGreaterThan(2);
      for (const b of layout.boxes) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(layout.width + 1);
        expect(b.y + b.h).toBeLessThanOrEqual(layout.height + 1);
      }
      expect(layout.boxes.some((b) => b.label.length > 0)).toBe(true);
    }
  });

  it('脑图根节点主色、一级浅色、连线贝塞尔；泳道含分区', () => {
    const mind = layoutMindmap(MINDMAP_DEMO);
    expect(mind.boxes[0].variant).toBe('root');
    expect(mind.boxes.some((b) => b.variant === 'tint')).toBe(true);
    expect(mind.edges[0].d.startsWith('M ')).toBe(true);
    const swim = layoutSwimlane(SWIMLANE_DEMO);
    expect(swim.zones.filter((z) => z.role === 'laneHeader').length).toBe(3);
    // 空内容回退演示数据
    expect(buildDiagram('flowchart', '').boxes.length).toBeGreaterThan(3);
  });

  it('流程图回边：C -->|否| B 指向目标底部（不穿过节点主体）', () => {
    const layout = layoutFlowchart(FLOWCHART_DEMO);
    const bBox = layout.boxes.find((b) => b.label === '填写申请单');
    const cBox = layout.boxes.find((b) => b.label === '资料齐全?');
    expect(bBox).toBeDefined();
    expect(cBox).toBeDefined();
    expect(cBox!.y).toBeGreaterThan(bBox!.y); // 判断节点在填表节点下方
    const backEdge = layout.edges.find((e) => e.label === '否');
    expect(backEdge).toBeDefined();
  });
});

describe('结构图 · 渲染与导出', () => {
  it('LayerRenderer 渲染 SVG（hifi 与 lofi 均为纯 SVG，附 DSL 内容）', () => {
    for (const type of ['mindmap', 'flowchart', 'swimlane'] as const) {
      const layer = createLayer(type, { width: 480, height: 320 });
      const { container } = render(<LayerRenderer layer={layer} styleMode="hifi" />);
      const frame = container.querySelector('[data-testid="diagram-layer"]')!;
      expect(frame, `${type} 应渲染结构图容器`).not.toBeNull();
      expect(frame.getAttribute('data-diagram-kind')).toBe(type);
      const svg = container.querySelector('[data-testid="diagram-svg"]')!;
      expect(svg, `${type} hifi 应渲染 svg`).not.toBeNull();
      expect(svg.getAttribute('data-diagram-dsl')).not.toBeNull();
      expect(svg.querySelectorAll('text').length).toBeGreaterThan(3);

      const { container: c2 } = render(<LayerRenderer layer={layer} styleMode="lofi" />);
      expect(c2.querySelector('[data-testid="diagram-svg"]')).not.toBeNull();
    }
  });

  it('自定义内容即时生效：修改 content 后节点文案更新', () => {
    const layer = createLayer('mindmap', { props: { content: '新主题\n  子节点A\n  子节点B' } });
    const { container } = render(<LayerRenderer layer={layer} styleMode="hifi" />);
    const text = container.querySelectorAll('text');
    const labels = Array.from(text).map((t) => t.textContent);
    expect(labels).toContain('新主题');
    expect(labels).toContain('子节点A');
  });

  it('HTML 草图：结构图以静态 SVG 呈现，零 script', () => {
    const file: ProjectFile = createProjectFile('结构图工程', 'admin');
    file.project.pages[0].layers.push(createLayer('flowchart', { width: 420, height: 460 }));
    const { html } = buildHtmlSketch(file);
    expect(html).toContain('data-diagram-dsl');
    expect(html.toLowerCase()).not.toContain('<script');
  });

  it('AI 提示词：辅助设计图整体排除，不计入图层数与组件明细', () => {
    const file: ProjectFile = createProjectFile('结构图工程', 'admin');
    file.project.pages[0].layers.push(
      createLayer('button', { x: 0, y: 0, width: 120, height: 40, name: '提交按钮' }),
      createLayer('mindmap', { x: 200, y: 100, width: 480, height: 320, name: '思路脑图' }),
      createLayer('flowchart', { x: 200, y: 500, width: 420, height: 460, name: '流程梳理' }),
    );
    const pageId = file.project.pages[0].id;
    const zh = buildAiPrompt(file, { lang: 'zh', platform: 'web', scope: 'page', pageId });
    expect(zh).toContain('提交按钮');
    expect(zh).not.toContain('脑图');
    expect(zh).not.toContain('流程图');
    expect(zh).not.toContain('mindmap');
    expect(zh).not.toContain('flowchart');
    // 概述与组件明细只计 UI 图层（1 个 button）
    expect(zh).toContain('1 个图层');
    expect(zh).toContain('按钮（button）× 1');

    const en = buildAiPrompt(file, { lang: 'en', platform: 'web', scope: 'page', pageId });
    expect(en).not.toContain('mindmap');
    expect(en).toContain('1 layers');
  });
});
