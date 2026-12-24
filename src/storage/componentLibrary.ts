import { createId } from '../domain/factory';
import { layerSchema, MAX_LAYERS_PER_PAGE, tokensSchema } from '../domain/schema';
import type { ComponentPackage, CustomComponentDef, DesignTokensPatch, Layer } from '../domain/types';

const CUSTOM_KEY = 'easyDesign.customComponents.v1';
const FAVORITES_KEY = 'easyDesign.catalogFavorites.v1';

/** 组件包导入规则：格式标记、版本、上限与默认尺寸集中定义，导出与导入共用。 */
export const COMPONENT_PACKAGE_FORMAT = 'easy-design-components' as const;
export const COMPONENT_PACKAGE_VERSION = 1 as const;
export const MAX_COMPONENTS_PER_PACKAGE = 100;
export const MAX_COMPONENT_NAME_LENGTH = 40;
export const MAX_COMPONENT_CATEGORY_LENGTH = 20;
export const DEFAULT_COMPONENT_CATEGORY = '自定义';
export const DEFAULT_COMPONENT_SIZE = { width: 200, height: 120 } as const;

function storageOf(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(key: string): unknown {
  const store = storageOf();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  const store = storageOf();
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // 存储满 / 隐私模式：忽略持久化失败，不阻断编辑
  }
}

function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return `cc_${c.randomUUID()}`;
  return `cc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isComponentDef(value: unknown): value is CustomComponentDef {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.width === 'number' &&
    typeof v.height === 'number' &&
    Array.isArray(v.layers)
  );
}

/** 读取本地自定义组件（localStorage，离线可用）。 */
export function listCustomComponents(): CustomComponentDef[] {
  const raw = readJson(CUSTOM_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isComponentDef);
}

function writeCustomComponents(items: CustomComponentDef[]): void {
  writeJson(CUSTOM_KEY, items);
}

/** 归一化自定义组件分组名：去空白、限长，空值回退默认分组。 */
function normalizeCategory(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_COMPONENT_CATEGORY;
  return value.trim().slice(0, MAX_COMPONENT_CATEGORY_LENGTH) || DEFAULT_COMPONENT_CATEGORY;
}

export function addCustomComponent(
  input: Omit<CustomComponentDef, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
): CustomComponentDef {
  const def: CustomComponentDef = {
    id: input.id ?? newId(),
    name: input.name.trim().slice(0, MAX_COMPONENT_NAME_LENGTH) || '自定义组件',
    category: normalizeCategory(input.category),
    width: Math.max(1, Math.round(input.width)),
    height: Math.max(1, Math.round(input.height)),
    layers: input.layers,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  const existing = listCustomComponents();
  const idx = existing.findIndex((c) => c.id === def.id);
  if (idx >= 0) existing[idx] = def;
  else existing.push(def);
  writeCustomComponents(existing);
  return def;
}

export function removeCustomComponent(id: string): void {
  writeCustomComponents(listCustomComponents().filter((c) => c.id !== id));
}

/** 重复判定键：同分组同名视为同一组件。 */
function componentKey(c: Pick<CustomComponentDef, 'category' | 'name'>): string {
  return `${normalizeCategory(c.category)}\u0000${c.name.trim().slice(0, MAX_COMPONENT_NAME_LENGTH)}`;
}

/** 找出与本地已有组件（或包内其他项）同分组同名的导入项。 */
export function findDuplicateCustomComponents(components: CustomComponentDef[]): CustomComponentDef[] {
  const seen = new Set(listCustomComponents().map(componentKey));
  const duplicates: CustomComponentDef[] = [];
  for (const c of components) {
    const key = componentKey(c);
    if (seen.has(key)) duplicates.push(c);
    else seen.add(key);
  }
  return duplicates;
}

export type DuplicateImportStrategy = 'overwrite' | 'skip' | 'keep';

/**
 * 批量导入组件，按同分组同名处理重复：
 * - overwrite：覆盖本地同名组件，保留其 id（收藏不失效）
 * - skip：跳过重复项
 * - keep：全部作为新组件追加
 * 返回实际写入的组件列表。
 */
export function importCustomComponents(
  components: CustomComponentDef[],
  strategy: DuplicateImportStrategy,
): CustomComponentDef[] {
  const existing = listCustomComponents();
  const indexByKey = new Map(existing.map((c, i) => [componentKey(c), i]));
  const written: CustomComponentDef[] = [];

  for (const c of components) {
    const key = componentKey(c);
    const idx = indexByKey.get(key);
    if (idx === undefined) {
      const def = { ...c, category: normalizeCategory(c.category) };
      indexByKey.set(key, existing.length);
      existing.push(def);
      written.push(def);
      continue;
    }
    if (strategy === 'skip') continue;
    if (strategy === 'keep') {
      const def = { ...c, id: newId(), category: normalizeCategory(c.category) };
      existing.push(def);
      written.push(def);
      continue;
    }
    // overwrite：沿用本地 id 与 createdAt，仅替换内容
    const prev = existing[idx];
    const def: CustomComponentDef = {
      ...c,
      id: prev.id,
      category: normalizeCategory(c.category),
      createdAt: prev.createdAt,
    };
    existing[idx] = def;
    written.push(def);
  }

  writeCustomComponents(existing);
  return written;
}

// ---- 组件面板收藏 ----

export function listFavorites(): string[] {
  const raw = readJson(FAVORITES_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string');
}

export function saveFavorites(keys: string[]): void {
  writeJson(FAVORITES_KEY, Array.from(new Set(keys)));
}

// ---- 组件包（JSON，自包含）----

export function buildComponentPackage(
  components: CustomComponentDef[],
  tokens?: DesignTokensPatch,
): ComponentPackage {
  return {
    format: COMPONENT_PACKAGE_FORMAT,
    version: COMPONENT_PACKAGE_VERSION,
    exportedAt: new Date().toISOString(),
    components,
    ...(tokens ? { tokens } : {}),
  };
}

export function serializeComponentPackage(pkg: ComponentPackage): string {
  return JSON.stringify(pkg, null, 2);
}

/** 单个组件项的导入规则：校验图层、归一化尺寸/名称，并重分配 id 避免覆盖本地组件。 */
function importComponentItem(item: unknown): CustomComponentDef | null {
  if (typeof item !== 'object' || item === null) return null;
  const c = item as Record<string, unknown>;
  const parsedLayers = layerSchema.array().safeParse(c.layers);
  if (!parsedLayers.success) throw new Error('组件包内存在非法图层数据');
  const layers = (parsedLayers.data.slice(0, MAX_LAYERS_PER_PAGE) as Layer[]).map((layer) => ({
    ...layer,
    id: createId('l'),
  }));
  if (layers.length === 0) return null;
  const width = typeof c.width === 'number' && Number.isFinite(c.width) && c.width > 0
    ? c.width
    : DEFAULT_COMPONENT_SIZE.width;
  const height = typeof c.height === 'number' && Number.isFinite(c.height) && c.height > 0
    ? c.height
    : DEFAULT_COMPONENT_SIZE.height;
  return {
    id: newId(),
    name: (typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '导入组件').slice(0, MAX_COMPONENT_NAME_LENGTH),
    category: normalizeCategory(c.category),
    width: Math.round(width),
    height: Math.round(height),
    layers,
    createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
  };
}

/**
 * 解析并校验组件包 JSON，规则如下：
 * 1. 必须是合法 JSON 对象，format === 'easy-design-components'，version === 1；
 * 2. components 为数组，最多取前 MAX_COMPONENTS_PER_PACKAGE 项，空图层组件跳过；
 * 3. 图层逐项走 layerSchema，最多 MAX_LAYERS_PER_PAGE 个；资产引用交给目标工程兜底；
 * 4. 组件与图层一律分配新 id，category 保留并归一化（缺省/空值回退「自定义」，限长 MAX_COMPONENT_CATEGORY_LENGTH），名称截断至 MAX_COMPONENT_NAME_LENGTH；
 * 5. tokens 可选，须通过 tokensSchema 校验。
 */
export function parseComponentPackage(text: string): { components: CustomComponentDef[]; tokens?: DesignTokensPatch } {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    throw new Error('组件包不是有效的 JSON 文件');
  }
  if (typeof raw !== 'object' || raw === null) throw new Error('组件包格式不正确');
  const obj = raw as Record<string, unknown>;
  if (obj.format !== COMPONENT_PACKAGE_FORMAT) throw new Error('不是 easyDesign 组件包（缺少 format 标记）');
  if (obj.version !== COMPONENT_PACKAGE_VERSION) throw new Error('不支持的组件包版本');
  if (!Array.isArray(obj.components)) throw new Error('组件包缺少 components 列表');

  const components: CustomComponentDef[] = [];
  for (const item of obj.components.slice(0, MAX_COMPONENTS_PER_PACKAGE)) {
    const def = importComponentItem(item);
    if (def) components.push(def);
  }

  let tokens: DesignTokensPatch | undefined;
  if (obj.tokens !== undefined) {
    const parsedTokens = tokensSchema.safeParse(obj.tokens);
    if (!parsedTokens.success) throw new Error('组件包内 Token 数据不合法');
    tokens = parsedTokens.data as DesignTokensPatch;
  }
  return { components, tokens };
}
