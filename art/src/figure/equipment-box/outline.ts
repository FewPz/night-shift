// Flat outlines with round corners, and the triangles that fill them, for what is cut out of foam.
import type { Vec2 } from "../../../../apps/web/src/game/building/mesh";

/** A corner, and how much of its two sides the curve around it takes away. */
export type Corner = readonly [x: number, y: number, cut: number];

export function rounded(corners: readonly Corner[], steps = 3): Vec2[] {
  return corners.flatMap(([x, y, cut], i) => {
    const towards = ([px, py]: Corner): Vec2 => {
      const share = cut / Math.hypot(px - x, py - y);
      return [x + (px - x) * share, y + (py - y) * share];
    };
    const [start, end] = [towards(corners.at(i - 1)!), towards(corners[(i + 1) % corners.length]!)];
    return Array.from({ length: cut > 0 ? steps + 1 : 1 }, (_, k): Vec2 => {
      const t = k / steps;
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      return [a * start[0] + b * x + c * end[0], a * start[1] + b * y + c * end[1]];
    });
  });
}
export const circle = (x: number, y: number, radius: number, steps: number): Vec2[] =>
  Array.from({ length: steps }, (_, i) => [x + radius * Math.cos((i / steps) * 2 * Math.PI), y + radius * Math.sin((i / steps) * 2 * Math.PI)]);

/** How far a place is outside of an outline. Inside it is negative. */
export function distanceTo(loop: readonly Vec2[], x: number, y: number): number {
  let [least, inside] = [Number.POSITIVE_INFINITY, false];
  for (let i = 0, k = loop.length - 1; i < loop.length; k = i++) {
    const [ax, ay] = loop[k]!;
    const [bx, by] = loop[i]!;
    const [ex, ey, px, py] = [bx - ax, by - ay, x - ax, y - ay];
    const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey || 1)));
    least = Math.min(least, (px - ex * t) ** 2 + (py - ey * t) ** 2);
    if (ay > y !== by > y && x < ax + ((y - ay) / ey) * ex) inside = !inside;
  }
  return Math.sqrt(least) * (inside ? -1 : 1);
}

/** Twice the area of a triangle, positive when it runs counterclockwise. */
const turn = ([ax, ay]: Vec2, [bx, by]: Vec2, [cx, cy]: Vec2) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const areaOf = (loop: readonly Vec2[]) => loop.reduce((sum, at, i) => sum + turn([0, 0], at, loop[(i + 1) % loop.length]!), 0);

/** Fills an outline that may have holes. The result counts the points of all loops, one loop after another. */
export function filled(loops: readonly (readonly Vec2[])[]): number[] {
  const points = loops.flat();
  let first = 0;
  const [outside, ...holes] = loops.map((loop, i) => {
    const numbers = loop.map((_, k) => first + k);
    first += loop.length;
    // The outline runs one way around, and the holes the other.
    return areaOf(loop) > 0 === (i === 0) ? numbers : numbers.reverse();
  });
  // A cut to every hole makes one long line out of all of them.
  let line = outside!;
  const crosses = (a: number, b: number, loop: readonly number[]) => loop.some((c, i) => {
    const d = loop[(i + 1) % loop.length]!;
    if (c === a || c === b || d === a || d === b) return false;
    const [p, q, r, s] = [a, b, c, d].map((number) => points[number]!) as [Vec2, Vec2, Vec2, Vec2];
    return turn(p, q, r) > 0 !== turn(p, q, s) > 0 && turn(r, s, p) > 0 !== turn(r, s, q) > 0;
  });
  for (const [number, hole] of holes.entries()) {
    const cuts = line.flatMap((a, i) => hole.map((b, k) => ({ i, k, a, b, long: Math.hypot(points[a]![0] - points[b]![0], points[a]![1] - points[b]![1]) }))).sort((one, other) => one.long - other.long);
    const { i, k } = cuts.find(({ a, b }) => ![line, ...holes.slice(number)].some((loop) => crosses(a, b, loop)))!;
    line = [...line.slice(0, i + 1), ...hole.slice(k), ...hole.slice(0, k + 1), ...line.slice(i)];
  }
  const index: number[] = [];
  while (line.length > 2) {
    let best = { i: -1, long: Number.POSITIVE_INFINITY };
    line.forEach((b, i) => {
      const [a, c] = [line.at(i - 1)!, line[(i + 1) % line.length]!];
      const [p, q, r] = [points[a]!, points[b]!, points[c]!];
      const long = Math.hypot(p[0] - r[0], p[1] - r[1]);
      if (long >= best.long || turn(p, q, r) <= 1e-12) return;
      const taken = line.some((d) => {
        const at = points[d]!;
        return d !== a && d !== b && d !== c && turn(p, q, at) >= 0 && turn(q, r, at) >= 0 && turn(r, p, at) >= 0;
      });
      if (!taken) best = { i, long };
    });
    if (best.i < 0) throw new Error("this outline crosses itself");
    index.push(line.at(best.i - 1)!, line[best.i]!, line[(best.i + 1) % line.length]!);
    line = line.filter((_, i) => i !== best.i);
  }
  return index;
}
