import { DomainError, isRecord } from './errors';
import type { DeviceKind, ProjectFile } from './types';

export const CURRENT_SCHEMA_VERSION = '1.1';

export interface Migration {
  from: string;
  to: string;
  run: (raw: unknown) => unknown;
}

function deviceForArtboardType(artboardType: unknown): DeviceKind {
  if (artboardType === 'mobile') return 'phone';
  if (artboardType === 'pad') return 'pad';
  return 'pc';
}

/**
 * 1.0 → 1.1：新增平板画板（pad）与页面级设备字段 device（phone / pad / pc）。
 * 旧工程的页面按项目画板类型补齐 device：mobile → phone、web / admin → pc。
 */
function migrate1_0To1_1(raw: unknown): unknown {
  if (!isRecord(raw)) return { schemaVersion: CURRENT_SCHEMA_VERSION };
  if (!isRecord(raw.project)) return { ...raw, schemaVersion: CURRENT_SCHEMA_VERSION };
  const project = raw.project;
  const device = deviceForArtboardType(project.artboardType);
  const pages = Array.isArray(project.pages)
    ? project.pages.map((page) =>
        isRecord(page) ? { ...page, device: typeof page.device === 'string' ? page.device : device } : page,
      )
    : project.pages;
  return {
    ...raw,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    project: { ...project, pages },
  };
}

/** 版本迁移表：按 from 查表循环前进，直到 CURRENT_SCHEMA_VERSION。 */
export const MIGRATIONS: Migration[] = [{ from: '1.0', to: '1.1', run: migrate1_0To1_1 }];

function readVersion(raw: unknown): string {
  if (!isRecord(raw) || typeof raw.schemaVersion !== 'string') {
    throw new DomainError('E_SCHEMA_VERSION_UNSUPPORTED');
  }
  return raw.schemaVersion;
}

/** 循环查表直到到达当前版本；无可用迁移路径则报 E_SCHEMA_VERSION_UNSUPPORTED。 */
export function migrateToCurrent(raw: unknown): unknown {
  let current: unknown = raw;
  let version = readVersion(current);
  let guard = 0;
  while (version !== CURRENT_SCHEMA_VERSION) {
    const step = MIGRATIONS.find((m) => m.from === version);
    if (!step) throw new DomainError('E_SCHEMA_VERSION_UNSUPPORTED');
    current = step.run(current);
    version = readVersion(current);
    guard += 1;
    if (guard > 32) throw new DomainError('E_SCHEMA_VERSION_UNSUPPORTED');
  }
  return current;
}

/** 对外契约：返回迁移后的 ProjectFile（结构校验由 schema.ts 完成）。 */
export function migrate(raw: unknown): ProjectFile {
  return migrateToCurrent(raw) as ProjectFile;
}