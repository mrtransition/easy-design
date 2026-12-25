import { COMPONENT_CATALOG } from '../components/catalog';
import { nextLayerSeq } from './queries';
import { DEVICE_OF_ARTBOARD } from './responsive';
import { DEFAULT_THEME } from './theme';
import type {
  Action,
  ArtboardType,
  Asset,
  AssetId,
  DeviceKind,
  Interaction,
  Layer,
  LayerStyle,
  LayerType,
  Page,
  PageFolder,
  Project,
  ProjectFile,
  StyleMode,
} from './types';

export const APP_VERSION = '1.3.0';

/** 画板家族预设：手机、平板、PC 网页、PC 后台（四种新建模板） */
export const ARTBOARD_PRESETS: Record<ArtboardType, { width: number; height: number; label: string; description: string }> = {
  mobile: { width: 375, height: 812, label: '手机', description: '375 × 812 · 手机 App / 小程序流程' },
  pad: { width: 768, height: 1024, label: '平板', description: '768 × 1024 · 平板竖屏 / 分栏与卡片布局' },
  web: { width: 1440, height: 900, label: 'PC 网页', description: '1440 × 900 · 官网 / 营销页面' },
  admin: { width: 1280, height: 800, label: 'PC 后台', description: '1280 × 800 · 中后台业务系统' },
};

export const ARTBOARD_TYPE_ORDER: ArtboardType[] = ['mobile', 'pad', 'web', 'admin'];

export const POPUP_PRESETS: Record<ArtboardType, { width: number; height: number }> = {
  mobile: { width: 320, height: 240 },
  pad: { width: 440, height: 320 },
  web: { width: 480, height: 320 },
  admin: { width: 480, height: 320 },
};

function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** id 前缀固定：p_ 页面、l_ 图层、x_ 交互、a_ 资源。 */
export function createId(prefix: string): string {
  return `${prefix}_${uuid()}`;
}

export function bytesOfBase64(base64: string): number {
  const clean = base64.replace(/\s+/g, '');
  if (!clean) return 0;
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

export interface CreateLayerOptions {
  name?: string;
  seq?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  style?: Partial<LayerStyle>;
  props?: Record<string, unknown>;
  assetId?: string;
  states?: Layer['states'];
}

export function createLayer(type: LayerType, opts: CreateLayerOptions = {}): Layer {
  const meta = COMPONENT_CATALOG[type];
  const seq = opts.seq ?? 1;
  const layer: Layer = {
    id: createId('l'),
    type,
    name: opts.name ?? `${meta.label} ${seq}`,
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    width: opts.width ?? meta.defaultSize.width,
    height: opts.height ?? meta.defaultSize.height,
    rotation: 0,
    visible: true,
    locked: false,
    style: { ...meta.defaultStyle, ...(opts.style ?? {}) },
    props: { ...meta.defaultProps, ...(opts.props ?? {}) },
  };
  if (opts.assetId !== undefined) layer.assetId = opts.assetId;
  if (opts.states !== undefined) layer.states = opts.states;
  return layer;
}

export function createPage(
  kind: 'page' | 'popup',
  artboardType: ArtboardType,
  opts: { name?: string; artboard?: { width: number; height: number }; device?: DeviceKind } = {},
): Page {
  const size = kind === 'popup' ? POPUP_PRESETS[artboardType] : ARTBOARD_PRESETS[artboardType];
  return {
    id: createId('p'),
    name: opts.name ?? (kind === 'popup' ? '弹窗' : '页面'),
    kind,
    device: opts.device ?? DEVICE_OF_ARTBOARD[artboardType],
    artboard: opts.artboard ? { ...opts.artboard } : { width: size.width, height: size.height },
    layers: [],
  };
}

/** 新建页面文件夹（schema 1.3）：纯组织容器，不参与渲染与交互。 */
export function createFolder(name: string, parentId?: string): PageFolder {
  return {
    id: createId('fld'),
    name: name.trim() || '文件夹',
    ...(parentId ? { parentId } : {}),
  };
}

export function createInteraction(sourceLayerId: string, action: Action, itemIndex?: number): Interaction {
  return { id: createId('x'), sourceLayerId, trigger: 'click', action, transition: 'none', ...(itemIndex !== undefined ? { itemIndex } : {}) };
}

/** 编组图层：无视觉内容，记录成员 id 与包围盒，成员保留在 page.layers 中并携带 parentId。 */
export function createGroupLayer(
  children: Layer[],
  opts: { id?: string; name?: string } = {},
): Layer {
  const minX = Math.min(...children.map((l) => l.x));
  const minY = Math.min(...children.map((l) => l.y));
  const maxX = Math.max(...children.map((l) => l.x + l.width));
  const maxY = Math.max(...children.map((l) => l.y + l.height));
  return {
    id: opts.id ?? createId('l'),
    type: 'group',
    name: opts.name ?? '编组',
    x: Number.isFinite(minX) ? minX : 0,
    y: Number.isFinite(minY) ? minY : 0,
    width: Math.max(1, Number.isFinite(maxX - minX) ? maxX - minX : 1),
    height: Math.max(1, Number.isFinite(maxY - minY) ? maxY - minY : 1),
    rotation: 0,
    visible: true,
    locked: false,
    style: {},
    props: { childrenIds: children.map((l) => l.id) },
    states: {},
  };
}

export function createAsset(mime: string, dataBase64: string, width: number, height: number): Asset {
  return { id: createId('a'), mime, dataBase64, width, height, bytes: bytesOfBase64(dataBase64) };
}

export function createBlankProject(name: string, artboardType: ArtboardType, styleMode: StyleMode = 'hifi'): Project {
  const now = new Date().toISOString();
  const size = ARTBOARD_PRESETS[artboardType];
  const page = createPage('page', artboardType, { name: '页面 1', artboard: { width: size.width, height: size.height } });
  return {
    id: createId('prj'),
    name: name.trim() || '未命名项目',
    artboardType,
    styleMode,
    theme: { ...DEFAULT_THEME },
    createdAt: now,
    updatedAt: now,
    pages: [page],
    folders: [],
    interactions: [],
  };
}

export function wrapProjectFile(project: Project, assets: Record<AssetId, Asset> = {}): ProjectFile {
  return { schemaVersion: '1.3', project, assets };
}

export function createProjectFile(name: string, artboardType: ArtboardType, styleMode: StyleMode = 'hifi'): ProjectFile {
  return wrapProjectFile(createBlankProject(name, artboardType, styleMode));
}

/** 复制工程文件：可换新 id / 新名称；页面、图层、交互、资源全部深拷贝。 */
export function cloneProjectFile(file: ProjectFile, opts: { newId?: boolean; name?: string } = {}): ProjectFile {
  const copy = JSON.parse(JSON.stringify(file)) as ProjectFile;
  if (opts.newId) copy.project.id = createId('prj');
  if (opts.name !== undefined) copy.project.name = opts.name;
  return copy;
}

// ---------------------------------------------------------------------------
// 模板工程（工作台「新建项目」的 3 套画板模板）
// ---------------------------------------------------------------------------

interface TemplateSpec {
  pages: Page[];
  interactions: Interaction[];
}

type AddLayerFn = (
  page: Page,
  type: LayerType,
  x: number,
  y: number,
  width: number,
  height: number,
  style: Partial<LayerStyle>,
  extra?: { props?: Record<string, unknown>; name?: string; assetId?: string },
) => Layer;

function createTemplateHelpers(artboardType: ArtboardType) {
  const pages: Page[] = [];
  const interactions: Interaction[] = [];

  const page = (kind: 'page' | 'popup', name: string, artboard?: { width: number; height: number }): Page => {
    const p = createPage(kind, artboardType, { name, ...(artboard ? { artboard } : {}) });
    pages.push(p);
    return p;
  };

  const add: AddLayerFn = (p, type, x, y, width, height, style, extra) => {
    const layer = createLayer(type, {
      seq: nextLayerSeq(p, type),
      ...(extra?.name !== undefined ? { name: extra.name } : {}),
      ...(extra?.assetId !== undefined ? { assetId: extra.assetId } : {}),
      x,
      y,
      width,
      height,
      style,
      ...(extra?.props !== undefined ? { props: extra.props } : {}),
    });
    p.layers.push(layer);
    return layer;
  };

  const bind = (layer: Layer, action: Action): void => {
    interactions.push(createInteraction(layer.id, action));
  };

  return { pages, interactions, page, add, bind };
}

function buildMobileTemplate(): TemplateSpec {
  const { pages, interactions, page, add, bind } = createTemplateHelpers('mobile');

  // ---- 登录页 ----
  const login = page('page', '登录页');
  add(login, 'rect', 0, 0, 375, 812, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  add(login, 'text', 24, 112, 327, 36, { text: '欢迎回来', fontSize: 26, fontWeight: 700, color: '#1D2129', textAlign: 'left' }, { name: '标题' });
  add(login, 'text', 24, 156, 327, 20, { text: '登录后体验完整的原型演示流程', fontSize: 13, color: '#86909C', textAlign: 'left' }, { name: '副标题' });
  add(login, 'input', 24, 236, 327, 46, { placeholder: '请输入手机号' }, { name: '手机号输入框' });
  add(login, 'input', 24, 296, 327, 46, { placeholder: '请输入密码' }, { name: '密码输入框' });
  const loginBtn = add(login, 'button', 24, 368, 327, 46, { text: '登录', fill: '#1677FF', color: '#FFFFFF', radius: 10 }, { name: '登录按钮' });
  const agreementBtn = add(
    login, 'button', 24, 428, 327, 46,
    { text: '查看用户协议', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1677FF', radius: 10 },
    { name: '用户协议按钮' },
  );
  add(login, 'text', 24, 752, 327, 18, { text: '未注册的手机号将自动创建账号', fontSize: 12, color: '#86909C', textAlign: 'center' }, { name: '底部提示' });

  // ---- 首页 ----
  const home = page('page', '首页');
  add(home, 'rect', 0, 0, 375, 812, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  const nav = add(home, 'navbar', 0, 0, 375, 44, { text: '首页', fill: '#FFFFFF' }, { name: '导航栏' });
  add(home, 'text', 24, 68, 220, 28, { text: '今日推荐', fontSize: 20, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: '区块标题' });
  add(home, 'card', 24, 108, 327, 120, { fill: '#FFFFFF', radius: 12, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '推荐卡片 1' });
  add(home, 'text', 44, 124, 287, 24, { text: '新手引导任务', fontSize: 16, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: '卡片标题 1' });
  add(home, 'text', 44, 154, 287, 52, { text: '完成一次页面跳转、一次弹窗打开与关闭，熟悉原型预览流程。', fontSize: 13, color: '#4E5969', textAlign: 'left' }, { name: '卡片描述 1' });
  add(home, 'card', 24, 244, 327, 120, { fill: '#FFFFFF', radius: 12, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '推荐卡片 2' });
  add(home, 'text', 44, 260, 287, 24, { text: '数据概览', fontSize: 16, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: '卡片标题 2' });
  add(home, 'text', 44, 290, 287, 52, { text: '在这里替换为你自己的业务内容，展示关键数据与说明。', fontSize: 13, color: '#4E5969', textAlign: 'left' }, { name: '卡片描述 2' });
  const popupBtn = add(home, 'button', 24, 396, 327, 44, { text: '打开提示弹窗', fill: '#1677FF', radius: 10 }, { name: '打开弹窗按钮' });
  const backBtn = add(
    home, 'button', 24, 456, 327, 44,
    { text: '返回上一页', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 10 },
    { name: '返回按钮' },
  );
  add(home, 'list', 24, 524, 327, 176, {}, { name: '列表面板', props: { itemCount: 3, itemHeight: 48, showDivider: true } });

  // ---- 弹窗：用户协议 ----
  const agreement = page('popup', '用户协议弹窗', { width: 320, height: 240 });
  add(agreement, 'rect', 0, 0, 320, 240, { fill: '#FFFFFF', radius: 16 }, { name: '弹窗背景' });
  add(agreement, 'text', 24, 24, 272, 26, { text: '用户协议', fontSize: 18, fontWeight: 600, textAlign: 'center', color: '#1D2129' }, { name: '弹窗标题' });
  add(agreement, 'text', 24, 62, 272, 92, { text: '这里是用户协议示例文案，选中后在右侧属性面板即可修改文本、字号与颜色。', fontSize: 13, color: '#4E5969', textAlign: 'left' }, { name: '弹窗正文' });
  const disagree = add(agreement, 'button', 24, 176, 128, 40, { text: '不同意', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 8 }, { name: '不同意按钮' });
  const agree = add(agreement, 'button', 168, 176, 128, 40, { text: '同意并继续', fill: '#1677FF', radius: 8 }, { name: '同意按钮' });

  // ---- 弹窗：提示 ----
  const tip = page('popup', '提示弹窗', { width: 320, height: 200 });
  add(tip, 'rect', 0, 0, 320, 200, { fill: '#FFFFFF', radius: 16 }, { name: '弹窗背景' });
  add(tip, 'text', 24, 28, 272, 28, { text: '提示', fontSize: 18, fontWeight: 600, textAlign: 'center', color: '#1D2129' }, { name: '弹窗标题' });
  add(tip, 'text', 24, 70, 272, 44, { text: '确定要返回上一页吗？', fontSize: 14, color: '#4E5969', textAlign: 'center' }, { name: '弹窗正文' });
  const tipCancel = add(tip, 'button', 24, 132, 128, 40, { text: '取消', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 8 }, { name: '取消按钮' });
  const tipOk = add(tip, 'button', 168, 132, 128, 40, { text: '确定', fill: '#1677FF', radius: 8 }, { name: '确定按钮' });

  bind(loginBtn, { type: 'gotoPage', targetPageId: home.id });
  bind(agreementBtn, { type: 'openPopup', targetPageId: agreement.id });
  bind(nav, { type: 'goBack' });
  bind(popupBtn, { type: 'openPopup', targetPageId: tip.id });
  bind(backBtn, { type: 'goBack' });
  bind(disagree, { type: 'closePopup' });
  bind(agree, { type: 'closePopup' });
  bind(tipCancel, { type: 'closePopup' });
  bind(tipOk, { type: 'closePopup' });

  return { pages, interactions };
}

function buildWebTemplate(): TemplateSpec {
  const { pages, interactions, page, add, bind } = createTemplateHelpers('web');

  const home = page('page', '官网首页');
  add(home, 'rect', 0, 0, 1440, 900, { fill: '#FFFFFF', radius: 0 }, { name: '页面背景' });
  add(home, 'navbar', 0, 0, 1440, 64, { text: 'LX 原型', fill: '#FFFFFF' }, { name: '顶部导航', props: { showBack: false, showTitle: true } });
  add(home, 'text', 120, 168, 760, 64, { text: '快速搭建可点击的产品原型', fontSize: 44, fontWeight: 700, color: '#101828', textAlign: 'left' }, { name: '主标题' });
  add(home, 'text', 120, 244, 660, 56, { text: '拖拽组件、连接交互、本地保存，一键导出离线演示包。', fontSize: 18, color: '#475467', textAlign: 'left' }, { name: '副标题' });
  const cta = add(home, 'button', 120, 340, 168, 48, { text: '立即体验', fill: '#1677FF', radius: 8, fontSize: 16 }, { name: '主按钮' });
  const consultBtn = add(home, 'button', 308, 340, 168, 48, { text: '预约咨询', fill: '#FFFFFF', stroke: '#D0D5DD', strokeWidth: 1, color: '#344054', radius: 8, fontSize: 16 }, { name: '次按钮' });

  const features: [number, string, string][] = [
    [120, '拖拽搭建', '从组件库拖入矩形、文本、按钮等基础组件，自由摆放、缩放与对齐。'],
    [530, '交互配置', '为任意图层绑定点击交互：跳转页面、打开弹窗、关闭弹窗或返回上一页。'],
    [940, '离线演示', '导出离线 HTML 演示包，双击即可在任意浏览器中演示完整流程。'],
  ];
  for (const [x, title, desc] of features) {
    add(home, 'card', x, 468, 380, 200, { fill: '#FFFFFF', radius: 12, stroke: '#EAECF0', strokeWidth: 1 }, { name: `特性卡片·${title}` });
    add(home, 'text', x + 24, 492, 332, 26, { text: title, fontSize: 18, fontWeight: 600, color: '#101828', textAlign: 'left' }, { name: `${title}标题` });
    add(home, 'text', x + 24, 528, 332, 96, { text: desc, fontSize: 14, color: '#475467', textAlign: 'left' }, { name: `${title}说明` });
  }
  add(home, 'text', 120, 760, 1200, 20, { text: '© 2026 LX 原型工具 · 本地优先的轻量原型设计', fontSize: 13, color: '#98A2B3', textAlign: 'left' }, { name: '页脚' });

  const detail = page('page', '产品详情');
  add(detail, 'rect', 0, 0, 1440, 900, { fill: '#FFFFFF', radius: 0 }, { name: '页面背景' });
  const detailNav = add(detail, 'navbar', 0, 0, 1440, 64, { text: '产品详情', fill: '#FFFFFF' }, { name: '顶部导航' });
  add(detail, 'text', 120, 120, 600, 44, { text: '产品详情', fontSize: 32, fontWeight: 700, color: '#101828', textAlign: 'left' }, { name: '页面标题' });
  add(detail, 'text', 120, 180, 1140, 80, { text: '这里展示产品的详细介绍。可在画布中直接修改文案、替换图片，并在预览模式中验证页面跳转与返回流程。', fontSize: 16, color: '#475467', textAlign: 'left' }, { name: '介绍正文' });
  add(detail, 'list', 120, 300, 560, 260, {}, { name: '亮点列表', props: { itemCount: 5, itemHeight: 52, showDivider: true } });
  add(detail, 'card', 740, 300, 560, 260, { fill: '#FFFFFF', radius: 12, stroke: '#EAECF0', strokeWidth: 1 }, { name: '说明卡片' });
  add(detail, 'text', 764, 324, 512, 26, { text: '为什么选择我们', fontSize: 18, fontWeight: 600, color: '#101828', textAlign: 'left' }, { name: '卡片标题' });
  add(detail, 'text', 764, 360, 512, 170, { text: '本地优先，数据保存在浏览器与本地文件中；\n无需后端，导出离线演示包即可分享给客户；\n结构清晰，后续可平滑扩展到桌面端。', fontSize: 15, color: '#475467', textAlign: 'left' }, { name: '卡片正文' });
  const detailBack = add(detail, 'button', 120, 600, 160, 48, { text: '返回首页', fill: '#FFFFFF', stroke: '#D0D5DD', strokeWidth: 1, color: '#344054', radius: 8 }, { name: '返回按钮' });
  const detailConsult = add(detail, 'button', 300, 600, 160, 48, { text: '立即咨询', fill: '#1677FF', radius: 8 }, { name: '咨询按钮' });

  const consultPopup = page('popup', '咨询弹窗', { width: 480, height: 320 });
  add(consultPopup, 'rect', 0, 0, 480, 320, { fill: '#FFFFFF', radius: 12 }, { name: '弹窗背景' });
  add(consultPopup, 'text', 32, 28, 416, 28, { text: '预约咨询', fontSize: 18, fontWeight: 600, textAlign: 'center', color: '#101828' }, { name: '弹窗标题' });
  add(consultPopup, 'input', 32, 76, 416, 44, { placeholder: '请输入您的姓名' }, { name: '姓名输入框' });
  add(consultPopup, 'input', 32, 132, 416, 44, { placeholder: '请输入联系电话' }, { name: '电话输入框' });
  const consultCancel = add(consultPopup, 'button', 32, 212, 200, 44, { text: '取消', fill: '#FFFFFF', stroke: '#D0D5DD', strokeWidth: 1, color: '#344054', radius: 8 }, { name: '取消按钮' });
  const consultOk = add(consultPopup, 'button', 248, 212, 200, 44, { text: '提交', fill: '#1677FF', radius: 8 }, { name: '提交按钮' });

  bind(cta, { type: 'gotoPage', targetPageId: detail.id });
  bind(consultBtn, { type: 'openPopup', targetPageId: consultPopup.id });
  bind(detailNav, { type: 'goBack' });
  bind(detailBack, { type: 'goBack' });
  bind(detailConsult, { type: 'openPopup', targetPageId: consultPopup.id });
  bind(consultCancel, { type: 'closePopup' });
  bind(consultOk, { type: 'closePopup' });

  return { pages, interactions };
}

function buildAdminTemplate(): TemplateSpec {
  const { pages, interactions, page, add, bind } = createTemplateHelpers('admin');

  const home = page('page', '工作台');
  add(home, 'rect', 0, 0, 1280, 800, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  add(home, 'rect', 0, 0, 220, 800, { fill: '#001529', radius: 0 }, { name: '侧边栏' });
  add(home, 'text', 24, 24, 172, 28, { text: '管理后台', fontSize: 18, fontWeight: 600, color: '#FFFFFF', textAlign: 'left' }, { name: '系统名称' });
  add(home, 'text', 24, 92, 172, 22, { text: '工作台', fontSize: 14, color: '#FFFFFF', textAlign: 'left' }, { name: '菜单·工作台' });
  add(home, 'text', 24, 136, 172, 22, { text: '订单管理', fontSize: 14, color: '#A6B0C3', textAlign: 'left' }, { name: '菜单·订单管理' });
  add(home, 'text', 24, 180, 172, 22, { text: '用户管理', fontSize: 14, color: '#A6B0C3', textAlign: 'left' }, { name: '菜单·用户管理' });
  add(home, 'navbar', 220, 0, 1060, 56, { text: '工作台', fill: '#FFFFFF' }, { name: '顶部导航', props: { showBack: false, showTitle: true } });

  const kpis: [number, string, string][] = [
    [244, '今日订单', '1,286'],
    [584, '新增用户', '328'],
    [924, '销售额', '¥ 86,420'],
  ];
  for (const [x, label, value] of kpis) {
    add(home, 'rect', x, 88, 320, 112, { fill: '#FFFFFF', stroke: '#E5E6EB', strokeWidth: 1, radius: 8 }, { name: `指标卡·${label}` });
    add(home, 'text', x + 20, 104, 280, 20, { text: label, fontSize: 13, color: '#86909C', textAlign: 'left' }, { name: `${label}标签` });
    add(home, 'text', x + 20, 128, 280, 40, { text: value, fontSize: 28, fontWeight: 700, color: '#1D2129', textAlign: 'left' }, { name: `${label}数值` });
  }

  const createBtn = add(home, 'button', 244, 224, 132, 40, { text: '新建订单', fill: '#1677FF', radius: 6 }, { name: '新建订单按钮' });
  const viewBtn = add(home, 'button', 392, 224, 132, 40, { text: '查看详情', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 6 }, { name: '查看详情按钮' });
  add(home, 'list', 244, 292, 1016, 360, {}, { name: '订单列表', props: { itemCount: 6, itemHeight: 52, showDivider: true } });
  add(home, 'text', 244, 672, 1016, 20, { text: '共 128 条记录', fontSize: 12, color: '#86909C', textAlign: 'left' }, { name: '列表说明' });

  const detail = page('page', '订单详情');
  add(detail, 'rect', 0, 0, 1280, 800, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  const detailNav = add(detail, 'navbar', 0, 0, 1280, 56, { text: '订单详情', fill: '#FFFFFF' }, { name: '顶部导航' });
  add(detail, 'card', 40, 88, 1200, 224, { fill: '#FFFFFF', radius: 8, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '订单信息卡片' });
  add(detail, 'text', 64, 112, 600, 26, { text: '订单信息', fontSize: 16, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: '卡片标题' });
  add(detail, 'text', 64, 152, 1120, 22, { text: '订单编号：LX-20261223-0001      下单时间：2026-12-23 09:30', fontSize: 14, color: '#4E5969', textAlign: 'left' }, { name: '订单编号' });
  add(detail, 'text', 64, 188, 1120, 22, { text: '收货人：张三      联系电话：138****0000', fontSize: 14, color: '#4E5969', textAlign: 'left' }, { name: '收货人' });
  add(detail, 'text', 64, 224, 1120, 22, { text: '收货地址：新疆维吾尔自治区石河子市示例路 88 号', fontSize: 14, color: '#4E5969', textAlign: 'left' }, { name: '收货地址' });
  add(detail, 'text', 64, 260, 1120, 22, { text: '订单状态：待发货', fontSize: 14, color: '#4E5969', textAlign: 'left' }, { name: '订单状态' });
  add(detail, 'list', 40, 340, 1200, 276, {}, { name: '商品明细', props: { itemCount: 4, itemHeight: 56, showDivider: true } });
  const detailBack = add(detail, 'button', 40, 644, 132, 40, { text: '返回列表', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 6 }, { name: '返回按钮' });
  const detailEdit = add(detail, 'button', 188, 644, 132, 40, { text: '编辑订单', fill: '#1677FF', radius: 6 }, { name: '编辑按钮' });

  const createPopup = page('popup', '新建订单弹窗', { width: 480, height: 320 });
  add(createPopup, 'rect', 0, 0, 480, 320, { fill: '#FFFFFF', radius: 12 }, { name: '弹窗背景' });
  add(createPopup, 'text', 32, 24, 416, 28, { text: '新建订单', fontSize: 18, fontWeight: 600, textAlign: 'center', color: '#1D2129' }, { name: '弹窗标题' });
  add(createPopup, 'input', 32, 72, 416, 44, { placeholder: '请输入客户名称' }, { name: '客户名称输入框' });
  add(createPopup, 'input', 32, 128, 416, 44, { placeholder: '请输入订单金额' }, { name: '订单金额输入框' });
  add(createPopup, 'text', 32, 188, 416, 20, { text: '提交后将进入订单列表', fontSize: 12, color: '#86909C', textAlign: 'left' }, { name: '提示文案' });
  const popupCancel = add(createPopup, 'button', 32, 236, 200, 44, { text: '取消', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 6 }, { name: '取消按钮' });
  const popupOk = add(createPopup, 'button', 248, 236, 200, 44, { text: '确定', fill: '#1677FF', radius: 6 }, { name: '确定按钮' });

  bind(createBtn, { type: 'openPopup', targetPageId: createPopup.id });
  bind(viewBtn, { type: 'gotoPage', targetPageId: detail.id });
  bind(detailNav, { type: 'goBack' });
  bind(detailBack, { type: 'goBack' });
  bind(detailEdit, { type: 'openPopup', targetPageId: createPopup.id });
  bind(popupCancel, { type: 'closePopup' });
  bind(popupOk, { type: 'closePopup' });

  return { pages, interactions };
}

/**
 * 平板模板（768×1024，竖屏）：搜索栏 + 两列卡片栅格 + 底部「列表 / 最近活动」分栏。
 * 自带 gotoPage、openPopup、closePopup、goBack 四类交互，创建后可直接预览。
 */
function buildPadTemplate(): TemplateSpec {
  const { pages, interactions, page, add, bind } = createTemplateHelpers('pad');

  const home = page('page', '平板首页');
  add(home, 'rect', 0, 0, 768, 1024, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  add(home, 'navbar', 0, 0, 768, 56, { text: '工作台', fill: '#FFFFFF' }, { name: '顶部导航', props: { showBack: false, showTitle: true } });
  add(home, 'text', 32, 88, 420, 34, { text: '你好，欢迎回来', fontSize: 24, fontWeight: 700, color: '#1D2129', textAlign: 'left' }, { name: '欢迎标题' });
  add(home, 'text', 32, 126, 420, 20, { text: '这是一套 768 × 1024 的平板草图模板，可直接修改文字与卡片内容。', fontSize: 13, color: '#86909C', textAlign: 'left' }, { name: '欢迎副标题' });
  add(home, 'input', 32, 168, 480, 44, { placeholder: '搜索文档、项目或成员' }, { name: '搜索框' });
  const newDocBtn = add(home, 'button', 528, 168, 208, 44, { text: '新建文档', fill: '#1677FF', radius: 10 }, { name: '新建文档按钮' });
  const demoBtn = add(
    home, 'button', 528, 224, 208, 44,
    { text: '查看示例文档', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1677FF', radius: 10 },
    { name: '查看示例按钮' },
  );

  const cards: [number, number, string, string][] = [
    [32, 292, '产品需求', '整理功能清单与验收标准，快速组织评审。'],
    [396, 292, '设计评审', '对齐页面流程、交互细节与设备适配。'],
    [32, 492, '迭代计划', '安排版本节奏、里程碑与负责人。'],
    [396, 492, '团队周报', '汇总本周进展、风险与下周计划。'],
  ];
  cards.forEach(([x, y, title, desc], i) => {
    add(home, 'card', x, y, 340, 180, { fill: '#FFFFFF', radius: 14, stroke: '#E5E6EB', strokeWidth: 1 }, { name: `内容卡片 ${i + 1}` });
    add(home, 'text', x + 24, y + 24, 292, 26, { text: title, fontSize: 18, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: `卡片标题 ${i + 1}` });
    add(home, 'text', x + 24, y + 62, 292, 72, { text: desc, fontSize: 14, color: '#4E5969', textAlign: 'left' }, { name: `卡片描述 ${i + 1}` });
    add(home, 'text', x + 24, y + 140, 292, 18, { text: '刚刚更新', fontSize: 12, color: '#86909C', textAlign: 'left' }, { name: `卡片说明 ${i + 1}` });
  });

  add(home, 'list', 32, 700, 340, 260, {}, { name: '最近文档列表', props: { itemCount: 4, itemHeight: 56, showDivider: true } });
  add(home, 'card', 396, 700, 340, 260, { fill: '#FFFFFF', radius: 14, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '动态卡片' });
  add(home, 'text', 420, 724, 292, 26, { text: '最近活动', fontSize: 18, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: '动态标题' });
  add(home, 'text', 420, 762, 292, 168, { text: '· 李四 更新了《产品需求》\n· 王五 评论了《设计评审》\n· 赵六 新建了《团队周报》\n· 你 调整了首页卡片布局', fontSize: 14, color: '#4E5969', textAlign: 'left' }, { name: '动态内容' });
  add(home, 'text', 32, 980, 704, 20, { text: '共 4 个项目 · 数据仅保存在本机', fontSize: 12, color: '#86909C', textAlign: 'left' }, { name: '页脚说明' });

  // ---- 文档详情 ----
  const detail = page('page', '文档详情');
  add(detail, 'rect', 0, 0, 768, 1024, { fill: '#F5F7FA', radius: 0 }, { name: '页面背景' });
  const detailNav = add(detail, 'navbar', 0, 0, 768, 56, { text: '文档详情', fill: '#FFFFFF' }, { name: '顶部导航' });
  add(detail, 'text', 32, 88, 704, 34, { text: '产品需求文档', fontSize: 24, fontWeight: 700, color: '#1D2129', textAlign: 'left' }, { name: '文档标题' });
  add(detail, 'text', 32, 128, 704, 20, { text: '更新于 2026-12-23 · 负责人：李四 · 阅读时长约 5 分钟', fontSize: 13, color: '#86909C', textAlign: 'left' }, { name: '文档元信息' });
  add(detail, 'card', 32, 172, 704, 240, { fill: '#FFFFFF', radius: 14, stroke: '#E5E6EB', strokeWidth: 1 }, { name: '正文卡片' });
  add(detail, 'text', 56, 196, 656, 26, { text: '一、目标', fontSize: 16, fontWeight: 600, color: '#1D2129', textAlign: 'left' }, { name: '小节标题' });
  add(detail, 'text', 56, 232, 656, 160, { text: '本模板演示平板竖屏下的文档阅读页：顶部导航可返回上一页，正文卡片与下方列表展示内容结构。\n\n在右侧属性面板中可以修改文字、字号与颜色；也可以切换页面设备，将布局适配为手机或 PC 草图。', fontSize: 14, color: '#4E5969', textAlign: 'left' }, { name: '正文内容' });
  add(detail, 'list', 32, 436, 704, 280, {}, { name: '版本记录列表', props: { itemCount: 4, itemHeight: 60, showDivider: true } });
  const detailBack = add(detail, 'button', 32, 744, 220, 48, { text: '返回列表', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 10 }, { name: '返回按钮' });
  const detailEdit = add(detail, 'button', 272, 744, 220, 48, { text: '编辑文档', fill: '#1677FF', radius: 10 }, { name: '编辑按钮' });

  // ---- 弹窗：新建文档 ----
  const popup = page('popup', '新建文档弹窗', { width: 440, height: 320 });
  add(popup, 'rect', 0, 0, 440, 320, { fill: '#FFFFFF', radius: 14 }, { name: '弹窗背景' });
  add(popup, 'text', 32, 28, 376, 28, { text: '新建文档', fontSize: 18, fontWeight: 600, textAlign: 'center', color: '#1D2129' }, { name: '弹窗标题' });
  add(popup, 'input', 32, 76, 376, 44, { placeholder: '请输入文档标题' }, { name: '标题输入框' });
  add(popup, 'input', 32, 132, 376, 44, { placeholder: '请选择所属项目' }, { name: '项目输入框' });
  add(popup, 'text', 32, 188, 376, 20, { text: '创建后可继续邀请成员协作', fontSize: 12, color: '#86909C', textAlign: 'left' }, { name: '提示文案' });
  const popupCancel = add(popup, 'button', 32, 232, 180, 44, { text: '取消', fill: '#FFFFFF', stroke: '#D9D9D9', strokeWidth: 1, color: '#1D2129', radius: 8 }, { name: '取消按钮' });
  const popupOk = add(popup, 'button', 228, 232, 180, 44, { text: '创建', fill: '#1677FF', radius: 8 }, { name: '创建按钮' });

  bind(newDocBtn, { type: 'openPopup', targetPageId: popup.id });
  bind(demoBtn, { type: 'gotoPage', targetPageId: detail.id });
  bind(detailNav, { type: 'goBack' });
  bind(detailBack, { type: 'goBack' });
  bind(detailEdit, { type: 'openPopup', targetPageId: popup.id });
  bind(popupCancel, { type: 'closePopup' });
  bind(popupOk, { type: 'closePopup' });

  return { pages, interactions };
}

export function buildTemplateSpec(artboardType: ArtboardType): TemplateSpec {
  switch (artboardType) {
    case 'mobile':
      return buildMobileTemplate();
    case 'pad':
      return buildPadTemplate();
    case 'web':
      return buildWebTemplate();
    case 'admin':
      return buildAdminTemplate();
  }
}

/** 新建模板项目：带可用示例页面与交互，创建后可直接预览。 */
export function createTemplateProjectFile(name: string, artboardType: ArtboardType, styleMode: StyleMode = 'hifi'): ProjectFile {
  const spec = buildTemplateSpec(artboardType);
  const now = new Date().toISOString();
  const project: Project = {
    id: createId('prj'),
    name: name.trim() || '未命名项目',
    artboardType,
    styleMode,
    createdAt: now,
    updatedAt: now,
    pages: spec.pages,
    folders: [],
    interactions: spec.interactions,
  };
  return wrapProjectFile(project);
}