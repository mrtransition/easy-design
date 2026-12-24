import { describe, expect, it } from 'vitest';
import { computeSnap, snapThreshold } from '../src/canvas/snapping';
import type { RectLike } from '../src/canvas/snapping';

const ARTBOARD = { width: 375, height: 812 };

function rect(x: number, y: number, width = 50, height = 30, id?: string): RectLike {
  return { x, y, width, height, ...(id ? { id } : {}) };
}

describe('T06 吸附算法 snapping（纯函数）', () => {
  it('阈值按屏幕 6px 计：画布阈值 = 6 / scale', () => {
    expect(snapThreshold(1)).toBe(6);
    expect(snapThreshold(2)).toBe(3);
    expect(snapThreshold(0.5)).toBe(12);
  });

  it('6px 内吸附到画板左边缘（x = 0），并给出竖向辅助线', () => {
    const moving = rect(5, 300, 100, 40);
    const res = computeSnap(moving, [], ARTBOARD, 1);
    expect(res.dx).toBe(-5);
    expect(res.dy).toBe(0);
    const gx = res.guides.find((g) => g.axis === 'x');
    expect(gx).toBeDefined();
    expect(gx?.position).toBe(0);
    // 画板边线辅助线覆盖整个画板高度
    expect(gx?.from).toBe(0);
    expect(gx?.to).toBe(812);
  });

  it('恰好 6px 吸附；超过 6px 不吸附', () => {
    const at6 = computeSnap(rect(6, 300, 100, 40), [], ARTBOARD, 1);
    expect(at6.dx).toBe(-6);
    expect(at6.guides.some((g) => g.axis === 'x')).toBe(true);

    const over6 = computeSnap(rect(7, 300, 100, 40), [], ARTBOARD, 1);
    expect(over6.dx).toBe(0);
    expect(over6.dy).toBe(0);
    expect(over6.guides).toEqual([]);
  });

  it('阈值随缩放变化：scale = 2 时 5px 不吸附，scale = 1 时吸附', () => {
    const moving = rect(5, 300, 10, 10);
    expect(computeSnap(moving, [], ARTBOARD, 2).dx).toBe(0);
    expect(computeSnap(moving, [], ARTBOARD, 1).dx).toBe(-5);
  });

  it('多候选命中时取最近的一条', () => {
    // 移动矩形 x 边：200 / 200.5 / 201
    // A 左边线 205（距右边缘 4），B 左边线 202（距右边缘 1）→ 取更近的 B
    const moving = rect(200, 600, 1, 1);
    const a = rect(205, 100, 10, 20, 'a');
    const b = rect(202, 100, 20, 20, 'b');

    const withBoth = computeSnap(moving, [a, b], ARTBOARD, 1);
    expect(withBoth.dx).toBe(1);
    expect(withBoth.guides.find((g) => g.axis === 'x')?.position).toBe(202);

    // 只有 A 时（最近候选 205，距 201 为 4）→ 吸附到 205
    const onlyA = computeSnap(moving, [a], ARTBOARD, 1);
    expect(onlyA.dx).toBe(4);
    expect(onlyA.guides.find((g) => g.axis === 'x')?.position).toBe(205);
  });

  it('吸附到画板中心线与右边缘', () => {
    // 中心：375 / 2 = 187.5，移动矩形中心在 187.5 + 4 → 吸附 -4
    const centerMoving = rect(187.5 + 4 - 25, 300, 50, 30);
    const center = computeSnap(centerMoving, [], ARTBOARD, 1);
    expect(center.dx).toBe(-4);
    expect(center.guides.find((g) => g.axis === 'x')?.position).toBe(187.5);

    // 右边缘：移动矩形右边缘在 375 - 3 → 吸附 +3
    const rightMoving = rect(375 - 3 - 50, 300, 50, 30);
    const right = computeSnap(rightMoving, [], ARTBOARD, 1);
    expect(right.dx).toBe(3);
    expect(right.guides.find((g) => g.axis === 'x')?.position).toBe(375);
  });

  it('吸附到其他图层的边与中心，辅助线覆盖对齐两端', () => {
    const other = rect(100, 100, 100, 80, 'o'); // x: 100 / 150 / 200, y: 100 / 140 / 180
    const moving = rect(103, 143, 60, 30); // 左边 103 → 100 (d=3)；上边 143 → 140 (d=3)
    const res = computeSnap(moving, [other], ARTBOARD, 1);
    expect(res.dx).toBe(-3);
    expect(res.dy).toBe(-3);
    const gx = res.guides.find((g) => g.axis === 'x');
    const gy = res.guides.find((g) => g.axis === 'y');
    expect(gx?.position).toBe(100);
    // 竖向辅助线要覆盖 other 的 y 范围与移动后矩形的 y 范围
    expect(gx?.from).toBe(100);
    expect(gx?.to).toBe(180);
    expect(gy?.position).toBe(140);
    expect(gy?.from).toBe(100);
    expect(gy?.to).toBe(200);
  });

  it('不可见图层不作为吸附源；snapX / snapY 可分别关闭', () => {
    const hidden = { ...rect(104, 300, 40, 30), visible: false };
    expect(computeSnap(rect(100, 300, 1, 1), [hidden], ARTBOARD, 1).dx).toBe(0);

    const onlyX = computeSnap(rect(3, 300, 50, 30), [], ARTBOARD, 1, { snapY: false });
    expect(onlyX.dx).toBe(-3);
    expect(onlyX.dy).toBe(0);
    const onlyY = computeSnap(rect(3, 300, 50, 30), [], ARTBOARD, 1, { snapX: false });
    expect(onlyY.dx).toBe(0);
  });

  it('水平辅助线覆盖画板整宽', () => {
    const res = computeSnap(rect(100, 5, 50, 30), [], ARTBOARD, 1);
    expect(res.dy).toBe(-5);
    const gy = res.guides.find((g) => g.axis === 'y');
    expect(gy?.position).toBe(0);
    expect(gy?.from).toBe(0);
    expect(gy?.to).toBe(375);
  });
});