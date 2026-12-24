import type { ArtboardType, DeviceKind, Layer, Page, Project, ProjectFile } from './types';

/** 设备顺序：手机 → 平板 → PC */
export const DEVICE_ORDER: readonly DeviceKind[] = ['phone', 'pad', 'pc'];

export const DEVICE_LABELS: Record<DeviceKind, string> = {
  phone: '手机',
  pad: '平板',
  pc: 'PC',
};

/** 各设备切换时使用的默认画板（PC 网页默认 1440×900；PC 后台页面切到 PC 时保留当前尺寸） */
export const DEVICE_ARTBOARD: Record<DeviceKind, { width: number; height: number }> = {
  phone: { width: 375, height: 812 },
  pad: { width: 768, height: 1024 },
  pc: { width: 1440, height: 900 },
};

/** 新建项目 / 新建页面时，画板家族 → 默认设备 */
export const DEVICE_OF_ARTBOARD: Record<ArtboardType, DeviceKind> = {
  mobile: 'phone',
  pad: 'pad',
  web: 'pc',
  admin: 'pc',
};

/** 吸附到边缘的判定阈值（画布像素）：≤ 该值视为贴边 / 锚定 */
export const ANCHOR_MARGIN = 32;

export interface ArtboardSize {
  width: number;
  height: number;
}

/** 页面所属设备：优先取 page.device；缺省时按项目画板类型（再退化为按画板宽度）推断。 */
export function deviceOfPage(page: Page, project?: Pick<Project, 'artboardType'> | null): DeviceKind {
  if (page.device) return page.device;
  if (project) return DEVICE_OF_ARTBOARD[project.artboardType] ?? 'phone';
  if (page.artboard.width >= 1100) return 'pc';
  if (page.artboard.width >= 600) return 'pad';
  return 'phone';
}

/** 页面从当前设备切换到目标设备时应使用的画板尺寸。 */
export function nextArtboardForDevice(
  page: Page,
  project: Pick<Project, 'artboardType'> | null | undefined,
  device: DeviceKind,
): ArtboardSize {
  const current = deviceOfPage(page, project);
  if (device === 'pc' && current === 'pc') return { width: page.artboard.width, height: page.artboard.height };
  return { ...DEVICE_ARTBOARD[device] };
}

function roundSize(n: number): number {
  return Math.max(1, Math.round(n));
}

/**
 * 单图层跨设备适配（纯函数）。目标：草图级的可读重排，而非像素级响应式。
 *
 * 横向优先级：
 *  1. 通栏（左右边距都 ≤ 0.5）：宽度随新画板拉伸（保留原有溢出/内缩差）
 *  2. 对称内容列（左右边距相等，差 ≤ 2）：保持宽度，在新画板中水平居中
 *  3. 右锚定（右边距 ≤ 32 且左边距 > 32）：保持右边距
 *  4. 左锚定（左边距 ≤ 32）：保持左边距与宽度
 *  5. 水平居中（中心偏差 ≤ 2）：保持宽度并重新居中
 *  6. 其余：位置与宽度按新/旧宽度比例缩放
 * 纵向优先级：
 *  1. 通高（上下边距都 ≤ 0.5）：高度随新画板拉伸
 *  2. 底锚定（底边距 ≤ 32 且顶边距 > 32）：保持底边距
 *  3. 其余：保持 y；若超出新画板底部则贴底上移
 */
export function adaptLayer(layer: Layer, from: ArtboardSize, to: ArtboardSize): Layer {
  const width = layer.width;
  const height = layer.height;
  const left = layer.x;
  const right = from.width - (layer.x + layer.width);
  const top = layer.y;
  const bottom = from.height - (layer.y + layer.height);

  let x = layer.x;
  let w = width;

  if (left <= 0.5 && right <= 0.5) {
    // 1) 通栏
    x = layer.x;
    w = roundSize(width + (to.width - from.width));
  } else if (Math.abs(left - right) <= 2 && (left > 0 || right > 0)) {
    // 2) 对称内容列
    w = width;
    x = Math.max(0, Math.round((to.width - width) / 2));
  } else if (right <= ANCHOR_MARGIN && left > ANCHOR_MARGIN) {
    // 3) 右锚定
    x = Math.round(to.width - right - width);
  } else if (left <= ANCHOR_MARGIN) {
    // 4) 左锚定
    x = layer.x;
  } else if (Math.abs(layer.x + width / 2 - from.width / 2) <= 2) {
    // 5) 水平居中
    x = Math.max(0, Math.round((to.width - width) / 2));
  } else {
    // 6) 比例缩放
    const ratio = to.width / from.width;
    x = Math.round(layer.x * ratio);
    w = roundSize(width * ratio);
  }

  let y = layer.y;
  let h = height;

  if (top <= 0.5 && bottom <= 0.5) {
    // 通高
    h = roundSize(height + (to.height - from.height));
  } else if (bottom <= ANCHOR_MARGIN && top > ANCHOR_MARGIN) {
    // 底锚定
    y = Math.round(to.height - bottom - height);
  } else {
    y = layer.y;
    if (y + height > to.height) y = Math.max(0, to.height - height);
  }

  return { ...layer, x, y, width: w, height: h };
}

/** 批量适配图层；画板尺寸未变化时仅返回浅拷贝。 */
export function adaptLayers(layers: Layer[], from: ArtboardSize, to: ArtboardSize): Layer[] {
  if (from.width === to.width && from.height === to.height) return layers.map((l) => ({ ...l }));
  return layers.map((layer) => adaptLayer(layer, from, to));
}

/** 把页面适配到目标设备（纯函数，不改原对象）。 */
export function adaptPageToDevice(
  page: Page,
  device: DeviceKind,
  project?: Pick<Project, 'artboardType'> | null,
): Page {
  const current = deviceOfPage(page, project);
  if (current === device) return { ...page, device, artboard: { ...page.artboard }, layers: page.layers.map((l) => ({ ...l })) };
  const artboard = nextArtboardForDevice(page, project, device);
  return {
    ...page,
    device,
    artboard: { ...artboard },
    layers: adaptLayers(page.layers, page.artboard, artboard),
  };
}

/**
 * 以指定设备整体预览工程（用于预览时切换设备，不修改已保存数据）。
 * 普通页面按目标设备重排；弹窗保持自身画板尺寸，仅标记设备。
 */
export function adaptProjectForDevice(file: ProjectFile, device: DeviceKind): ProjectFile {
  const project = file.project;
  return {
    ...file,
    project: {
      ...project,
      pages: project.pages.map((page) =>
        page.kind === 'page' ? adaptPageToDevice(page, device, project) : { ...page, device },
      ),
    },
  };
}