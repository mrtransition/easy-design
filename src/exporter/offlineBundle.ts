import { strToU8, zipSync } from 'fflate';
import { DomainError } from '../domain/errors';
import type { ProjectFile } from '../domain/types';
import { assertWithinSizeLimit, base64ToBytes, dateStamp, sanitizeFileName } from './lproto';

export interface OfflineBundleResult {
  bytes: Uint8Array;
  fileName: string;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 嵌入 <script type="application/json"> 时转义 < 与行分隔符，避免提前闭合标签。 */
export function serializeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * 离线演示包 index.html：内联完整 ProjectFile（含 base64 资源，保证 file:// 下图片可用），
 * 相对路径引用 ./runtime.js，零网络请求。
 */
export function buildOfflineIndexHtml(file: ProjectFile, exportedAt: string): string {
  const title = escapeHtml(file.project.name || '原型演示');
  const data = serializeInlineJson(file);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="LX Proto; exportedAt=${escapeHtml(exportedAt)}">
<title>${title}</title>
<style>html,body{margin:0;padding:0;height:100%;background:#eef0f3}</style>
</head>
<body>
<div id="app"></div>
<script id="lproto-project" type="application/json">${data}</script>
<script src="./runtime.js"></script>
</body>
</html>
`;
}

/**
 * 离线演示包（zip）：
 *   index.html   内联工程数据 + 引用 ./runtime.js
 *   runtime.js   单独构建的预览运行时（vite build --lib → public/runtime.js）
 *   project.json 完整 ProjectFile（见 docs/ADR-001，线上托管时运行时也可回退 fetch 它）
 *   assets/<id>  原始二进制资源
 */
export function buildOfflineBundle(file: ProjectFile, runtimeJs: string, exportedAt: Date = new Date()): OfflineBundleResult {
  if (!runtimeJs || runtimeJs.length < 100) {
    throw new DomainError('E_EXPORT_FAILED', '离线运行时资源缺失，请先执行 npm run build:runtime');
  }
  const iso = exportedAt.toISOString();
  const entries: Record<string, Uint8Array> = {
    'index.html': strToU8(buildOfflineIndexHtml(file, iso)),
    'runtime.js': strToU8(runtimeJs),
    'project.json': strToU8(JSON.stringify(file)),
  };
  for (const [id, asset] of Object.entries(file.assets)) {
    if (!/^[A-Za-z0-9_.-]+$/.test(id)) continue;
    entries[`assets/${id}`] = base64ToBytes(asset.dataBase64);
  }
  const bytes = zipSync(entries, { level: 6 });
  assertWithinSizeLimit(bytes.length);
  return {
    bytes,
    fileName: `${sanitizeFileName(file.project.name)}-${dateStamp(exportedAt)}-离线演示包.zip`,
  };
}

/** 读取 public/runtime.js（单独构建的预览运行时产物）。 */
export async function fetchRuntimeJs(): Promise<string> {
  try {
    const url = new URL('runtime.js', document.baseURI).toString();
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch {
    throw new DomainError('E_EXPORT_FAILED', '离线运行时资源缺失，请先执行 npm run build:runtime');
  }
}