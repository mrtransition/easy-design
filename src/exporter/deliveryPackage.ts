import { strToU8, zipSync } from 'fflate';
import { deviceOfPage, DEVICE_LABELS } from '../domain/responsive';
import type { Action, Project, ProjectFile } from '../domain/types';
import { buildHtmlSketch } from './htmlSketch';
import { assertWithinSizeLimit, dateStamp, sanitizeFileName } from './lproto';
import { buildAiPrompt, type PromptLang, type PromptScope } from './prompt';

export interface DeliveryPackageResult {
  bytes: Uint8Array;
  fileName: string;
}

/** 一键交付包体积上限（与 .lproto 一致 50MB） */
export const DELIVERY_MAX_BYTES = 50 * 1024 * 1024;

function pageName(project: Project, id: string | undefined): string {
  return project.pages.find((p) => p.id === id)?.name ?? '（已不存在的页面）';
}

function actionLine(action: Action, project: Project, lang: 'zh' | 'en'): string {
  const nameOf = (id: string | undefined): string => pageName(project, id);
  if (lang === 'zh') {
    switch (action.type) {
      case 'gotoPage':
        return `跳转到页面「${nameOf(action.targetPageId)}」`;
      case 'openPopup':
        return `打开弹窗「${nameOf(action.targetPageId)}」`;
      case 'closePopup':
        return action.targetPageId ? `关闭弹窗「${nameOf(action.targetPageId)}」` : '关闭栈顶弹窗';
      case 'goBack':
        return '返回上一页';
    }
  }
  switch (action.type) {
    case 'gotoPage':
      return `navigate to page "${nameOf(action.targetPageId)}"`;
    case 'openPopup':
      return `open popup "${nameOf(action.targetPageId)}"`;
    case 'closePopup':
      return action.targetPageId ? `close popup "${nameOf(action.targetPageId)}"` : 'close top popup';
    case 'goBack':
      return 'go back';
  }
}

/**
 * 交互说明（纯文本 Markdown）：按页面分组列出全部点击 / 条目级 / 滑动交互，
 * 供人工评审或开发同学快速理解流程，不依赖 AI。
 */
export function buildInteractionNotes(file: ProjectFile, lang: PromptLang = 'zh'): string {
  const project = file.project;
  const zh = lang === 'zh';
  const lines: string[] = [];
  lines.push(zh ? '# 交互说明' : '# Interactions');
  lines.push('');
  lines.push(
    zh
      ? `项目：${project.name} · 共 ${project.pages.filter((p) => p.kind === 'page').length} 个页面、${project.pages.filter((p) => p.kind === 'popup').length} 个弹窗`
      : `Project: ${project.name} · ${project.pages.filter((p) => p.kind === 'page').length} pages, ${project.pages.filter((p) => p.kind === 'popup').length} popups`,
  );
  lines.push('');
  const pages = [...project.pages.filter((p) => p.kind === 'page'), ...project.pages.filter((p) => p.kind === 'popup')];
  for (const page of pages) {
    const layerIds = new Set(page.layers.map((l) => l.id));
    const layerName = new Map(page.layers.map((l) => [l.id, l.name]));
    const flows = project.interactions
      .filter((it) => layerIds.has(it.sourceLayerId))
      .map((it) => {
        const source = layerName.get(it.sourceLayerId) ?? it.sourceLayerId;
        const target = actionLine(it.action, project, lang);
        return zh ? `- 点击「${source}」→ ${target}` : `- Click "${source}" -> ${target}`;
      });
    for (const dir of (['left', 'right', 'up', 'down'] as const)) {
      const target = page.swipeInteractions?.[dir];
      if (!target) continue;
      const dirZh = dir === 'left' ? '左滑' : dir === 'right' ? '右滑' : dir === 'up' ? '上滑' : '下滑';
      flows.push(zh ? `- 页面级${dirZh} → 跳转到「${pageName(project, target)}」` : `- Page swipe ${dir} -> navigate to "${pageName(project, target)}"`);
    }
    if (flows.length === 0) continue;
    const label = page.kind === 'popup' ? (zh ? '弹窗' : 'Popup') : DEVICE_LABELS[deviceOfPage(page, project)];
    lines.push(zh ? `## ${page.name}（${label}）` : `## ${page.name} (${label})`);
    lines.push(...flows);
    lines.push('');
  }
  if (lines.length <= 3) {
    lines.push(zh ? '本项目暂无配置交互。' : 'No interactions configured in this project.');
  }
  return lines.join('\n');
}

function buildReadme(project: Project, exportedAt: Date, lang: PromptLang = 'zh'): string {
  const zh = lang === 'zh';
  const date = exportedAt.toISOString();
  const pages = project.pages.filter((p) => p.kind === 'page').length;
  const popups = project.pages.filter((p) => p.kind === 'popup').length;
  const deviceSummary = Array.from(
    new Set(project.pages.filter((p) => p.kind === 'page').map((p) => DEVICE_LABELS[deviceOfPage(p, project)])),
  ).join('、');
  if (zh) {
    return [
      `# ${project.name} · 原型交付包`,
      '',
      `- 导出时间：${date}`,
      `- 页面：${pages} 个 / 弹窗：${popups} 个${deviceSummary ? ` / 涉及设备：${deviceSummary}` : ''}`,
      '',
      '## 文件说明',
      '',
      '- `草图.html`：静态 HTML 草图（零脚本），包含全部页面与设备外壳，可直接截图或交给 AI 做高保真还原。',
      '- `AI提示词-中文.md`：五段式中文提示词，可直接投喂给 AI 生成高保真代码。',
      '- `AI提示词-英文.md`：五段式英文提示词，供海外团队使用。',
      '- `交互说明.md`：按页面列出的交互流程，供人工评审或开发参考。',
      '',
      '## 使用建议',
      '',
      '1. 把 `草图.html` 交给 AI 或设计同学，按其中的布局、文案、设备外壳还原高保真；',
      '2. 把 `AI提示词-*.md` 作为 AI 提示词输入，让 AI 生成可运行代码；',
      '3. 评审时对照 `交互说明.md` 核对流程是否完整。',
      '',
      '本交付包由「轻量原型工具（本地优先版）」本地生成，无任何网络请求。',
      '',
    ].join('\n');
  }
  return [
    `# ${project.name} · Prototype Delivery Package`,
    '',
    `- Exported at: ${date}`,
    `- Pages: ${pages} / Popups: ${popups}${deviceSummary ? ` / Devices: ${deviceSummary}` : ''}`,
    '',
    '## Files',
    '',
    '- `sketch.html`: static HTML sketch (zero JS), all pages with device frames; screenshot or hand to AI for high-fidelity rebuild.',
    '- `AI-Prompt-zh.md`: five-section Chinese prompt, ready to feed an AI for code generation.',
    '- `AI-Prompt-en.md`: five-section English prompt.',
    '- `interactions.md`: per-page interaction flows for review or developers.',
    '',
    '## Suggested workflow',
    '',
    '1. Hand `sketch.html` to AI / design to rebuild high fidelity following layout, copy and device frames.',
    '2. Use `AI-Prompt-*.md` as the AI prompt to generate runnable code.',
    '3. Review flows against `interactions.md`.',
    '',
    'Generated locally by "Lightweight Prototype Tool (local-first)"; zero network requests.',
    '',
  ].join('\n');
}

/**
 * 一键交付包（zip）：
 *   草图.html       静态 HTML 草图（全部页面 + 设备外壳）
 *   AI提示词-中文.md  五段式中文提示词
 *   AI提示词-英文.md  五段式英文提示词
 *   交互说明.md      按页面列出的交互流程
 *   README.md        交付说明
 * 全部本地生成，无网络请求，可直接投喂 AI / 开发。
 */
export function buildDeliveryPackage(
  file: ProjectFile,
  exportedAt: Date = new Date(),
): DeliveryPackageResult {
  const project = file.project;
  const sketch = buildHtmlSketch(file, exportedAt);
  const promptZh = buildAiPrompt(file, {
    scope: 'project' as PromptScope,
    lang: 'zh' as PromptLang,
    platform: 'web' as const,
  });
  const promptEn = buildAiPrompt(file, {
    scope: 'project' as PromptScope,
    lang: 'en' as PromptLang,
    platform: 'web' as const,
  });
  const notes = buildInteractionNotes(file, 'zh');
  const readme = buildReadme(project, exportedAt, 'zh');

  const entries: Record<string, Uint8Array> = {
    [sketch.fileName.replace(/\.html$/, '') ? `${sketch.fileName.replace(/\.html$/, '')}.html` : '草图.html']: strToU8(sketch.html),
    'AI提示词-中文.md': strToU8(promptZh),
    'AI提示词-英文.md': strToU8(promptEn),
    '交互说明.md': strToU8(notes),
    'README.md': strToU8(readme),
  };

  const bytes = zipSync(entries, { level: 6 });
  assertWithinSizeLimit(bytes.length);
  return {
    bytes,
    fileName: `${sanitizeFileName(project.name)}-${dateStamp(exportedAt)}-交付包.zip`,
  };
}

export function deliveryPackageFileName(projectName: string, date: Date = new Date()): string {
  return `${sanitizeFileName(projectName)}-${dateStamp(date)}-交付包.zip`;
}
