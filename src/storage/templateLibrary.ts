import { createId } from '../domain/factory';
import { layerSchema, MAX_LAYERS_PER_PAGE } from '../domain/schema';
import type { Interaction, Layer } from '../domain/types';

const TEMPLATES_KEY = 'easyDesign.pageTemplates.v1';

export const MAX_TEMPLATE_NAME_LENGTH = 40;
export const MAX_TEMPLATE_CATEGORY_LENGTH = 20;
export const DEFAULT_TEMPLATE_CATEGORY = '我的模板';

/** 用户自定义页面模板：保存页面图层画板与页面内交互，可随时复用为新页面。 */
export interface UserTemplateDef {
  id: string;
  name: string;
  category: string;
  description: string;
  artboard: { width: number; height: number };
  layers: Layer[];
  interactions: Interaction[];
  createdAt: string;
  updatedAt: string;
}

export type UserTemplateInput = Omit<UserTemplateDef, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
  createdAt?: string;
  updatedAt?: string;
};

function storageOf(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(): unknown {
  const store = storageOf();
  if (!store) return null;
  try {
    const raw = store.getItem(TEMPLATES_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(items: UserTemplateDef[]): void {
  const store = storageOf();
  if (!store) return;
  try {
    store.setItem(TEMPLATES_KEY, JSON.stringify(items));
  } catch {
    // 存储满 / 隐私模式：忽略持久化失败，不阻断编辑
  }
}

function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return `tpl_${c.randomUUID()}`;
  return `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 归一化模板分组名：去空白、限长，空值回退默认分组。 */
export function normalizeTemplateCategory(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_TEMPLATE_CATEGORY;
  return value.trim().slice(0, MAX_TEMPLATE_CATEGORY_LENGTH) || DEFAULT_TEMPLATE_CATEGORY;
}

function normalizeName(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim()
    ? value.trim().slice(0, MAX_TEMPLATE_NAME_LENGTH)
    : fallback;
}

function isTemplateDef(value: unknown): value is UserTemplateDef {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const ab = v.artboard as Record<string, unknown> | undefined;
  return (
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof ab === 'object' &&
    ab !== null &&
    typeof ab.width === 'number' &&
    typeof ab.height === 'number' &&
    Array.isArray(v.layers) &&
    Array.isArray(v.interactions)
  );
}

/** 读取本地模板（localStorage，离线可用）。 */
export function listUserTemplates(): UserTemplateDef[] {
  const raw = readJson();
  if (!Array.isArray(raw)) return [];
  return raw.filter(isTemplateDef).map((t) => ({
    ...t,
    category: normalizeTemplateCategory(t.category),
  }));
}

/** 新增或按 id 更新模板；名称与分组做归一化。 */
export function saveUserTemplate(input: UserTemplateInput): UserTemplateDef {
  const now = new Date().toISOString();
  const existing = listUserTemplates();
  const id = input.id ?? newId();
  const idx = existing.findIndex((t) => t.id === id);
  const def: UserTemplateDef = {
    id,
    name: normalizeName(input.name, '未命名模板'),
    category: normalizeTemplateCategory(input.category),
    description: typeof input.description === 'string' ? input.description.trim().slice(0, 120) : '',
    artboard: {
      width: Math.max(1, Math.round(input.artboard.width)),
      height: Math.max(1, Math.round(input.artboard.height)),
    },
    layers: input.layers,
    interactions: input.interactions,
    createdAt: input.createdAt ?? (idx >= 0 ? existing[idx].createdAt : now),
    updatedAt: now,
  };
  if (idx >= 0) existing[idx] = def;
  else existing.push(def);
  writeJson(existing);
  return def;
}

export function removeUserTemplate(id: string): void {
  writeJson(listUserTemplates().filter((t) => t.id !== id));
}

/** 重复判定键：同分组同名视为同一模板。 */
export function templateKey(t: Pick<UserTemplateDef, 'category' | 'name'>): string {
  return `${normalizeTemplateCategory(t.category)}\u0000${normalizeName(t.name, '未命名模板')}`;
}

/** 找出与本地已有模板（或包内其他项）同分组同名的模板。 */
export function findDuplicateUserTemplates(templates: UserTemplateDef[]): UserTemplateDef[] {
  const seen = new Set(listUserTemplates().map(templateKey));
  const duplicates: UserTemplateDef[] = [];
  for (const t of templates) {
    const key = templateKey(t);
    if (seen.has(key)) duplicates.push(t);
    else seen.add(key);
  }
  return duplicates;
}

export type DuplicateTemplateStrategy = 'overwrite' | 'skip' | 'keep';

/** 批量导入模板，按同分组同名处理重复；overwrite 沿用本地 id。 */
export function importUserTemplates(
  templates: UserTemplateDef[],
  strategy: DuplicateTemplateStrategy,
): UserTemplateDef[] {
  const existing = listUserTemplates();
  const indexByKey = new Map(existing.map((t, i) => [templateKey(t), i]));
  const written: UserTemplateDef[] = [];
  const now = new Date().toISOString();

  for (const t of templates) {
    const key = templateKey(t);
    const idx = indexByKey.get(key);
    if (idx === undefined) {
      const def = { ...t, category: normalizeTemplateCategory(t.category) };
      indexByKey.set(key, existing.length);
      existing.push(def);
      written.push(def);
      continue;
    }
    if (strategy === 'skip') continue;
    if (strategy === 'keep') {
      const def = { ...t, id: newId(), category: normalizeTemplateCategory(t.category) };
      existing.push(def);
      written.push(def);
      continue;
    }
    const prev = existing[idx];
    const def: UserTemplateDef = {
      ...t,
      id: prev.id,
      category: normalizeTemplateCategory(t.category),
      createdAt: prev.createdAt,
      updatedAt: now,
    };
    existing[idx] = def;
    written.push(def);
  }

  writeJson(existing);
  return written;
}

// ---- 模板包（JSON，自包含）----

export const TEMPLATE_PACKAGE_FORMAT = 'easy-design-templates' as const;
export const TEMPLATE_PACKAGE_VERSION = 1 as const;
export const MAX_TEMPLATES_PER_PACKAGE = 100;

export interface TemplatePackage {
  format: typeof TEMPLATE_PACKAGE_FORMAT;
  version: typeof TEMPLATE_PACKAGE_VERSION;
  exportedAt: string;
  templates: UserTemplateDef[];
}

export function buildTemplatePackage(templates: UserTemplateDef[]): TemplatePackage {
  return {
    format: TEMPLATE_PACKAGE_FORMAT,
    version: TEMPLATE_PACKAGE_VERSION,
    exportedAt: new Date().toISOString(),
    templates,
  };
}

export function serializeTemplatePackage(pkg: TemplatePackage): string {
  return JSON.stringify(pkg, null, 2);
}

/**
 * 解析模板包 JSON：
 * 1. format === 'easy-design-templates'，version === 1，templates 为数组；
 * 2. 每项校验画板尺寸、图层（layerSchema，≤ MAX_LAYERS_PER_PAGE）、交互结构；
 * 3. 重分配模板 id、图层 id 与交互 id，避免与本地冲突；页面内交互的 sourceLayerId 同步映射。
 */
export function parseTemplatePackage(text: string): UserTemplateDef[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    throw new Error('模板包不是有效的 JSON 文件');
  }
  if (typeof raw !== 'object' || raw === null) throw new Error('模板包格式不正确');
  const obj = raw as Record<string, unknown>;
  if (obj.format !== TEMPLATE_PACKAGE_FORMAT) throw new Error('不是 easyDesign 模板包（缺少 format 标记）');
  if (obj.version !== TEMPLATE_PACKAGE_VERSION) throw new Error('不支持的模板包版本');
  if (!Array.isArray(obj.templates)) throw new Error('模板包缺少 templates 列表');

  const result: UserTemplateDef[] = [];
  for (const item of obj.templates.slice(0, MAX_TEMPLATES_PER_PACKAGE)) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    const ab = t.artboard as Record<string, unknown> | undefined;
    if (!ab || typeof ab !== 'object' || typeof ab.width !== 'number' || typeof ab.height !== 'number'
      || !(ab.width > 0) || !(ab.height > 0)) {
      throw new Error('模板包内存在非法画板尺寸');
    }
    const parsedLayers = layerSchema.array().safeParse(t.layers);
    if (!parsedLayers.success || parsedLayers.data.length > MAX_LAYERS_PER_PAGE) {
      throw new Error('模板包内存在非法图层数据');
    }
    if (parsedLayers.data.length === 0) continue;
    const idMap = new Map<string, string>();
    const layers = parsedLayers.data.map((layer) => {
      const nextId = createId('l');
      idMap.set(layer.id, nextId);
      return { ...(layer as Layer), id: nextId };
    });
    const interactions: Interaction[] = Array.isArray(t.interactions)
      ? t.interactions.flatMap((it) => {
          if (typeof it !== 'object' || it === null) return [];
          const v = it as Record<string, unknown>;
          const sourceLayerId = idMap.get(v.sourceLayerId as string);
          if (!sourceLayerId || typeof v.action !== 'object' || v.action === null) return [];
          const a = v.action as Record<string, unknown>;
          if (a.type === 'gotoPage' || a.type === 'openPopup' || a.type === 'closePopup') {
            if (typeof a.targetPageId !== 'string') return [];
          } else if (a.type !== 'goBack') return [];
          return [{
            id: createId('x'),
            sourceLayerId,
            trigger: 'click' as const,
            action: { ...(a as unknown as Interaction['action']) },
          }];
        })
      : [];
    const now = new Date().toISOString();
    result.push({
      id: newId(),
      name: normalizeName(t.name, '导入模板'),
      category: normalizeTemplateCategory(t.category),
      description: typeof t.description === 'string' ? t.description.trim().slice(0, 120) : '',
      artboard: { width: Math.round(ab.width), height: Math.round(ab.height) },
      layers,
      interactions,
      createdAt: typeof t.createdAt === 'string' ? t.createdAt : now,
      updatedAt: now,
    });
  }
  return result;
}
