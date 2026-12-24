import { describe, expect, it } from 'vitest';
import {
  canvasToScreen,
  clampScale,
  fitViewport,
  normalizeRect,
  screenToCanvas,
  zoomAt,
} from '../src/canvas/coords';
import type { ViewTransform } from '../src/canvas/coords';

const view: ViewTransform = { scale: 1.5, offset: { x: 40, y: -20 } };

describe('坐标换算 coords', () => {
  it('screen = canvas * scale + offset', () => {
    expect(canvasToScreen({ x: 100, y: 50 }, view)).toEqual({ x: 190, y: 55 });
  });

  it('canvas = (screen - offset) / scale，且与 canvasToScreen 互为逆运算', () => {
    const screen = canvasToScreen({ x: 123, y: 456 }, view);
    const back = screenToCanvas(screen, view);
    expect(back.x).toBeCloseTo(123, 6);
    expect(back.y).toBeCloseTo(456, 6);
  });

  it('缩放以指针为不动点：缩放前后指针下的画布点不变', () => {
    const pointer = { x: 320, y: 180 };
    const before = screenToCanvas(pointer, view);
    const zoomed = zoomAt(view, pointer, 2.5);
    const after = screenToCanvas(pointer, zoomed);
    expect(zoomed.scale).toBe(2.5);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    // 指针下的屏幕位置也没变
    expect(canvasToScreen(before, zoomed).x).toBeCloseTo(pointer.x, 6);
    expect(canvasToScreen(before, zoomed).y).toBeCloseTo(pointer.y, 6);
  });

  it('scale 限制在 [0.1, 4]', () => {
    expect(clampScale(0.01)).toBe(0.1);
    expect(clampScale(10)).toBe(4);
    expect(clampScale(1.5)).toBe(1.5);
    expect(zoomAt(view, { x: 0, y: 0 }, 99).scale).toBe(4);
    expect(zoomAt(view, { x: 0, y: 0 }, 0).scale).toBe(0.1);
  });

  it('fitViewport：画板在视口内居中，且缩放不超过 1', () => {
    const v = fitViewport({ width: 900, height: 700 }, { width: 375, height: 812 });
    expect(v.scale).toBeLessThanOrEqual(1);
    const left = v.offset.x;
    const right = v.offset.x + 375 * v.scale;
    // 居中（偏移取整，误差不超过 1px）
    expect(Math.abs(left - (900 - right))).toBeLessThanOrEqual(1);

    const big = fitViewport({ width: 900, height: 700 }, { width: 1440, height: 900 });
    expect(big.scale).toBeLessThan(1);
    expect(big.scale).toBeGreaterThan(0.1);
  });

  it('normalizeRect 处理反向拖拽', () => {
    expect(normalizeRect({ x: 10, y: 30 }, { x: 50, y: 5 })).toEqual({ x: 10, y: 5, width: 40, height: 25 });
  });
});