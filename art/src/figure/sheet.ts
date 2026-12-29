// The two pictures of a figure, and the brushes that fill them: one that follows fallen cloth, and
// one that goes over the triangles of everything else.
import { ATLAS } from "../../../apps/web/src/game/figure/format";
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { toByte } from "../image";
import { type Tube, along } from "./cloth";
import { type Patch, onSheet, type Region } from "./patch";

/** What a painter decides about a place. It starts as smooth grey. */
export interface Dab {
  /** In linear light. */
  color: [r: number, g: number, b: number];
  rough: number;
  /** How open it is to the light, from 0 to 1. */
  open: number;
  /** Metres above the surface, for seams, buttons and wrinkles. */
  height: number;
}

export interface Place {
  /** Where it is on the standing figure, and which way it faces. */
  at: Vec3;
  facing: Vec3;
  /** Place on the piece, from 0 to 1. */
  u: number;
  v: number;
  /** How deep it lies in a fold, from 0 to 1. */
  fold: number;
}
export type Painter = (place: Place, dab: Dab) => void;

const CHANNELS = 8;

/** What a worker sends back: a part of the pictures, and which of its pixels are painted. */
export interface Piece {
  window: Region;
  data: Float32Array<ArrayBuffer>;
  painted: Uint8Array<ArrayBuffer>;
}

export class Sheet {
  /** Colour, slopes to the right and down, roughness, openness and height. */
  private readonly data: Float32Array<ArrayBuffer>;
  private readonly painted: Uint8Array<ArrayBuffer>;

  /** Of the whole pictures, or only of a part of them. */
  constructor(private readonly window: Region = { x: 0, y: 0, w: ATLAS[0], h: ATLAS[1] }) {
    this.data = new Float32Array(window.w * window.h * CHANNELS);
    this.painted = new Uint8Array(window.w * window.h);
  }

  get piece(): Piece {
    return { window: this.window, data: this.data, painted: this.painted };
  }

  /** Puts in what somebody else has painted. */
  add({ window, data, painted }: Piece): void {
    for (let i = 0; i < painted.length; i++) {
      if (!painted[i]) continue;
      const to = this.number(window.x + (i % window.w), window.y + Math.floor(i / window.w));
      this.painted[to] = 1;
      this.data.set(data.subarray(i * CHANNELS, (i + 1) * CHANNELS), to * CHANNELS);
    }
  }

  private number(x: number, y: number): number {
    return (y - this.window.y) * this.window.w + x - this.window.x;
  }

  private put(x: number, y: number, dab: Dab, right: number, down: number): void {
    const { window } = this;
    if (x < window.x || y < window.y || x >= window.x + window.w || y >= window.y + window.h) return;
    const at = this.number(x, y);
    this.painted[at] = 1;
    this.data.set([...dab.color, right, down, dab.rough, dab.open, dab.height], at * CHANNELS);
  }

  /** Paints a piece of cloth. `patch` is the coarse version of it that the game draws. */
  cloth(tube: Tube, region: Region, place: (u: number, v: number) => readonly [u: number, v: number], coarse: Patch, columns: number, paint: Painter): void {
    const { x: x0, y: y0, w, h } = region;
    const [left, top] = onSheet(region, 0, 0);
    const [right, bottom] = onSheet(region, 1, 1);
    const at = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [u, v] = place((x0 + x + 0.5 - left) / (right - left), (y0 + y + 0.5 - top) / (bottom - top));
        along(tube, u, Math.min(1, Math.max(0, v)), at, (y * w + x) * 3);
      }
    }
    const read = (x: number, y: number): Vec3 => {
      const i = (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 3;
      return [at[i]!, at[i + 1]!, at[i + 2]!];
    };
    // What lies below the average of its neighbourhood is in a fold.
    const near = [6, 18].map((radius) => blurred(at, w, h, radius));
    const smooth = coarseNormals(coarse, columns);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [u, v] = [(x0 + x + 0.5 - left) / (right - left), (y0 + y + 0.5 - top) / (bottom - top)];
        const [across, down] = [subtract(read(x + 1, y), read(x - 1, y)), subtract(read(x, y + 1), read(x, y - 1))];
        const base = smooth(u, v);
        let facing = unit(cross(down, across));
        if (dot(facing, base) < 0) facing = scale(facing, -1);
        const point = read(x, y);
        const deep = near.reduce((sum, list, k) => {
          const i = (y * w + x) * 3;
          return sum + Math.max(0, dot(subtract([list[i]!, list[i + 1]!, list[i + 2]!], point), facing)) / [0.0016, 0.006][k]!;
        }, 0);
        const fold = Math.min(1, deep * 0.5);
        const [slopeRight, slopeDown] = slopes(facing, base, across, down);
        const dab: Dab = { color: [0.5, 0.5, 0.5], rough: 0.8, open: 1 - 0.55 * fold, height: 0 };
        paint({ at: point, facing, u, v, fold }, dab);
        this.put(x0 + x, y0 + y, dab, slopeRight, slopeDown);
      }
    }
  }

  /**
   * Paints a patch triangle by triangle. `exact` knows the true direction of the surface, if its corners do not say enough. Where two
   * places share a spot on the picture, such as an ear and the head behind it, the one that lies
   * further `out` is painted.
   */
  patch({ at, facing, spot, index }: Patch, region: Region, paint: Painter, exact: (at: Vec3) => { facing?: Vec3; open: number }, out: (at: Vec3) => number): void {
    const [left, top] = onSheet(region, 0, 0);
    const [right, bottom] = onSheet(region, 1, 1);
    const before = new Float32Array(this.painted.length).fill(Number.NEGATIVE_INFINITY);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
      const [[ax, ay], [bx, by], [cx, cy]] = [spot[a]!, spot[b]!, spot[c]!];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;
      const [e1, e2] = [subtract(at[b]!, at[a]!), subtract(at[c]!, at[a]!)];
      // How the surface runs when the picture goes right and down.
      const across = scale(add(scale(e1, cy - ay), e2, -(by - ay)), 1 / area);
      const down = scale(add(scale(e2, bx - ax), e1, -(cx - ax)), 1 / area);
      for (let y = Math.max(region.y, Math.floor(Math.min(ay, by, cy) - 1)); y <= Math.min(region.y + region.h - 1, Math.ceil(Math.max(ay, by, cy) + 1)); y++) {
        for (let x = Math.max(region.x, Math.floor(Math.min(ax, bx, cx) - 1)); x <= Math.min(region.x + region.w - 1, Math.ceil(Math.max(ax, bx, cx) + 1)); x++) {
          const [px, py] = [x + 0.5 - ax, y + 0.5 - ay];
          const s = (px * (cy - ay) - py * (cx - ax)) / area;
          const t = (py * (bx - ax) - px * (by - ay)) / area;
          if (s < -0.02 || t < -0.02 || s + t > 1.02) continue;
          const point = add(add(at[a]!, e1, s), e2, t);
          const number = this.number(x, y);
          const far = out(point);
          if (far < before[number]! - 0.0005) continue;
          before[number] = far;
          const base = unit(add(add(scale(facing[a]!, 1 - s - t), facing[b]!, s), facing[c]!, t));
          const { facing: exactly = base, open } = exact(point);
          const dab: Dab = { color: [0.5, 0.5, 0.5], rough: 0.6, open, height: 0 };
          paint({ at: point, facing: exactly, u: (x + 0.5 - left) / (right - left), v: (y + 0.5 - top) / (bottom - top), fold: 0 }, dab);
          this.put(x, y, dab, ...slopes(exactly, base, across, down));
        }
      }
    }
  }

  /** Paints a whole region that belongs to no surface in particular. */
  plain(region: Region, paint: (u: number, v: number, dab: Dab) => void): void {
    const [left, top] = onSheet(region, 0, 0);
    const [right, bottom] = onSheet(region, 1, 1);
    for (let y = region.y; y < region.y + region.h; y++) {
      for (let x = region.x; x < region.x + region.w; x++) {
        const dab: Dab = { color: [0.5, 0.5, 0.5], rough: 0.6, open: 1, height: 0 };
        paint((x + 0.5 - left) / (right - left), (y + 0.5 - top) / (bottom - top), dab);
        this.put(x, y, dab, 0, 0);
      }
    }
  }

  /** Blurs how open the places are, so that no hard edges are left of the shapes below the skin. */
  soften({ x: x0, y: y0, w, h }: Region, radius: number): void {
    const { data, painted } = this;
    for (const [length, lines, along] of [[w, h, true], [h, w, false], [w, h, true], [h, w, false]] as const) {
      const at = (i: number, n: number) => this.number(x0 + (along ? i : n), y0 + (along ? n : i));
      for (let n = 0; n < lines; n++) {
        const before = Float32Array.from({ length }, (_, i) => (painted[at(i, n)] ? data[at(i, n) * CHANNELS + 6]! : -1));
        for (let i = 0; i < length; i++) {
          if (before[i]! < 0) continue;
          let [sum, count] = [0, 0];
          for (let k = Math.max(0, i - radius); k <= Math.min(length - 1, i + radius); k++) {
            if (before[k]! < 0) continue;
            sum += before[k]!;
            count++;
          }
          data[at(i, n) * CHANNELS + 6] = sum / count;
        }
      }
    }
  }

  /** Turns heights into slopes. A region is so many metres wide and high. */
  emboss({ x: x0, y: y0, w, h }: Region, [wide, high]: readonly [number, number]): void {
    const { data, painted } = this;
    /** A place that is not painted is as high as the one beside it. */
    const height = (x: number, y: number, own: number) => {
      const at = this.number(Math.min(x0 + w - 1, Math.max(x0, x)), Math.min(y0 + h - 1, Math.max(y0, y)));
      return painted[at] ? data[at * CHANNELS + 7]! : own;
    };
    const [stepX, stepY] = [(2 * wide) / w, (2 * high) / h];
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const at = this.number(x, y) * CHANNELS;
        const own = data[at + 7]!;
        data[at + 3] = data[at + 3]! - (height(x + 1, y, own) - height(x - 1, y, own)) / stepX;
        data[at + 4] = data[at + 4]! - (height(x, y + 1, own) - height(x, y - 1, own)) / stepY;
      }
    }
  }

  /** Lets the colours run over their edges, so that nothing else shows at the seams from afar. */
  private spill(): void {
    const { w, h } = this.window;
    let edge: number[] = [];
    for (let i = 0; i < this.painted.length; i++) if (this.painted[i]) edge.push(i);
    for (let turn = 0; turn < 12; turn++) {
      const next: number[] = [];
      for (const from of edge) {
        const x = from % w;
        for (const [near, valid] of [[from - 1, x > 0], [from + 1, x < w - 1], [from - w, from >= w], [from + w, from < w * (h - 1)]] as const) {
          if (!valid || this.painted[near]) continue;
          this.painted[near] = 1;
          this.data.copyWithin(near * CHANNELS, from * CHANNELS, (from + 1) * CHANNELS);
          next.push(near);
        }
      }
      edge = next;
    }
  }

  /** Colour with roughness, and slopes the way the other textures store them. */
  bytes(): { color: Uint8Array; slope: Uint8Array; relief: number } {
    this.spill();
    const { data } = this;
    const count = this.painted.length;
    const steepest = new Float32Array(count);
    for (let i = 0; i < count; i++) steepest[i] = Math.max(Math.abs(data[i * CHANNELS + 3]!), Math.abs(data[i * CHANNELS + 4]!));
    const relief = Math.max(0.05, steepest.sort()[Math.floor(count * 0.992)]!);
    const color = new Uint8Array(count * 4);
    const slope = new Uint8Array(count * 4);
    const pack = (value: number) => Math.round(Math.max(0, Math.min(255, (value / relief) * 127.5 + 127.5)));
    for (let i = 0; i < count; i++) {
      const at = i * CHANNELS;
      const open = data[at + 6]!;
      for (let k = 0; k < 3; k++) color[i * 4 + k] = toByte(data[at + k]! * open);
      color[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(data[at + 5]! * 255)));
      slope.fill(pack(data[at + 3]!), i * 4, i * 4 + 3);
      slope[i * 4 + 3] = pack(data[at + 4]!);
    }
    return { color, slope, relief };
  }
}

/** How much `facing` leans from `base` to where the picture goes right and down. */
function slopes(facing: Vec3, base: Vec3, across: Vec3, down: Vec3): [right: number, down: number] {
  const flat = (way: Vec3) => unit(add(way, base, -dot(way, base)));
  const up = Math.max(0.25, dot(facing, base));
  const limit = (value: number) => Math.max(-2, Math.min(2, value / up));
  return [limit(dot(facing, flat(across))), limit(dot(facing, flat(down)))];
}

/** The normals of a grid, between its corners. */
function coarseNormals({ facing }: Patch, columns: number): (u: number, v: number) => Vec3 {
  const wide = columns + 1;
  const rows = facing.length / wide - 1;
  return (u, v) => {
    const [x, y] = [Math.min(columns, Math.max(0, u * columns)), Math.min(rows, Math.max(0, v * rows))];
    const [i, j] = [Math.min(columns - 1, Math.floor(x)), Math.min(rows - 1, Math.floor(y))];
    const [s, t] = [x - i, y - j];
    const corner = (a: number, b: number) => facing[(j + b) * wide + i + a]!;
    const top = add(scale(corner(0, 0), 1 - s), corner(1, 0), s);
    const bottom = add(scale(corner(0, 1), 1 - s), corner(1, 1), s);
    return unit(add(scale(top, 1 - t), bottom, t));
  };
}

/** Averages positions over a square around them. */
function blurred(at: Float32Array, w: number, h: number, radius: number): Float32Array {
  const pass = (from: Float32Array, length: number, lines: number, step: number, line: number) => {
    const out = new Float32Array(from.length);
    for (let n = 0; n < lines; n++) {
      for (let k = 0; k < 3; k++) {
        const read = (i: number) => from[(n * line + Math.min(length - 1, Math.max(0, i)) * step) * 3 + k]!;
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += read(i);
        for (let i = 0; i < length; i++) {
          out[(n * line + i * step) * 3 + k] = sum / (2 * radius + 1);
          sum += read(i + radius + 1) - read(i - radius);
        }
      }
    }
    return out;
  };
  return pass(pass(at, w, h, 1, w), h, w, w, 1);
}
