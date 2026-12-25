/**
 * 结构图 DSL（脑图 / 流程图 / 泳道图）：文本驱动 + 自动布局。
 *
 * 定位：辅助设计工具，帮助设计师在画板上梳理思路，不属于最终 UI 内容，
 * 因此整体排除在 AI 提示词导出之外（见 prompt/index.ts 与 ADR-005）。
 *
 * DSL 语法：
 * - 脑图：缩进文本，每行一个节点，2 空格缩进一级（`#` / `//` 开头为注释）
 * - 流程图：`A(开始) --> B[步骤] --> C{判断?}`；`[x]` 矩形、`{x}` 菱形、`(x)` 圆角胶囊；
 *   分支标签 `-->|是| D[目标]`；同一行可用 `-->` 串联
 * - 泳道图：每行 `泳道: 步骤`，按时间顺序排列，箭头按行序连接（跨泳道自动拐弯）
 */

export type DiagramKind = 'mindmap' | 'flowchart' | 'swimlane';

/** 辅助设计图类型：不出现在 AI 提示词导出中 */
export const AUX_DIAGRAM_TYPES: readonly string[] = ['mindmap', 'flowchart', 'swimlane'];

export function isAuxDiagram(type: string): boolean {
  return AUX_DIAGRAM_TYPES.includes(type);
}

// ---------------------------------------------------------------------------
// 演示内容（空内容回退 + 组件默认值共用）
// ---------------------------------------------------------------------------

export const MINDMAP_DEMO = `产品规划
  目标市场
    中小企业
    个人开发者
  核心功能
    多端画板
    组件库
    导出协作
  里程碑
    MVP 验证
    正式发布`;

export const FLOWCHART_DEMO = `A(开始) --> B[填写申请单]
B --> C{资料齐全?}
C -->|是| D[主管审批]
C -->|否| B
D --> E{金额 > 5000?}
E -->|是| F[总监复核]
E -->|否| G[归档打款]
F --> G
G --> H(结束)`;

export const SWIMLANE_DEMO = `客户: 提交退款申请
客服: 核实订单凭证
客服: 联系客户确认
财务: 审核退款金额
财务: 执行打款
客服: 发送结果通知`;

// ---------------------------------------------------------------------------
// 统一布局结果（DiagramRenderer 直接绘制）
// ---------------------------------------------------------------------------

export type DiagramShape = 'rect' | 'stadium' | 'diamond';

export interface DiagramBox {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  shape: DiagramShape;
  /** root = 主色填充白字；tint = 主色浅底；plain = 白底描边 */
  variant: 'root' | 'tint' | 'plain';
}

export interface DiagramEdge {
  /** SVG path d */
  d: string;
  label?: string;
  lx?: number;
  ly?: number;
  anchor?: 'start' | 'middle';
}

export interface DiagramZone {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  /** laneHeader = 左侧泳道标题列；laneBand = 泳道行背景（隔行浅色） */
  role: 'laneHeader' | 'laneBand';
}

export interface DiagramLayout {
  boxes: DiagramBox[];
  edges: DiagramEdge[];
  zones: DiagramZone[];
  width: number;
  height: number;
}

/** 按文字长度估算显示宽度（CJK 按 1em、其他按 0.55em） */
function textWidth(label: string, size = 11): number {
  let units = 0;
  for (const ch of label) units += ch.charCodeAt(0) > 0xff ? size : size * 0.55;
  return Math.ceil(units);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clampLabel(label: string, maxW: number, size = 11): string {
  const w = textWidth(label, size);
  if (w <= maxW) return label;
  let out = '';
  for (const ch of label) {
    out += ch;
    if (textWidth(out, size) > maxW) return `${out.slice(0, -1)}…`;
  }
  return out;
}

function contentOf(text: string, demo: string): string {
  const t = text.trim();
  return t ? text : demo;
}

// ---------------------------------------------------------------------------
// 脑图：解析 + 布局
// ---------------------------------------------------------------------------

export interface MindNode {
  label: string;
  children: MindNode[];
}

export function parseMindmap(text: string): MindNode {
  let root: MindNode | null = null;
  const stack: { level: number; node: MindNode }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
    const indent = (raw.match(/^[\t ]*/)?.[0] ?? '').replace(/\t/g, '  ').length;
    const level = Math.floor(indent / 2);
    const node: MindNode = { label: trimmed, children: [] };
    if (!root) {
      root = node;
      stack.push({ level: 0, node });
      continue;
    }
    while (stack.length > 0 && stack[stack.length - 1].level >= level) stack.pop();
    const parent = stack.length > 0 ? stack[stack.length - 1].node : root;
    parent.children.push(node);
    stack.push({ level, node });
  }
  return root ?? { label: '主题', children: [] };
}

const MIND_NODE_H = 28;
const MIND_VGAP = 8;
const MIND_HGAP = 44;

interface MindLayoutNode {
  node: MindNode;
  w: number;
  subH: number;
  x: number;
  y: number;
  children: MindLayoutNode[];
}

function mindWidth(label: string): number {
  return clamp(textWidth(label) + 22, 56, 240);
}

function buildMindTree(node: MindNode): MindLayoutNode {
  const children = node.children.map(buildMindTree);
  const subH =
    children.length > 0
      ? children.reduce((a, c) => a + c.subH, 0) + (children.length - 1) * MIND_VGAP
      : MIND_NODE_H;
  return { node, w: mindWidth(node.label), subH, x: 0, y: 0, children };
}

function placeMindTree(
  self: MindLayoutNode,
  side: 'left' | 'right',
  xEdge: number,
  top: number,
): void {
  // xEdge：右向 = 子节点起始左边界；左向 = 子节点起始右边界
  self.x = side === 'right' ? xEdge : xEdge - self.w;
  const childX = side === 'right' ? self.x + self.w + MIND_HGAP : self.x - MIND_HGAP;
  let cursor = top;
  for (const child of self.children) {
    placeMindTree(child, side, childX, cursor);
    cursor += child.subH + MIND_VGAP;
  }
  self.y = top + self.subH / 2 - MIND_NODE_H / 2;
}

export function layoutMindmap(text: string): DiagramLayout {
  const content = contentOf(text, MINDMAP_DEMO);
  const root = buildMindTree(parseMindmap(content));
  // 一级子节点左右分栏：前一半向右、后一半向左（XMind 双向样式）
  const mid = Math.ceil(root.children.length / 2);
  let rightTop = 0;
  let leftTop = 0;
  const boxes: DiagramBox[] = [];
  const edges: DiagramEdge[] = [];

  const childNodes = root.children.slice();
  const rightNodes = childNodes.filter((_, i) => i < mid);
  const leftNodes = childNodes.filter((_, i) => i >= mid);
  const rightH = rightNodes.reduce((a, c) => a + c.subH + MIND_VGAP, 0);
  const leftH = leftNodes.reduce((a, c) => a + c.subH + MIND_VGAP, 0);
  const totalH = Math.max(rightH, leftH);
  rightTop = (totalH - rightH) / 2;
  leftTop = (totalH - leftH) / 2;

  for (const child of rightNodes) {
    placeMindTree(child, 'right', 0, rightTop);
    rightTop += child.subH + MIND_VGAP;
  }
  for (const child of leftNodes) {
    placeMindTree(child, 'left', 0, leftTop);
    leftTop += child.subH + MIND_VGAP;
  }

  root.x = -root.w / 2;
  root.y = totalH / 2 - MIND_NODE_H / 2;

  const emit = (self: MindLayoutNode, depth: number): void => {
    boxes.push({
      x: self.x,
      y: self.y,
      w: self.w,
      h: MIND_NODE_H,
      label: clampLabel(self.node.label, self.w - 16),
      shape: 'rect',
      variant: depth === 0 ? 'root' : depth === 1 ? 'tint' : 'plain',
    });
    for (const child of self.children) {
      const fromRight = child.x > self.x;
      const sx = fromRight ? self.x + self.w : self.x;
      const sy = self.y + MIND_NODE_H / 2;
      const tx = fromRight ? child.x : child.x + child.w;
      const ty = child.y + MIND_NODE_H / 2;
      const mx = (sx + tx) / 2;
      edges.push({
        d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${mx.toFixed(1)} ${sy.toFixed(1)}, ${mx.toFixed(1)} ${ty.toFixed(1)}, ${tx.toFixed(1)} ${ty.toFixed(1)}`,
      });
      emit(child, depth + 1);
    }
  };
  emit(root, 0);

  const pad = 12;
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const shift = (value: number, delta: number): number => Math.round((value + delta) * 10) / 10;
  for (const b of boxes) {
    b.x = shift(b.x, pad - minX);
    b.y = shift(b.y, pad - minY);
  }
  for (const e of edges) {
    const nums = e.d.match(/-?[\d.]+/g);
    if (nums && nums.length === 8) {
      const [x1, y1, c1x, c1y, c2x, c2y, x2, y2] = nums.map(Number);
      e.d = `M ${shift(x1, pad - minX)} ${shift(y1, pad - minY)} C ${shift(c1x, pad - minX)} ${shift(c1y, pad - minY)}, ${shift(c2x, pad - minX)} ${shift(c2y, pad - minY)}, ${shift(x2, pad - minX)} ${shift(y2, pad - minY)}`;
    }
  }
  const width = Math.max(...boxes.map((b) => b.x + b.w)) + pad;
  const height = Math.max(...boxes.map((b) => b.y + b.h)) + pad;
  return { boxes, edges, zones: [], width, height };
}

// ---------------------------------------------------------------------------
// 流程图：解析 + 布局
// ---------------------------------------------------------------------------

export interface FlowNode {
  id: string;
  label: string;
  shape: DiagramShape;
}

export interface FlowEdgeRef {
  from: string;
  to: string;
  label?: string;
}

interface ParsedToken {
  id: string;
  label?: string;
  shape?: DiagramShape;
}

function parseFlowToken(token: string): ParsedToken | null {
  const t = token.trim();
  if (!t) return null;
  const bracket = t.match(/\[([^\]]*)\]$|\{([^}]*)\}$|\(([^)]*)\)$/);
  if (bracket) {
    const id = t.slice(0, t.length - bracket[0].length).trim();
    const label = (bracket[1] ?? bracket[2] ?? bracket[3] ?? '').trim();
    const shape: DiagramShape = bracket[1] !== undefined ? 'rect' : bracket[2] !== undefined ? 'diamond' : 'stadium';
    return { id: id || label, label: label || id, shape };
  }
  // 裸引用（无括号）只作连线目标，不覆盖既有节点的形状与文案
  return { id: t };
}

export function parseFlowchart(text: string): { nodes: FlowNode[]; edges: FlowEdgeRef[] } {
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdgeRef[] = [];
  const register = (t: ParsedToken): string => {
    const existing = nodes.get(t.id);
    if (existing) {
      if (t.label !== undefined && t.shape !== undefined && t.label) {
        existing.label = t.label;
        existing.shape = t.shape;
      }
      return existing.id;
    }
    nodes.set(t.id, { id: t.id, label: t.label ?? t.id, shape: t.shape ?? 'rect' });
    return t.id;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    let parts = line.split('-->');
    if (parts.length === 1) parts = line.split('->');
    let prevId: string | null = null;
    for (let i = 0; i < parts.length; i++) {
      let rest = parts[i];
      let label: string | undefined;
      if (i > 0) {
        const m = rest.match(/^\s*\|([^|]*)\|\s*/);
        if (m) {
          label = m[1].trim() || undefined;
          rest = rest.slice(m[0].length);
        }
      }
      const token = parseFlowToken(rest);
      if (!token) continue;
      const id = register(token);
      // 连线标签属于「来源 -->|标签| 目标」中的目标段
      if (i > 0 && prevId !== null) edges.push({ from: prevId, to: id, label });
      prevId = id;
    }
  }
  return { nodes: [...nodes.values()], edges };
}

const FLOW_VGAP = 40;
const FLOW_HGAP = 36;

export function layoutFlowchart(text: string): DiagramLayout {
  const content = contentOf(text, FLOWCHART_DEMO);
  const { nodes, edges } = parseFlowchart(content);
  if (nodes.length === 0) return { boxes: [], edges: [], zones: [], width: 120, height: 80 };

  const sizeOf = (n: FlowNode): { w: number; h: number } => {
    const label = clampLabel(n.label, 180);
    const tw = textWidth(label);
    // 菱形文字位于中部横向区（约半宽），宽度按两倍文字宽计算避免截断
    const base = n.shape === 'diamond' ? tw * 2 + 24 : tw + 26;
    const w = clamp(base, n.shape === 'diamond' ? 92 : 64, n.shape === 'diamond' ? 260 : 200);
    const h = n.shape === 'diamond' ? 60 : 40;
    return { w, h };
  };

  // 深度：从入度 0 的节点做最短层号松弛（取最早层级，带环安全）
  const INF = Number.POSITIVE_INFINITY;
  const depth = new Map<string, number>(nodes.map((n) => [n.id, INF]));
  const hasIncoming = new Set(edges.map((e) => e.to));
  nodes.forEach((n) => {
    if (!hasIncoming.has(n.id)) depth.set(n.id, 0);
  });
  let rounds = 0;
  let changed = true;
  while (changed && rounds <= nodes.length + 1) {
    changed = false;
    rounds += 1;
    for (const e of edges) {
      const from = depth.get(e.from) ?? INF;
      const to = depth.get(e.to) ?? INF;
      if (from !== INF && from + 1 < to) {
        depth.set(e.to, from + 1);
        changed = true;
      }
    }
  }
  nodes.forEach((n) => {
    if ((depth.get(n.id) ?? INF) === INF) depth.set(n.id, 0);
  });

  // 按深度分行，行内按 DSL 出现顺序排列，行整体居中
  const rows = new Map<number, FlowNode[]>();
  for (const n of nodes) {
    const d = depth.get(n.id) ?? 0;
    const row = rows.get(d) ?? [];
    row.push(n);
    rows.set(d, row);
  }
  const rowWidths = new Map<number, number>();
  for (const [d, row] of rows) {
    rowWidths.set(d, row.reduce((a, n) => a + sizeOf(n).w, 0) + (row.length - 1) * FLOW_HGAP);
  }
  const maxRowW = Math.max(...[...rowWidths.values()]);
  const boxes: DiagramBox[] = [];
  const layoutEdges: DiagramEdge[] = [];
  const placed = new Map<string, DiagramBox>();
  const pad = 12;
  let maxX = 0;
  let maxY = 0;
  for (const [d, row] of rows) {
    let x = pad + (maxRowW - (rowWidths.get(d) ?? 0)) / 2;
    for (const n of row) {
      const { w, h } = sizeOf(n);
      const y = pad + d * (60 + FLOW_VGAP);
      const box: DiagramBox = {
        x,
        y,
        w,
        h,
        label: clampLabel(n.label, n.shape === 'diamond' ? w - 40 : w - 20),
        shape: n.shape,
        variant: 'plain',
      };
      placed.set(n.id, box);
      boxes.push(box);
      x += w + FLOW_HGAP;
      maxX = Math.max(maxX, box.x + w);
      maxY = Math.max(maxY, y + h);
    }
  }

  for (const e of edges) {
    const from = placed.get(e.from);
    const to = placed.get(e.to);
    if (!from || !to || from === to) continue; // 自环不绘制
    const forward = (depth.get(e.to) ?? 0) > (depth.get(e.from) ?? 0);
    const sx = from.x + from.w / 2;
    const sy = from.y + from.h;
    const tx = to.x + to.w / 2;
    const ty = forward ? to.y : to.y + to.h; // 回边指向目标底部
    let d: string;
    let labelPos: { lx: number; ly: number; anchor: 'start' | 'middle' } | null = null;
    if (Math.abs(sx - tx) < 2) {
      d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
      labelPos = e.label ? { lx: sx + 6, ly: forward ? (sy + ty) / 2 - 4 : sy + 16, anchor: 'start' } : null;
    } else {
      const midY = sy + FLOW_VGAP / 2;
      d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${sx.toFixed(1)} ${midY.toFixed(1)} L ${tx.toFixed(1)} ${midY.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
      labelPos = e.label ? { lx: (sx + tx) / 2, ly: midY - 5, anchor: 'middle' } : null;
    }
    layoutEdges.push({ d, label: e.label, ...(labelPos ?? {}) });
  }

  return { boxes, edges: layoutEdges, zones: [], width: maxX + pad, height: maxY + pad };
}

// ---------------------------------------------------------------------------
// 泳道图：解析 + 布局
// ---------------------------------------------------------------------------

export interface SwimStep {
  lane: string;
  label: string;
}

export function parseSwimlane(text: string): SwimStep[] {
  const steps: SwimStep[] = [];
  let lastLane = '流程';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const m = line.match(/^([^:：]{1,16})[:：]\s*(.+)$/);
    if (m) {
      lastLane = m[1].trim();
      steps.push({ lane: lastLane, label: m[2].trim() });
    } else {
      steps.push({ lane: lastLane, label: line });
    }
  }
  return steps;
}

const SWIM_ROW_H = 60;
const SWIM_STEP_H = 38;

export function layoutSwimlane(text: string): DiagramLayout {
  const content = contentOf(text, SWIMLANE_DEMO);
  const steps = parseSwimlane(content);
  if (steps.length === 0) return { boxes: [], edges: [], zones: [], width: 160, height: 80 };

  const lanes: string[] = [];
  for (const s of steps) if (!lanes.includes(s.lane)) lanes.push(s.lane);
  const headerW = clamp(Math.max(...lanes.map((l) => textWidth(l))) + 22, 64, 150);
  const stepW = clamp(Math.max(...steps.map((s) => textWidth(s.label))) + 24, 84, 176);
  const slotW = stepW + 44;
  const top = 12;

  const laneIndex = new Map(lanes.map((l, i) => [l, i]));
  const placed: DiagramBox[] = [];
  const boxes: DiagramBox[] = [];
  const edges: DiagramEdge[] = [];
  const zones: DiagramZone[] = [];
  steps.forEach((s, i) => {
    const li = laneIndex.get(s.lane) ?? 0;
    const y = top + li * SWIM_ROW_H + (SWIM_ROW_H - SWIM_STEP_H) / 2;
    const x = headerW + 22 + i * slotW + (slotW - stepW) / 2;
    const box: DiagramBox = { x, y, w: stepW, h: SWIM_STEP_H, label: clampLabel(s.label, stepW - 18), shape: 'stadium', variant: 'plain' };
    boxes.push(box);
    placed.push(box);
    if (i > 0) {
      const prev = placed[i - 1];
      const sx = prev.x + prev.w;
      const sy = prev.y + prev.h / 2;
      const tx = box.x;
      const ty = box.y + box.h / 2;
      const sameLane = Math.abs(sy - ty) < 2;
      const d = sameLane
        ? `M ${sx} ${sy} L ${tx} ${ty}`
        : `M ${sx} ${sy} L ${sx + 18} ${sy} L ${sx + 18} ${ty} L ${tx} ${ty}`;
      edges.push({ d });
    }
  });

  lanes.forEach((lane, i) => {
    zones.push({ x: 0, y: top + i * SWIM_ROW_H, w: headerW, h: SWIM_ROW_H, label: lane, role: 'laneHeader' });
    zones.push({ x: headerW, y: top + i * SWIM_ROW_H, w: 22 + steps.length * slotW + 10, h: SWIM_ROW_H, role: 'laneBand' });
  });

  const width = headerW + 22 + steps.length * slotW + 22;
  const height = top + lanes.length * SWIM_ROW_H + 12;
  return { boxes, edges, zones, width, height };
}

// ---------------------------------------------------------------------------

export function buildDiagram(kind: DiagramKind, text: string): DiagramLayout {
  switch (kind) {
    case 'mindmap':
      return layoutMindmap(text);
    case 'flowchart':
      return layoutFlowchart(text);
    case 'swimlane':
      return layoutSwimlane(text);
  }
}

export function diagramDemoOf(kind: DiagramKind): string {
  switch (kind) {
    case 'mindmap':
      return MINDMAP_DEMO;
    case 'flowchart':
      return FLOWCHART_DEMO;
    case 'swimlane':
      return SWIMLANE_DEMO;
  }
}
