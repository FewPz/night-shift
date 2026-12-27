// Takes shapes apart into their sides. Every side gets a picture of its own in a scale of its own, so that
// the front is sharp and nothing is wasted on what stands against a wall.
import { add, cross, dot, subtract, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { MaterialName } from "../../../../apps/web/src/game/figure/format";
import { type Follow, only } from "../bones";
import { truth } from "../brushes";
import { onSheet, type Patch, type Region } from "../patch";
import type { Painter, Sheet } from "../sheet";
import { type Distance, outwards, type Shaped } from "../solid";
import { layFlat } from "../solids";

export interface Face {
  region: Region;
  /** Metres that the region shows. */
  metres: Vec2;
  /** Place on the region, from 0 to 1. When it goes `around`, the first number is a turn. */
  spot: (at: Vec3) => Vec2;
  around: boolean;
}

/** Which way a picture goes right and down, for somebody who looks at that side. */
const VIEWS = {
  front: [[-1, 0, 0], [0, -1, 0]],
  back: [[1, 0, 0], [0, -1, 0]],
  right: [[0, 0, -1], [0, -1, 0]],
  left: [[0, 0, 1], [0, -1, 0]],
  top: [[-1, 0, 0], [0, 0, -1]],
  bottom: [[1, 0, 0], [0, 0, -1]],
} as const satisfies Record<string, readonly [right: Vec3, down: Vec3]>;

export function metresOf(region: Region, density: number): Vec2 {
  const [left, top] = onSheet(region, 0, 0);
  const [right, bottom] = onSheet(region, 1, 1);
  return [(right - left) / density, (bottom - top) / density];
}
/** The picture that somebody sees who looks straight at a side. `corner` lies in its top left. */
export function seen(from: keyof typeof VIEWS, region: Region, density: number, corner: Vec3): Face {
  const [right, down] = VIEWS[from];
  const metres = metresOf(region, density);
  return { region, metres, around: false, spot: (at) => [(dot(right, at) - dot(right, corner)) / metres[0], (dot(down, at) - dot(down, corner)) / metres[1]] };
}

/** One patch for every side. `sideOf` says where a triangle belongs. Those that nobody can see belong nowhere and are left out. */
export function takeApart<Side extends string>(
  { position, normal, index }: Shaped, faces: Readonly<Record<Side, Face>>, sideOf: (facing: Vec3, middle: Vec3) => Side | undefined, material: MaterialName, follow: Follow,
): Patch[] {
  const corners = Object.fromEntries(Object.keys(faces).map((side) => [side, [] as number[]])) as Record<Side, number[]>;
  const middleOf = (list: Float32Array, face: Uint32Array) => [0, 1, 2].map((k) => (list[face[0]! * 3 + k]! + list[face[1]! * 3 + k]! + list[face[2]! * 3 + k]!) / 3) as unknown as Vec3;
  for (let i = 0; i < index.length; i += 3) {
    const face = index.subarray(i, i + 3);
    const side = sideOf(middleOf(normal, face), middleOf(position, face));
    if (side) corners[side].push(...face);
  }
  return (Object.keys(faces) as Side[]).map((side) => {
    const { region, metres, spot, around } = faces[side];
    return layFlat({ position, normal, index: Uint32Array.from(corners[side]) }, { name: side, material, mirrored: false, region, follow, metres, around, spot });
  });
}

/**
 * Paints the triangles of a shape. They are coarse: where they lie next to the true surface, what is
 * painted is still decided on the surface.
 */
export function paintPatch(sheet: Sheet, patch: Patch, region: Region, shape: Distance, paint: Painter, out: (at: Vec3) => number = () => 0): void {
  const lookAt = truth(shape);
  let on: Vec3 = [0, 0, 0];
  sheet.patch(patch, region, (place, dab) => paint({ ...place, at: on }, dab), (at) => {
    on = add(at, outwards(shape, ...at), -shape(...at));
    return lookAt(on);
  }, out);
}
/** The same for a region that shows nothing else, with what lies high and low on it. */
export function paintShape(sheet: Sheet, patch: Patch, region: Region, metres: Vec2, shape: Distance, paint: Painter, out?: (at: Vec3) => number): Sheet {
  paintPatch(sheet, patch, region, shape, paint, out);
  sheet.emboss(region, metres);
  return sheet;
}

/** For a print without a ground of its own, such as words that are printed right on a thing. Without this it is drawn on white. */
export const NO_GROUND = "<style>.item{background:transparent!important}</style>";

/** Lays the picture of something that was swept evenly along its way, also where its rings are not. `stops` tells how far along every ring is, from 0 to 1. */
export function evenly(patch: Patch, region: Region, stops: readonly number[]): Patch {
  const wide = patch.at.length / stops.length;
  const long = patch.metres.at(-1)![1];
  const stop = (i: number) => stops[Math.floor(i / wide)]!;
  return {
    ...patch,
    spot: patch.spot.map((_, i) => onSheet(region, (i % wide) / (wide - 1), stop(i))),
    metres: patch.metres.map(([around], i) => [around, stop(i) * long]),
  };
}

/** Leaves out triangles that nobody can see, and those that have shrunk to a line. */
export function seenOnly(patch: Patch, hidden: (corners: readonly Vec3[]) => boolean = () => false): Patch {
  const index: number[] = [];
  for (let i = 0; i < patch.index.length; i += 3) {
    const three = patch.index.slice(i, i + 3);
    const corners = three.map((number) => patch.at[number]!) as [Vec3, Vec3, Vec3];
    const area = Math.hypot(...cross(subtract(corners[1], corners[0]), subtract(corners[2], corners[0])));
    if (area > 1e-9 && !hidden(corners)) index.push(...three);
  }
  return { ...patch, index };
}

/** A copy of a patch that lies somewhere else: rolled around the line from its back to its front, then turned around the upright one. */
export function laid(patch: Patch, name: string, bone: string, at: Vec3, turn = 0, roll = 0): Patch {
  const [c, s, p, q] = [Math.cos(turn), Math.sin(turn), Math.cos(roll), Math.sin(roll)];
  const spin = ([x, y, z]: Vec3): Vec3 => {
    const [a, b] = [x * p - y * q, x * q + y * p];
    return [a * c + z * s, b, z * c - a * s];
  };
  return { ...patch, name, at: patch.at.map((place) => add(spin(place), at)), facing: patch.facing.map(spin), hold: patch.at.map(only(bone)) };
}
