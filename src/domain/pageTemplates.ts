import { createLayer, createPage } from './factory';
import { nextLayerSeq } from './queries';
import type { Layer, LayerStyle, LayerType, Page, Project } from './types';

export type PageTemplateKind = 'login' | 'list' | 'form';

export const PAGE_TEMPLATES: readonly { kind: PageTemplateKind; label: string; description: string }[] = [
  { kind: 'login', label: '登录页', description: '手机号 + 密码 + 登录按钮' },
  { kind: 'list', label: '列表页', description: '搜索框 + 多条卡片列表' },
  { kind: 'form', label: '表单页', description: '常用输入项 + 提交按钮' },
];

function round(n: number): number {
  return Math.round(n);
}

function makePage(project: Project, name: string): Page {
  const width = project.artboardType === 'mobile' ? 375 : project.artboardType === 'pad' ? 768 : project.artboardType === 'web' ? 1440 : 1280;
  const height = project.artboardType === 'mobile' ? 812 : project.artboardType === 'pad' ? 1024 : project.artboardType === 'web' ? 900 : 800;
  return createPage('page', project.artboardType, { name, artboard: { width, height } });
}

function add(
  page: Page,
  type: LayerType,
  x: number,
  y: number,
  width: number,
  height: number,
  style: Partial<LayerStyle>,
  opts: { name?: string; props?: Record<string, unknown> } = {},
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
  page.layers.push(layer);
  return layer;
}

function buildLoginPage(page: Page): void {
  const W = page.artboard.width;
  const H = page.artboard.height;
  add(page, 'rect', 0, 0, W, H, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  const cardW = Math.min(360, W - 32);
  const cardH = Math.min(420, H - 64);
  const cardX = round((W - cardW) / 2);
  const cardY = round(Math.max(24, (H - cardH) / 2 - 16));
  add(page, 'card', cardX, cardY, cardW, cardH, { fill: '#FFFFFF', radius: 16, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '登录卡片' });
  const pad = 28;
  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  add(page, 'text', innerX, cardY + 36, innerW, 32, { text: '欢迎登录', fontSize: 24, fontWeight: 700, color: '#1D2129', textAlign: 'left' }, { name: '标题' });
  add(page, 'text', innerX, cardY + 74, innerW, 20, { text: '登录后体验完整的原型演示流程', fontSize: 13, color: '#86909C', textAlign: 'left' }, { name: '副标题' });
  add(page, 'input', innerX, cardY + 122, innerW, 44, { placeholder: '请输入手机号', radius: 8 }, { name: '手机号输入框' });
  add(page, 'input', innerX, cardY + 180, innerW, 44, { placeholder: '请输入密码', radius: 8 }, { name: '密码输入框' });
  add(page, 'button', innerX, cardY + 248, innerW, 44, { text: '登录', fill: '#1677FF', color: '#FFFFFF', radius: 8, textAlign: 'center' }, { name: '登录按钮' });
  add(page, 'text', innerX, cardY + 306, innerW / 2, 18, { text: '忘记密码', fontSize: 12, color: '#1677FF', textAlign: 'left' }, { name: '忘记密码' });
  add(page, 'text', innerX + innerW / 2, cardY + 306, innerW / 2, 18, { text: '注册账号', fontSize: 12, color: '#1677FF', textAlign: 'right' }, { name: '注册账号' });
  add(page, 'text', innerX, cardY + 360, innerW, 18, { text: '未注册的手机号将自动创建账号', fontSize: 11, color: '#86909C', textAlign: 'center' }, { name: '底部提示' });
}

function buildListPage(page: Page): void {
  const W = page.artboard.width;
  const H = page.artboard.height;
  add(page, 'rect', 0, 0, W, H, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  add(page, 'navbar', 0, 0, W, 56, { text: '内容列表', fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1 }, { name: '顶部导航', props: { showBack: false, showTitle: true } });
  const side = W >= 768 ? 48 : 16;
  const maxW = W >= 768 ? Math.min(720, W - side * 2) : W - side * 2;
  const x = round((W - maxW) / 2);
  add(page, 'search', x, 76, maxW, 38, { placeholder: '搜索标题、标签或内容', radius: 19, fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1 }, { name: '搜索框' });
  const cardH = 96;
  const gap = 12;
  const startY = 132;
  const count = Math.max(2, Math.min(5, Math.floor((H - startY - 24 + gap) / (cardH + gap))));
  for (let i = 0; i < count; i += 1) {
    const y = startY + i * (cardH + gap);
    add(page, 'card', x, y, maxW, cardH, { fill: '#FFFFFF', radius: 12, stroke: '#E5E6EB', strokeWidth: 1 }, { name: `列表卡片 ${i + 1}` });
    add(page, 'tag', x + 16, y + 16, 56, 22, { fill: i % 2 === 0 ? '#E8F3FF' : '#E8FFEA', color: i % 2 === 0 ? '#1677FF' : '#00B42A', radius: 4 }, { name: `状态标签 ${i + 1}`, props: { text: i % 2 === 0 ? '进行中' : '已完成' } });
    add(page, 'text', x + 84, y + 18, maxW - 116, 22, { text: `示例条目 ${i + 1} · 标题`, fontSize: 15, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: `条目标题 ${i + 1}` });
    add(page, 'text', x + 16, y + 52, maxW - 32, 20, { text: '这里是列表条目的描述文案，可在右侧属性面板中修改。', fontSize: 12, color: '#86909C', textAlign: 'left' }, { name: `条目描述 ${i + 1}` });
  }
}

function buildFormPage(page: Page): void {
  const W = page.artboard.width;
  const H = page.artboard.height;
  add(page, 'rect', 0, 0, W, H, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  add(page, 'navbar', 0, 0, W, 56, { text: '新建表单', fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1 }, { name: '顶部导航', props: { showBack: false, showTitle: true } });
  const cardW = Math.min(440, W - 32);
  const cardH = Math.min(520, H - 96);
  const cardX = round((W - cardW) / 2);
  const cardY = 84;
  add(page, 'card', cardX, cardY, cardW, cardH, { fill: '#FFFFFF', radius: 16, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '表单卡片' });
  const pad = 24;
  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  add(page, 'text', innerX, cardY + 22, innerW, 28, { text: '填写基本信息', fontSize: 18, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: '表单标题' });
  add(page, 'text', innerX, cardY + 56, innerW, 30, { text: '带 * 为必填项', fontSize: 12, color: '#86909C', textAlign: 'left' }, { name: '表单说明' });
  add(page, 'text', innerX, cardY + 96, innerW, 18, { text: '姓名 *', fontSize: 12, color: '#4E5969', textAlign: 'left' }, { name: '姓名字段标签' });
  add(page, 'input', innerX, cardY + 120, innerW, 42, { placeholder: '请输入姓名', radius: 8 }, { name: '姓名输入框' });
  add(page, 'text', innerX, cardY + 172, innerW, 18, { text: '手机号 *', fontSize: 12, color: '#4E5969', textAlign: 'left' }, { name: '手机号字段标签' });
  add(page, 'input', innerX, cardY + 196, innerW, 42, { placeholder: '请输入手机号', radius: 8 }, { name: '手机号输入框' });
  add(page, 'text', innerX, cardY + 248, innerW, 18, { text: '类型', fontSize: 12, color: '#4E5969', textAlign: 'left' }, { name: '类型字段标签' });
  add(page, 'select', innerX, cardY + 272, innerW, 42, { placeholder: '请选择类型', radius: 8 }, { name: '类型选择框' });
  add(page, 'text', innerX, cardY + 324, innerW, 18, { text: '备注', fontSize: 12, color: '#4E5969', textAlign: 'left' }, { name: '备注字段标签' });
  add(page, 'textarea', innerX, cardY + 348, innerW, 72, { placeholder: '请输入补充说明（选填）', radius: 8 }, { name: '备注文本域' });
  add(page, 'button', innerX, cardY + 444, innerW, 44, { text: '提交', fill: '#1677FF', color: '#FFFFFF', radius: 8, textAlign: 'center' }, { name: '提交按钮' });
}

/** 基于当前项目生成登录 / 列表 / 表单页面模板（使用项目当前画板家族与默认设备尺寸）。 */
export function buildPageTemplate(kind: PageTemplateKind, project: Project): Page {
  const meta = PAGE_TEMPLATES.find((t) => t.kind === kind) ?? PAGE_TEMPLATES[0];
  const page = makePage(project, meta.label);
  if (kind === 'login') buildLoginPage(page);
  else if (kind === 'list') buildListPage(page);
  else buildFormPage(page);
  return page;
}
