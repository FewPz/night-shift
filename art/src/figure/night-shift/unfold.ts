// Lays the skin of a shape flat: cuts it into pieces that nearly lie flat by themselves, and packs these closely onto a
// region of the pictures, so that a finger gets as many pixels all around as the back of a hand.
import { add, cross, dot, scale, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { MaterialName } from "../../../../apps/web/src/game/figure/format";
import type { Follow } from "../bones";
import { newPatch, type Patch, type Region } from "../patch";
import type { Shaped } from "../solid";

export interface Unfolding {
  name: string;
  material: MaterialName;
  mirrored: boolean;
  region: Region;
  follow: Follow;
  /** How finely a place deserves to be painted, compared with others. */
  worth: (at: Vec3) => number;
  /** Where nobody can look. What lies there completely is left out. */
  hidden: (at: Vec3) => boolean;
}

interface Triangle {
  corners: readonly [number, number, number];
  facing: Vec3;
  middle: Vec3;
  area: number;
  /** Its neighbours, and how long the edges are that it shares with them. */
  beside: number[];
  shared: number[];
}
type Flat = readonly [Vec2, Vec2, Vec2];
/** Triangles that lie flat together. Their corners are in metres, or in more than that where it is worth it. */
interface Piece { triangles: readonly number[]; flat: ReadonlyMap<number, Vec2>; outline: readonly Flat[]; wide: number; high: number; finer: number }

/** How far a piece reaches from where it began, in metres. Long ones are hard to pack. */
const REACH = 0.075;
/** How far a triangle may turn away in a piece, as the cosine of the angle. */
const STEEPEST = 0.55;
/** Edge of the squares that show whether two parts of a piece lie on top of each other, in metres. */
const SQUARE = 0.0008;
const SQUARES = 256;
/** Pixels that stay free around the region, and around every piece. */
const [EDGE, GAP] = [2, 1.1];

/** What was unfolded once. Other modules that lie on the skin ask for it again. */
const known = new WeakMap<Shaped, Patch>();
export function unfold(shaped: Shaped, options: Unfolding): Patch {
  const before = known.get(shaped);
  if (before) return before;
  const { name, material, mirrored, region, follow, worth, hidden } = options;
  const { position, normal, index } = shaped;
  const read = (list: Float32Array, i: number): Vec3 => [list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]!];
  const at = Array.from({ length: position.length / 3 }, (_, i) => read(position, i));
  const triangles = trianglesOf(at, index, hidden);
  const patch = newPatch(name, material, mirrored);
  for (const { piece, place } of packed(cut(at, triangles).map((piece) => piece.flat(triangles, worth)), region)) {
    const numbers = new Map<number, number>();
    for (const number of piece.triangles) {
      for (const corner of triangles[number]!.corners) {
        let own = numbers.get(corner);
        if (own === undefined) {
          const [x, y] = piece.flat.get(corner)!;
          own = patch.at.push(at[corner]!) - 1;
          numbers.set(corner, own);
          patch.facing.push(read(normal, corner));
          patch.spot.push(place([x, y]));
          patch.metres.push([x / piece.finer, y / piece.finer]);
          patch.hold.push(follow(at[corner]!));
        }
        patch.index.push(own);
      }
    }
  }
  known.set(shaped, patch);
  return patch;
}

function trianglesOf(at: readonly Vec3[], index: Uint32Array, hidden: Unfolding["hidden"]): Triangle[] {
  const unseen = at.map(hidden);
  const list: Triangle[] = [];
  const edges = new Map<number, number>();
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i]!, index[i + 1]!, index[i + 2]!] as const;
    if (corners.every((corner) => unseen[corner])) continue;
    const [a, b, c] = corners.map((corner) => at[corner]!) as [Vec3, Vec3, Vec3];
    const across = cross(subtract(b, a), subtract(c, a));
    const number = list.push({ corners, facing: unit(across), middle: scale(add(add(a, b), c), 1 / 3), area: Math.hypot(...across) / 2, beside: [], shared: [] }) - 1;
    corners.forEach((from, k) => {
      const to = corners[(k + 1) % 3]!;
      const key = Math.min(from, to) * at.length + Math.max(from, to);
      const other = edges.get(key);
      if (other === undefined) edges.set(key, number);
      else {
        const long = Math.hypot(...subtract(at[to]!, at[from]!));
        for (const [one, two] of [[number, other], [other, number]] as const) {
          list[one]!.beside.push(two);
          list[one]!.shared.push(long);
        }
      }
    });
  }
  return list;
}

/** Cuts the skin into pieces: each one grows from a large triangle on, as far as the skin does not turn away too much. */
function cut(at: readonly Vec3[], triangles: readonly Triangle[]): Growing[] {
  const owner = new Int32Array(triangles.length).fill(-1);
  const pieces: Growing[] = [];
  const free = (i: number) => owner[i]! < 0;
  for (const seed of triangles.map((_, i) => i).sort((a, b) => triangles[b]!.area - triangles[a]!.area)) {
    if (!free(seed)) continue;
    // The way it is looked at is the average of what it can reach.
    let way = triangles[seed]!.facing;
    for (let turn = 0; turn < 2; turn++) {
      const reached = around(triangles, seed, (i) => free(i) && dot(triangles[i]!.facing, way) > 0.64);
      way = unit(reached.reduce((sum, i) => add(sum, triangles[i]!.facing, triangles[i]!.area), scale(triangles[seed]!.facing, 1e-9)));
    }
    const piece = new Growing(at, dot(way, triangles[seed]!.facing) > STEEPEST ? way : triangles[seed]!.facing);
    around(triangles, seed, (i) => free(i) && dot(triangles[i]!.facing, piece.way) > STEEPEST && piece.take(i, triangles[i]!, 0.12)).forEach((i) => (owner[i] = pieces.length));
    pieces.push(piece);
  }
  // Splinters go to a neighbour, even if they are seen from the side there, or cover a little of it.
  for (const piece of [...pieces].sort((a, b) => a.triangles.length - b.triangles.length)) {
    if (piece.triangles.length > 14) break;
    const number = pieces.indexOf(piece);
    for (let turn = 0; turn < 3; turn++) {
      for (const i of [...piece.triangles]) {
        const next = triangles[i]!.beside.map((other) => owner[other]!).filter((other) => other >= 0 && other !== number)
          .sort((a, b) => dot(pieces[b]!.way, triangles[i]!.facing) - dot(pieces[a]!.way, triangles[i]!.facing))
          .find((other) => dot(pieces[other]!.way, triangles[i]!.facing) > 0.12 && pieces[other]!.take(i, triangles[i]!, 0.5));
        if (next === undefined) continue;
        piece.leave(i);
        owner[i] = next;
      }
    }
  }
  // Teeth along the borders waste room, so a triangle goes to the piece that it shares more of its edges with.
  for (let turn = 0; turn < 5; turn++) {
    triangles.forEach((triangle, i) => {
      const [own, shares] = [owner[i]!, new Map<number, number>()];
      // Splinters without any width belong to no piece.
      if (own < 0) return;
      triangle.beside.forEach((other, k) => {
        const its = owner[other]!;
        if (its >= 0) shares.set(its, (shares.get(its) ?? 0) + triangle.shared[k]!);
      });
      const [next, most] = [...shares].reduce((best, share) => (share[1] > best[1] ? share : best), [own, shares.get(own) ?? 0]);
      if (next === own || most <= (shares.get(own) ?? 0) || dot(pieces[next]!.way, triangle.facing) < 0.42 || !pieces[next]!.take(i, triangle, 0.1)) return;
      pieces[own]!.leave(i);
      owner[i] = next;
    });
  }
  return pieces.filter((piece) => piece.triangles.length > 0);
}

/** Triangles that hang together with the first one, layer by layer. */
function around(triangles: readonly Triangle[], seed: number, accept: (i: number) => boolean): number[] {
  if (!accept(seed)) return [];
  const [found, seen] = [[seed], new Set([seed])];
  const from = triangles[seed]!.middle;
  for (let n = 0; n < found.length; n++) {
    for (const i of triangles[found[n]!]!.beside) {
      if (seen.has(i)) continue;
      seen.add(i);
      if (Math.hypot(...subtract(triangles[i]!.middle, from)) < REACH && accept(i)) found.push(i);
    }
  }
  return found;
}

const larger = ([x, y]: Vec2, by: number, from = 0): Vec2 => [from + x * by, from + y * by];

/** A piece while it grows. It is seen from one side, like a picture. */
class Growing {
  readonly triangles: number[] = [];
  private readonly right: Vec3;
  private readonly down: Vec3;
  /** Squares that are taken, in rows that begin again after more than a piece can be wide. */
  private readonly covered = new Uint8Array(SQUARES * SQUARES);

  constructor(private readonly at: readonly Vec3[], readonly way: Vec3) {
    this.right = unit(cross(Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], way));
    this.down = cross(this.right, way);
  }

  private place(corner: number): Vec2 {
    return [dot(this.at[corner]!, this.right), dot(this.at[corner]!, this.down)];
  }

  /** Adds a triangle, unless more than a share of it would lie on top of others. */
  take(number: number, { corners }: Triangle, share: number): boolean {
    const [[ax, ay], [bx, by], [cx, cy]] = corners.map((corner) => this.place(corner)) as [Vec2, Vec2, Vec2];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-10) return false;
    const squares: number[] = [];
    let twice = 0;
    const [left, right, top, bottom] = [Math.floor(Math.min(ax, bx, cx) / SQUARE), Math.max(ax, bx, cx) / SQUARE, Math.floor(Math.min(ay, by, cy) / SQUARE), Math.max(ay, by, cy) / SQUARE];
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) {
        const x = i * SQUARE - ax;
        const y = j * SQUARE - ay;
        const s = (x * (cy - ay) - y * (cx - ax)) / area;
        const t = (y * (bx - ax) - x * (by - ay)) / area;
        if (s <= 0 || t <= 0 || s + t >= 1) continue;
        const square = (j & (SQUARES - 1)) * SQUARES + (i & (SQUARES - 1));
        if (this.covered[square]) twice++;
        else squares.push(square);
      }
    }
    if (twice > share * (squares.length + twice)) return false;
    for (const square of squares) this.covered[square] = 1;
    this.triangles.push(number);
    return true;
  }

  leave(number: number): void {
    this.triangles.splice(this.triangles.indexOf(number), 1);
  }

  /** Turned so that it needs the smallest rectangle, and larger where it is worth it. */
  flat(triangles: readonly Triangle[], worth: Unfolding["worth"]): Piece {
    const area = this.triangles.reduce((sum, i) => sum + triangles[i]!.area, 0);
    const finer = this.triangles.reduce((sum, i) => sum + worth(triangles[i]!.middle) * triangles[i]!.area, 0) / area;
    const places = new Map(this.triangles.flatMap((number) => triangles[number]!.corners.map((corner) => [corner, larger(this.place(corner), finer)] as const)));
    const turns = Array.from({ length: 24 }, (_, turn) => {
      const [c, s] = [Math.cos((turn * Math.PI) / 48), Math.sin((turn * Math.PI) / 48)];
      let [left, top, right, bottom] = [9, 9, -9, -9];
      for (const [x, y] of places.values()) {
        const [u, v] = [x * c - y * s, x * s + y * c];
        [left, top, right, bottom] = [Math.min(left, u), Math.min(top, v), Math.max(right, u), Math.max(bottom, v)];
      }
      return { c, s, left, top, wide: right - left, high: bottom - top };
    });
    const { c, s, left, top, wide, high } = turns.reduce((best, turn) => (turn.wide * turn.high < best.wide * best.high ? turn : best));
    const flat = new Map([...places].map(([corner, [x, y]]) => [corner, [x * c - y * s - left, x * s + y * c - top] as Vec2]));
    return { triangles: this.triangles, flat, outline: this.triangles.map((i) => triangles[i]!.corners.map((corner) => flat.get(corner)!) as [Vec2, Vec2, Vec2]), wide, high, finer };
  }
}

type Place = (at: Vec2) => Vec2;
/** Finds the largest scale at which all pieces fit onto the region. */
function packed(pieces: readonly Piece[], region: Region): { piece: Piece; place: Place }[] {
  const order = [...pieces].sort((a, b) => b.wide * b.high - a.wide * a.high);
  const area = order.reduce((sum, { outline }) => sum + outline.reduce((all, [a, b, c]) => all + Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2, 0), 0);
  let density = Math.sqrt((0.72 * region.w * region.h) / area);
  for (let turn = 0; turn < 60; turn++) {
    const placed = laid(order, region, density);
    if (placed) return placed;
    density *= 0.965;
  }
  throw new Error("the pieces do not fit onto their region");
}

/** Lays the pieces onto the region, the large ones first, each where it finds room next to the upper edge. */
function laid(pieces: readonly Piece[], { x: x0, y: y0, w, h }: Region, density: number): { piece: Piece; place: Place }[] | undefined {
  const taken = new Uint8Array(w * h);
  const placed: { piece: Piece; place: Place }[] = [];
  for (const piece of pieces) {
    const mask = maskOf(piece, density);
    let best: { x: number; y: number; level: number; turn: number; pixels: Int32Array } | undefined;
    for (let turn = 0; turn < 4; turn++) {
      const [wide, high] = turn % 2 === 0 ? [mask.wide, mask.high] : [mask.high, mask.wide];
      const pixels = Int32Array.from(mask.x, (x, i) => {
        const [u, v] = turned(x, mask.y[i]!, mask.wide - 1, mask.high - 1, turn);
        return v * w + u;
      });
      for (let y = EDGE; y + high <= Math.min(h - EDGE, best?.level ?? h); y += 2) {
        const x = roomAt(taken, pixels, y * w + EDGE, y * w + w - EDGE - wide);
        if (x < 0) continue;
        best = { x: x - y * w, y, level: y + high, turn, pixels };
        break;
      }
    }
    if (!best) return undefined;
    const { x, y, turn, pixels } = best;
    for (const pixel of pixels) taken[y * w + x + pixel] = 1;
    placed.push({ piece, place: (at) => {
      const [u, v] = turned(...larger(at, density, GAP), mask.wide, mask.high, turn);
      return [x0 + x + u, y0 + y + v];
    } });
  }
  return placed;
}
/** The first place from one to the other where none of the pixels is taken, or -1. */
function roomAt(taken: Uint8Array, pixels: Int32Array, from: number, to: number): number {
  for (let at = from; at <= to; at += 2) {
    let i = 0;
    while (i < pixels.length && taken[at + pixels[i]!] === 0) i++;
    if (i === pixels.length) return at;
  }
  return -1;
}
/** Quarter turns inside a rectangle. */
const turned = (x: number, y: number, wide: number, high: number, turn: number): Vec2 => (turn === 0 ? [x, y] : turn === 1 ? [high - y, x] : turn === 2 ? [wide - x, high - y] : [y, wide - x]);

/** The pixels that a piece needs, with a free one around them. They are mixed up, so that one finds out soon when they do not fit. */
function maskOf(piece: Piece, density: number): { x: Int32Array; y: Int32Array; wide: number; high: number } {
  const [wide, high] = [Math.ceil(piece.wide * density + 2 * GAP), Math.ceil(piece.high * density + 2 * GAP)];
  const on = new Uint8Array(wide * high);
  for (const corners of piece.outline) {
    const [[ax, ay], [bx, by], [cx, cy]] = corners.map((corner) => larger(corner, density, GAP)) as [Vec2, Vec2, Vec2];
    // How far a pixel lies inside of each side.
    const turn = Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    const [ux, uy, uo] = inwards(ax, ay, bx, by, turn);
    const [vx, vy, vo] = inwards(bx, by, cx, cy, turn);
    const [wx, wy, wo] = inwards(cx, cy, ax, ay, turn);
    const [left, right] = [Math.max(0, Math.floor(Math.min(ax, bx, cx) - GAP)), Math.min(wide, Math.max(ax, bx, cx) + GAP)];
    const [top, bottom] = [Math.max(0, Math.floor(Math.min(ay, by, cy) - GAP)), Math.min(high, Math.max(ay, by, cy) + GAP)];
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        if (px * ux + py * uy > uo && px * vx + py * vy > vo && px * wx + py * wy > wo) on[y * wide + x] = 1;
      }
    }
  }
  const list: number[] = [];
  for (let i = 0; i < on.length; i++) if (on[i]) list.push(i);
  // A step that shares no divisor with their number visits all of them.
  let step = Math.floor(list.length * 0.618) | 1;
  while (divisor(step, list.length) !== 1) step += 2;
  const mixed = Int32Array.from(list, (_, i) => list[(i * step) % list.length]!);
  return { x: mixed.map((i) => i % wide), y: mixed.map((i) => Math.floor(i / wide)), wide, high };
}
/** The way into a triangle from one of its sides, and how far along it everything begins that is not further than the gap from it. */
function inwards(px: number, py: number, qx: number, qy: number, turn: number): [x: number, y: number, from: number] {
  const long = Math.sqrt((qx - px) ** 2 + (qy - py) ** 2) || 1;
  const [x, y] = [(-turn * (qy - py)) / long, (turn * (qx - px)) / long];
  return [x, y, px * x + py * y - GAP];
}
const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
