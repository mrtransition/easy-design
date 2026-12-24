export interface Point {
  x: number;
  y: number;
}

export interface ViewTransform {
  scale: number;
  offset: Point;
}

export interface Size {
  width: number;
  height: number;
}

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 4;

/** screen = canvas * scale + offset */
export function screenToCanvas(screen: Point, view: ViewTransform): Point {
  return {
    x: (screen.x - view.offset.x) / view.scale,
    y: (screen.y - view.offset.y) / view.scale,
  };
}

/** canvas = (screen - offset) / scale */
export function canvasToScreen(canvas: Point, view: ViewTransform): Point {
  return {
    x: canvas.x * view.scale + view.offset.x,
    y: canvas.y * view.scale + view.offset.y,
  };
}

export function clampScale(scale: number, min: number = MIN_SCALE, max: number = MAX_SCALE): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(max, Math.max(min, scale));
}

/** 以指针位置为不动点缩放：缩放前后指针下的画布点不变。 */
export function zoomAt(view: ViewTransform, pointerScreen: Point, nextScale: number): ViewTransform {
  const scale = clampScale(nextScale);
  const anchor = screenToCanvas(pointerScreen, view);
  return {
    scale,
    offset: {
      x: pointerScreen.x - anchor.x * scale,
      y: pointerScreen.y - anchor.y * scale,
    },
  };
}

/** 计算让画板在视口内居中的视图变换（缩放不超过 1）。 */
export function fitViewport(viewport: Size, content: Size, padding = 48): ViewTransform {
  const availW = Math.max(1, viewport.width - padding * 2);
  const availH = Math.max(1, viewport.height - padding * 2);
  const scale = clampScale(Math.min(availW / content.width, availH / content.height, 1), 0.05, 1);
  return {
    scale,
    offset: {
      x: Math.round((viewport.width - content.width * scale) / 2),
      y: Math.round(Math.max(16, (viewport.height - content.height * scale) / 2)),
    },
  };
}

export function isPointInRect(point: Point, rect: { x: number; y: number; width: number; height: number }): boolean {
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
}

export function normalizeRect(a: Point, b: Point): { x: number; y: number; width: number; height: number } {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}