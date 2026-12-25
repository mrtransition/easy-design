import { COMPONENT_CATALOG } from '../../components/catalog';
import { categoryOf, chartTypeLabel, numberSeries, resolveChartOption, seriesOf } from '../../components/renderers/chartOption';
// 脑图 / 流程图 / 泳道图为辅助设计工具，不属于最终 UI 内容，整体不参与 AI 提示词导出（ADR-005）
import { isAuxDiagram } from '../../components/renderers/diagram/diagramDsl';
import { folderPathOf } from '../../domain/folderTree';
import { itemLabelAt } from '../../domain/items';
import { DEVICE_LABELS, deviceOfPage } from '../../domain/responsive';
import { THEME_FONTS, THEME_SHAPES, schemeFromSeed, themeOf } from '../../domain/theme';
import { tokensOf } from '../../domain/tokens';
import type { Action, Layer, Page, Project, ProjectFile } from '../../domain/types';

export type PromptLang = 'zh' | 'en';
export type PromptPlatform = 'web' | 'mobile';
export type PromptScope = 'page' | 'project';

export interface PromptOptions {
  lang: PromptLang;
  platform: PromptPlatform;
  scope: PromptScope;
  pageId?: string;
}

const ACTION_ZH: Record<Action['type'], string> = {
  gotoPage: '跳转到页面',
  openPopup: '打开弹窗',
  closePopup: '关闭弹窗',
  goBack: '返回上一页',
};

const ACTION_EN: Record<Action['type'], string> = {
  gotoPage: 'navigate to page',
  openPopup: 'open popup',
  closePopup: 'close popup',
  goBack: 'go back',
};

const TRANSITION_ZH: Record<string, string> = {
  none: '无动画',
  'slide-left': '向左滑入',
  'slide-right': '向右滑入',
  'slide-up': '向上滑入',
  'slide-down': '向下滑入',
  fade: '淡入',
  zoom: '放大淡入',
};

const TRANSITION_EN: Record<string, string> = {
  none: 'none',
  'slide-left': 'slide in from right',
  'slide-right': 'slide in from left',
  'slide-up': 'slide in from bottom',
  'slide-down': 'slide in from top',
  fade: 'fade in',
  zoom: 'zoom in',
};

const TECH_ZH: Record<PromptPlatform, string> = {
  web: 'React + TypeScript + Tailwind CSS，桌面优先，最小宽度 1024px',
  mobile: 'React Native 或移动端 H5（React + TypeScript + Tailwind CSS），触摸优先，适配 375–430px 宽度',
};

const TECH_EN: Record<PromptPlatform, string> = {
  web: 'React + TypeScript + Tailwind CSS, desktop-first, min width 1024px',
  mobile: 'React Native or mobile H5 (React + TypeScript + Tailwind CSS), touch-first, 375–430px width',
};

function textOf(layer: Layer): string {
  const t = layer.style.text ?? layer.style.placeholder;
  if (t) return t;
  const labels = layer.props.labels;
  if (typeof labels === 'string' && labels.trim()) return labels.trim();
  if (Array.isArray(labels)) return labels.filter((v) => typeof v === 'string').join(' / ');
  return '';
}

/** props 里的列表值（逗号分隔字符串或数组）→ 展示用数组 */
function listOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string' && !!v.trim());
  if (typeof value === 'string' && value.trim()) {
    return value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function numOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * 组件属性摘要（schema 1.2）：把各组件的关键 props（行列、表头、选项、数值、状态等）
 * 翻译成 AI 可直接实现的描述，避免「只有位置没有内容」的提示词。
 */
function propsSummaryOf(layer: Layer, lang: PromptLang): string {
  const zh = lang === 'zh';
  const p = layer.props;
  const out: string[] = [];
  const push = (v: string | null | undefined): void => {
    if (v) out.push(v);
  };
  const quotedList = (v: unknown): string | null => {
    const items = listOf(v);
    return items.length > 0 ? items.join(zh ? ' / ' : ', ') : null;
  };
  const flag = (key: string, zhText: string, enText: string): void => {
    if (p[key] === true) push(zh ? zhText : enText);
  };

  switch (layer.type) {
    case 'table':
      push(zh ? `${numOf(p.rows) ?? 4} 行 × ${numOf(p.columns) ?? 3} 列` : `${numOf(p.rows) ?? 4} rows × ${numOf(p.columns) ?? 3} cols`);
      push(quotedList(p.headers) ? (zh ? `表头「${quotedList(p.headers)}」` : `headers [${quotedList(p.headers)}]`) : quotedList(p.labels) ? (zh ? `表头「${quotedList(p.labels)}」` : `headers [${quotedList(p.labels)}]`) : null);
      push(quotedList(p.actions) ? (zh ? `操作列「${quotedList(p.actions)}」` : `actions [${quotedList(p.actions)}]`) : null);
      break;
    case 'list':
      push(zh ? `${numOf(p.itemCount) ?? 4} 项，每项高 ${numOf(p.itemHeight) ?? 44}` : `${numOf(p.itemCount) ?? 4} items, item height ${numOf(p.itemHeight) ?? 44}`);
      push(quotedList(p.labels) ? (zh ? `条目「${quotedList(p.labels)}」` : `items [${quotedList(p.labels)}]`) : null);
      flag('showDivider', '带分割线', 'dividers');
      break;
    case 'tabs':
    case 'bottomTab':
      push(zh ? `${numOf(p.items) ?? 3} 个标签` : `${numOf(p.items) ?? 3} tabs`);
      push(quotedList(p.labels) ? (zh ? `标签「${quotedList(p.labels)}」` : `tabs [${quotedList(p.labels)}]`) : null);
      push(numOf(p.activeIndex) !== null ? (zh ? `选中第 ${((numOf(p.activeIndex) ?? 0) + 1)} 个` : `active #${(numOf(p.activeIndex) ?? 0) + 1}`) : null);
      break;
    case 'select':
      push(quotedList(p.labels) ? (zh ? `选项「${quotedList(p.labels)}」` : `options [${quotedList(p.labels)}]`) : null);
      push(numOf(p.selectedIndex) !== null ? (zh ? `默认选中第 ${(numOf(p.selectedIndex) ?? 0) + 1} 项` : `selected #${(numOf(p.selectedIndex) ?? 0) + 1}`) : null);
      flag('disabled', '禁用', 'disabled');
      flag('error', '错误态', 'error');
      break;
    case 'steps':
      push(quotedList(p.labels) ? (zh ? `步骤「${quotedList(p.labels)}」` : `steps [${quotedList(p.labels)}]`) : null);
      push(numOf(p.current) !== null ? (zh ? `当前第 ${numOf(p.current)} 步` : `current step ${numOf(p.current)}`) : null);
      break;
    case 'timeline':
      push(quotedList(p.labels) ? (zh ? `事件「${quotedList(p.labels)}」` : `events [${quotedList(p.labels)}]`) : null);
      break;
    case 'breadcrumb':
      push(quotedList(p.labels) ? (zh ? `路径「${quotedList(p.labels)}」` : `path [${quotedList(p.labels)}]`) : null);
      break;
    case 'pagination':
      push(zh ? `第 ${numOf(p.current) ?? 1} / ${numOf(p.total) ?? 10} 页` : `page ${numOf(p.current) ?? 1} of ${numOf(p.total) ?? 10}`);
      break;
    case 'sidebar':
      push(typeof p.title === 'string' && p.title ? (zh ? `标题「${p.title}」` : `title "${p.title}"`) : null);
      push(quotedList(p.labels) ? (zh ? `菜单「${quotedList(p.labels)}」` : `menus [${quotedList(p.labels)}]`) : null);
      push(numOf(p.activeIndex) !== null ? (zh ? `选中第 ${(numOf(p.activeIndex) ?? 0) + 1} 项` : `active #${(numOf(p.activeIndex) ?? 0) + 1}`) : null);
      break;
    case 'stats':
      push(typeof p.label === 'string' ? (zh ? `指标「${p.label}」=${p.value ?? '0'}` : `${p.label} = ${p.value ?? '0'}`) : null);
      break;
    case 'progress':
      push(zh ? `进度 ${numOf(p.percent) ?? 60}%` : `${numOf(p.percent) ?? 60}%`);
      break;
    case 'waveProgress':
      push(zh ? `进度 ${numOf(p.value) ?? 60}%，${p.shape === 'circular' ? '圆形' : '线性'}` : `${numOf(p.value) ?? 60}%, ${p.shape === 'circular' ? 'circular' : 'linear'}`);
      break;
    case 'rate':
      push(zh ? `${numOf(p.value) ?? 3} / ${numOf(p.max) ?? 5} 分` : `${numOf(p.value) ?? 3}/${numOf(p.max) ?? 5}`);
      break;
    case 'slider':
      push(zh ? `滑块值 ${numOf(p.value) ?? 50}` : `value ${numOf(p.value) ?? 50}`);
      break;
    case 'switch':
    case 'checkbox':
      push(p.checked === true ? (zh ? '选中' : 'checked') : p.checked === false ? (zh ? '未选中' : 'unchecked') : null);
      flag('disabled', '禁用', 'disabled');
      break;
    case 'radio':
      push(p.checked === true ? (zh ? '选中' : 'checked') : null);
      flag('disabled', '禁用', 'disabled');
      break;
    case 'button':
      flag('disabled', '禁用', 'disabled');
      flag('loading', '加载中', 'loading');
      break;
    case 'input':
    case 'textarea':
    case 'date':
    case 'number':
    case 'search':
      flag('disabled', '禁用', 'disabled');
      flag('error', '错误态', 'error');
      break;
    case 'navbar':
      push(p.showBack !== false ? (zh ? '带返回箭头' : 'with back arrow') : zh ? '无返回箭头' : 'no back arrow');
      push(p.showTitle !== false ? null : zh ? '隐藏标题' : 'title hidden');
      break;
    case 'modal':
      push(typeof p.title === 'string' ? (zh ? `标题「${p.title}」` : `title "${p.title}"`) : null);
      push(typeof p.content === 'string' ? (zh ? `内容「${p.content}」` : `content "${p.content}"`) : null);
      push(typeof p.confirmText === 'string' || typeof p.cancelText === 'string' ? (zh ? `按钮「${p.confirmText ?? '确定'} / ${p.cancelText ?? '取消'}」` : `buttons "${p.confirmText ?? 'OK'} / ${p.cancelText ?? 'Cancel'}"`) : null);
      push(p.open === false ? (zh ? '默认关闭' : 'closed by default') : null);
      break;
    case 'alert':
      push(typeof p.type === 'string' ? (zh ? `类型 ${p.type}` : `type ${p.type}`) : null);
      push(typeof p.title === 'string' ? (zh ? `标题「${p.title}」` : `title "${p.title}"`) : null);
      break;
    case 'collapse':
      push(typeof p.title === 'string' ? (zh ? `标题「${p.title}」` : `title "${p.title}"`) : null);
      push(p.expanded === false ? (zh ? '默认收起' : 'collapsed by default') : zh ? '默认展开' : 'expanded by default');
      break;
    case 'carousel':
      push(zh ? `${numOf(p.slides) ?? 3} 张轮播` : `${numOf(p.slides) ?? 3} slides`);
      push(quotedList(p.labels) ? (zh ? `内容「${quotedList(p.labels)}」` : `slides [${quotedList(p.labels)}]`) : null);
      break;
    case 'tree':
      push(zh ? `${numOf(p.depth) ?? 2} 级树` : `depth ${numOf(p.depth) ?? 2}`);
      push(quotedList(p.labels) ? (zh ? `节点「${quotedList(p.labels)}」` : `nodes [${quotedList(p.labels)}]`) : null);
      break;
    case 'badge':
      push(numOf(p.count) !== null ? (zh ? `数值 ${numOf(p.count)}` : `count ${numOf(p.count)}`) : null);
      flag('dot', '仅红点', 'dot only');
      break;
    case 'avatar':
      push(typeof p.initial === 'string' ? (zh ? `头像字「${p.initial}」` : `initial "${p.initial}"`) : null);
      break;
    case 'icon':
      push(typeof p.name === 'string' ? (zh ? `图标 ${p.name}` : `icon ${p.name}`) : null);
      push(typeof p.state === 'string' && p.state !== 'default' ? (zh ? `状态 ${p.state}` : `state ${p.state}`) : null);
      break;
    case 'skeleton':
      push(zh ? `${numOf(p.rows) ?? 3} 行占位` : `${numOf(p.rows) ?? 3} rows`);
      break;
    case 'chart': {
      const resolved = resolveChartOption(layer);
      push(zh ? `ECharts 图表类型：${chartTypeLabel(resolved.type)}（${resolved.type}）` : `ECharts ${chartTypeLabel(resolved.type)} (${resolved.type})`);
      push(typeof p.title === 'string' && p.title.trim() ? (zh ? `标题「${p.title.trim()}」` : `title "${p.title.trim()}"`) : null);
      push(p.legend !== false ? (zh ? '显示图例' : 'legend on') : null);
      const series = seriesOf(resolved.option);
      const cats = categoryOf(resolved.option);
      const dataCount = numberSeries(series[0]?.data).length;
      push(zh ? `${series.length} 个系列、${dataCount} 个数据点` : `${series.length} series, ${dataCount} data points`);
      push(cats.length > 0 ? (zh ? `维度「${cats.join(zh ? ' / ' : ', ')}」` : `categories [${cats.join(', ')}]`) : null);
      push(
        resolved.custom
          ? zh
            ? '已合并自定义 option JSON（完整内容见 HTML 草图的 data-echarts-option 属性，可用 ECharts 直接还原）'
            : 'custom option JSON merged (full option in data-echarts-option attribute of the HTML sketch, ready for ECharts)'
          : null,
      );
      break;
    }
    case 'upload':
    case 'empty':
    case 'tooltip':
    case 'tag':
      break;
    default:
      break;
  }

  return out.length > 0 ? out.join(zh ? '，' : ', ') : '';
}

function layerLine(layer: Layer, lang: PromptLang): string {
  const label = COMPONENT_CATALOG[layer.type]?.label ?? layer.type;
  const propsSummary = layer.type === 'group' ? '' : propsSummaryOf(layer, lang);
  // 属性摘要已覆盖列表类内容时，不再重复输出 props.labels 作为「文案」
  const hasOwnText = !!(layer.style.text ?? layer.style.placeholder);
  const text = hasOwnText || !propsSummary ? textOf(layer) : '';
  const group =
    layer.type === 'group'
      ? ` · ${lang === 'zh' ? '成员' : 'members'} ${Math.max(0, pageChildCount(layer))}`
      : '';
  const pos = `x=${Math.round(layer.x)}, y=${Math.round(layer.y)}, ${Math.round(layer.width)}×${Math.round(layer.height)}`;
  const flags = [
    layer.locked ? (lang === 'zh' ? '锁定' : 'locked') : '',
    !layer.visible ? (lang === 'zh' ? '隐藏' : 'hidden') : '',
    layer.states?.loading ? (lang === 'zh' ? '加载态' : 'loading') : '',
  ]
    .filter(Boolean)
    .join(',');
  if (lang === 'zh') {
    return `- ${label}「${layer.name}」（${layer.type}）${text ? ` 文案「${text}」` : ''}${propsSummary ? ` · 属性：${propsSummary}` : ''} · ${pos}${group}${flags ? ` · ${flags}` : ''}`;
  }
  return `- ${label} "${layer.name}" (${layer.type})${text ? ` text "${text}"` : ''}${propsSummary ? ` · props: ${propsSummary}` : ''} · ${pos}${group}${flags ? ` · ${flags}` : ''}`;
}

function pageChildCount(layer: Layer): number {
  return Array.isArray(layer.props.childrenIds) ? (layer.props.childrenIds as string[]).length : 0;
}

function pageLabel(page: Page, project: Project): string {
  return page.kind === 'popup' ? '弹窗' : DEVICE_LABELS[deviceOfPage(page, project)];
}

function interactionLines(project: Project, page: Page, lang: PromptLang): string[] {
  const ids = new Set(page.layers.map((l) => l.id));
  const names = new Map(page.layers.map((l) => [l.id, l.name]));
  const layers = new Map(page.layers.map((l) => [l.id, l]));
  const pageName = (id: string | undefined): string => project.pages.find((p) => p.id === id)?.name ?? '?';
  const out: string[] = [];
  for (const it of project.interactions) {
    if (!ids.has(it.sourceLayerId)) continue;
    const source = names.get(it.sourceLayerId) ?? it.sourceLayerId;
    const layer = layers.get(it.sourceLayerId);
    const item = it.itemIndex !== undefined && layer ? itemLabelAt(layer, it.itemIndex) : '';
    const a = it.action;
    const target = a.type === 'gotoPage' || a.type === 'openPopup' || a.type === 'closePopup' ? pageName(a.targetPageId) : '';
    const actionText = lang === 'zh' ? ACTION_ZH[a.type] : ACTION_EN[a.type];
    const tr =
      it.transition && it.transition !== 'none'
        ? ` (${lang === 'zh' ? TRANSITION_ZH[it.transition] : TRANSITION_EN[it.transition]})`
        : '';
    out.push(
      lang === 'zh'
        ? `- 点击「${source}」${item ? `条目「${item}」` : ''}→ ${actionText}${target ? `「${target}」` : ''}${tr}`
        : `- Click "${source}"${item ? ` item "${item}"` : ''} -> ${actionText}${target ? ` "${target}"` : ''}${tr}`,
    );
  }
  const swipes = page.swipeInteractions ?? {};
  for (const dir of ['left', 'right', 'up', 'down'] as const) {
    const target = swipes[dir];
    if (!target) continue;
    out.push(
      lang === 'zh'
        ? `- 页面级${dir === 'left' ? '左' : dir === 'right' ? '右' : dir === 'up' ? '上' : '下'}滑 → 跳转「${pageName(target)}」`
        : `- Page swipe ${dir} -> navigate to "${pageName(target)}"`,
    );
  }
  return out;
}

function themeLines(file: ProjectFile, lang: PromptLang): string[] {
  const project = file.project;
  const theme = themeOf(project);
  const tokens = tokensOf(project);
  const palette = schemeFromSeed(theme.seed, { dark: theme.mode === 'dark', contrast: theme.contrast });
  const shape = THEME_SHAPES.find((s) => s.value === theme.shape);
  const font = THEME_FONTS.find((f) => f.value === theme.font);
  if (lang === 'zh') {
    return [
      `- 风格：${project.styleMode === 'lofi' ? '线框草图' : '高保真'}；M3 主题种子色 ${theme.seed}，${theme.mode === 'dark' ? '深色' : '浅色'}，对比度 ${theme.contrast}`,
      `- 形状档位：${shape?.label ?? theme.shape}；字体：${font?.label ?? theme.font}；动效：${theme.motion}`,
      `- 关键色：主色 ${palette.primary} / 次色 ${palette.secondary} / 第三色 ${palette.tertiary} / 表面 ${palette.surface} / 描边 ${palette.outline}`,
      `- 圆角 Token：sm ${tokens.radius.sm}px / md ${tokens.radius.md}px / lg ${tokens.radius.lg}px；字号：${tokens.fontSize.sm}/${tokens.fontSize.md}/${tokens.fontSize.lg}px`,
    ];
  }
  return [
    `- Style: ${project.styleMode === 'lofi' ? 'lo-fi wireframe' : 'high fidelity'}; M3 seed ${theme.seed}, ${theme.mode}, contrast ${theme.contrast}`,
    `- Shape: ${theme.shape}; font: ${theme.font}; motion: ${theme.motion}`,
    `- Key colors: primary ${palette.primary} / secondary ${palette.secondary} / tertiary ${palette.tertiary} / surface ${palette.surface} / outline ${palette.outline}`,
    `- Radius tokens: sm ${tokens.radius.sm}px / md ${tokens.radius.md}px / lg ${tokens.radius.lg}px; type scale: ${tokens.fontSize.sm}/${tokens.fontSize.md}/${tokens.fontSize.lg}px`,
  ];
}

function pageSection(project: Project, page: Page, index: number, lang: PromptLang): string[] {
  const lines: string[] = [];
  const top = page.layers.filter((l) => !l.parentId).slice().reverse();
  const folderPath = folderPathOf(project, page.id);
  const pathZh = folderPath.length > 0 ? `（位于 ${folderPath.join(' / ')}）` : '';
  const pathEn = folderPath.length > 0 ? ` (in ${folderPath.join(' / ')})` : '';
  if (lang === 'zh') {
    lines.push(`### 页面 ${index + 1}：${page.name}${pathZh}（${pageLabel(page, project)} ${page.artboard.width}×${page.artboard.height}，${page.kind === 'popup' ? '弹窗' : '页面'}）`);
    lines.push('布局结构（按 z 序从上到下）：');
  } else {
    lines.push(`### Page ${index + 1}: ${page.name}${pathEn} (${page.kind === 'popup' ? 'popup' : pageLabel(page, project)} ${page.artboard.width}×${page.artboard.height})`);
    lines.push('Layout (top to bottom):');
  }
  if (top.length === 0) lines.push(lang === 'zh' ? '- 空页面' : '- Empty page');
  for (const layer of top) {
    // 辅助设计图（脑图 / 流程图 / 泳道图）不作为页面内容输出
    if (layer.type === 'group' || isAuxDiagram(layer.type)) continue;
    lines.push(layerLine(layer, lang));
  }
  const groups = page.layers.filter((l) => l.type === 'group');
  if (groups.length > 0) {
    lines.push(lang === 'zh' ? '编组：' : 'Groups:');
    for (const group of groups) {
      lines.push(`- ${group.name}${layerLine(group, lang).slice(1)}`);
      const children = Array.isArray(group.props.childrenIds) ? (group.props.childrenIds as string[]) : [];
      for (const id of children) {
        const child = page.layers.find((l) => l.id === id);
        if (child && !isAuxDiagram(child.type)) lines.push(`  ${layerLine(child, lang)}`);
      }
    }
  }
  const flows = interactionLines(project, page, lang);
  lines.push(lang === 'zh' ? '交互逻辑：' : 'Interactions:');
  lines.push(...(flows.length > 0 ? flows : [lang === 'zh' ? '- 无' : '- none']));
  return lines;
}

/**
 * 生成本地 AI 提示词（纯前端、零网络请求）：
 * 五段式「页面概述 → 布局结构 → 组件明细 → 交互逻辑 → 设计规范」，支持中英文与 Web / 移动端技术栈。
 */
export function buildAiPrompt(file: ProjectFile, opts: PromptOptions): string {
  const project = file.project;
  const selectedPages =
    opts.scope === 'page'
      ? project.pages.filter((p) => p.id === opts.pageId || (!opts.pageId && p.id === project.pages[0]?.id))
      : project.pages;
  const pages = selectedPages.length > 0 ? selectedPages : project.pages.slice(0, 1);
  const lang = opts.lang;
  const lines: string[] = [];

  if (lang === 'zh') {
    lines.push(`请根据以下原型草图描述，生成可运行的${opts.platform === 'web' ? ' Web ' : '移动端 '}前端界面。`);
    lines.push(`技术栈：${TECH_ZH[opts.platform]}。`);
    lines.push('要求：还原信息层级、布局比例与交互流程；颜色、圆角、字号按「设计规范」实现；交互按「交互逻辑」实现。');
    lines.push('');
    lines.push('## 一、页面概述');
  } else {
    lines.push(`Build a runnable ${opts.platform === 'web' ? 'web' : 'mobile'} UI from the prototype description below.`);
    lines.push(`Tech stack: ${TECH_EN[opts.platform]}.`);
    lines.push('Requirements: preserve hierarchy, layout proportions and flows; apply the design tokens in "Design spec"; implement "Interactions".');
    lines.push('');
    lines.push('## 1. Overview');
  }

  if (lang === 'zh') {
    lines.push(`- 项目：${project.name}；共 ${project.pages.filter((p) => p.kind === 'page').length} 个页面、${project.pages.filter((p) => p.kind === 'popup').length} 个弹窗`);
    for (const p of pages) {
      lines.push(`- ${p.name}：${pageLabel(p, project)} ${p.artboard.width}×${p.artboard.height}，${p.layers.filter((l) => !isAuxDiagram(l.type)).length} 个图层`);
    }
    lines.push('');
    lines.push('## 二、布局结构');
  } else {
    lines.push(`- Project: ${project.name}; ${project.pages.filter((p) => p.kind === 'page').length} pages, ${project.pages.filter((p) => p.kind === 'popup').length} popups`);
    for (const p of pages) {
      lines.push(`- ${p.name}: ${pageLabel(p, project)} ${p.artboard.width}×${p.artboard.height}, ${p.layers.filter((l) => !isAuxDiagram(l.type)).length} layers`);
    }
    lines.push('');
    lines.push('## 2. Layout');
  }

  pages.forEach((page, i) => {
    lines.push(...pageSection(project, page, i, lang));
    lines.push('');
  });

  lines.push(lang === 'zh' ? '## 三、组件明细' : '## 3. Component details');
  const counts = new Map<string, number>();
  for (const page of pages)
    for (const layer of page.layers) {
      if (isAuxDiagram(layer.type)) continue;
      counts.set(layer.type, (counts.get(layer.type) ?? 0) + 1);
    }
  for (const [type, count] of counts) {
    const label = COMPONENT_CATALOG[type as keyof typeof COMPONENT_CATALOG]?.label ?? type;
    lines.push(lang === 'zh' ? `- ${label}（${type}）× ${count}` : `- ${label} (${type}) × ${count}`);
  }
  lines.push('');

  lines.push(lang === 'zh' ? '## 四、交互逻辑' : '## 4. Interactions');
  const allFlows: string[] = [];
  for (const page of pages) allFlows.push(...interactionLines(project, page, lang));
  lines.push(...(allFlows.length > 0 ? allFlows : [lang === 'zh' ? '- 无' : '- none']));
  lines.push('');

  lines.push(lang === 'zh' ? '## 五、设计规范' : '## 5. Design spec');
  lines.push(...themeLines(file, lang));
  lines.push(
    lang === 'zh'
      ? '- 间距按 8dp 栅格；触控热区不小于 44×44；文本对比度符合 WCAG AA。'
      : '- Spacing on an 8dp grid; touch targets ≥ 44×44; text contrast meets WCAG AA.',
  );

  return lines.join('\n');
}

export function promptFileName(projectName: string, scope: PromptScope, date: Date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10).replace(/-/g, '');
  const safe = projectName.replace(/[\\/:*?"<>|\s]+/g, '_');
  return `${safe || '原型'}-${scope === 'page' ? '当前页' : '全项目'}-AI提示词-${stamp}.md`;
}
