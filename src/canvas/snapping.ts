/** 吸附阈值：屏幕 6px → 画布单位 6 / scale */
export const SNAP_THRESHOLD_PX = 6;

export interface RectLike {
  id?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible?: boolean;
}

export interface Guide {
  axis: 'x' | 'y';
  /** 画布坐标：x 轴辅助线位于 x=position（竖线），y 轴辅助线位于 y=position（横线） */
  position: number;
  from: number;
  to: number;
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: Guide[];
}

export function snapThreshold(scale: number): number {
  const s = scale > 0 && Number.isFinite(scale) ? scale : 1;
  return SNAP_THRESHOLD_PX / s;
}

function edges(rect: RectLike, axis: 'x' | 'y'): [number, number, number] {
  return axis === 'x'
    ? [rect.x, rect.x + rect.width / 2, rect.x + rect.width]
    : [rect.y, rect.y + rect.height / 2, rect.y + rect.height];
}

interface Candidate {
  position: number;
  from: number;
  to: number;
}

function axisCandidates(axis: 'x' | 'y', others: RectLike[], artboard: { width: number; height: number }): Candidate[] {
  const size = axis === 'x' ? artboard.width : artboard.height;
  const full = axis === 'x' ? artboard.height : artboard.width;
  const list: Candidate[] = [
    { position: 0, from: 0, to: full },
    { position: size / 2, from: 0, to: full },
    { position: size, from: 0, to: full },
  ];
  for (const rect of others) {
    if (rect.visible === false) continue;
    const [a, b, c] = edges(rect, axis);
    const from = axis === 'x' ? rect.y : rect.x;
    const to = axis === 'x' ? rect.y + rect.height : rect.x + rect.width;
    list.push({ position: a, from, to }, { position: b, from, to }, { position: c, from, to });
  }
  return list;
}

function snapAxis(
  moving: RectLike,
  others: RectLike[],
  artboard: { width: number; height: number },
  axis: 'x' | 'y',
  threshold: number,
): { delta: number; guide?: Guide } {
  const candidates = axisCandidates(axis, others, artboard);
  const movingEdges = edges(moving, axis);

  let best: { delta: number; position: number } | undefined;
  for (const edge of movingEdges) {
    for (const cand of candidates) {
      const dist = Math.abs(edge - cand.position);
      if (dist <= threshold && (!best || dist < Math.abs(best.delta) - 1e-9)) {
        best = { delta: cand.position - edge, position: cand.position };
      }
    }
  }
  if (!best) return { delta: 0 };

  // 辅助线长度：覆盖对齐两端（移动后矩形 + 位于同一候选线上的参照矩形）
  const moved: RectLike =
    axis === 'x'
      ? { ...moving, x: moving.x + best.delta }
      : { ...moving, y: moving.y + best.delta };
  let from = axis === 'x' ? moved.y : moved.x;
  let to = axis === 'x' ? moved.y + moved.height : moved.x + moved.width;
  for (const cand of candidates) {
    if (Math.abs(cand.position - best.position) < 1e-6) {
      from = Math.min(from, cand.from);
      to = Math.max(to, cand.to);
    }
  }
  return {
    delta: best.delta,
    guide: { axis, position: best.position, from, to },
  };
}

/**
 * 移动吸附（纯函数）。
 * 吸附源：画板 x: 0/W/2/W、y: 0/H/2/H + 其他可见图层（left/center/right、top/center/bottom）。
 * 候选线与待吸附边距离 ≤ 6/scale 时吸附，多条命中取最近的一条。
 */
export function computeSnap(
  moving: RectLike,
  others: RectLike[],
  artboard: { width: number; height: number },
  scale: number,
  opts: { snapX?: boolean; snapY?: boolean } = {},
): SnapResult {
  const threshold = snapThreshold(scale);
  const guides: Guide[] = [];
  let dx = 0;
  let dy = 0;

  if (opts.snapX !== false) {
    const rx = snapAxis(moving, others, artboard, 'x', threshold);
    dx = rx.delta;
    if (rx.guide) guides.push(rx.guide);
  }
  if (opts.snapY !== false) {
    const ry = snapAxis(moving, others, artboard, 'y', threshold);
    dy = ry.delta;
    if (ry.guide) guides.push(ry.guide);
  }
  return { dx, dy, guides };
}