import type { Layer, LayerType } from './types';

export const TIDY_GRID = 8;
export const TIDY_MARGIN = 16;

function snap(n: number): number {
  return Math.max(1, Math.round(n / TIDY_GRID) * TIDY_GRID);
}

function snapCoord(n: number): number {
  return Math.round(n / TIDY_GRID) * TIDY_GRID;
}

const LIST_LIKE: readonly LayerType[] = ['list', 'card', 'table', 'collapse'];

/**
 * 一键排版（纯函数）：返回规整后的图层数组，不修改原对象。
 *
 * 1) 通栏组件贴边：导航栏 / 搜索栏贴画板顶部并拉满宽度，底部 Tab 贴底；
 * 2) 悬浮按钮归位：右下角的小尺寸按钮 / 图标按钮贴 16dp 安全边距；
 * 3) 列表类组件规整：列表项、卡片按 8dp 栅格垂直等距排列，宽度统一对齐；
 * 4) 全局栅格对齐：所有图层坐标与尺寸对齐 8px 栅格。
 */
export function tidyLayers(layers: Layer[], artboard: { width: number; height: number }): Layer[] {
  const out = layers.map((l) => ({ ...l, style: { ...l.style }, props: { ...l.props } }));

  // 1) 通栏组件贴边
  let topOffset = 0;
  const navbar = out.find((l) => l.type === 'navbar');
  if (navbar) {
    navbar.x = 0;
    navbar.y = 0;
    navbar.width = artboard.width;
    topOffset = navbar.height;
  }
  for (const layer of out) {
    if (layer.type === 'search') {
      layer.x = 0;
      layer.y = topOffset;
      layer.width = artboard.width;
      topOffset += layer.height;
    }
    if (layer.type === 'bottomTab') {
      layer.x = 0;
      layer.y = Math.max(0, artboard.height - layer.height);
      layer.width = artboard.width;
    }
  }

  // 2) 悬浮按钮归位（右下象限的小尺寸按钮 / 图标）
  const fabMax = 96;
  for (const layer of out) {
    if (layer.type !== 'button' && layer.type !== 'icon') continue;
    const small = layer.width <= fabMax && layer.height <= fabMax;
    const inBottomRight = layer.x + layer.width / 2 > artboard.width * 0.6 && layer.y + layer.height / 2 > artboard.height * 0.55;
    if (!small || !inBottomRight) continue;
    layer.x = Math.max(0, artboard.width - TIDY_MARGIN - layer.width);
    layer.y = Math.max(0, artboard.height - TIDY_MARGIN - layer.height);
  }

  // 3) 列表类组件：宽度对齐 + 垂直等距
  const listLike = out.filter((l) => LIST_LIKE.includes(l.type)).sort((a, b) => a.y - b.y);
  if (listLike.length >= 2) {
    const targetWidth = Math.max(...listLike.map((l) => l.width));
    const targetX = Math.min(...listLike.map((l) => l.x));
    let cursor = listLike[0].y;
    for (const layer of listLike) {
      layer.x = targetX;
      layer.width = targetWidth;
      layer.y = cursor;
      cursor += layer.height + TIDY_GRID;
    }
  }

  // 4) 全局 8px 栅格对齐（编组只校准包围盒，不重复移动成员）
  for (const layer of out) {
    layer.x = Math.max(0, snapCoord(layer.x));
    layer.y = Math.max(0, snapCoord(layer.y));
    layer.width = snap(layer.width);
    layer.height = snap(layer.height);
    if (layer.type !== 'group') {
      layer.x = Math.min(layer.x, Math.max(0, artboard.width - layer.width));
      layer.y = Math.min(layer.y, Math.max(0, artboard.height - layer.height));
    }
    // 通栏组件宽度严格等于画板宽度（画板宽度未必是 8 的倍数）
    if (layer.x === 0 && (layer.type === 'navbar' || layer.type === 'search' || layer.type === 'bottomTab')) {
      layer.width = artboard.width;
    }
  }
  return out;
}

/** 统计会被一键排版改动的图层数（用于提示与测试） */
export function tidyChangeCount(layers: Layer[], artboard: { width: number; height: number }): number {
  const next = tidyLayers(layers, artboard);
  let count = 0;
  for (let i = 0; i < layers.length; i += 1) {
    const a = layers[i];
    const b = next[i];
    if (a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height) count += 1;
  }
  return count;
}
