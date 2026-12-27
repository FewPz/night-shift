// Shapes that many things are made of: tubes with rings only where something changes, and blocks.
import { add, cross, dot, type Placement, scale, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Follow } from "../bones";
import { grid, onSheet, type Patch, type Region } from "../patch";
import { type Distance, outwards } from "../solid";

/** How a thing lies: turned around the vertical, then tipped forward, then rolled to its side, in degrees. */
export function lying(at: Vec3, turn: number, pitch = 0, roll = 0): Placement {
  const [a, b, c] = [turn, pitch, roll].map((degrees) => (degrees * Math.PI) / 180) as [number, number, number];
  const around = (axis: Vec3, angle: number) => (v: Vec3): Vec3 =>
    add(add(scale(v, Math.cos(angle)), cross(axis, v), Math.sin(angle)), axis, dot(axis, v) * (1 - Math.cos(angle)));
  const all = (v: Vec3) => around([0, 1, 0], a)(around([1, 0, 0], b)(around([0, 0, 1], c)(v)));
  return { at, x: all([1, 0, 0]), y: all([0, 1, 0]), z: all([0, 0, 1]) };
}
export const toWorld = ({ at, x, y, z }: Placement, [a, b, c]: Vec3): Vec3 => add(add(add(at, x, a), y, b), z, c);
export function toThing({ at, x, y, z }: Placement, place: Vec3): Vec3 {
  const from = subtract(place, at);
  return [dot(from, x), dot(from, y), dot(from, z)];
}
/** A direction, seen from the thing. */
export const wayInThing = ({ x, y, z }: Placement, way: Vec3): Vec3 => [dot(way, x), dot(way, y), dot(way, z)];
/** A shape that lies somewhere. */
export const placed = (shape: Distance, where: Placement): Distance => {
  const { at: [ax, ay, az], x: [xx, xy, xz], y: [yx, yy, yz], z: [zx, zy, zz] } = where;
  return (wx, wy, wz) => {
    const [a, b, c] = [wx - ax, wy - ay, wz - az];
    return shape(a * xx + b * xy + c * xz, a * yx + b * yy + c * yz, a * zx + b * zy + c * zz);
  };
};

/** A ring of a tube: its middle, and half of its size across and along `up`. */
export interface Ring {
  at: Vec3;
  wide: number;
  high?: number;
}
export interface TubeOptions {
  region: Region;
  follow: Follow;
  sides: number;
  /** Which way the height of the first ring points. */
  up?: Vec3;
  /** Place on the region for a turn around the tube and a way along its surface, both from 0 to 1. */
  spot?: (around: number, along: number) => Vec2;
}
/** Rings joined to a tube. Two rings in the same place, of which one has no size, close its end. */
export function tube(patch: Patch, rings: readonly Ring[], { region, follow, sides, up = [0, 1, 0], spot }: TubeOptions): void {
  const last = rings.length - 1;
  const different = (from: number, by: 1 | -1): number => {
    let i = from;
    while (i + by >= 0 && i + by <= last && Math.hypot(...subtract(rings[i]!.at, rings[from]!.at)) < 1e-6) i += by;
    return i;
  };
  const long = [0];
  for (let i = 1; i <= last; i++) long.push(long[i - 1]! + Math.hypot(...subtract(rings[i]!.at, rings[i - 1]!.at), rings[i]!.wide - rings[i - 1]!.wide));
  // Every ring is turned as little as possible against the one before it.
  let high = up;
  const frames = rings.map(({ at, wide, high: tall = wide }, i) => {
    const way = unit(subtract(rings[different(i, 1)]!.at, rings[different(i, -1)]!.at));
    high = unit(add(high, way, -dot(high, way)));
    return { at, wide: scale(cross(high, way), wide), high: scale(high, tall) };
  });
  grid(patch, sides, last, (u, v) => {
    const { at, wide, high: tall } = frames[Math.round(v * last)]!;
    return add(add(at, wide, Math.cos(u * 2 * Math.PI)), tall, Math.sin(u * 2 * Math.PI));
  }, {
    region, follow, closed: true, metres: [2 * Math.PI * Math.max(...rings.map(({ wide }) => wide)), long[last]!],
    spot: (u, v) => { const along = long[Math.round(v * last)]! / long[last]!; return spot ? spot(u, along) : [u, along]; },
  });
}
/** A rod along places in space, with flat ends. */
export const rod = (places: readonly Vec3[], thick: number): Ring[] =>
  [{ at: places[0]!, wide: 0 }, ...places.map((at) => ({ at, wide: thick })), { at: places.at(-1)!, wide: 0 }];

export type Face = "front" | "back" | "right" | "left" | "top" | "bottom";
/** Which way the sides of a block face, and which way is right and down for somebody who looks at them. */
const FACES: Record<Face, readonly [out: Vec3, right: Vec3, down: Vec3]> = {
  front: [[0, 0, -1], [-1, 0, 0], [0, -1, 0]], back: [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
  right: [[1, 0, 0], [0, 0, -1], [0, -1, 0]], left: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  top: [[0, 1, 0], [-1, 0, 0], [0, 0, -1]], bottom: [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
};
/** Where the picture of a side lies on a region, from 0 to 1: its top left corner and its size. */
export type Window = readonly [left: number, top: number, wide: number, high: number];

/** A block of six sides, or of those that are named. Round edges come from the exact `shape`, not from more triangles. */
export function block(patch: Patch, where: Placement, half: Vec3, windows: Partial<Record<Face, Window>>, region: Region, follow: Follow, shape?: Distance): void {
  for (const [name, [left, top, wide, high]] of Object.entries(windows) as [Face, Window][]) {
    const [out, right, down] = FACES[name];
    const size = (way: Vec3) => Math.abs(dot(way, half));
    const [a, b] = [size(right), size(down)];
    const first = patch.at.length;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const local = add(add(scale(out, size(out)), right, (u * 2 - 1) * a), down, (v * 2 - 1) * b);
      const at = toWorld(where, local);
      patch.at.push(at);
      patch.facing.push(shape ? outwards(shape, ...at) : subtract(toWorld(where, out), where.at));
      patch.spot.push(onSheet(region, left + u * wide, top + v * high));
      patch.metres.push([u * a * 2, v * b * 2]);
      patch.hold.push(follow(at));
    }
    patch.index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
  }
}
