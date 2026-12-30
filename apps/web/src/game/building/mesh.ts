import { FIRST_SIGN, type Finish, hexToLinear, LAYERS, layerIndex } from "./finishes";
import type { GlassLook } from "./glass";

// Geometry for the whole building, without three.js, because it is made in a web worker and
// also by the tool that works out the light.

export type Vec3 = readonly [x: number, y: number, z: number];
export type Vec2 = readonly [u: number, v: number];

/** Largest number that a tint can multiply a texture by. It is stored as a square root. */
export const TINT_RANGE = 4;
/** Brightest that a surface can glow, in the same unit as `Finish.glow`. */
export const GLOW_RANGE = 16;

/**
 * A flat rectangle that has its own piece of the light map. `u` and `v` are the directions of
 * its sides and `size` their length in metres.
 */
export interface Chart {
  origin: Vec3;
  u: Vec3;
  v: Vec3;
  normal: Vec3;
  size: Vec2;
  /** Texels per metre. */
  density: number;
  /** The room that it is seen from. */
  room: number;
}

type NumberArray = Float32Array | Uint32Array | Uint8Array | Int16Array;

/** Growing list of numbers. */
class Numbers<T extends NumberArray> {
  length = 0;
  constructor(private store: T) {}

  push(...values: number[]) {
    const at = this.reserve(values.length);
    for (let i = 0; i < values.length; i++) this.store[at + i] = values[i]!;
  }

  append(values: ArrayLike<number>) {
    const at = this.reserve(values.length);
    this.store.set(values, at);
  }

  /** Makes room at the end and returns where it starts. */
  reserve(count: number): number {
    const at = this.length;
    this.length += count;
    if (this.length > this.store.length) {
      const bigger = new (this.store.constructor as new (n: number) => T)(Math.max(this.length, this.store.length * 2));
      bigger.set(this.store as never);
      this.store = bigger;
    }
    return at;
  }

  get values(): T {
    return this.store.subarray(0, this.length) as T;
  }
}

/** What is drawn on its own, because it is not always there or moves: nothing else is in the same piece. */
export interface OnItsOwn {
  /** The number of a server rack. A match only has some of them. */
  rack?: number | undefined;
  /** The number of a leaf of a closet, two for every closet. They open and shut. */
  leaf?: number | undefined;
  /** The number of a way out. The chain that holds it shut falls down once it is open. */
  chain?: number | undefined;
  /** The number of a leaf of a lift, see `liftLeaf`. They slide aside. */
  lift?: number | undefined;
}

/** One piece of the building that is drawn in a single call. */
export interface MeshData extends OnItsOwn {
  room: number;
  /** Charted parts read their light from the light map. The others carry it in every vertex. */
  charted: boolean;
  position: Float32Array;
  normal: Int16Array;
  /** Position on the texture in metres. */
  uv: Float32Array;
  /** Colour that multiplies the texture, and the texture. */
  tint: Uint8Array;
  /** Roughness, metal, wear and glow. */
  look: Uint8Array;
  /** The chart or the thing that every vertex belongs to, which its light is stored with. */
  owner: Uint32Array;
  /** Position on the chart in metres. */
  place: Float32Array;
  index: Uint32Array;
}

class Part {
  readonly position = new Numbers(new Float32Array(3 * 512));
  readonly normal = new Numbers(new Int16Array(4 * 512));
  readonly uv = new Numbers(new Float32Array(2 * 512));
  readonly tint = new Numbers(new Uint8Array(4 * 512));
  readonly look = new Numbers(new Uint8Array(4 * 512));
  readonly owner = new Numbers(new Uint32Array(512));
  readonly place = new Numbers(new Float32Array(2 * 512));
  readonly index = new Numbers(new Uint32Array(3 * 512));
  count = 0;

  constructor(
    readonly room: number,
    readonly charted: boolean,
    readonly own: OnItsOwn = {},
  ) {}

  done(): MeshData {
    const { room, charted, own } = this;
    const copy = <T extends NumberArray>(numbers: Numbers<T>) => numbers.values.slice() as T;
    return {
      room,
      charted,
      ...own,
      position: copy(this.position),
      normal: copy(this.normal),
      uv: copy(this.uv),
      tint: copy(this.tint),
      look: copy(this.look),
      owner: copy(this.owner),
      place: copy(this.place),
      index: copy(this.index),
    };
  }
}

/** Bytes that a finish becomes in every vertex. */
interface Paint {
  tint: [number, number, number, number];
  look: [number, number, number, number];
}
const paints = new Map<Finish, Paint>();
const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);

function paintOf(finish: Finish): Paint {
  let paint = paints.get(finish);
  if (!paint) {
    const { layer, color, rough = 1, metal = false, wear = 1, glow = 0, always = false, zone = 0 } = finish;
    const index = layerIndex.get(layer) ?? 0;
    const { mean } = LAYERS[index]!;
    const target = hexToLinear(color);
    const [r, g, b] = target.map((value, i) => byte(Math.sqrt(value / mean[i]! / TINT_RANGE))) as [number, number, number];
    paint = {
      tint: [r, g, b, index],
      // Nothing that glows is metal, so there the second number says which lamps it goes out with.
      look: [byte(rough / 2), glow > 0 ? (always ? 255 : zone) : byte(metal ? 1 : 0), byte(wear), byte(Math.sqrt(glow / GLOW_RANGE))],
    };
    paints.set(finish, paint);
  }
  return paint;
}

export const add = (a: Vec3, b: Vec3, amount = 1): Vec3 => [a[0] + b[0] * amount, a[1] + b[1] * amount, a[2] + b[2] * amount];
export const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, amount: number): Vec3 => [a[0] * amount, a[1] * amount, a[2] * amount];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function unit(a: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
}

/** Where a thing stands and which way it is turned, as the columns of a matrix. */
export interface Placement {
  x: Vec3;
  y: Vec3;
  z: Vec3;
  at: Vec3;
}
const UPRIGHT: Placement = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], at: [0, 0, 0] };

/** Turned around the vertical, in degrees: 0 faces south, 90 east. */
export function standing(at: Vec3, turn = 0): Placement {
  const angle = (turn * Math.PI) / 180;
  // Right angles stay exact, so that things line up with walls.
  const cos = Math.round(Math.cos(angle) * 1e6) / 1e6;
  const sin = Math.round(Math.sin(angle) * 1e6) / 1e6;
  return { x: [cos, 0, -sin], y: [0, 1, 0], z: [sin, 0, cos], at };
}

/** Standing and leaning: `pitch` tips the top towards the front, `roll` towards the right. */
export function leaning(at: Vec3, turn: number, pitch: number, roll = 0): Placement {
  const { x, z } = standing(at, turn);
  const up = unit(add(add([0, 1, 0], z, Math.tan((pitch * Math.PI) / 180)), x, Math.tan((roll * Math.PI) / 180)));
  const right = unit(cross(up, z));
  return { x: right, y: up, z: cross(right, up), at };
}

/** With its upright axis along that direction, such as a lamp that is aimed at something. */
export function pointing(at: Vec3, way: Vec3): Placement {
  const y = unit(way);
  const x = unit(cross(y, Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  return { x, y, z: cross(x, y), at };
}

/** Flat on a floor, for what is drawn to hang on a wall. The top points north, or is turned from there in degrees. */
export function lying(at: Vec3, turn = 0): Placement {
  const { x, z } = standing(at, turn);
  return { x, y: scale(z, -1), z: [0, 1, 0], at };
}

export interface Corner {
  at: Vec3;
  normal: Vec3;
  /** Position on the texture in metres. */
  uv: Vec2;
}

/** A pane of glass from one corner along its two sides. Panes are drawn after everything else. */
export interface Pane {
  look: GlassLook;
  origin: Vec3;
  u: Vec3;
  v: Vec3;
  /** Only the triangle between the corner and its two sides is left. */
  shard?: boolean;
}

/** A thing that was made once and is copied to every place where it stands. */
export interface Model extends MeshData {
  panes: readonly Pane[];
}

/** Collects the triangles of the building. */
export class MeshWriter {
  readonly charts: Chart[] = [];
  readonly panes: Pane[] = [];
  /** How many things carry their own light. */
  things = 0;
  /** Those that sit flat on a wall or ceiling, and throw no shadow on it. */
  readonly flat = new Set<number>();
  private readonly parts = new Map<string, Part>();
  private placement = UPRIGHT;
  private room = 0;

  /** Everything written in `write` is placed there, inside whatever is being placed already. */
  within(placement: Placement, write: () => void): void {
    const outer = this.placement;
    this.placement = {
      x: this.turn(placement.x),
      y: this.turn(placement.y),
      z: this.turn(placement.z),
      at: this.move(placement.at),
    };
    write();
    this.placement = outer;
  }

  /** Everything written in `write` is one thing in that room, with light of its own. */
  thing(room: number, write: () => void, flat = false): void {
    this.room = room;
    if (flat) this.flat.add(this.things);
    write();
    this.things++;
  }

  pane(look: GlassLook, origin: Vec3, u: Vec3, v: Vec3): void {
    this.panes.push({ look, origin: this.move(origin), u: this.turn(u), v: this.turn(v) });
  }

  /** A broken piece of glass between three points. */
  shard(look: GlassLook, a: Vec3, b: Vec3, c: Vec3): void {
    this.panes.push({ look, origin: this.move(a), u: this.turn(subtract(b, a)), v: this.turn(subtract(c, a)), shard: true });
  }

  /** Puts a copy of a model there. */
  stamp(model: Model, room: number, placement: Placement, flat = false, own?: OnItsOwn): void {
    const { x, y, z, at } = placement;
    if (flat) this.flat.add(this.things);
    this.within(placement, () => {
      for (const { look, origin, u, v, shard } of model.panes) {
        if (shard) this.shard(look, origin, add(origin, u), add(origin, v));
        else this.pane(look, origin, u, v);
      }
    });
    const part = this.part(room, false, own);
    const count = model.position.length / 3;
    const start = part.position.reserve(count * 3);
    const normals = part.normal.reserve(count * 4);
    const { values: position } = part.position;
    const { values: normal } = part.normal;
    for (let i = 0; i < count; i++) {
      const px = model.position[i * 3]!;
      const py = model.position[i * 3 + 1]!;
      const pz = model.position[i * 3 + 2]!;
      const nx = model.normal[i * 4]!;
      const ny = model.normal[i * 4 + 1]!;
      const nz = model.normal[i * 4 + 2]!;
      for (let k = 0; k < 3; k++) {
        position[start + i * 3 + k] = px * x[k]! + py * y[k]! + pz * z[k]! + at[k]!;
        normal[normals + i * 4 + k] = nx * x[k]! + ny * y[k]! + nz * z[k]!;
      }
    }
    // Every copy takes its grain and scratches from another part of the texture.
    const shiftU = (this.things * 0.377) % 1;
    const shiftV = (this.things * 0.619) % 1;
    const uvs = part.uv.reserve(count * 2);
    const { values: uv } = part.uv;
    for (let i = 0; i < count; i++) {
      const fixed = model.tint[i * 4 + 3]! >= FIRST_SIGN;
      uv[uvs + i * 2] = model.uv[i * 2]! + (fixed ? 0 : shiftU);
      uv[uvs + i * 2 + 1] = model.uv[i * 2 + 1]! + (fixed ? 0 : shiftV);
    }
    part.tint.append(model.tint);
    part.look.append(model.look);
    const owners = part.owner.reserve(count);
    part.owner.values.fill(this.things++, owners);
    const first = part.index.reserve(model.index.length);
    const { values: index } = part.index;
    for (let i = 0; i < model.index.length; i++) index[first + i] = model.index[i]! + part.count;
    part.count += count;
  }

  chart(chart: Chart): number {
    this.charts.push(chart);
    return this.charts.length - 1;
  }

  private part(room: number, charted: boolean, own?: OnItsOwn): Part {
    const key = `${charted ? "map" : "own"} ${room} ${own?.rack ?? ""} ${own?.leaf ?? ""} ${own?.chain ?? ""} ${own?.lift ?? ""}`;
    let part = this.parts.get(key);
    if (!part) {
      part = new Part(room, charted, own);
      this.parts.set(key, part);
    }
    return part;
  }

  private turn(v: Vec3): Vec3 {
    const { x, y, z } = this.placement;
    return [
      x[0] * v[0] + y[0] * v[1] + z[0] * v[2],
      x[1] * v[0] + y[1] * v[1] + z[1] * v[2],
      x[2] * v[0] + y[2] * v[1] + z[2] * v[2],
    ];
  }

  private move(v: Vec3): Vec3 {
    return add(this.turn(v), this.placement.at);
  }

  /** Writes corners that `triangles` then connects, three numbers each. */
  shape(finish: Finish, corners: readonly Corner[], triangles: readonly number[], chart?: number): void {
    const { tint, look } = paintOf(finish);
    const on = chart === undefined ? undefined : this.charts[chart];
    const part = this.part(on ? on.room : this.room, on !== undefined);
    for (const { at: local, normal, uv } of corners) {
      const at = this.move(local);
      const facing = this.turn(normal);
      part.position.push(at[0], at[1], at[2]);
      part.normal.push(Math.round(facing[0] * 32767), Math.round(facing[1] * 32767), Math.round(facing[2] * 32767), 0);
      part.uv.push(uv[0], uv[1]);
      part.tint.push(tint[0], tint[1], tint[2], tint[3]);
      part.look.push(look[0], look[1], look[2], look[3]);
      part.owner.push(chart ?? this.things);
      if (on) {
        const offset = subtract(at, on.origin);
        part.place.push(dot(offset, on.u), dot(offset, on.v));
      }
    }
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i]!;
      const b = triangles[i + 1]!;
      const c = triangles[i + 2]!;
      // Whoever writes a shape gives its normals, so the winding can follow from them.
      const facing = cross(subtract(corners[b]!.at, corners[a]!.at), subtract(corners[c]!.at, corners[a]!.at));
      const outwards = add(add(corners[a]!.normal, corners[b]!.normal), corners[c]!.normal);
      if (dot(facing, outwards) >= 0) part.index.push(part.count + a, part.count + b, part.count + c);
      else part.index.push(part.count + a, part.count + c, part.count + b);
    }
    part.count += corners.length;
  }

  /** Like a shape, but so thin that both of its sides can be seen. They share their light. */
  leaf(finish: Finish, corners: readonly Corner[], triangles: readonly number[]): void {
    this.shape(finish, corners, triangles);
    const { index } = this.part(this.room, false);
    const front = index.values.slice(-triangles.length);
    for (let i = 0; i < front.length; i += 3) index.push(front[i]!, front[i + 2]!, front[i + 1]!);
  }

  /**
   * A flat rectangle from one corner along two sides, cut at the given distances along both.
   * The texture follows the sides.
   */
  grid(
    finish: Finish,
    origin: Vec3,
    [u, v, normal]: readonly [Vec3, Vec3, Vec3],
    us: readonly number[],
    vs: readonly number[],
    { chart, uv = [0, 0] }: { chart?: number; uv?: Vec2 } = {},
  ): void {
    const corners: Corner[] = [];
    const triangles: number[] = [];
    vs.forEach((b, j) => {
      us.forEach((a, i) => {
        corners.push({ at: add(add(origin, u, a), v, b), normal, uv: [uv[0] + a, uv[1] + b] });
        if (i > 0 && j > 0) {
          const here = corners.length - 1;
          const above = here - us.length;
          triangles.push(here, here - 1, above - 1, here, above - 1, above);
        }
      });
    });
    this.shape(finish, corners, triangles, chart);
  }

  done(): MeshData[] {
    return [...this.parts.values()].sort((a, b) => a.room - b.room || Number(a.charted) - Number(b.charted)).map((part) => part.done());
  }

  /** Makes a model by writing it around the origin, with its front to the south. */
  static model(write: (mesh: MeshWriter) => void): Model {
    const mesh = new MeshWriter();
    mesh.thing(0, () => write(mesh));
    const [data] = mesh.done();
    if (!data) throw new Error("empty model");
    return { ...data, panes: mesh.panes };
  }
}

/** Distances from 0 to `length` that are at most `step` apart. */
export function steps(length: number, step: number): number[] {
  const count = Math.max(1, Math.ceil(length / step - 1e-6));
  return Array.from({ length: count + 1 }, (_, i) => (length * i) / count);
}
