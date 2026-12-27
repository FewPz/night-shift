// Lays something boxy flat: a picture of each of its six sides, beside each other and all in the same scale.
import type { Vec2, Vec3 } from "../../../apps/web/src/game/building/mesh";
import { onSheet, type Region } from "./patch";

export const SIDES = ["front", "back", "right", "left", "top", "bottom"] as const;
export type Side = (typeof SIDES)[number];

/** For a thing that looks to -z: which way every side faces, and where its picture goes right and down. */
const WAYS: Record<Side, readonly [facing: Vec3, right: Vec3, down: Vec3]> = {
  front: [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
  back: [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
  right: [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  left: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  // Seen by somebody who stands in front of it and looks down.
  top: [[0, 1, 0], [-1, 0, 0], [0, 0, -1]],
  bottom: [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
};
const along = (way: Vec3, at: Vec3) => way[0] * at[0] + way[1] * at[1] + way[2] * at[2];

export interface Dice {
  /** Metres that the region shows. */
  metres: Vec2;
  /** For `layFlat`: the side that a triangle belongs to, and the place of a corner on the region. */
  chart: (facing: Vec3) => number;
  spot: (at: Vec3, facing: Vec3, chart: number) => Vec2;
  /** For painters: the side whose picture shows a place of the region, and where on it that is, in metres from its top left corner. */
  read: (u: number, v: number) => { side: Side; x: number; y: number; wide: number; high: number } | undefined;
  /** The pixels of the picture of a side, for `Sheet.plain`. */
  pixels: (side: Side) => Region;
}

/** `low` and `high` are the corners of the thing. Between the pictures there is a `gap`, in metres. */
export function dice(region: Region, low: Vec3, high: Vec3, gap = 0.008): Dice {
  const [w, h, d] = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
  // Front and back are above top and bottom, and the ends stand beside them.
  const at: Record<Side, readonly [x: number, y: number, wide: number, high: number]> = {
    front: [0, 0, w, h], back: [w + gap, 0, w, h], top: [0, h + gap, w, d], bottom: [w + gap, h + gap, w, d],
    right: [2 * (w + gap), 0, d, h], left: [2 * (w + gap), h + gap, d, h],
  };
  const [wide, tall] = [2 * (w + gap) + d, h + gap + Math.max(d, h)];
  // The same scale in both directions, so that nothing is stretched.
  const metres: Vec2 = wide * region.h > tall * region.w ? [wide, (wide * region.h) / region.w] : [(tall * region.w) / region.h, tall];
  // Every way follows an axis, so that two corners are enough to find where it starts.
  const start = (way: Vec3) => Math.min(along(way, low), along(way, high));
  const starts = Object.fromEntries(SIDES.map((side) => [side, [start(WAYS[side][1]), start(WAYS[side][2])]])) as Record<Side, [number, number]>;
  return {
    metres,
    chart: (facing) => SIDES.reduce((best, side, i) => (along(WAYS[side][0], facing) > along(WAYS[SIDES[best]!][0], facing) ? i : best), 0),
    spot: (point, _, chart) => {
      const side = SIDES[chart]!;
      const [x, y] = at[side];
      return [(x + along(WAYS[side][1], point) - starts[side][0]) / metres[0], (y + along(WAYS[side][2], point) - starts[side][1]) / metres[1]];
    },
    read: (u, v) => {
      const [x, y] = [u * metres[0], v * metres[1]];
      const side = SIDES.find((name) => {
        const [x0, y0, a, b] = at[name];
        return x >= x0 - gap / 2 && y >= y0 - gap / 2 && x <= x0 + a + gap / 2 && y <= y0 + b + gap / 2;
      });
      if (!side) return undefined;
      const [x0, y0, a, b] = at[side];
      return { side, x: x - x0, y: y - y0, wide: a, high: b };
    },
    pixels: (side) => {
      const [x, y, a, b] = at[side];
      const [left, top] = onSheet(region, x / metres[0], y / metres[1]);
      const [right, bottom] = onSheet(region, (x + a) / metres[0], (y + b) / metres[1]);
      return { x: Math.floor(left), y: Math.floor(top), w: Math.ceil(right) - Math.floor(left), h: Math.ceil(bottom) - Math.floor(top) };
    },
  };
}
