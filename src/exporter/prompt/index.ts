import { COMPONENT_CATALOG } from '../../components/catalog';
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

function layerLine(layer: Layer, lang: PromptLang): string {
  const label = COMPONENT_CATALOG[layer.type]?.label ?? layer.type;
  const text = textOf(layer);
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
    return `- ${label}「${layer.name}」（${layer.type}）${text ? ` 文案「${text}」` : ''} · ${pos}${group}${flags ? ` · ${flags}` : ''}`;
  }
  return `- ${label} "${layer.name}" (${layer.type})${text ? ` text "${text}"` : ''} · ${pos}${group}${flags ? ` · ${flags}` : ''}`;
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
  const pageName = (id: string | undefined): string => project.pages.find((p) => p.id === id)?.name ?? '?';
  const out: string[] = [];
  for (const it of project.interactions) {
    if (!ids.has(it.sourceLayerId)) continue;
    const source = names.get(it.sourceLayerId) ?? it.sourceLayerId;
    const a = it.action;
    const target = a.type === 'gotoPage' || a.type === 'openPopup' || a.type === 'closePopup' ? pageName(a.targetPageId) : '';
    const actionText = lang === 'zh' ? ACTION_ZH[a.type] : ACTION_EN[a.type];
    const tr =
      it.transition && it.transition !== 'none'
        ? ` (${lang === 'zh' ? TRANSITION_ZH[it.transition] : TRANSITION_EN[it.transition]})`
        : '';
    out.push(
      lang === 'zh'
        ? `- 点击「${source}」→ ${actionText}${target ? `「${target}」` : ''}${tr}`
        : `- Click "${source}" -> ${actionText}${target ? ` "${target}"` : ''}${tr}`,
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
  if (lang === 'zh') {
    lines.push(`### 页面 ${index + 1}：${page.name}（${pageLabel(page, project)} ${page.artboard.width}×${page.artboard.height}，${page.kind === 'popup' ? '弹窗' : '页面'}）`);
    lines.push('布局结构（按 z 序从上到下）：');
  } else {
    lines.push(`### Page ${index + 1}: ${page.name} (${page.kind === 'popup' ? 'popup' : pageLabel(page, project)} ${page.artboard.width}×${page.artboard.height})`);
    lines.push('Layout (top to bottom):');
  }
  if (top.length === 0) lines.push(lang === 'zh' ? '- 空页面' : '- Empty page');
  for (const layer of top) {
    if (layer.type === 'group') continue;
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
        if (child) lines.push(`  ${layerLine(child, lang)}`);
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
      lines.push(`- ${p.name}：${pageLabel(p, project)} ${p.artboard.width}×${p.artboard.height}，${p.layers.length} 个图层`);
    }
    lines.push('');
    lines.push('## 二、布局结构');
  } else {
    lines.push(`- Project: ${project.name}; ${project.pages.filter((p) => p.kind === 'page').length} pages, ${project.pages.filter((p) => p.kind === 'popup').length} popups`);
    for (const p of pages) {
      lines.push(`- ${p.name}: ${pageLabel(p, project)} ${p.artboard.width}×${p.artboard.height}, ${p.layers.length} layers`);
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
  for (const page of pages) for (const layer of page.layers) counts.set(layer.type, (counts.get(layer.type) ?? 0) + 1);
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
