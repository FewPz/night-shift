import { SHEET_SIZE, type StainArt, type StainName, STAIN_ART } from "./blood-sheet";
import { layerIndex } from "./finishes";
import { add, cross, dot, type Pane, scale, subtract, TINT_RANGE, unit, type Vec2, type Vec3 } from "./mesh";
import type { DrawData } from "./prepare";
import { smooth } from "./structure";

/** Something that was spilled, as if thrown at the building from `at` in the direction `into`. */
export interface Stain {
  art: StainName;
  at: Vec3;
  /** Way that it was thrown, which the top of the picture points across. */
  into: Vec3;
  /** Direction on the surface that the top of the picture points to. */
  up: Vec3;
  /** Width in metres, when it differs from the drawing. The height follows. */
  width?: number;
  flip?: boolean;
  /** How far before and behind `at` it still lands on something. */
  depth?: number;
  /** 1 shines like fresh blood, 0 has dried. */
  wet?: number;
  /** From 0 to 1: old blood turns brown. */
  age?: number;
  /** Below 1 it wears off in patches. */
  strength?: number;
  /**
   * Follows a curve over a floor, whose height is that of `at`. The picture is laid along it as
   * often as it takes, and `width` is its size across.
   */
  path?: readonly Vec2[];
  /** Belongs to the wall or floor itself, and not to what stands in front of it. */
  bare?: boolean;
}

/** Everything about a corner that changes along a triangle. */
interface Point {
  at: Vec3;
  normal: Vec3;
  /** Place on the light map or the light itself. */
  light: readonly number[];
}

const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((value, i) => value + (b[i]! - value) * t);

/** Cuts off everything where `side` is negative. */
function cut(points: readonly Point[], side: (at: Vec3) => number): readonly Point[] {
  const sides = points.map(({ at }) => side(at));
  if (sides.every((value) => value >= 0)) return points;
  return points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length]!;
    const [a, b] = [sides[i]!, sides[(i + 1) % points.length]!];
    const kept = a >= 0 ? [point] : [];
    if (a >= 0 === b >= 0) return kept;
    const t = a / (a - b);
    return [...kept, {
      at: mix(point.at, next.at, t) as unknown as Vec3,
      normal: mix(point.normal, next.normal, t) as unknown as Vec3,
      light: mix(point.light, next.light, t),
    }];
  });
}

/** A piece of a picture that is thrown straight at the building. */
interface Throw {
  box: Bounds;
  into: Vec3;
  /** Positive on the inner side of every edge. */
  edges: readonly ((at: Vec3) => number)[];
  /** Position on the picture, from 0 to 1. */
  on: (at: Vec3) => Vec2;
}

interface Bounds {
  min: Vec3;
  max: Vec3;
}

function boundsOf(position: Float32Array): Bounds {
  const [min, max] = [[9e9, 9e9, 9e9], [-9e9, -9e9, -9e9]];
  for (let i = 0; i < position.length; i++) {
    min[i % 3] = Math.min(min[i % 3]!, position[i]!);
    max[i % 3] = Math.max(max[i % 3]!, position[i]!);
  }
  return { min: min as unknown as Vec3, max: max as unknown as Vec3 };
}

const apart = (a: Bounds, b: Bounds) => a.min.some((value, k) => value > b.max[k]! || b.min[k]! > a.max[k]!);

/** Collects the pieces of stains that are lit in the same way. */
class Layer {
  private readonly lists = { position: [] as number[], normal: [] as number[], uv: [] as number[], tint: [] as number[], look: [] as number[], zones: [] as number[], light: [] as number[], index: [] as number[] };
  constructor(private readonly charted: boolean) {}

  add(points: readonly Point[], uv: (at: Vec3) => Vec2, tint: readonly number[], look: readonly number[], zones: readonly number[]): void {
    const { lists } = this;
    const first = lists.position.length / 3;
    for (const { at, normal, light } of points) {
      const facing = unit(normal);
      lists.position.push(...add(at, facing, 0.0007));
      lists.normal.push(...facing.map((value) => Math.round(value * 32767)), 0);
      lists.uv.push(...uv(at));
      lists.tint.push(...tint);
      lists.look.push(...look);
      lists.zones.push(...zones);
      lists.light.push(...light.map(Math.round));
    }
    for (let i = 2; i < points.length; i++) lists.index.push(first, first + i - 1, first + i);
  }

  done(): DrawData[] {
    const { position, normal, uv, tint, look, zones, light, index } = this.lists;
    if (index.length === 0) return [];
    return [{
      room: -1, charted: this.charted,
      position: Float32Array.from(position), normal: Int16Array.from(normal), uv: Float32Array.from(uv), tint: Uint8Array.from(tint), look: Uint8Array.from(look),
      zones: Uint8Array.from(zones), light: this.charted ? Uint16Array.from(light) : Uint8Array.from(light), index: Uint32Array.from(index),
    }];
  }
}

/** Fresh blood keeps the colours of the drawing, old blood loses its red. */
const FRESH: Vec3 = [1, 1, 1];
const OLD: Vec3 = [0.5, 2.6, 1.9];

/**
 * Lays every stain on whatever it hits: floors, steps, round columns, doors and glass. The
 * pieces take over the light of the surface below them.
 */
export function spill(stains: readonly Stain[], meshes: readonly DrawData[], panes: readonly Pane[]): DrawData[] {
  const layers = { charted: new Layer(true), own: new Layer(false) };
  const bounds = meshes.map(({ position }) => boundsOf(position));
  for (const stain of stains) {
    const { at, wet = 0.6, age = 0.3, strength = 1, path, bare = false } = stain;
    const art: StainArt = STAIN_ART[stain.art];
    const color = FRESH.map((value, k) => Math.round(Math.sqrt((value + (OLD[k]! - value) * age) / TINT_RANGE) * 255));
    const tint = [...color, layerIndex.get(art.sheet) ?? 0];
    const look = [wet, 0, strength, 0].map((value) => Math.round(value * 255));
    const throws = path ? along(stain, art, path) : [straight(stain, art)];
    const trim = (points: readonly Point[], { edges }: Throw) => edges.reduce<readonly Point[]>((kept, edge) => (kept.length > 2 ? cut(kept, edge) : kept), points);
    const uvOf = ({ on }: Throw) => (point: Vec3): Vec2 => {
      const [a, b] = on(point);
      return [(art.x + a * art.w) / SHEET_SIZE, (art.y + b * art.h) / SHEET_SIZE];
    };

    const reached = path ? around(throws.map(({ box }) => box)) : throws[0]!.box;
    meshes.forEach((mesh, m) => {
      const { charted, position, normal, light, zones, index } = mesh;
      if ((bare && !charted) || apart(reached, bounds[m]!)) return;
      const wide = charted ? 2 : 4;
      const near = trianglesIn(mesh, reached);
      for (const one of throws) {
        const { box, into } = one;
        for (const i of near) {
          const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
          if (path && box.min.some((low, k) => corners.every((c) => position[c * 3 + k]! < low) || corners.every((c) => position[c * 3 + k]! > box.max[k]!))) continue;
          const points = corners.map((c): Point => ({
            at: [position[c * 3]!, position[c * 3 + 1]!, position[c * 3 + 2]!],
            normal: [normal[c * 4]!, normal[c * 4 + 1]!, normal[c * 4 + 2]!],
            light: Array.from(light.subarray(c * wide, (c + 1) * wide)),
          }));
          if (points.reduce((sum, point) => sum + dot(point.normal, into), 0) / (3 * 32767) > -0.25) continue;
          const pieces = trim(points, one);
          if (pieces.length > 2) layers[charted ? "charted" : "own"].add(pieces, uvOf(one), tint, look, Array.from(zones.subarray(corners[0]! * 4, corners[0]! * 4 + 4)));
        }
      }
    });
    if (path || bare) continue;

    const [one] = throws as [Throw];
    for (const { origin, u, v, shard } of panes) {
      if (shard) continue;
      const facing = unit(cross(u, v));
      const side = dot(facing, one.into) > 0 ? -1 : 1;
      if (Math.abs(dot(facing, one.into)) < 0.5) continue;
      const corners = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([a, b]) => add(add(origin, u, a), v, b));
      if (one.box.min.some((low, k) => corners.every((c) => c[k]! < low) || corners.every((c) => c[k]! > one.box.max[k]!))) continue;
      const lit = nearestLight(meshes, bounds, at, scale(facing, side));
      if (!lit) continue;
      const pieces = trim(corners.map((point) => ({ at: point, normal: scale(facing, side), light: lit.light })), one);
      if (pieces.length > 2) layers.own.add(pieces, uvOf(one), tint, look, lit.zones);
    }
  }
  return [...layers.charted.done(), ...layers.own.done()];
}

/** A picture that lands in one piece. */
function straight({ at, into: way, up, width: wanted, flip = false, depth = 0.05 }: Stain, art: StainArt): Throw {
  const width = wanted ?? art.metres[0];
  const size: Vec2 = [width, (width * art.metres[1]) / art.metres[0]];
  const into = unit(way);
  const right = scale(unit(cross(into, up)), flip ? -1 : 1);
  const down = scale(unit(cross(cross(into, up), into)), -1);
  const across = (point: Vec3) => dot(subtract(point, at), right) / size[0] + 0.5;
  const downwards = (point: Vec3) => dot(subtract(point, at), down) / size[1] + 0.5;
  const deep = (point: Vec3) => dot(subtract(point, at), into) / depth;
  const reach = [0, 1, 2].map((k) => (Math.abs(right[k]!) * size[0]) / 2 + (Math.abs(down[k]!) * size[1]) / 2 + Math.abs(into[k]!) * depth);
  return {
    into,
    box: { min: at.map((value, k) => value - reach[k]!) as unknown as Vec3, max: at.map((value, k) => value + reach[k]!) as unknown as Vec3 },
    edges: [across, (point) => 1 - across(point), downwards, (point) => 1 - downwards(point), (point) => deep(point) + 1, (point) => 1 - deep(point)],
    on: (point) => [across(point), downwards(point)],
  };
}

/** A picture that bends along a curve, in slices so short that nobody sees their corners. */
function along({ at: [, y], width, flip = false, depth = 0.05 }: Stain, art: StainArt, path: readonly Vec2[]): Throw[] {
  const wide = width ?? art.metres[1];
  const long = (wide * art.metres[0]) / art.metres[1];
  // Points at even distances.
  const fine = smooth(path, 40);
  const slice = 0.14;
  const line: Vec2[] = [fine[0]!];
  let left = slice;
  for (let i = 1; i < fine.length; i++) {
    let [from, to] = [fine[i - 1]!, fine[i]!];
    let gap = Math.hypot(to[0] - from[0], to[1] - from[1]);
    while (gap >= left) {
      const t = left / gap;
      from = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
      line.push(from);
      gap -= left;
      left = slice;
    }
    left -= gap;
  }
  const count = line.length - 1;
  const ways = line.map((_, i): Vec2 => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(count, i + 1)]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  });
  // Laid out several times with some overlap, because both of its ends fade.
  const perPicture = Math.round(long / slice);
  const pictures = Math.max(1, Math.ceil((count - perPicture * 0.2) / (perPicture * 0.8)));
  const each = Math.ceil(count / (1 + (pictures - 1) * 0.8));
  const out: Throw[] = [];
  for (let picture = 0; picture < pictures; picture++) {
    const first = Math.round(picture * each * 0.8);
    const turned = flip !== (picture % 2 === 1) ? -1 : 1;
    for (let i = first; i < Math.min(count, first + each); i++) {
      const [a, b, wayA, wayB] = [line[i]!, line[i + 1]!, ways[i]!, ways[i + 1]!];
      const middle: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const side: Vec2 = [(-turned * (b[1] - a[1])) / length, (turned * (b[0] - a[0])) / length];
      const after = ([x, , z]: Vec3) => (x - a[0]) * wayA[0] + (z - a[1]) * wayA[1];
      const before = ([x, , z]: Vec3) => (b[0] - x) * wayB[0] + (b[1] - z) * wayB[1];
      const across = ([x, , z]: Vec3) => ((x - middle[0]) * side[0] + (z - middle[1]) * side[1]) / wide + 0.5;
      const reach = wide / 2 + slice;
      out.push({
        into: [0, -1, 0],
        box: { min: [middle[0] - reach, y - depth, middle[1] - reach], max: [middle[0] + reach, y + depth, middle[1] + reach] },
        edges: [after, before, across, (point) => 1 - across(point), (point) => point[1] - y + depth, (point) => y + depth - point[1]],
        on: (point) => {
          const [d0, d1] = [Math.max(0, after(point)), Math.max(0, before(point))];
          return [(i - first + d0 / Math.max(1e-6, d0 + d1)) / each, across(point)];
        },
      });
    }
  }
  return out;
}

const around = (boxes: readonly Bounds[]): Bounds => ({
  min: [0, 1, 2].map((k) => Math.min(...boxes.map(({ min }) => min[k]!))) as unknown as Vec3,
  max: [0, 1, 2].map((k) => Math.max(...boxes.map(({ max }) => max[k]!))) as unknown as Vec3,
});

/** Where the triangles start that could touch the box. */
function trianglesIn({ position, index }: DrawData, { min: [x0, y0, z0], max: [x1, y1, z1] }: Bounds): number[] {
  const found: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [ax, bx, cx] = [position[a]!, position[b]!, position[c]!];
    if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
    const [az, bz, cz] = [position[a + 2]!, position[b + 2]!, position[c + 2]!];
    if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
    const [ay, by, cy] = [position[a + 1]!, position[b + 1]!, position[c + 1]!];
    if ((ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) continue;
    found.push(i);
  }
  return found;
}

/** Glass has no light of its own, so stains on it borrow that of the frame beside it. */
function nearestLight(meshes: readonly DrawData[], bounds: readonly Bounds[], at: Vec3, normal: Vec3): { light: number[]; zones: number[] } | undefined {
  const box: Bounds = { min: at.map((value) => value - 1.5) as unknown as Vec3, max: at.map((value) => value + 1.5) as unknown as Vec3 };
  let nearest = Number.POSITIVE_INFINITY;
  let found: { light: number[]; zones: number[] } | undefined;
  meshes.forEach((mesh, m) => {
    if (mesh.charted || apart(box, bounds[m]!)) return;
    const { position, light, zones } = mesh;
    for (let i = 0; i < position.length / 3; i++) {
      const distance = Math.hypot(position[i * 3]! - at[0], position[i * 3 + 1]! - at[1], position[i * 3 + 2]! - at[2]);
      if (distance >= nearest || distance > 1.5) continue;
      if ((mesh.normal[i * 4]! * normal[0] + mesh.normal[i * 4 + 1]! * normal[1] + mesh.normal[i * 4 + 2]! * normal[2]) / 32767 < 0.9) continue;
      nearest = distance;
      found = { light: Array.from(light.subarray(i * 4, i * 4 + 4)), zones: Array.from(zones.subarray(i * 4, i * 4 + 4)) };
    }
  });
  return found;
}
