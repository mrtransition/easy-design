import { layerSchema, MAX_LAYERS_PER_PAGE, tokensSchema } from '../domain/schema';
import type { ComponentPackage, CustomComponentDef, DesignTokensPatch, Layer } from '../domain/types';

const CUSTOM_KEY = 'easyDesign.customComponents.v1';
const FAVORITES_KEY = 'easyDesign.catalogFavorites.v1';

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

export function addCustomComponent(
  input: Omit<CustomComponentDef, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
): CustomComponentDef {
  const def: CustomComponentDef = {
    id: input.id ?? newId(),
    name: input.name.trim().slice(0, 40) || '自定义组件',
    category: input.category ?? '自定义',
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
    format: 'easy-design-components',
    version: 1,
    exportedAt: new Date().toISOString(),
    components,
    ...(tokens ? { tokens } : {}),
  };
}

export function serializeComponentPackage(pkg: ComponentPackage): string {
  return JSON.stringify(pkg, null, 2);
}

/**
 * 解析并校验组件包 JSON：图层逐项走 schema，资产引用交给目标工程兜底。
 * 导入的组件一律分配新 id，避免覆盖本地已有自定义组件。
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
  if (obj.format !== 'easy-design-components') throw new Error('不是 easyDesign 组件包（缺少 format 标记）');
  if (obj.version !== 1) throw new Error('不支持的组件包版本');
  if (!Array.isArray(obj.components)) throw new Error('组件包缺少 components 列表');

  const components: CustomComponentDef[] = [];
  for (const item of obj.components.slice(0, 100)) {
    if (typeof item !== 'object' || item === null) continue;
    const c = item as Record<string, unknown>;
    const parsedLayers = layerSchema.array().safeParse(c.layers);
    if (!parsedLayers.success) throw new Error('组件包内存在非法图层数据');
    const layers = parsedLayers.data.slice(0, MAX_LAYERS_PER_PAGE) as Layer[];
    if (layers.length === 0) continue;
    const width = typeof c.width === 'number' && Number.isFinite(c.width) && c.width > 0 ? c.width : 200;
    const height = typeof c.height === 'number' && Number.isFinite(c.height) && c.height > 0 ? c.height : 120;
    components.push({
      id: newId(),
      name: (typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '导入组件').slice(0, 40),
      category: '自定义',
      width: Math.round(width),
      height: Math.round(height),
      layers,
      createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
    });
  }

  let tokens: DesignTokensPatch | undefined;
  if (obj.tokens !== undefined) {
    const parsedTokens = tokensSchema.safeParse(obj.tokens);
    if (!parsedTokens.success) throw new Error('组件包内 Token 数据不合法');
    tokens = parsedTokens.data as DesignTokensPatch;
  }
  return { components, tokens };
}
