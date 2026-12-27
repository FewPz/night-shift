// Brushes that the painters of all figures share. Lengths are in metres.
import type { Vec3 } from "../../../apps/web/src/game/building/mesh";
import { hexToLinear } from "../image";
import { clamp, noise, rough, step } from "../noise";
import type { Dab } from "./sheet";
import { type Distance, outwards } from "./solid";

export type Color = readonly [number, number, number];
export const color = (hex: string): Color => hexToLinear(hex);

/** Mixes a colour into what is there. */
export function over(dab: Dab, [r, g, b]: Color, amount: number): void {
  const t = clamp(amount);
  dab.color[0] += (r - dab.color[0]) * t;
  dab.color[1] += (g - dab.color[1]) * t;
  dab.color[2] += (b - dab.color[2]) * t;
}
export function times(dab: Dab, r: number, g = r, b = r): void {
  dab.color[0] *= r;
  dab.color[1] *= g;
  dab.color[2] *= b;
}
export const base = (dab: Dab, [r, g, b]: Color) => {
  dab.color = [r, g, b];
};
/** 1 on a line and 0 further away than its half width, with soft edges. */
export const line = (distance: number, half: number) => 1 - step(half * 0.4, half, Math.abs(distance));
/** Something that lies on top: high on the positive side of an edge. */
export const layer = (distance: number, thick: number) => thick * step(-0.0008, 0.0008, distance);
export const peak = (value: number, middle: number, wide: number) => Math.exp(-(((value - middle) / wide) ** 2));

/** A seam with its stitches: `across` is the distance to it and `along` runs along it, in metres. */
export function seam(dab: Dab, across: number, along: number, thread: Color): void {
  const near = line(across, 0.0011);
  if (near <= 0) return;
  const stitch = step(0.25, 0.4, Math.abs(((along / 0.0032) % 1) - 0.5) * 2 < 0.62 ? 1 : 0);
  over(dab, thread, near * stitch * 0.35);
  times(dab, 1 - near * (1 - stitch) * 0.22);
  dab.height -= near * 0.00035;
}

/** Small creases that stay in cloth that was sat and slept in. */
export function creased(dab: Dab, x: number, y: number, seed: number, strength: number): void {
  const bent = rough(x * 9, y * 9, seed + 5, 2) * 1.4;
  const ridge = (scale: number, s: number) => 1 - Math.abs(noise(x * scale + bent * 2, y * scale * 0.7 + bent, s) - 0.5) * 2;
  dab.height += (ridge(22, seed) ** 5 * 0.0011 + ridge(51, seed + 1) ** 4 * 0.0005) * strength;
}

/** Old water: a pale brown patch whose edge is darker than its middle. */
export function tideMark(x: number, y: number, seed: number, amount: number): number {
  const level = rough(x * 5, y * 5, seed, 4);
  const edge = 1 - amount;
  return 0.35 * step(edge, edge + 0.05, level) + 0.65 * line(level - edge - 0.012, 0.02);
}

/** Round drops of all sizes, at most one in a cell and only in some of the cells. */
export function drops(x: number, y: number, cell: number, seed: number, share: number): number {
  let on = 0;
  const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
  for (let j = cy - 1; j <= cy + 1; j++) {
    for (let i = cx - 1; i <= cx + 1; i++) {
      if (noise(i, j, seed) > share) continue;
      const r = cell * (0.07 + 0.22 * noise(i, j, seed + 1) ** 2);
      const [dx, dy] = [x - (i + 0.25 + 0.5 * noise(i, j, seed + 2)) * cell, y - (j + 0.25 + 0.5 * noise(i, j, seed + 3)) * cell];
      // The larger ones ran down a little.
      const far = Math.hypot(dx, dy > 0 ? dy : dy / (1 + 45 * r)) * (0.88 + 0.24 * noise(x * 900, y * 900, seed));
      on = Math.max(on, 1 - step(r * 0.86, r, far));
    }
  }
  return on;
}
/** Something wet that was wiped across: strands of it, thinner towards the end. */
export function wipe(along: number, across: number, long: number, wide: number, seed: number): number {
  if (along < 0 || along > long || Math.abs(across) > wide) return 0;
  const t = along / long;
  const strands = noise(across * 520, along * 9, seed) * 0.6 + noise(across * 1300, along * 22, seed + 1) * 0.4;
  return step(0.2 + 0.42 * t, 0.42 + 0.42 * t, strands) * step(1, 0.72, Math.abs(across) / wide) * step(0, 0.08, t) * (1 - 0.45 * t);
}


/** Exact direction and how open a place is, straight from the shape. */
export const truth = (shape: Distance) => (at: Vec3) => {
  const facing = outwards(shape, ...at);
  let open = 1;
  for (const [far, weight] of [[0.0035, 0.55], [0.009, 0.4], [0.02, 0.3], [0.042, 0.22]] as const) {
    const left = shape(at[0] + facing[0] * far, at[1] + facing[1] * far, at[2] + facing[2] * far);
    open -= weight * clamp(1 - left / far);
  }
  return { facing, open: clamp(open, 0.12) };
};

/**
 * How sharply a shape bends outwards at a place, from 0 on something flat to 1 on an edge, where paint
 * is worn off first. It looks `wide` metres below the surface: less than half of the thinnest wall.
 */
export function edge(shape: Distance, at: Vec3, facing: Vec3, wide: number): number {
  const deep = shape(at[0] - facing[0] * wide, at[1] - facing[1] * wide, at[2] - facing[2] * wide);
  return clamp((1 + deep / wide) / 0.3);
}
