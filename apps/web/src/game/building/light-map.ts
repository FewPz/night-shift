import type { Chart, Vec3 } from "./mesh";

// How the light of the building is stored. The tool in `art` writes these files and the game
// reads them, so both use the same numbers.

/** Side of the light map in texels. */
export const LIGHT_MAP_SIZE = 2048;
/** Brightest light of lamps and of the sky that can be stored, in lux, both as square roots. */
export const LIGHT_RANGE = 160;
export const SKY_RANGE = 6;
/** Every piece starts on a block of the compressed format, so that neighbours do not mix. */
const BLOCK = 4;
/** Brightest reflection that can be stored. It is kept as a cube root. */
export const REFLECTION_RANGE = 64;
/** Side of a room's reflection picture, of which every coarser step is blurred for rougher surfaces. */
export const REFLECTION_SIZE = 128;
export const REFLECTION_STEPS = 5;

/** A chart's place on the light map, in texels. Its corners lie on the middles of the outer ones. */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function texelsOf({ size, density }: Chart): [w: number, h: number] {
  const fit = (length: number) => Math.min(LIGHT_MAP_SIZE, Math.max(2, Math.ceil(length * density) + 1));
  return [fit(size[0]), fit(size[1])];
}

/** Finds a place for every chart: tall ones first, side by side in rows. */
export function packCharts(charts: readonly Chart[]): Spot[] {
  const spots = charts.map((chart): Spot => {
    const [w, h] = texelsOf(chart);
    return { x: 0, y: 0, w, h };
  });
  const order = spots.map((_, i) => i).sort((a, b) => spots[b]!.h - spots[a]!.h || spots[b]!.w - spots[a]!.w || a - b);
  const pad = (length: number) => Math.ceil(length / BLOCK) * BLOCK;

  interface Row { y: number; h: number; x: number }
  const rows: Row[] = [];
  let bottom = 0;
  for (const i of order) {
    const spot = spots[i]!;
    const [w, h] = [pad(spot.w), pad(spot.h)];
    // The row that wastes the least height.
    let best: Row | undefined;
    for (const row of rows) if (row.h >= h && row.x + w <= LIGHT_MAP_SIZE && (!best || row.h < best.h)) best = row;
    if (!best || (best.h > h * 1.6 && bottom + h <= LIGHT_MAP_SIZE)) {
      best = { y: bottom, h, x: 0 };
      rows.push(best);
      bottom += h;
    }
    spot.x = best.x;
    spot.y = best.y;
    best.x += w;
  }
  if (bottom > LIGHT_MAP_SIZE) throw new Error(`the light map is too small: ${bottom} rows`);
  return spots;
}

/**
 * The directions that the light map gives the way to the light in: along the surface and down
 * it. The shader finds them from the normal in the same way.
 */
export function lightFrame(normal: Vec3): [along: Vec3, downwards: Vec3] {
  return [Math.abs(normal[0]) > 0.7 ? [0, 0, 1] : [1, 0, 0], Math.abs(normal[1]) > 0.6 ? [0, 0, 1] : [0, -1, 0]];
}

/** Turns a direction into a position on a square, so that a picture can hold all directions. */
export function toOctahedron(x: number, y: number, z: number): [u: number, v: number] {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z);
  let [u, v] = [x / sum, z / sum];
  if (y < 0) [u, v] = [(1 - Math.abs(v)) * Math.sign(u || 1), (1 - Math.abs(u)) * Math.sign(v || 1)];
  return [u * 0.5 + 0.5, v * 0.5 + 0.5];
}

export function fromOctahedron(u: number, v: number): [x: number, y: number, z: number] {
  let [x, z] = [u * 2 - 1, v * 2 - 1];
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0) [x, z] = [(1 - Math.abs(z)) * Math.sign(x || 1), (1 - Math.abs(x)) * Math.sign(z || 1)];
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}
