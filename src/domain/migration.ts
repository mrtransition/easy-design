import { DomainError, isRecord } from './errors';
import { DEFAULT_SEED, DEFAULT_THEME, THEME_PRESETS, isHexColor } from './theme';
import type { DeviceKind, ProjectFile } from './types';

export const CURRENT_SCHEMA_VERSION = '1.3';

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
  if (!isRecord(raw)) return { schemaVersion: '1.1' };
  if (!isRecord(raw.project)) return { ...raw, schemaVersion: '1.1' };
  const project = raw.project;
  const device = deviceForArtboardType(project.artboardType);
  const pages = Array.isArray(project.pages)
    ? project.pages.map((page) =>
        isRecord(page) ? { ...page, device: typeof page.device === 'string' ? page.device : device } : page,
      )
    : project.pages;
  return {
    ...raw,
    schemaVersion: '1.1',
    project: { ...project, pages },
  };
}

function seedFromTokens(tokens: unknown): string {
  if (isRecord(tokens) && isRecord(tokens.colors) && isHexColor(tokens.colors.primary)) {
    return tokens.colors.primary.toUpperCase();
  }
  return DEFAULT_SEED;
}

function themeForSeed(seed: string): NonNullable<ProjectFile['project']['theme']> {
  const preset = THEME_PRESETS.find((p) => p.seed.toUpperCase() === seed.toUpperCase());
  return {
    ...DEFAULT_THEME,
    seed,
    ...(preset ? { preset: preset.key } : {}),
  };
}

/**
 * 1.1 → 1.2：M3 主题 + 图层状态 / 编组 + 交互转场 + 页面滑动交互。
 * 旧版 9 色 Token 的主色作为种子色生成 M3 色板；圆角 / 字号保留，颜色交给主题。
 * 所有新字段均为可选，旧工程打开后行为保持不变。
 */
function migrate1_1To1_2(raw: unknown): unknown {
  if (!isRecord(raw)) return { schemaVersion: '1.2' };
  if (!isRecord(raw.project)) return { ...raw, schemaVersion: '1.2' };
  const project = raw.project;
  const seed = seedFromTokens(project.tokens);

  let tokens = project.tokens;
  if (isRecord(tokens)) {
    const next: Record<string, unknown> = { ...tokens };
    delete next.colors;
    const hasRadius = isRecord(next.radius) && Object.keys(next.radius).length > 0;
    const hasFont = isRecord(next.fontSize) && Object.keys(next.fontSize).length > 0;
    tokens = hasRadius || hasFont || typeof next.fontFamily === 'string' ? next : undefined;
  }

  const pages = Array.isArray(project.pages)
    ? project.pages.map((page) => {
        if (!isRecord(page)) return page;
        const layers = Array.isArray(page.layers)
          ? page.layers.map((layer) =>
              isRecord(layer)
                ? {
                    ...layer,
                    visible: typeof layer.visible === 'boolean' ? layer.visible : true,
                    locked: typeof layer.locked === 'boolean' ? layer.locked : false,
                  }
                : layer,
            )
          : page.layers;
        return { ...page, layers };
      })
    : project.pages;

  const interactions = Array.isArray(project.interactions)
    ? project.interactions.map((it) =>
        isRecord(it) ? { ...it, transition: typeof it.transition === 'string' ? it.transition : 'none' } : it,
      )
    : project.interactions;

  return {
    ...raw,
    schemaVersion: '1.2',
    project: {
      ...project,
      ...(tokens !== undefined ? { tokens } : { tokens: undefined }),
      theme: isRecord(project.theme) ? project.theme : themeForSeed(seed),
      pages,
      interactions,
    },
  };
}

/**
 * 1.2 → 1.3：页面树引入文件夹（文件概念）与子页面：新增 project.folders 与 page.parentId。
 * 两者均为可选，旧工程打开后行为保持不变（无文件夹 = 平铺树）。
 */
function migrate1_2To1_3(raw: unknown): unknown {
  if (!isRecord(raw)) return { schemaVersion: '1.3' };
  if (!isRecord(raw.project)) return { ...raw, schemaVersion: '1.3' };
  const project = raw.project;
  return {
    ...raw,
    schemaVersion: '1.3',
    project: {
      ...project,
      folders: Array.isArray(project.folders) ? project.folders : [],
    },
  };
}

/** 版本迁移表：按 from 查表循环前进，直到 CURRENT_SCHEMA_VERSION。 */
export const MIGRATIONS: Migration[] = [
  { from: '1.0', to: '1.1', run: migrate1_0To1_1 },
  { from: '1.1', to: '1.2', run: migrate1_1To1_2 },
  { from: '1.2', to: '1.3', run: migrate1_2To1_3 },
];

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
