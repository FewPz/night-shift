// What the hair of both students has in common: places on the head, where hair ends, and the locks that it is made of.
import { add, cross, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { FACE } from "./anatomy";
import type { Follow } from "./bones";
import { grid, type Patch } from "./patch";
import { REGIONS } from "./regions";
import type { Distance } from "./solid";

export const MIDDLE: Vec3 = add(FACE, [0, 0.03, 0.012]);
export const RAD = Math.PI / 180;

/** From the crown down, and around the head from the face over the right ear, both in degrees. */
export const direction = (down: number, around: number): Vec3 => {
  const [a, b] = [down * RAD, around * RAD];
  return [Math.sin(a) * Math.sin(b), Math.cos(a), -Math.sin(a) * Math.cos(b)];
};

/** Reads a curve that is given by points, smoothly. */
export function curve(points: readonly (readonly [number, number])[], x: number): number {
  let i = 0;
  while (i < points.length - 2 && points[i + 1]![0] < x) i++;
  const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  return y0 + (y1 - y0) * t * t * (3 - 2 * t);
}
export const sideways = (around: number) => Math.abs(((((around + 180) % 360) + 360) % 360) - 180);

/** The place on a scalp in a direction. */
export function onScalp(way: Vec3, on: Distance): number {
  let far = 0.17;
  for (let i = 0; i < 24; i++) {
    const [x, y, z] = add(MIDDLE, way, far);
    const left = on(x, y, z);
    far -= left;
    if (Math.abs(left) < 1e-5) break;
  }
  return far;
}

/** 0 at the crown and 1 where the hair ends, which `edge` says for every direction around the head. Beyond that there is only skin. */
export function hairline(at: Vec3, edge: Parameters<typeof curve>[0]): number {
  const [x, y, z] = subtract(at, MIDDLE);
  const down = Math.atan2(Math.hypot(x, z), y) / RAD;
  return down / curve(edge, sideways(Math.atan2(x, -z) / RAD));
}

/** A place on a lock, with the way out of the head and the way along it. */
export interface LockPoint {
  at: Vec3;
  out: Vec3;
  along: Vec3;
}
/** Lays a thin strip of hair along a path, higher in its middle by so many times half its width. `strip` is the part of the picture that it shows. */
export function lay(patch: Patch, path: readonly LockPoint[], half: (v: number) => number, [left, wide]: readonly [number, number], follow: Follow, ridge = 0.42): void {
  const segments = path.length - 1;
  grid(patch, 2, segments, (u, v) => {
    const { at, out, along } = path[Math.round(v * segments)]!;
    const side = unit(cross(along, out));
    return add(add(at, side, (u * 2 - 1) * half(v)), out, u === 0.5 ? half(v) * ridge : 0);
  }, { region: REGIONS.hair, follow, metres: [0, 0], flip: true, spot: (u, v) => [left + wide * u, 0.04 + 0.95 * v] });
}
/** A head of hair is lit as a whole. Every lock for itself would look like a strip of paper. `own` is how much of its own direction it keeps. */
export const litAsOne = ({ at, facing }: Patch, middleOf: (at: Vec3) => Vec3 = () => MIDDLE, own = 0.35): void =>
  at.forEach((point, i) => (facing[i] = unit(add(scale(unit(subtract(point, middleOf(point))), 0.75), facing[i]!, own))));
