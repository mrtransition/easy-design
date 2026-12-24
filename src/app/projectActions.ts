import { downloadBlob, downloadBytes } from '../exporter/download';
import { buildHtmlSketch } from '../exporter/htmlSketch';
import { buildOfflineBundle, fetchRuntimeJs } from '../exporter/offlineBundle';
import { exportArtboardPng, pngFileName } from '../exporter/png';
import type { ProjectFile } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { fileAdapter, localAdapter } from '../storage';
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
    await localAdapter.writeProject(next);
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