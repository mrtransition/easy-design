import { toPng } from 'html-to-image';
import { DomainError } from '../domain/errors';
import { downloadDataUrl } from './download';
import { dateStamp, sanitizeFileName } from './lproto';

export const PNG_PIXEL_RATIO = 2;

export function pngFileName(projectName: string, pageName: string, date: Date = new Date()): string {
  return `${sanitizeFileName(projectName)}-${sanitizeFileName(pageName)}-${dateStamp(date)}.png`;
}

/**
 * 导出当前画板为 PNG（pixelRatio = 2，尺寸 = 画板 × 2）。
 * node 必须是画板元素本身：选中框、辅助线、hover 态都在画板之外的覆盖层渲染，不会被截入。
 * 失败（如跨域图片）抛 E_EXPORT_FAILED。
 */
export async function exportArtboardPng(node: HTMLElement, fileName: string): Promise<string> {
  try {
    const dataUrl = await toPng(node, {
      pixelRatio: PNG_PIXEL_RATIO,
      cacheBust: true,
      backgroundColor: '#ffffff',
      width: node.offsetWidth,
      height: node.offsetHeight,
    });
    if (!dataUrl || !dataUrl.startsWith('data:image/png')) throw new Error('empty png data');
    downloadDataUrl(dataUrl, fileName);
    return dataUrl;
  } catch (err) {
    if (err instanceof DomainError) throw err;
    throw new DomainError('E_EXPORT_FAILED', '导出失败，请重试（如含外部图片请改用内联图片）');
  }
}