import { DomainError } from '../domain/errors';
import { APP_VERSION, bytesOfBase64 } from '../domain/factory';
import { CURRENT_SCHEMA_VERSION } from '../domain/migration';
import { validateProjectFile } from '../domain/schema';
import type { ValidationWarning } from '../domain/schema';
import type { Asset, ProjectFile } from '../domain/types';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

/** .lproto 体积上限 50MB */
export const LPROTO_MAX_BYTES = 50 * 1024 * 1024;

export interface LprotoManifest {
  schemaVersion: string;
  name: string;
  exportedAt: string;
  appVersion: string;
  /** 扩展字段：资源元信息（mime/尺寸），保证导入后资源与原文件完全一致。见 docs/ADR-001。 */
  assetMeta?: Record<string, { mime: string; width: number; height: number; bytes: number }>;
}

export interface LprotoImportResult {
  file: ProjectFile;
  warnings: ValidationWarning[];
}

export function assertWithinSizeLimit(size: number): void {
  if (size > LPROTO_MAX_BYTES) throw new DomainError('E_EXPORT_TOO_LARGE');
}

/** 文件名非法字符替换为下划线，去掉首尾的点与空白。 */
export function sanitizeFileName(name: string, fallback = '未命名'): string {
  const cleaned = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '');
  return cleaned || fallback;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** yyyyMMdd（本地日期） */
export function dateStamp(date: Date = new Date()): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

export function lprotoFileName(projectName: string, date: Date = new Date()): string {
  return `${sanitizeFileName(projectName)}-${dateStamp(date)}.lproto`;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * 打包 .lproto（zip）：manifest.json + project.json + assets/<assetId>。
 * 超出 50MB 抛 E_EXPORT_TOO_LARGE。
 */
export function buildLprotoBytes(file: ProjectFile, exportedAt: Date = new Date()): Uint8Array {
  const assetMeta: NonNullable<LprotoManifest['assetMeta']> = {};
  for (const [id, asset] of Object.entries(file.assets)) {
    assetMeta[id] = { mime: asset.mime, width: asset.width, height: asset.height, bytes: asset.bytes };
  }
  const manifest: LprotoManifest = {
    schemaVersion: file.schemaVersion,
    name: file.project.name,
    exportedAt: exportedAt.toISOString(),
    appVersion: APP_VERSION,
    assetMeta,
  };

  const entries: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'project.json': strToU8(JSON.stringify(file.project, null, 2)),
  };
  for (const [id, asset] of Object.entries(file.assets)) {
    entries[`assets/${id}`] = base64ToBytes(asset.dataBase64);
  }

  const bytes = zipSync(entries, { level: 6 });
  assertWithinSizeLimit(bytes.length);
  return bytes;
}

function sniffMime(data: Uint8Array): string {
  if (data.length >= 4 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return 'image/png';
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  const head = new TextDecoder().decode(data.subarray(0, 64)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || head.startsWith('<?xml')) return 'image/svg+xml';
  return 'image/png';
}

/**
 * 解析 .lproto 字节并校验；损坏/结构错误抛 E_FILE_INVALID，
 * 版本不支持抛 E_SCHEMA_VERSION_UNSUPPORTED，悬空交互被剔除并以 warnings 返回。
 */
export function readLprotoBytes(bytes: Uint8Array): LprotoImportResult {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new DomainError('E_FILE_INVALID');
  }
  const manifestBytes = entries['manifest.json'];
  const projectBytes = entries['project.json'];
  if (!manifestBytes || !projectBytes) throw new DomainError('E_FILE_INVALID');

  let manifest: Partial<LprotoManifest>;
  let project: unknown;
  try {
    manifest = JSON.parse(strFromU8(manifestBytes)) as Partial<LprotoManifest>;
    project = JSON.parse(strFromU8(projectBytes));
  } catch {
    throw new DomainError('E_FILE_INVALID');
  }
  if (!manifest || typeof manifest !== 'object' || project === null || typeof project !== 'object') {
    throw new DomainError('E_FILE_INVALID');
  }

  const assets: Record<string, Asset> = {};
  for (const [path, data] of Object.entries(entries)) {
    if (!path.startsWith('assets/')) continue;
    const base = path.slice('assets/'.length);
    if (!base || base.includes('/') || base.includes('\\') || base.includes('..')) continue;
    const meta = manifest.assetMeta?.[base];
    const dataBase64 = bytesToBase64(data);
    assets[base] = {
      id: base,
      mime: meta?.mime ?? sniffMime(data),
      dataBase64,
      width: meta?.width ?? 0,
      height: meta?.height ?? 0,
      bytes: meta?.bytes ?? Math.max(data.length, bytesOfBase64(dataBase64)),
    };
  }

  const result = validateProjectFile({
    schemaVersion: manifest.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    project,
    assets,
  });
  if (!result.ok) throw new DomainError(result.code, result.message);
  return { file: result.file, warnings: result.warnings };
}

export function importLprotoBytes(bytes: Uint8Array): ProjectFile {
  return readLprotoBytes(bytes).file;
}