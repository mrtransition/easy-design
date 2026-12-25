import { z } from 'zod';
import { ERROR_MESSAGES, isRecord } from './errors';
import type { ErrorCode } from './errors';
import { CURRENT_SCHEMA_VERSION, migrateToCurrent } from './migration';
import type { Interaction, ProjectFile } from './types';

export const MAX_LAYERS_PER_PAGE = 300;

export interface ValidationWarning {
  code: ErrorCode;
  message: string;
  count?: number;
}

export interface ValidationOk {
  ok: true;
  file: ProjectFile;
  warnings: ValidationWarning[];
}

export interface ValidationErr {
  ok: false;
  code: ErrorCode;
  message: string;
  detail?: string;
  warnings: ValidationWarning[];
}

export type ValidationResult = ValidationOk | ValidationErr;

const styleSchema = z.object({
  fill: z.string().optional(),
  stroke: z.string().optional(),
  strokeWidth: z.number().finite().optional(),
  radius: z.number().finite().optional(),
  opacity: z.number().finite().min(0).max(100).optional(),
  text: z.string().optional(),
  fontSize: z.number().finite().positive().optional(),
  fontWeight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)]).optional(),
  color: z.string().optional(),
  textAlign: z.enum(['left', 'center', 'right']).optional(),
  placeholder: z.string().optional(),
  fontFamily: z.string().optional(),
});

const layerStatesSchema = z
  .object({
    hover: styleSchema.partial().optional(),
    focus: styleSchema.partial().optional(),
    pressed: styleSchema.partial().optional(),
    loading: z.boolean().optional(),
  })
  .optional();

export const layerSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    'rect', 'text', 'button', 'input', 'image', 'list', 'navbar', 'card', 'icon',
    'select', 'textarea', 'switch', 'checkbox', 'radio', 'date', 'number', 'search',
    'table', 'tabs', 'tag', 'avatar', 'badge', 'stats', 'progress', 'rate', 'slider', 'chart', 'mindmap', 'flowchart', 'swimlane',
    'breadcrumb', 'pagination', 'steps', 'timeline', 'bottomTab', 'sidebar',
    'collapse', 'modal', 'empty', 'skeleton', 'alert', 'divider', 'carousel', 'upload', 'tree', 'tooltip',
    'group', 'morphLoading', 'waveProgress',
  ]),
  name: z.string(),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
  rotation: z.number().finite(),
  visible: z.boolean(),
  locked: z.boolean(),
  style: styleSchema,
  props: z.record(z.unknown()),
  assetId: z.string().optional(),
  parentId: z.string().optional(),
  states: layerStatesSchema,
});

export const THEME_MODES = ['light', 'dark'] as const;
export const THEME_CONTRASTS = ['standard', 'medium', 'high'] as const;
export const THEME_SHAPES = ['square', 'standard', 'full'] as const;
export const THEME_FONTS = ['system', 'rounded', 'serif', 'mono'] as const;
export const THEME_MOTIONS = ['none', 'standard', 'expressive'] as const;

const themeSchema = z.object({
  seed: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  mode: z.enum(THEME_MODES),
  contrast: z.enum(THEME_CONTRASTS),
  shape: z.enum(THEME_SHAPES),
  font: z.enum(THEME_FONTS),
  motion: z.enum(THEME_MOTIONS),
  preset: z.string().optional(),
});

const swipeSchema = z
  .object({
    left: z.string().optional(),
    right: z.string().optional(),
    up: z.string().optional(),
    down: z.string().optional(),
  })
  .optional();

const pageSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  kind: z.enum(['page', 'popup']),
  parentId: z.string().optional(),
  device: z.enum(['phone', 'pad', 'pc']).optional(),
  artboard: z.object({
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
  }),
  layers: z.array(layerSchema),
  swipeInteractions: swipeSchema,
});

/** 页面文件夹（schema 1.3）：纯组织容器 */
const folderSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  parentId: z.string().optional(),
});

const TRANSITIONS = ['none', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'fade', 'zoom'] as const;

const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('gotoPage'), targetPageId: z.string().min(1) }),
  z.object({ type: z.literal('openPopup'), targetPageId: z.string().min(1) }),
  z.object({ type: z.literal('closePopup'), targetPageId: z.string().min(1).optional() }),
  z.object({ type: z.literal('goBack') }),
]);

const interactionSchema = z.object({
  id: z.string().min(1),
  sourceLayerId: z.string().min(1),
  trigger: z.literal('click'),
  action: actionSchema,
  transition: z.enum(TRANSITIONS).optional(),
  /** 条目级交互（schema 1.3）：列表型组件内 0 基条目索引，缺省 = 整组件级 */
  itemIndex: z.number().int().nonnegative().optional(),
});

const assetSchema = z.object({
  id: z.string().min(1),
  mime: z.string().min(1),
  dataBase64: z.string(),
  width: z.number().finite().nonnegative(),
  height: z.number().finite().nonnegative(),
  bytes: z.number().finite().nonnegative(),
});

const colorTokensSchema = z
  .object({
    primary: z.string(),
    success: z.string(),
    warning: z.string(),
    danger: z.string(),
    text: z.string(),
    textSecondary: z.string(),
    border: z.string(),
    surface: z.string(),
    background: z.string(),
  })
  .partial();

export const tokensSchema = z
  .object({
    colors: colorTokensSchema,
    radius: z.object({ sm: z.number().finite(), md: z.number().finite(), lg: z.number().finite() }).partial(),
    fontSize: z.object({ sm: z.number().finite(), md: z.number().finite(), lg: z.number().finite() }).partial(),
    fontFamily: z.string().optional(),
  })
  .partial();

const projectFileSchema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  project: z.object({
    id: z.string().min(1),
    name: z.string(),
    artboardType: z.enum(['mobile', 'pad', 'web', 'admin']),
    styleMode: z.enum(['lofi', 'hifi']),
    tokens: tokensSchema.optional(),
    theme: themeSchema.optional(),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
    pages: z.array(pageSchema).min(1),
    folders: z.array(folderSchema).optional(),
    interactions: z.array(interactionSchema),
  }),
  assets: z.record(assetSchema),
});

function fail(code: ErrorCode, warnings: ValidationWarning[] = [], detail?: string): ValidationErr {
  return { ok: false, code, message: ERROR_MESSAGES[code], warnings, ...(detail ? { detail } : {}) };
}

/** 判断交互的目标是否合法（供校验与交互面板共用）。 */
export function isInteractionTargetValid(
  pages: { id: string; kind: 'page' | 'popup' }[],
  action: Interaction['action'],
): boolean {
  const target = action.type === 'closePopup' || action.type === 'goBack' ? undefined : pages.find((p) => p.id === action.targetPageId);
  switch (action.type) {
    case 'gotoPage':
      return !!target && target.kind === 'page';
    case 'openPopup':
      return !!target && target.kind === 'popup';
    case 'closePopup':
      return action.targetPageId === undefined || (!!target && target.kind === 'popup');
    case 'goBack':
      return true;
    default:
      return false;
  }
}

/**
 * 按 4.2 顺序校验工程文件。
 * 1) 版本 → 2) pages ≥ 1 → 3) 每页 ≤ 300 图层 → 4) 几何合法性（zod）→ 5) 交互悬空剔除并警告 → 6) 资源缺失警告。
 */
export function validateProjectFile(raw: unknown): ValidationResult {
  const warnings: ValidationWarning[] = [];

  if (!isRecord(raw) || typeof raw.schemaVersion !== 'string') {
    return fail('E_FILE_INVALID', warnings, 'missing schemaVersion');
  }

  let candidate: unknown = raw;
  if (raw.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    try {
      candidate = migrateToCurrent(raw);
    } catch {
      return fail('E_SCHEMA_VERSION_UNSUPPORTED', warnings);
    }
  }

  const parsed = projectFileSchema.safeParse(candidate);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const detail = first ? `${first.path.join('.') || '(root)'}: ${first.message}` : undefined;
    return fail('E_FILE_INVALID', warnings, detail);
  }

  const base = parsed.data as unknown as ProjectFile;

  for (const page of base.project.pages) {
    if (page.layers.length > MAX_LAYERS_PER_PAGE) {
      return fail('E_LAYER_LIMIT', warnings, `page ${page.id} has ${page.layers.length} layers`);
    }
  }

  // 4.5) 编组完整性：清理悬空 childrenIds / parentId，保证渲染与图层面板一致。
  for (const page of base.project.pages) {
    const ids = new Set(page.layers.map((l) => l.id));
    const groupIds = new Set(page.layers.filter((l) => l.type === 'group').map((l) => l.id));
    for (const layer of page.layers) {
      if (layer.type === 'group') {
        const children = Array.isArray(layer.props.childrenIds)
          ? (layer.props.childrenIds as unknown[]).filter((id): id is string => typeof id === 'string' && ids.has(id))
          : [];
        layer.props.childrenIds = children;
      }
    }
    for (const layer of page.layers) {
      if (layer.parentId && (!ids.has(layer.parentId) || !groupIds.has(layer.parentId))) delete layer.parentId;
    }
  }

  // 4.6) 页面树完整性（schema 1.3）：文件夹 id 去重；页面 / 文件夹的悬空 parentId 视为根级；打破父链环。
  {
    const seenFolder = new Set<string>();
    const folders = (base.project.folders ?? []).filter((f) => {
      if (seenFolder.has(f.id)) return false;
      seenFolder.add(f.id);
      return true;
    });
    const folderIds = new Set(folders.map((f) => f.id));
    const byId = new Map(folders.map((f) => [f.id, f]));
    for (const folder of folders) {
      // 沿父链找环：重复出现即环，断开为根级
      const chain = new Set<string>([folder.id]);
      let cur = folder;
      while (cur.parentId && folderIds.has(cur.parentId)) {
        if (chain.has(cur.parentId)) {
          delete folder.parentId;
          break;
        }
        chain.add(cur.parentId);
        cur = byId.get(cur.parentId)!;
      }
      if (folder.parentId && !folderIds.has(folder.parentId)) delete folder.parentId;
    }
    for (const page of base.project.pages) {
      if (page.parentId && !folderIds.has(page.parentId)) delete page.parentId;
    }
    base.project.folders = folders;
  }

  // 页面级滑动交互：目标必须是存在的普通页面，否则剔除。
  let droppedSwipes = 0;
  for (const page of base.project.pages) {
    const raw = page.swipeInteractions;
    if (!raw) continue;
    const next: typeof raw = {};
    for (const dir of ['left', 'right', 'up', 'down'] as const) {
      const targetId = raw[dir];
      if (!targetId) continue;
      const target = base.project.pages.find((p) => p.id === targetId);
      if (target && target.kind === 'page') next[dir] = targetId;
      else droppedSwipes += 1;
    }
    page.swipeInteractions = Object.keys(next).length > 0 ? next : undefined;
  }
  if (droppedSwipes > 0) {
    warnings.push({
      code: 'E_INTERACTION_DANGLING',
      message: `已忽略 ${droppedSwipes} 个无效的滑动手势目标`,
      count: droppedSwipes,
    });
  }

  // 5) 交互校验：sourceLayerId 存在；目标页面存在且类型匹配；否则剔除并记录警告。
  const layerIds = new Set<string>();
  for (const page of base.project.pages) {
    for (const layer of page.layers) layerIds.add(layer.id);
  }
  const kept: Interaction[] = [];
  let removed = 0;
  for (const it of base.project.interactions) {
    const valid = layerIds.has(it.sourceLayerId) && isInteractionTargetValid(base.project.pages, it.action);
    if (!valid) {
      removed += 1;
      continue;
    }
    // 同一 (sourceLayerId, itemIndex) 二元组仅一条 click 交互：重复时后者覆盖。
    const slotKey = (it: { sourceLayerId: string; itemIndex?: number }): string => `${it.sourceLayerId}:${it.itemIndex ?? -1}`;
    const idx = kept.findIndex((k) => slotKey(k) === slotKey(it));
    if (idx >= 0) kept[idx] = it;
    else kept.push(it);
  }
  if (removed > 0) {
    warnings.push({
      code: 'E_INTERACTION_DANGLING',
      message: ERROR_MESSAGES.E_INTERACTION_DANGLING.replace('N', String(removed)),
      count: removed,
    });
  }

  // 6) 资源缺失：不阻断、不删除引用，渲染为灰底占位。
  let missingAssets = 0;
  for (const page of base.project.pages) {
    for (const layer of page.layers) {
      if (layer.assetId !== undefined && !(layer.assetId in base.assets)) missingAssets += 1;
    }
  }
  if (missingAssets > 0) {
    warnings.push({
      code: 'E_ASSET_MISSING',
      message: ERROR_MESSAGES.E_ASSET_MISSING,
      count: missingAssets,
    });
  }

  const file: ProjectFile = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    project: { ...base.project, interactions: kept },
    assets: base.assets,
  };
  return { ok: true, file, warnings };
}

/** 解析 JSON 文本并校验；非法 JSON 一律 E_FILE_INVALID。 */
export function parseProjectJson(text: string): ValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('E_FILE_INVALID', [], 'invalid JSON');
  }
  return validateProjectFile(raw);
}