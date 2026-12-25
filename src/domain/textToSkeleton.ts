import { createLayer, createPage } from './factory';
import { nextLayerSeq } from './queries';
import type { ArtboardType, Layer, LayerStyle, LayerType, Page, Project } from './types';

export interface ParsedComponent {
  type: LayerType;
  label: string;
  count: number;
  /** 图表子类型（仅 chart） */
  chartType?: string;
  /** 文案（标题 / 描述等） */
  text?: string;
}

export type SkeletonPageType =
  | 'login'
  | 'list'
  | 'form'
  | 'dashboard'
  | 'detail'
  | 'profile'
  | 'home'
  | 'generic';

export interface ParseSkeletonResult {
  name: string;
  pageType: SkeletonPageType;
  page: Page;
}

export class SkeletonParseError extends Error {
  readonly code: 'E_SKELETON_EMPTY' | 'E_SKELETON_UNKNOWN_COMPONENT';
  constructor(code: 'E_SKELETON_EMPTY' | 'E_SKELETON_UNKNOWN_COMPONENT', message: string) {
    super(message);
    this.code = code;
    this.name = 'SkeletonParseError';
  }
}

/** 组件关键词 → LayerType（顺序即匹配优先级，前缀更具体的在前） */
const COMPONENT_KEYWORDS: readonly { keywords: string[]; type: LayerType; label: string }[] = [
  { keywords: ['搜索框', '搜索栏', '搜索'], type: 'search', label: '搜索框' },
  { keywords: ['密码输入', '密码框'], type: 'input', label: '密码输入框' },
  { keywords: ['输入框', '输入'], type: 'input', label: '输入框' },
  { keywords: ['文本域', '多行输入', '备注输入'], type: 'textarea', label: '文本域' },
  { keywords: ['下拉', '选择框', '选择'], type: 'select', label: '下拉选择' },
  { keywords: ['日期选择', '日期'], type: 'date', label: '日期选择' },
  { keywords: ['数字输入'], type: 'number', label: '数字输入' },
  { keywords: ['按钮'], type: 'button', label: '按钮' },
  { keywords: ['卡片'], type: 'card', label: '卡片' },
  { keywords: ['列表'], type: 'list', label: '列表' },
  { keywords: ['表格'], type: 'table', label: '表格' },
  { keywords: ['底部标签栏', '底部导航', '标签栏'], type: 'bottomTab', label: '底部标签栏' },
  { keywords: ['标签页', '顶部标签'], type: 'tabs', label: '标签页' },
  { keywords: ['侧边栏', '侧栏'], type: 'sidebar', label: '侧边栏' },
  { keywords: ['导航栏', '导航'], type: 'navbar', label: '导航栏' },
  { keywords: ['折线图'], type: 'chart', label: '折线图' },
  { keywords: ['柱状图'], type: 'chart', label: '柱状图' },
  { keywords: ['面积图'], type: 'chart', label: '面积图' },
  { keywords: ['饼图'], type: 'chart', label: '饼图' },
  { keywords: ['散点图'], type: 'chart', label: '散点图' },
  { keywords: ['雷达图'], type: 'chart', label: '雷达图' },
  { keywords: ['仪表盘', '仪表'], type: 'chart', label: '仪表盘' },
  { keywords: ['漏斗图'], type: 'chart', label: '漏斗图' },
  { keywords: ['图表'], type: 'chart', label: '图表' },
  { keywords: ['统计卡片', '指标卡片', '数据卡片', '统计', '指标'], type: 'stats', label: '统计卡片' },
  { keywords: ['进度条', '进度'], type: 'progress', label: '进度条' },
  { keywords: ['波浪进度'], type: 'waveProgress', label: '波浪进度' },
  { keywords: ['评分'], type: 'rate', label: '评分' },
  { keywords: ['滑块'], type: 'slider', label: '滑块' },
  { keywords: ['时间轴', '动态'], type: 'timeline', label: '时间轴' },
  { keywords: ['面包屑'], type: 'breadcrumb', label: '面包屑' },
  { keywords: ['分页', '分页器'], type: 'pagination', label: '分页' },
  { keywords: ['步骤条', '步骤'], type: 'steps', label: '步骤条' },
  { keywords: ['树形', '树'], type: 'tree', label: '树形' },
  { keywords: ['轮播', '轮播图'], type: 'carousel', label: '轮播' },
  { keywords: ['头像'], type: 'avatar', label: '头像' },
  { keywords: ['徽标', '角标'], type: 'badge', label: '徽标' },
  { keywords: ['标签'], type: 'tag', label: '标签' },
  { keywords: ['开关'], type: 'switch', label: '开关' },
  { keywords: ['复选框', '复选'], type: 'checkbox', label: '复选框' },
  { keywords: ['单选框', '单选'], type: 'radio', label: '单选框' },
  { keywords: ['上传', '上传组件'], type: 'upload', label: '上传' },
  { keywords: ['空状态', '暂无数据'], type: 'empty', label: '空状态' },
  { keywords: ['骨架屏', '骨架'], type: 'skeleton', label: '骨架屏' },
  { keywords: ['分割线', '分割'], type: 'divider', label: '分割线' },
  { keywords: ['图片'], type: 'image', label: '图片' },
  { keywords: ['图标'], type: 'icon', label: '图标' },
  { keywords: ['标题'], type: 'text', label: '标题' },
  { keywords: ['文本', '描述', '说明', '正文'], type: 'text', label: '文本' },
  { keywords: ['弹窗'], type: 'modal', label: '弹窗' },
  { keywords: ['提示', '警告'], type: 'alert', label: '提示' },
  { keywords: ['折叠面板', '折叠'], type: 'collapse', label: '折叠面板' },
];

/** 图表子类型识别（关键词 → ECharts type） */
const CHART_TYPE_KEYWORDS: Record<string, string> = {
  折线图: 'line',
  柱状图: 'bar',
  面积图: 'area',
  饼图: 'pie',
  散点图: 'scatter',
  雷达图: 'radar',
  仪表盘: 'gauge',
  漏斗图: 'funnel',
};

/** 页面类型识别（按页面名关键词，顺序即优先级） */
const PAGE_TYPE_RULES: readonly { keywords: string[]; type: SkeletonPageType }[] = [
  { keywords: ['登录', '注册', 'login'], type: 'login' },
  { keywords: ['列表', '清单', 'list'], type: 'list' },
  { keywords: ['表单', '填写', '新建', '编辑', 'form'], type: 'form' },
  { keywords: ['仪表盘', '看板', '驾驶舱', 'dashboard', '数据大屏'], type: 'dashboard' },
  { keywords: ['详情', 'detail'], type: 'detail' },
  { keywords: ['个人中心', '我的', 'profile', 'mine'], type: 'profile' },
  { keywords: ['首页', '工作台', 'home', '主页'], type: 'home' },
];

function matchComponent(raw: string): ParsedComponent | null {
  const text = raw.trim();
  if (!text) return null;
  // 形如 卡片(5) / 折线图(2) / 标题(欢迎)
  const m = text.match(/^(.+?)[（(]([^）)]*)[）)]?$/);
  let body = text;
  let count = 1;
  let inlineText: string | undefined;
  if (m) {
    body = m[1].trim();
    const inner = m[2].trim();
    if (/^\d+$/.test(inner)) count = Math.max(1, parseInt(inner, 10));
    else if (inner) inlineText = inner;
  }
  for (const rule of COMPONENT_KEYWORDS) {
    const hit = rule.keywords.find((k) => body === k || body.includes(k));
    if (hit) {
      const comp: ParsedComponent = { type: rule.type, label: rule.label, count };
      if (rule.type === 'chart') {
        comp.chartType = CHART_TYPE_KEYWORDS[hit] ?? 'bar';
      }
      if (inlineText) comp.text = inlineText;
      return comp;
    }
  }
  return null;
}

/** 解析整段文字：页面名：组件1 + 组件2(数量) + 组件3 */
export function parseSkeletonText(text: string, project: Project): ParseSkeletonResult {
  const trimmed = text.trim();
  if (!trimmed) throw new SkeletonParseError('E_SKELETON_EMPTY', '请输入页面描述，例如：登录页：手机号输入 + 密码输入 + 登录按钮');
  const sep = trimmed.includes('：') ? '：' : trimmed.includes(':') ? ':' : null;
  let name: string;
  let body: string;
  if (sep) {
    const idx = trimmed.indexOf(sep);
    name = trimmed.slice(0, idx).trim();
    body = trimmed.slice(idx + sep.length).trim();
  } else {
    name = trimmed;
    body = '';
  }
  if (!name) throw new SkeletonParseError('E_SKELETON_EMPTY', '请输入页面名称');
  const pageType = PAGE_TYPE_RULES.find((r) => r.keywords.some((k) => name.includes(k)))?.type ?? 'generic';

  const comps: ParsedComponent[] = [];
  if (body) {
    for (const raw of body.split(/[+,，]/)) {
      const comp = matchComponent(raw);
      if (!comp) throw new SkeletonParseError('E_SKELETON_UNKNOWN_COMPONENT', `无法识别组件「${raw.trim()}」，可尝试：搜索框 / 输入框 / 按钮 / 卡片 / 列表 / 表格 / 图表 / 导航栏 等`);
      comps.push(comp);
    }
  }
  const page = buildSkeletonPage(name, pageType, comps, project.artboardType);
  return { name, pageType, page };
}

function round(n: number): number {
  return Math.round(n);
}

function artboardOf(artboardType: ArtboardType): { width: number; height: number } {
  switch (artboardType) {
    case 'mobile':
      return { width: 375, height: 812 };
    case 'pad':
      return { width: 768, height: 1024 };
    case 'web':
      return { width: 1440, height: 900 };
    default:
      return { width: 1280, height: 800 };
  }
}

function add(
  page: Page,
  type: LayerType,
  x: number,
  y: number,
  width: number,
  height: number,
  style: Partial<LayerStyle>,
  opts: { name?: string; props?: Record<string, unknown>; text?: string } = {},
): Layer {
  const layer = createLayer(type, {
    seq: nextLayerSeq(page, type),
    x: round(x),
    y: round(y),
    width: Math.max(1, round(width)),
    height: Math.max(1, round(height)),
    style,
    ...(opts.name ? { name: opts.name } : {}),
    ...(opts.props ? { props: opts.props } : {}),
  });
  if (opts.text !== undefined) layer.style.text = opts.text;
  page.layers.push(layer);
  return layer;
}

/** 通栏组件集合（贴边拉满宽度） */
const FULL_WIDTH_TYPES = new Set<LayerType>(['navbar', 'search', 'table', 'bottomTab', 'tabs', 'sidebar', 'breadcrumb', 'pagination', 'steps', 'divider']);

function buildSkeletonPage(name: string, pageType: SkeletonPageType, comps: ParsedComponent[], artboardType: ArtboardType): Page {
  const { width: W, height: H } = artboardOf(artboardType);
  const page = createPage('page', artboardType, { name, artboard: { width: W, height: H } });
  add(page, 'rect', 0, 0, W, H, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });

  const side = W >= 768 ? 48 : 16;
  const contentW = W >= 768 ? Math.min(720, W - side * 2) : W - side * 2;
  const contentX = round((W - contentW) / 2);

  let y = 16;
  const push = (comp: ParsedComponent, w: number, h: number, style: Partial<LayerStyle>, opts?: { name?: string; props?: Record<string, unknown>; text?: string }): void => {
    const isFull = FULL_WIDTH_TYPES.has(comp.type);
    const x = isFull ? 0 : contentX;
    const width = isFull ? W : w;
    add(page, comp.type, x, y, width, h, style, { name: `${comp.label}${comp.count > 1 ? ` ${1}` : ''}`, ...(opts?.props ? { props: opts.props } : {}) });
    if (comp.text) page.layers[page.layers.length - 1].style.text = comp.text;
    y += h + 12;
  };

  // 导航栏（若未提供且页面类型需要）
  const hasNavbar = comps.some((c) => c.type === 'navbar');
  if (!hasNavbar && (pageType === 'list' || pageType === 'form' || pageType === 'dashboard' || pageType === 'detail' || pageType === 'home' || pageType === 'profile')) {
    add(page, 'navbar', 0, 0, W, 56, { text: name, fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1 }, { name: '顶部导航', props: { showBack: pageType !== 'home', showTitle: true } });
    y = 72;
  }

  for (const comp of comps) {
    if (comp.type === 'navbar') {
      add(page, 'navbar', 0, y, W, 56, { text: comp.text ?? name, fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1 }, { name: '顶部导航', props: { showBack: false, showTitle: true } });
      y += 68;
      continue;
    }
    if (comp.type === 'bottomTab') {
      add(page, 'bottomTab', 0, H - 56, W, 56, { fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1 }, { name: '底部标签栏' });
      continue;
    }
    if (comp.type === 'sidebar') {
      add(page, 'sidebar', 0, y, 220, H - y - 16, { fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1 }, { name: '侧边栏' });
      continue;
    }
    if (comp.type === 'search') {
      push(comp, contentW, 38, { placeholder: '搜索', radius: 19, fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1 });
      continue;
    }
    if (comp.type === 'chart') {
      const h = pageType === 'dashboard' ? 280 : 220;
      push(comp, contentW, h, { fill: '#FFFFFF', radius: 12, stroke: '#E5E6EB', strokeWidth: 1 }, { props: { type: comp.chartType ?? 'bar', title: comp.text ?? `${comp.label}` } });
      continue;
    }
    if (comp.type === 'table') {
      push(comp, contentW, 320, { fill: '#FFFFFF', radius: 12, stroke: '#E5E6EB', strokeWidth: 1 }, { props: { rows: 8, columns: 4 } });
      continue;
    }
    if (comp.type === 'list') {
      push(comp, contentW, 44, { fill: '#FFFFFF', stroke: '#EEEEEE', strokeWidth: 1 }, { props: { itemCount: comp.count, itemHeight: 44 } });
      continue;
    }
    if (comp.type === 'card') {
      for (let i = 0; i < comp.count; i += 1) {
        push({ ...comp, count: 1 }, contentW, 96, { fill: '#FFFFFF', radius: 12, stroke: '#E5E6EB', strokeWidth: 1 }, { name: `卡片 ${i + 1}` });
      }
      continue;
    }
    if (comp.type === 'stats') {
      const perRow = W >= 768 ? 4 : 2;
      const gap = 12;
      const cardW = round((contentW - gap * (perRow - 1)) / perRow);
      const cardH = 88;
      for (let i = 0; i < Math.min(comp.count, perRow); i += 1) {
        const cx = contentX + i * (cardW + gap);
        add(page, 'stats', cx, y, cardW, cardH, { fill: '#FFFFFF', radius: 12, stroke: '#E5E6EB', strokeWidth: 1 }, { name: `统计卡片 ${i + 1}`, props: { label: `指标 ${i + 1}`, value: (i + 1) * 128 } });
      }
      y += cardH + gap;
      continue;
    }
    if (comp.type === 'image') {
      push(comp, contentW, 180, { fill: '#E8F3FF', radius: 12 }, { name: '图片占位' });
      continue;
    }
    if (comp.type === 'avatar') {
      push(comp, 64, 64, { fill: '#E8F3FF', radius: 32 }, { name: '头像' });
      continue;
    }
    // 通用内容组件
    const h = heightOf(comp.type);
    push(comp, comp.type === 'button' ? Math.min(200, contentW) : contentW, h, defaultStyleOf(comp.type), { text: comp.text });
  }

  // 登录页：补齐居中卡片与标题（若用户未提供）
  if (pageType === 'login' && page.layers.length <= 1) {
    buildLoginFallback(page, H);
  }
  // 表单页：未提供组件时用默认表单骨架
  if (pageType === 'form' && comps.length === 0) {
    buildFormFallback(page, H, contentX, contentW);
  }
  return page;
}

function heightOf(type: LayerType): number {
  switch (type) {
    case 'button':
      return 44;
    case 'input':
    case 'textarea':
    case 'select':
    case 'date':
    case 'number':
      return type === 'textarea' ? 80 : 44;
    case 'text':
      return 24;
    default:
      return 44;
  }
}

function defaultStyleOf(type: LayerType): Partial<LayerStyle> {
  switch (type) {
    case 'button':
      return { fill: '#1677FF', color: '#FFFFFF', radius: 8, textAlign: 'center' };
    case 'input':
    case 'textarea':
    case 'select':
    case 'date':
    case 'number':
      return { fill: '#FFFFFF', radius: 8, stroke: '#D9D9D9', strokeWidth: 1, placeholder: '请输入' };
    case 'text':
      return { color: '#1D2129', textAlign: 'left' };
    default:
      return {};
  }
}

function buildLoginFallback(page: Page, H: number): void {
  const W = page.artboard.width;
  const cardW = Math.min(360, W - 32);
  const cardH = Math.min(420, H - 64);
  const cardX = round((W - cardW) / 2);
  const cardY = round(Math.max(24, (H - cardH) / 2 - 16));
  add(page, 'card', cardX, cardY, cardW, cardH, { fill: '#FFFFFF', radius: 16, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '登录卡片' });
  const pad = 28;
  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  add(page, 'text', innerX, cardY + 36, innerW, 32, { text: '欢迎登录', fontSize: 24, fontWeight: 700, color: '#1D2129' }, { name: '标题' });
  add(page, 'input', innerX, cardY + 122, innerW, 44, { placeholder: '请输入手机号', radius: 8 }, { name: '手机号输入框' });
  add(page, 'input', innerX, cardY + 180, innerW, 44, { placeholder: '请输入密码', radius: 8 }, { name: '密码输入框' });
  add(page, 'button', innerX, cardY + 248, innerW, 44, { text: '登录', fill: '#1677FF', color: '#FFFFFF', radius: 8, textAlign: 'center' }, { name: '登录按钮' });
}

function buildFormFallback(page: Page, H: number, contentX: number, contentW: number): void {
  const cardH = Math.min(520, H - 96);
  const cardY = 84;
  add(page, 'card', contentX, cardY, contentW, cardH, { fill: '#FFFFFF', radius: 16, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '表单卡片' });
  const pad = 24;
  const innerX = contentX + pad;
  const innerW = contentW - pad * 2;
  add(page, 'text', innerX, cardY + 22, innerW, 28, { text: '填写基本信息', fontSize: 18, fontWeight: 600, color: '#1D2129' }, { name: '表单标题' });
  let y = cardY + 96;
  for (const label of ['姓名', '手机号', '类型', '备注']) {
    add(page, 'text', innerX, y, innerW, 18, { text: `${label} *`, fontSize: 12, color: '#4E5969' }, { name: `${label}标签` });
    y += 24;
    if (label === '备注') {
      add(page, 'textarea', innerX, y, innerW, 72, { placeholder: '请输入补充说明（选填）', radius: 8 }, { name: '备注文本域' });
      y += 84;
    } else if (label === '类型') {
      add(page, 'select', innerX, y, innerW, 42, { placeholder: '请选择类型', radius: 8 }, { name: '类型选择框' });
      y += 54;
    } else {
      add(page, 'input', innerX, y, innerW, 42, { placeholder: `请输入${label}`, radius: 8 }, { name: `${label}输入框` });
      y += 54;
    }
  }
  add(page, 'button', innerX, y + 12, innerW, 44, { text: '提交', fill: '#1677FF', color: '#FFFFFF', radius: 8, textAlign: 'center' }, { name: '提交按钮' });
}
