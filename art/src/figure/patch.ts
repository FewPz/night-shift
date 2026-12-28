// Triangles of a figure, with everything that the game needs to know about their corners.
import { add, cross, scale, subtract, type Vec2, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import type { Look } from "@night-shift/shared";
import type { MaterialName } from "../../../apps/web/src/game/figure/format";
import type { Bend } from "./bend";
import type { Follow, Hold } from "./bones";
import { along, type Tube } from "./cloth";

/** A piece of the pictures, in pixels. What is painted there stays away from its edge. */
export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}
const EDGE = 8;
/** From a place on the region to pixels on the sheet. */
export const onSheet = ({ x, y, w, h }: Region, u: number, v: number): Vec2 => [x + EDGE + u * (w - 2 * EDGE), y + EDGE + v * (h - 2 * EDGE)];

export interface Patch {
  name: string;
  material: MaterialName;
  mirrored: boolean;
  at: Vec3[];
  facing: Vec3[];
  /** In pixels of the sheet. */
  spot: Vec2[];
  /** Place on the cloth in metres. For hair the second number says how thick it is there. */
  metres: Vec2[];
  hold: Hold[];
  index: number[];
  bend?: Bend;
  /** Only somebody who looks like this has it. */
  look?: Look;
}

export const newPatch = (name: string, material: MaterialName, mirrored = false): Patch => ({
  name, material, mirrored, at: [], facing: [], spot: [], metres: [], hold: [], index: [],
});

export interface GridOptions {
  region: Region;
  follow: Follow;
  /** Size of the cloth in metres. */
  metres: Vec2;
  /** Joins the last column to the first. */
  closed?: boolean;
  /** Turns the surface around. */
  flip?: boolean;
  /** Which part of the region it uses. */
  spot?: (u: number, v: number) => Vec2;
}

/** A surface with `columns` by `rows` fields. Its outside is where columns go left when rows go down. */
export function grid(patch: Patch, columns: number, rows: number, place: (u: number, v: number) => Vec3, options: GridOptions): void {
  const { region, follow, metres, closed = false, flip = false, spot = (u, v) => [u, v] } = options;
  const first = patch.at.length;
  const wide = columns + 1;
  const points = Array.from({ length: (rows + 1) * wide }, (_, i) => place((i % wide) / columns, Math.floor(i / wide) / rows));
  const facing: Vec3[] = points.map(() => [0, 0, 0]);
  const sign = flip ? -1 : 1;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < columns; i++) {
      const [a, b, c, d] = [row * wide + i, row * wide + i + 1, (row + 1) * wide + i, (row + 1) * wide + i + 1];
      for (const [p, q, r] of [[a, c, b], [b, c, d]] as const) {
        const normal = scale(cross(subtract(points[q]!, points[p]!), subtract(points[r]!, points[p]!)), sign);
        for (const corner of [p, q, r]) facing[corner] = add(facing[corner]!, normal);
        patch.index.push(first + p, first + (flip ? r : q), first + (flip ? q : r));
      }
    }
  }
  if (closed) {
    for (let row = 0; row <= rows; row++) {
      const [start, end] = [row * wide, row * wide + columns];
      facing[start] = facing[end] = add(facing[start]!, facing[end]!);
    }
  }
  points.forEach((at, i) => {
    const [u, v] = [(i % wide) / columns, Math.floor(i / wide) / rows];
    const long = Math.hypot(...facing[i]!) || 1;
    patch.at.push(at);
    patch.facing.push(scale(facing[i]!, 1 / long));
    patch.spot.push(onSheet(region, ...spot(u, v)));
    patch.metres.push([u * metres[0], v * metres[1]]);
    patch.hold.push(follow(at));
  });
}

/** Reads the cloth at a place. */
export const onTube = (tube: Tube) => {
  const out = new Float32Array(3);
  return (u: number, v: number): Vec3 => {
    along(tube, u, v, out);
    return [out[0]!, out[1]!, out[2]!];
  };
};

/** The other side of the body. */
export const flipped = (at: Vec3): Vec3 => [-at[0], at[1], at[2]];
