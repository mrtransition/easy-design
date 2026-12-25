import { downloadBlob, downloadBytes } from '../exporter/download';
import { buildDeliveryPackage } from '../exporter/deliveryPackage';
import { buildHtmlSketch } from '../exporter/htmlSketch';
import { buildOfflineBundle, fetchRuntimeJs } from '../exporter/offlineBundle';
import { exportArtboardPng, pngFileName } from '../exporter/png';
import { buildAiPrompt } from '../exporter/prompt';
import type { PromptLang, PromptScope } from '../exporter/prompt';
import { deviceOfPage } from '../domain/responsive';
import type { ProjectFile } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { activeAdapter, fileAdapter } from '../storage';
import { toastError, toastSuccess } from '../ui/Toast';

function currentFile(): ProjectFile | null {
  return useEditorStore.getState().projectFile;
}

function withTimestamp(file: ProjectFile): ProjectFile {
  return { ...file, project: { ...file.project, updatedAt: new Date().toISOString() } };
}

/** 保存当前项目到本地工程库（IndexedDB）：整体成功或整体失败。 */
export async function saveCurrentToLocal(): Promise<boolean> {
  const file = currentFile();
  if (!file) return false;
  try {
    const next = withTimestamp(file);
    await activeAdapter().writeProject(next);
    useEditorStore.getState().markSaved(next);
    toastSuccess('已保存到本地');
    return true;
  } catch (err) {
    toastError(err);
    return false;
  }
}

/** 导出 .lproto 工程文件：优先 File System Access API（另存为），不支持时降级为下载。 */
export async function exportCurrentLproto(): Promise<void> {
  const file = currentFile();
  if (!file) return;
  try {
    const res = await fileAdapter.saveProjectAsFile(file);
    if (res.cancelled) return;
    if (res.method === 'fs') toastSuccess(`已保存工程文件：${res.fileName}`);
    else toastSuccess(`已导出工程文件 ${res.fileName}，请在浏览器下载中查看`);
  } catch (err) {
    toastError(err);
  }
}

/** 导出离线 HTML 演示包（zip）：解压后双击 index.html 即可演示，零网络请求。 */
export async function exportCurrentOfflineBundle(): Promise<void> {
  const file = currentFile();
  if (!file) return;
  try {
    const runtimeJs = await fetchRuntimeJs();
    const { bytes, fileName } = buildOfflineBundle(file, runtimeJs);
    downloadBytes(bytes, fileName, 'application/zip');
    toastSuccess(`已导出离线演示包 ${fileName}，解压后双击 index.html 即可演示`);
  } catch (err) {
    toastError(err);
  }
}

/** 导出 HTML 静态草图（单文件、零脚本）：全部页面按各自设备渲染，可直接截图或交给 AI 做高保真设计。 */
export function exportCurrentHtmlSketch(): void {
  const file = currentFile();
  if (!file) return;
  try {
    const { html, fileName } = buildHtmlSketch(file);
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), fileName);
    toastSuccess(`已导出 HTML 草图 ${fileName}（可直接截图或交给 AI 做高保真设计）`);
  } catch (err) {
    toastError(err);
  }
}

/**
 * 一键交付包（zip）：HTML 草图 + AI 提示词（中/英）+ 交互说明 + README，
 * 全部本地生成，可直接投喂 AI / 开发做高保真还原。
 */
export function exportCurrentDeliveryPackage(): void {
  const file = currentFile();
  if (!file) return;
  try {
    const { bytes, fileName } = buildDeliveryPackage(file);
    downloadBytes(bytes, fileName, 'application/zip');
    toastSuccess(`已导出一键交付包 ${fileName}（含草图 / AI 提示词 / 交互说明）`);
  } catch (err) {
    toastError(err);
  }
}

/** 导出当前画板为 PNG（2 倍尺寸，不含选中框 / 辅助线）。 */
export async function exportCurrentPagePng(): Promise<void> {
  const state = useEditorStore.getState();
  const file = state.projectFile;
  if (!file) return;
  const page = file.project.pages.find((p) => p.id === state.currentPageId);
  if (!page) return;
  const node = document.querySelector<HTMLElement>('[data-testid="artboard"]');
  if (!node) {
    toastError(new Error('未找到画板，请先切换到要导出的页面'));
    return;
  }
  try {
    await exportArtboardPng(node, pngFileName(file.project.name, page.name));
    toastSuccess('已导出当前页 PNG（2× 尺寸）');
  } catch (err) {
    toastError(err);
  }
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 回退到 execCommand */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * 生成并复制 AI 提示词（本地生成、零网络请求）。
 * 平台按当前页设备自动判断：手机 / 平板 → 移动端，PC → Web。
 */
export async function copyAiPrompt(
  scope: PromptScope = 'project',
  lang: PromptLang = 'zh',
): Promise<string | null> {
  const state = useEditorStore.getState();
  const file = state.projectFile;
  if (!file) return null;
  const page = file.project.pages.find((p) => p.id === state.currentPageId) ?? file.project.pages[0];
  const device = page ? deviceOfPage(page, file.project) : 'pc';
  const prompt = buildAiPrompt(file, {
    scope,
    lang,
    platform: device === 'pc' ? 'web' : 'mobile',
    pageId: page?.id,
  });
  const ok = await writeClipboard(prompt);
  if (ok) toastSuccess(`已复制${scope === 'page' ? '当前页' : '全项目'} AI 提示词（${lang === 'zh' ? '中文' : 'English'}），可直接粘贴给 AI`);
  else toastError(new Error('复制失败，请检查浏览器剪贴板权限'));
  return prompt;
}