// Bones with flesh around them: what the head, the hands and the legs of the ghost are put together from.
import { add, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { blend, type Distance } from "../solid";

/** A piece of bone that is so thick at its two ends. */
interface Stick { a: Vec3; b: Vec3; ra: number; rb: number }
/** Bones that follow each other without a joint that shows. */
export type Line = readonly Stick[];
export const stick = (a: Vec3, ra: number, b: Vec3, rb: number): Line => [{ a, b, ra, rb }];
/** Through points, each with how thick it is there. */
export const chain = (...points: readonly (readonly [Vec3, number])[]): Line => points.slice(1).map(([b, rb], i) => ({ a: points[i]![0], ra: points[i]![1], b, rb }));
export const between = (a: Vec3, b: Vec3, share: number): Vec3 => add(scale(a, 1 - share), b, share);

/** A smooth line through points, cut into `parts` between every two of them. */
export function curve(parts: number, ...points: readonly (readonly [Vec3, number])[]): Line {
  const at = (i: number, k: number) => {
    const [place, thick] = points[Math.min(points.length - 1, Math.max(0, i))]!;
    return k < 3 ? place[k]! : thick;
  };
  return chain(...Array.from({ length: (points.length - 1) * parts + 1 }, (_, n) => {
    const i = Math.min(points.length - 2, Math.floor(n / parts));
    const t = n / parts - i;
    const [x, y, z, thick] = [0, 1, 2, 3].map((k) => {
      const [a, b, c, d] = [at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k)];
      return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    }) as [number, number, number, number];
    return [[x, y, z] as Vec3, thick] as const;
  }));
}

interface Ball { middle: Vec3; reach: number }
/** A ball around lines, to see at once that they are far away. */
function around(sticks: Line): Ball {
  const ends = sticks.flatMap(({ a, b }) => [a, b]);
  const middle = [0, 1, 2].map((k) => (Math.min(...ends.map((end) => end[k]!)) + Math.max(...ends.map((end) => end[k]!))) / 2) as [number, number, number];
  const far = (at: Vec3, r: number) => Math.hypot(...subtract(at, middle)) + r;
  return { middle, reach: Math.max(...sticks.flatMap(({ a, b, ra, rb }) => [far(a, ra), far(b, rb)])) };
}
const outside = (x: number, y: number, z: number, { middle, reach }: Ball): number => {
  const dx = x - middle[0];
  const dy = y - middle[1];
  const dz = z - middle[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - reach;
};

/**
 * Many lines in one skin, with fillets of about `soft` between them. A shape asks for them millions of times, so they lie
 * in two long lists: a ball and the first and last stick for every line, and start, way, thickness for every stick.
 */
export interface Bunch { lines: Float64Array; sticks: Float64Array; soft: number; all: Ball }
const [PER_LINE, PER_STICK] = [6, 9];
export function bunch(lines: readonly Line[], soft: number): Bunch {
  let first = 0;
  const balls = lines.flatMap((sticks) => {
    const { middle, reach } = around(sticks);
    first += sticks.length;
    return [...middle, reach, (first - sticks.length) * PER_STICK, first * PER_STICK];
  });
  const sticks = lines.flat().flatMap(({ a, b, ra, rb }) => {
    const way = subtract(b, a);
    return [...a, ...way, 1 / Math.max(1e-12, dot(way, way)), ra, rb - ra];
  });
  return { lines: Float64Array.from(balls), sticks: Float64Array.from(sticks), soft, all: around(lines.flat()) };
}

/** Adds a bunch to what is there already, with a fillet of about `soft`. Does nothing when it is too far away to matter. */
export function grown(before: number, x: number, y: number, z: number, { lines, sticks, soft: inside, all }: Bunch, soft: number): number {
  const least = outside(x, y, z, all);
  if (least > before + soft) return before;
  // From afar the ball is near enough.
  if (least > 0.05) return Math.min(before, least);
  let far = 9;
  for (let i = 0; i < lines.length; i += PER_LINE) {
    const reach = lines[i + 3]! + Math.min(far + inside, before + soft);
    const mx = x - lines[i]!;
    const my = y - lines[i + 1]!;
    const mz = z - lines[i + 2]!;
    if (reach < 0 || mx * mx + my * my + mz * mz > reach * reach) continue;
    let near = 9;
    for (let k = lines[i + 4]!; k < lines[i + 5]!; k += PER_STICK) {
      const px = x - sticks[k]!;
      const py = y - sticks[k + 1]!;
      const pz = z - sticks[k + 2]!;
      const lx = sticks[k + 3]!;
      const ly = sticks[k + 4]!;
      const lz = sticks[k + 5]!;
      const share = (px * lx + py * ly + pz * lz) * sticks[k + 6]!;
      const t = share < 0 ? 0 : share > 1 ? 1 : share;
      const dx = px - lx * t;
      const dy = py - ly * t;
      const dz = pz - lz * t;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - sticks[k + 7]! - sticks[k + 8]! * t;
      if (d < near) near = d;
    }
    far = blend(far, near, inside);
  }
  return blend(before, far, soft);
}

/** Finds the skin below a place, coming from outside, and goes on so many metres below it. */
export function below(shape: Distance, at: Vec3, inwards: Vec3, deep: number): Vec3 {
  const way = unit(inwards);
  let now = add(at, way, -0.05);
  for (let i = 0; i < 80; i++) {
    const far = shape(now[0], now[1], now[2]);
    if (far < 0.00002) break;
    now = add(now, way, far * 0.8);
  }
  return add(now, way, deep);
}
/** Cords that lie just below the skin. The points are where they run, seen from outside, and how far they stand out there. */
export const cords = (skin: Distance, inwards: Vec3, thick: number, lines: readonly (readonly (readonly [at: Vec3, out: number])[])[]): Bunch =>
  bunch(lines.map((line) => curve(3, ...line.map(([at, out]) => [below(skin, at, inwards, thick - out), thick] as const))), 0.001);
