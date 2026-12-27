// Few triangles laid over an exact shape: they sit where something bends, and long straight ribs need
// only long straight ones. Their pictures are views from straight ahead.
import { add, dot, scale, subtract, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Follow } from "../bones";
import { grid, type Patch, type Region } from "../patch";
import { type Distance, outwards } from "../solid";

/** What somebody sees who looks straight at a side: its size in metres, its top left corner, and where right and down are. */
export interface View {
  region: Region;
  size: Vec2;
  corner: Vec3;
  right: Vec3;
  down: Vec3;
}
/** Pixels at both edges of a region together that stay free of what is laid on it. */
const EDGES = 16;

export function spotOn({ corner, right, down, size }: View, at: Vec3): Vec2 {
  const from = subtract(at, corner);
  return [dot(from, right) / size[0], dot(from, down) / size[1]];
}
/** Metres that a whole region shows, for `Sheet.emboss`. */
export const metresOf = ({ region: { w, h }, size }: Pick<View, "region" | "size">): Vec2 => [(w * size[0]) / (w - EDGES), (h * size[1]) / (h - EDGES)];

/** A place close to a surface, and the way out there. */
export interface Near {
  at: Vec3;
  out: Vec3;
}
/** Moves a place along its way out until it lies on the surface. */
export function onto(shape: Distance, { at, out }: Near): Vec3 {
  let place = at;
  for (let turn = 0; turn < 4; turn++) place = add(place, out, -shape(...place));
  return place;
}

/** Lays a grid over a shape. Columns go to the right and rows down for somebody who looks at it from outside. */
export function panel<Row>(patch: Patch, shape: Distance, view: View, follow: Follow, columns: readonly number[], rows: readonly Row[], near: (column: number, row: Row) => Near): void {
  const first = patch.at.length;
  const [last, bottom] = [columns.length - 1, rows.length - 1];
  const place = (u: number, v: number) => onto(shape, near(columns[Math.round(u * last)]!, rows[Math.round(v * bottom)]!));
  grid(patch, last, bottom, place, { region: view.region, follow, metres: view.size, spot: (u, v) => spotOn(view, place(u, v)) });
  // The light follows the exact shape, and the close-up structure of the paint keeps its size.
  for (let i = first; i < patch.at.length; i++) {
    const at = patch.at[i]!;
    const [u, v] = spotOn(view, at);
    patch.facing[i] = outwards(shape, ...at);
    patch.metres[i] = [u * view.size[0], v * view.size[1]];
  }
}

/** A wall of a block that stands upright: which way it faces and runs, and how far it is from the middle. */
export interface Wall {
  out: Vec3;
  right: Vec3;
  /** Half of its length, and its distance from the middle. */
  half: number;
  far: number;
}
/** The four walls of a block, seen from outside. */
export const walls = (x: number, z: number): Record<"front" | "back" | "right" | "left", Wall> => ({
  front: { out: [0, 0, -1], right: [-1, 0, 0], half: x, far: z },
  back: { out: [0, 0, 1], right: [1, 0, 0], half: x, far: z },
  right: { out: [1, 0, 0], right: [0, 0, -1], half: z, far: x },
  left: { out: [-1, 0, 0], right: [0, 0, 1], half: z, far: x },
});

/** A wall as it is seen from straight ahead, so many metres of it, between two heights. */
export const sideView = (region: Region, { out, right, far }: Wall, long: number, top: number, bottom: number): View => ({
  region, right, down: [0, -1, 0], size: [long, top - bottom], corner: add(add([0, top, 0], out, far), right, -long / 2),
});

/** Height of a row, and how far it has gone around the edge above (or below, when negative), in quarters of a turn. */
export type Level = readonly [y: number, bend: number];

/**
 * A place on a wall, so far along it. Its ends are the middles of the round corners, where the next wall begins.
 * For rows that go around an edge, the height is that of the middle of its curve.
 */
export function onWall({ out, right, half, far }: Wall, corner: number, along: number, [y, bend]: Level): Near {
  const atEnd = Math.abs(along) >= half - 1e-6;
  const middle = add(scale(out, far - corner), right, atEnd ? Math.sign(along) * (half - corner) : along);
  const way = atEnd ? add(scale(out, Math.SQRT1_2), right, Math.sign(along) * Math.SQRT1_2) : out;
  const facing = add(scale(way, Math.cos((bend * Math.PI) / 2)), [0, 1, 0], Math.sin((bend * Math.PI) / 2));
  return { at: add(add(middle, facing, corner), [0, 1, 0], y), out: facing };
}
