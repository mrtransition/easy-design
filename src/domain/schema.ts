import { z } from 'zod';
import { ERROR_MESSAGES } from './errors';
import type { ErrorCode } from './errors';
import { CURRENT_SCHEMA_VERSION, migrateToCurrent } from './migration';
import type { Interaction, ProjectFile } from './types';
import { isRecord } from './errors';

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
});

export const layerSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    'rect', 'text', 'button', 'input', 'image', 'list', 'navbar', 'card', 'icon',
    'select', 'textarea', 'switch', 'checkbox', 'radio', 'date', 'number', 'search',
    'table', 'tabs', 'tag', 'avatar', 'badge', 'stats', 'progress', 'rate', 'slider',
    'breadcrumb', 'pagination', 'steps', 'timeline', 'bottomTab', 'sidebar',
    'collapse', 'modal', 'empty', 'skeleton', 'alert', 'divider', 'carousel', 'upload', 'tree', 'tooltip',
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
});

const pageSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  kind: z.enum(['page', 'popup']),
  device: z.enum(['phone', 'pad', 'pc']).optional(),
  artboard: z.object({
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
  }),
  layers: z.array(layerSchema),
});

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
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
    pages: z.array(pageSchema).min(1),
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
    // 一个图层最多一条 click 交互：sourceLayerId 重复时后者覆盖。
    const idx = kept.findIndex((k) => k.sourceLayerId === it.sourceLayerId);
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