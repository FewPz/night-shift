import { SHEET_SIZE, type StainArt, type StainName, STAIN_ART } from "./blood-sheet";
import { layerIndex } from "./finishes";
import { add, cross, dot, type Pane, scale, subtract, TINT_RANGE, unit, type Vec2, type Vec3 } from "./mesh";
import type { DrawData } from "./prepare";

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
}

/** Everything about a corner that changes along a triangle. */
interface Point {
  at: Vec3;
  normal: Vec3;
  /** Place on the light map or the light itself. */
  light: readonly number[];
  /** Position on the stain: across, down, and along the way it was thrown. */
  on: Vec3;
}

const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((value, i) => value + (b[i]! - value) * t);

/** Cuts off everything where `side` is negative. */
function cut(points: readonly Point[], side: (point: Point) => number): Point[] {
  return points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length]!;
    const [a, b] = [side(point), side(next)];
    const kept = a >= 0 ? [point] : [];
    if (a >= 0 === b >= 0) return kept;
    const t = a / (a - b);
    return [...kept, {
      at: mix(point.at, next.at, t) as unknown as Vec3,
      normal: mix(point.normal, next.normal, t) as unknown as Vec3,
      light: mix(point.light, next.light, t),
      on: mix(point.on, next.on, t) as unknown as Vec3,
    }];
  });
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

  add(points: readonly Point[], uv: (on: Vec3) => Vec2, tint: readonly number[], look: readonly number[], zones: readonly number[]): void {
    const { lists } = this;
    const first = lists.position.length / 3;
    for (const { at, normal, light, on } of points) {
      const facing = unit(normal);
      lists.position.push(...add(at, facing, 0.0007));
      lists.normal.push(...facing.map((value) => Math.round(value * 32767)), 0);
      lists.uv.push(...uv(on));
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
    const { at, depth = 0.05, flip = false, wet = 0.6, age = 0.3, strength = 1 } = stain;
    const art: StainArt = STAIN_ART[stain.art];
    const width = stain.width ?? art.metres[0];
    const size: Vec2 = [width, (width * art.metres[1]) / art.metres[0]];
    const into = unit(stain.into);
    const right = scale(unit(cross(into, stain.up)), flip ? -1 : 1);
    const down = scale(unit(cross(cross(into, stain.up), into)), -1);
    const place = (point: Vec3): Vec3 => {
      const offset = subtract(point, at);
      return [dot(offset, right) / size[0] + 0.5, dot(offset, down) / size[1] + 0.5, dot(offset, into) / depth];
    };
    const reach = [0, 1, 2].map((k) => (Math.abs(right[k]!) * size[0]) / 2 + (Math.abs(down[k]!) * size[1]) / 2 + Math.abs(into[k]!) * depth);
    const box: Bounds = { min: at.map((value, k) => value - reach[k]!) as unknown as Vec3, max: at.map((value, k) => value + reach[k]!) as unknown as Vec3 };
    const uv = ([a, b]: Vec3): Vec2 => [(art.x + a * art.w) / SHEET_SIZE, (art.y + b * art.h) / SHEET_SIZE];
    const color = FRESH.map((value, k) => Math.round(Math.sqrt((value + (OLD[k]! - value) * age) / TINT_RANGE) * 255));
    const tint = [...color, layerIndex.get(art.sheet) ?? 0];
    const look = [wet, 0, strength, 0].map((value) => Math.round(value * 255));
    const trim = (points: Point[]) => {
      let kept = points;
      for (const k of [0, 1] as const) kept = cut(cut(kept, ({ on }) => on[k]), ({ on }) => 1 - on[k]);
      return cut(cut(kept, ({ on }) => on[2] + 1), ({ on }) => 1 - on[2]);
    };

    meshes.forEach(({ charted, position, normal, light, zones, index }, m) => {
      if (apart(box, bounds[m]!)) return;
      const wide = charted ? 2 : 4;
      const read = (list: ArrayLike<number>, i: number) => [list[i]!, list[i + 1]!, list[i + 2]!] as const;
      for (let i = 0; i < index.length; i += 3) {
        const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
        // Most triangles lie elsewhere.
        if (box.min.some((low, k) => corners.every((c) => position[c * 3 + k]! < low) || corners.every((c) => position[c * 3 + k]! > box.max[k]!))) continue;
        const facing = corners.map((c) => read(normal, c * 4));
        if (facing.reduce((sum, way) => sum + dot(way, into), 0) / (3 * 32767) > -0.25) continue;
        const pieces = trim(corners.map((c, k) => {
          const point = read(position, c * 3);
          return { at: point, normal: facing[k]!, light: Array.from(light.subarray(c * wide, (c + 1) * wide)), on: place(point) };
        }));
        if (pieces.length > 2) layers[charted ? "charted" : "own"].add(pieces, uv, tint, look, Array.from(zones.subarray(corners[0]! * 4, corners[0]! * 4 + 4)));
      }
    });

    for (const { origin, u, v } of panes) {
      const facing = unit(cross(u, v));
      const side = dot(facing, into) > 0 ? -1 : 1;
      if (Math.abs(dot(facing, into)) < 0.5) continue;
      const corners = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([a, b]) => add(add(origin, u, a), v, b));
      if (box.min.some((low, k) => corners.every((c) => c[k]! < low) || corners.every((c) => c[k]! > box.max[k]!))) continue;
      const lit = nearestLight(meshes, bounds, at, scale(facing, side));
      if (!lit) continue;
      const pieces = trim(corners.map((point) => ({ at: point, normal: scale(facing, side), light: lit.light, on: place(point) })));
      if (pieces.length > 2) layers.own.add(pieces, uv, tint, look, lit.zones);
    }
  }
  return [...layers.charted.done(), ...layers.own.done()];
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
