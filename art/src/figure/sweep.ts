// Things that run along a line: cables, handles, pipes and straps.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import type { Follow } from "./bones";
import { grid, type Patch, type Region } from "./patch";

export type Line = (t: number) => Vec3;

/** A smooth line through points, which is read from 0 to 1 in even steps. */
export function through(points: readonly Vec3[], closed = false): Line {
  const count = points.length;
  const point = (i: number): Vec3 => points[closed ? (i + count) % count : Math.min(count - 1, Math.max(0, i))]!;
  const raw = (at: number): Vec3 => {
    const i = Math.min(Math.floor(at), closed ? count : count - 2);
    const t = at - i;
    const [a, b, c, d] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
    return [0, 1, 2].map((k) => b[k]! + 0.5 * t * (c[k]! - a[k]! + t * (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]! + t * (3 * (b[k]! - c[k]!) + d[k]! - a[k]!)))) as unknown as Vec3;
  };
  const steps = count * 24;
  const last = closed ? count : count - 1;
  const fine = Array.from({ length: steps + 1 }, (_, i) => raw((i / steps) * last));
  const long = [0];
  for (let i = 1; i <= steps; i++) long.push(long[i - 1]! + Math.hypot(...subtract(fine[i]!, fine[i - 1]!)));
  return (t) => {
    const wanted = Math.min(1, Math.max(0, t)) * long[steps]!;
    let [low, high] = [0, steps];
    while (high - low > 1) {
      const half = (low + high) >> 1;
      if (long[half]! <= wanted) low = half;
      else high = half;
    }
    const gap = long[high]! - long[low]!;
    return add(fine[low]!, subtract(fine[high]!, fine[low]!), gap > 0 ? (wanted - long[low]!) / gap : 0);
  };
}

/** Length of a line in metres. */
export function lengthOf(line: Line, steps = 256): number {
  let long = 0;
  for (let i = 1; i <= steps; i++) long += Math.hypot(...subtract(line(i / steps), line((i - 1) / steps)));
  return long;
}

export interface SweepOptions {
  region: Region;
  follow: Follow;
  /** Half its thickness in metres, or how wide and how high it is along its way, for straps and wedges. */
  radius: number | ((t: number) => readonly [wide: number, high: number]);
  /** How many flat sides it has. */
  sides?: number;
  /** Metres between two rings. */
  step?: number;
  /** Which way its height points where it starts. */
  up?: Vec3;
  /** Metres after which its picture is laid on again, running back. */
  picture?: number;
}

/** Pulls a ring along a line. Its ends stay open: let the radius run out, or hide them in a plug. */
export function sweep(patch: Patch, line: Line, { region, follow, radius, sides = 6, step = 0.02, up = [0, 1, 0], picture }: SweepOptions): void {
  const long = lengthOf(line);
  const pictures = picture ? Math.max(1, Math.round(long / picture)) : 1;
  const rows = pictures * Math.max(1, Math.ceil(long / pictures / step));
  const size = typeof radius === "number" ? () => [radius, radius] as const : radius;

  // Every ring is turned as little as possible against the one before it.
  const rings: { at: Vec3; wide: Vec3; high: Vec3 }[] = [];
  let high = up;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const way = unit(subtract(line(Math.min(1, t + 0.002)), line(Math.max(0, t - 0.002))));
    const upright = add(high, way, -dot(high, way));
    high = Math.hypot(...upright) > 1e-3 ? unit(upright) : unit(cross(way, Math.abs(way[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]));
    const [wide, tall] = size(t);
    rings.push({ at: line(t), wide: scale(cross(high, way), wide), high: scale(high, tall) });
  }
  grid(patch, sides, rows, (u, v) => {
    const { at, wide, high: tall } = rings[Math.round(v * rows)]!;
    const turn = u * 2 * Math.PI;
    return add(add(at, wide, Math.cos(turn)), tall, Math.sin(turn));
  }, {
    region, follow, closed: true, metres: [2 * Math.PI * Math.max(...size(0.5)), long],
    spot: (u, v) => {
      const at = v * pictures;
      const from = Math.min(pictures - 1, Math.floor(at));
      return [u, from % 2 ? 1 - (at - from) : at - from];
    },
  });
}
