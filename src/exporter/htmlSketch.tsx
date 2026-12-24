import { renderToStaticMarkup } from 'react-dom/server';
import { LayerRenderer } from '../components/renderers';
import { DEVICE_LABELS, deviceOfPage } from '../domain/responsive';
import { tokensOf } from '../domain/tokens';
import type { Action, DeviceKind, Layer, Page, Project, ProjectFile } from '../domain/types';
import { dateStamp, sanitizeFileName } from './lproto';
import { escapeHtml } from './offlineBundle';

export interface HtmlSketchResult {
  html: string;
  fileName: string;
}

const SKETCH_CSS = `
*{box-sizing:border-box}
body{margin:0;background:#EEF0F3;color:#1D2129;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.doc-head{max-width:1560px;margin:0 auto;padding:32px 32px 8px}
.doc-head h1{margin:0 0 6px;font-size:22px;line-height:1.3}
.doc-head p{margin:0;color:#667085;font-size:13px;line-height:1.7}
.doc-pages{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0;padding:0;list-style:none}
.doc-pages a{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #DDE1E6;border-radius:999px;background:#fff;color:#344054;font-size:12px;text-decoration:none}
.doc-pages small{color:#98A2B3;font-size:11px}
.screens{max-width:1560px;margin:0 auto;padding:18px 32px 52px;display:flex;flex-direction:column;gap:36px;align-items:flex-start}
.screen{max-width:100%}
.screen__meta{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:10px}
.screen__meta h2{margin:0;font-size:15px;line-height:1.4}
.tag{display:inline-block;padding:2px 8px;border-radius:999px;background:#E8F1FF;color:#1D5FCC;font-size:11px;line-height:1.6}
.tag--popup{background:#FFF3E0;color:#B54708}
.screen__notes{margin:0 0 10px;color:#667085;font-size:12px;line-height:1.7;max-width:720px}
.frame{display:inline-block;max-width:100%}
.frame--phone{padding:12px;background:#111827;border-radius:44px}
.frame--pad{padding:16px;background:#161B26;border-radius:34px}
.frame--pc{background:#fff;border:1px solid #D0D5DD;border-radius:10px;overflow:hidden;box-shadow:0 12px 40px rgba(15,23,42,.12)}
.frame__bar{display:flex;align-items:center;gap:10px;height:40px;padding:0 14px;background:#EEF0F3;border-bottom:1px solid #DDE1E6}
.frame__dots{display:flex;gap:6px;flex-shrink:0}
.frame__dots i{display:block;width:10px;height:10px;border-radius:50%;background:#FF5F57}
.frame__dots i:nth-child(2){background:#FEBC2E}
.frame__dots i:nth-child(3){background:#28C840}
.frame__url{flex:1;min-width:0;height:24px;line-height:24px;padding:0 10px;border-radius:6px;background:#fff;color:#667085;font-size:11px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.screen-body{position:relative;overflow:hidden;background:#fff}
.frame--phone .screen-body{border-radius:36px}
.frame--pad .screen-body{border-radius:22px}
.doc-foot{max-width:1560px;margin:0 auto;padding:0 32px 40px;color:#98A2B3;font-size:12px;line-height:1.7}
@media print{body{background:#fff}.doc-pages{display:none}}
`;

function actionText(action: Action, pages: Page[]): string {
  const nameOf = (id: string | undefined): string => pages.find((p) => p.id === id)?.name ?? '（已不存在的页面）';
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

function renderLayer(layer: Layer, styleMode: Project['styleMode'], file: ProjectFile): string {
  if (!layer.visible) return '';
  const content = renderToStaticMarkup(
    <LayerRenderer layer={layer} styleMode={styleMode} assets={file.assets} tokens={tokensOf(file.project)} />,
  );
  const opacity = Math.max(0, Math.min(1, (layer.style.opacity ?? 100) / 100));
  const attrs = [
    `data-layer-id="${escapeHtml(layer.id)}"`,
    `data-layer-name="${escapeHtml(layer.name)}"`,
    `data-layer-type="${escapeHtml(layer.type)}"`,
    `style="position:absolute;left:0;top:0;width:${layer.width}px;height:${layer.height}px;transform:translate(${layer.x}px, ${layer.y}px);opacity:${opacity};box-sizing:border-box"`,
  ].join(' ');
  return `<div ${attrs}>${content}</div>`;
}

function pageFrame(page: Page, device: DeviceKind, inner: string, project: Project): string {
  const w = page.artboard.width;
  const h = page.artboard.height;
  const body = `<div class="screen-body" style="width:${w}px;height:${h}px">${inner}</div>`;
  if (device === 'pc') {
    return (
      `<div class="frame frame--pc" style="width:${w}px">` +
      `<div class="frame__bar"><span class="frame__dots"><i></i><i></i><i></i></span>` +
      `<span class="frame__url">${escapeHtml(project.name)} · 原型草图预览</span></div>${body}</div>`
    );
  }
  return `<div class="frame frame--${device}">${body}</div>`;
}

function buildSection(
  page: Page,
  index: number,
  file: ProjectFile,
  project: Project,
): string {
  const device = deviceOfPage(page, project);
  const styleMode = project.styleMode;
  const layers = page.layers.map((layer) => renderLayer(layer, styleMode, file)).join('');
  const layerIds = new Set(page.layers.map((l) => l.id));
  const layerName = new Map(page.layers.map((l) => [l.id, l.name]));
  const flows = project.interactions
    .filter((it) => layerIds.has(it.sourceLayerId))
    .map((it) => {
      const source = layerName.get(it.sourceLayerId) ?? '图层';
      return `${source} → ${actionText(it.action, project.pages)}`;
    });
  const notes = flows.length > 0 ? `交互：${flows.join('；')}` : '交互：无';
  const sizeText = `${page.artboard.width} × ${page.artboard.height}`;
  const tagText = page.kind === 'popup' ? `弹窗 · ${sizeText}` : `${DEVICE_LABELS[device]} · ${sizeText}`;
  const tagClass = page.kind === 'popup' ? 'tag tag--popup' : 'tag';

  return (
    `<!-- 页面 ${index + 1}/${project.pages.length}: ${escapeHtml(page.name)}（${escapeHtml(tagText)}） -->\n` +
    `<section class="screen" id="page-${index}" data-page-id="${escapeHtml(page.id)}" data-kind="${page.kind}" ` +
    `data-device="${device}" data-width="${page.artboard.width}" data-height="${page.artboard.height}">\n` +
    `  <div class="screen__meta"><h2>${escapeHtml(page.name)}</h2><span class="${tagClass}">${escapeHtml(tagText)}</span></div>\n` +
    `  <p class="screen__notes">${escapeHtml(notes)}</p>\n` +
    `  ${pageFrame(page, device, layers, project)}\n` +
    `</section>`
  );
}

/**
 * 静态 HTML 草图（单文件，零 JavaScript）：
 * 把工程里的每个页面（普通页面在前、弹窗在后）按各自设备渲染成静态 HTML/CSS，
 * 带设备外壳（手机 / 平板 / PC 浏览器）、页面目录、交互说明注释。
 * 便于直接截图，或交给 AI / 开发同学作为高保真还原的草图依据。
 */
export function buildHtmlSketch(file: ProjectFile, exportedAt: Date = new Date()): HtmlSketchResult {
  const project = file.project;
  const ordered: Page[] = [
    ...project.pages.filter((p) => p.kind === 'page'),
    ...project.pages.filter((p) => p.kind === 'popup'),
  ];
  const sections = ordered.map((page, i) => buildSection(page, i, file, project)).join('\n');
  const toc = ordered
    .map((page, i) => {
      const device = deviceOfPage(page, project);
      const tag = page.kind === 'popup' ? '弹窗' : DEVICE_LABELS[device];
      return `<li><a href="#page-${i}">${escapeHtml(page.name)} <small>${escapeHtml(tag)}</small></a></li>`;
    })
    .join('');

  const styleLabel = project.styleMode === 'lofi' ? '线框（lofi）' : '高保真（hifi）';
  const deviceSummary = Array.from(
    new Set(
      project.pages.filter((p) => p.kind === 'page').map((p) => DEVICE_LABELS[deviceOfPage(p, project)]),
    ),
  ).join('、');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="LC Proto HTML Sketch; exportedAt=${escapeHtml(exportedAt.toISOString())}">
<title>${escapeHtml(project.name)} · 原型草图</title>
<style>${SKETCH_CSS}</style>
</head>
<body>
<header class="doc-head">
  <h1>${escapeHtml(project.name)}</h1>
  <p>原型草图（静态 HTML，零脚本） · 风格：${escapeHtml(styleLabel)} · 页面 ${project.pages.filter((p) => p.kind === 'page').length} 个 / 弹窗 ${project.pages.filter((p) => p.kind === 'popup').length} 个${deviceSummary ? ` · 涉及设备：${escapeHtml(deviceSummary)}` : ''}</p>
  <ul class="doc-pages">${toc}</ul>
</header>
<main class="screens">
${sections}
</main>
<footer class="doc-foot">本文件由「轻量原型工具（本地优先版）」导出，是一份可截图、可交给 AI 或开发同学做高保真还原的静态草图；图层结构、文案、设备与交互说明均以内联样式和注释形式保留。</footer>
</body>
</html>
`;
  return {
    html,
    fileName: `${sanitizeFileName(project.name)}-${dateStamp(exportedAt)}-草图.html`,
  };
}