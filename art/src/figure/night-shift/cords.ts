// How a cable lies: pulled tight over skin and gown, straight across the hollows between folds, and over the cables
// that are already there.
import { add, cross, dot, scale, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Hold } from "../bones";
import { onSheet, type Patch, type Region } from "../patch";
import { type Core, Feeler, type Ground, length, together } from "./lying";

/** A place that a cable is led through. */
export interface Guide {
  at: Vec3;
  /** Set where it hangs in the air or lies on the floor: it keeps its place there and follows this. */
  free?: Hold;
  /** In the flesh, where nothing keeps it out. */
  deep?: boolean;
  /** What it is wound around there. */
  core?: Core;
}

export interface Cord {
  radius: number;
  /** Its middle, in even steps. */
  points: Vec3[];
  /** Away from what it lies on. */
  facing: Vec3[];
  /** Whether it lies on something there, so that nobody can see it from below. */
  lies: boolean[];
  hold: Hold[];
}

/** Metres between two points of a cable. */
const STEP = 0.009;
/**
 * How it finds its place: first with only every second of its points, so that it spans hollows like the stiff thing
 * that it is, and then with all of them. It is pulled and pushed so many times.
 */
const LEVELS = [{ every: 2, turns: 48 }, { every: 1, turns: 24 }] as const;
/** How much of its radius a tight cable sinks into cloth and skin. */
const SUNK = 0.3;
/** How hard it is pulled, and how stiff it is. */
const PULL = 0.25;
const STIFF = 0.5;

/** Even steps along a smooth line through the guides, and which guide is the nearest one there. */
function steps(guides: readonly Guide[]): { points: Vec3[]; near: number[] } {
  const point = (i: number) => guides[Math.min(guides.length - 1, Math.max(0, i))]!.at;
  const fine: { at: Vec3; near: number }[] = [];
  for (let i = 0; i < guides.length - 1; i++) {
    const [a, b, c, d] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
    const parts = Math.max(4, Math.ceil(length(subtract(c, b)) / 0.002));
    for (let n = 0; n < parts; n++) {
      const t = n / parts;
      const at = [0, 1, 2].map((k) => b[k]! + 0.5 * t * (c[k]! - a[k]! + t * (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]! + t * (3 * (b[k]! - c[k]!) + d[k]! - a[k]!)))) as unknown as Vec3;
      fine.push({ at, near: t < 0.5 ? i : i + 1 });
    }
  }
  fine.push({ at: point(guides.length - 1), near: guides.length - 1 });
  const long = [0];
  for (let i = 1; i < fine.length; i++) long.push(long[i - 1]! + length(subtract(fine[i]!.at, fine[i - 1]!.at)));
  const count = 2 * Math.max(1, Math.round(long.at(-1)! / STEP / 2));
  const points: Vec3[] = [];
  const near: number[] = [];
  let i = 0;
  for (let n = 0; n <= count; n++) {
    const wanted = (n / count) * long.at(-1)!;
    while (i < fine.length - 2 && long[i + 1]! < wanted) i++;
    const share = (wanted - long[i]!) / Math.max(1e-9, long[i + 1]! - long[i]!);
    points.push(add(fine[i]!.at, subtract(fine[i + 1]!.at, fine[i]!.at), share));
    near.push(share < 0.5 ? fine[i]!.near : fine[i + 1]!.near);
  }
  return { points, near };
}

const UP: Vec3 = [0, 1, 0];
/** What is lower than this lies on the floor. */
const LOW = 0.03;
/** Cables that lie nearer than this are looked at when another one is put over them, in metres. */
const NEAR = 0.02;

/** All cables that have found their place. Those that come later lie on top. */
export class Cords {
  private readonly cells: Cells = new Map();

  constructor(private readonly ground: Ground) {}

  lay(guides: readonly Guide[], radius: number, ground = this.ground): Cord {
    const { points: wish, near } = steps(guides);
    const free = near.map((i) => guides[i]!.free);
    const deep = near.map((i) => guides[i]!.deep ?? false);
    const core = near.map((i) => guides[i]!.core);
    // Folds and collars throw the guides about. Nobody can lead a cable through them as sharply as that.
    for (let turn = 0; turn < 8; turn++) for (let i = 1; i < wish.length - 1; i++) if (!free[i]) wish[i] = scale(add(add(wish[i - 1]!, wish[i + 1]!), wish[i]!, 2), 0.25);

    let rope: Rope = { points: [], feelers: [], lifted: [] };
    for (const { every, turns } of LEVELS) {
      const some = <T>(list: readonly T[]) => list.filter((_, i) => i % every === 0);
      const points = rope.points.length > 0 ? doubled(rope.points) : some(wish);
      rope = this.pulled(points, { wish: some(wish), free: some(free), deep: some(deep), core: some(core), radius, ground, turns, apart: Math.ceil(APART / every) });
    }
    const { points, feelers, lifted } = rope;
    const facing = feelers.map((feeler, i) => (points[i]![1] < LOW ? UP : feeler.facing));
    const lies = feelers.map((feeler, i) => !(free[i] && points[i]![1] > LOW) && (feeler.touches || lifted[i]! || points[i]![1] < 0.015));
    const cord = { radius, points, facing: smooth(points, facing), lies: settled(lies), hold: holds(feelers.map((feeler, i) => free[i] ?? feeler.hold)) };
    points.forEach((_, i) => store(this.cells, cord, i));
    return cord;
  }

  /** Pulls it tight, and pushes it out of everything that is in its way. */
  private pulled(points: Vec3[], { wish, free, deep, core, radius, ground, turns, apart }: Pull): Rope {
    const feelers = points.map((_, i) => new Feeler(ground, core[i]));
    const lifted = points.map(() => false);
    let below: Piece[][] = [];
    for (let turn = 0; turn < turns; turn++) {
      // Those below it, and its own earlier windings.
      if (turn % 12 === 0) {
        const own: Cells = new Map();
        below = points.map((at, i) => {
          if (i >= apart) store(own, { radius, points }, i - apart);
          return [...around(this.cells, at), ...around(own, at)];
        });
      }
      for (let i = 0; i < points.length; i++) {
        let at = i > 0 && i < points.length - 1 ? eased(points, i, wish[i]!, free[i] ? 0.3 : 0.025) : points[i]!;
        if (deep[i]) {
          points[i] = at;
          continue;
        }
        at = feelers[i]!.out(at, radius * (free[i] ? 1 : 1 - SUNK));
        if (at[1] < radius) at = [at[0], radius, at[2]];
        if (below[i]!.length > 0) {
          const alone = at;
          const way = subtract(points[Math.min(points.length - 1, i + 1)]!, points[Math.max(0, i - 1)]!);
          at = free[i] && at[1] > LOW ? apartFrom(at, radius, below[i]!) : clear(at, way, at[1] < LOW ? UP : feelers[i]!.facing, radius, below[i]!);
          lifted[i] = at !== alone;
        }
        points[i] = at;
      }
    }
    return { points, feelers, lifted };
  }
}

/** A cable while it looks for its place. */
interface Rope {
  points: Vec3[];
  feelers: Feeler[];
  /** Whether another cable holds it up. */
  lifted: boolean[];
}
interface Pull {
  wish: readonly Vec3[];
  free: readonly (Hold | undefined)[];
  deep: readonly boolean[];
  core: readonly (Core | undefined)[];
  radius: number;
  ground: Ground;
  turns: number;
  /** So many points apart two pieces of the same cable can lie on each other. */
  apart: number;
}

/** Puts a point between every two others, on the curve through its neighbours. */
function doubled(points: readonly Vec3[]): Vec3[] {
  const last = points.length - 1;
  return points.flatMap((at, i) => {
    if (i === last) return [at];
    const [before, next, after] = [points[Math.max(0, i - 1)]!, points[i + 1]!, points[Math.min(last, i + 2)]!];
    return [at, scale(add(add(add(scale(at, 9), next, 9), before, -1), after, -1), 1 / 16)];
  });
}

/** Where a place of a cable goes when it is let go: straight, because it is pulled, in a wide curve, because it is stiff, and back to where it was led. */
function eased(points: readonly Vec3[], i: number, wish: Vec3, led: number): Vec3 {
  const [first, before, at, after, last] = [points[i - 2], points[i - 1]!, points[i]!, points[i + 1]!, points[i + 2]];
  const one = (k: 0 | 1 | 2) => {
    const near = before[k] + after[k];
    const pulled = at[k] + (near / 2 - at[k]) * PULL;
    // It lifts off before it goes over another one.
    const bent = first && last ? pulled + ((4 * near - first[k] - last[k]) / 6 - pulled) * STIFF : pulled;
    return bent + (wish[k] - bent) * led;
  };
  return [one(0), one(1), one(2)];
}

type Cells = Map<number, { cord: Pick<Cord, "points" | "radius">; i: number }[]>;
/** So many of the smallest steps apart two pieces of the same cable can lie on each other. */
const APART = 7;

function store(cells: Cells, cord: Pick<Cord, "points" | "radius">, i: number): void {
  const cell = cellOf(cord.points[i]!);
  const list = cells.get(cell);
  if (list) list.push({ cord, i });
  else cells.set(cell, [{ cord, i }]);
}

/** The pieces of cables near a place. */
function around(cells: Cells, at: Vec3): Piece[] {
  const found: Piece[] = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    for (const { cord, i } of cells.get(cellOf(at, a, b, c)) ?? []) {
      const [from, next] = [cord.points[i]!, cord.points[i + 1]];
      if (next && length(subtract(from, at)) < NEAR) found.push({ from, way: subtract(next, from), radius: cord.radius });
    }
  }
  return found;
}

interface Piece {
  from: Vec3;
  way: Vec3;
  radius: number;
}
const cellOf = ([x, y, z]: Vec3, a = 0, b = 0, c = 0) => ((Math.floor(x / NEAR) + a + 512) * 1024 + Math.floor(y / NEAR) + b + 512) * 1024 + Math.floor(z / NEAR) + c + 512;

/** From a piece of a cable to a place, the shortest way. */
function awayFrom({ from, way }: Piece, at: Vec3): Vec3 {
  const to = subtract(at, from);
  return add(to, way, -Math.min(1, Math.max(0, dot(to, way) / dot(way, way))));
}

/** Makes room for the cables that are already there: it goes over those that it crosses, and beside those that run along with it. */
function clear(at: Vec3, way: Vec3, facing: Vec3, radius: number, others: readonly Piece[]): Vec3 {
  let up = 0;
  let moved = at;
  for (const piece of others) {
    const away = awayFrom(piece, moved);
    const high = dot(away, facing);
    const flat = add(away, facing, -high);
    const [aside, room] = [length(flat), radius + piece.radius];
    if (aside >= room || high >= room) continue;
    if (Math.abs(dot(way, piece.way)) < 0.85 * length(way) * length(piece.way)) {
      up = Math.max(up, Math.sqrt(room * room - aside * aside) - high);
      continue;
    }
    const wanted = Math.sqrt(room * room - Math.max(0, high) ** 2) - aside;
    const out = aside > 1e-4 ? scale(flat, 1 / aside) : unit(cross(way, facing));
    // Only a part of the way at once, because there may be another one on the other side.
    if (wanted > 0) moved = add(moved, out, wanted * 0.6);
  }
  // Whatever would have to go up further than that lies beside it, on another limb.
  return up > 0 && up < 0.03 ? add(moved, facing, up) : moved;
}

/** In the air a place moves to where it does not touch the others. */
function apartFrom(at: Vec3, radius: number, others: readonly Piece[]): Vec3 {
  let moved = at;
  for (const piece of others) {
    const away = awayFrom(piece, moved);
    const far = length(away);
    if (far > 1e-5 && far < radius + piece.radius) moved = add(moved, away, (radius + piece.radius - far) / far);
  }
  return moved;
}

/** Nobody can look below a cable that stands off for so many steps only. */
const GAP = 9;
function settled(lies: readonly boolean[]): boolean[] {
  const before = lies.map((_, i) => lies.lastIndexOf(true, i));
  const after = lies.map((_, i) => lies.indexOf(true, i));
  return lies.map((own, i) => own || (before[i]! >= 0 && after[i]! >= 0 && after[i]! - before[i]! <= GAP));
}

/** What a cable follows. That changes slowly along it, or it would break where it goes from the neck to the gown. */
function holds(own: readonly (Hold | undefined)[]): Hold[] {
  const known = own.map((_, i) => {
    for (let far = 0; far < own.length; far++) {
      const found = own[i - far] ?? own[i + far];
      if (found) return found;
    }
    throw new Error("a cable that touches nothing has to know what it follows");
  });
  return known.map((_, i) => {
    const around = known.slice(Math.max(0, i - 4), i + 5);
    return together(around.map((one) => [one, 1 / around.length]));
  });
}

/** The way out at every point, square to the cable and without sudden turns. */
function smooth(points: readonly Vec3[], facing: readonly Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  let before = facing[0]!;
  points.forEach((_, i) => {
    const way = unit(subtract(points[Math.min(points.length - 1, i + 1)]!, points[Math.max(0, i - 1)]!));
    const mixed = add(scale(before, 0.7), facing[i]!, 0.3);
    const upright = add(mixed, way, -dot(mixed, way));
    before = length(upright) > 1e-3 ? unit(upright) : unit(cross(way, Math.abs(way[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]));
    out.push(before);
  });
  return out;
}

export interface Sheath {
  region: Region;
  /** Which part of the height of the region shows this kind of cable. */
  band: Vec2;
  /** Metres that the region is long. The picture runs back when it is used up. */
  long: number;
  /** Where on it the cable starts, in metres. */
  from: number;
  /** How far its middle may be away from the triangles, in metres. */
  fault: number;
}

/** What is seen of a cable: all of it in the air, and only its upper side where it lies on something. In turns, from its contact side on. */
const WHOLE = [0, 0.25, 0.5, 0.75, 1] as const;
const UPPER = [0.16, 0.387, 0.613, 0.84] as const;

/** Turns a cable into triangles, with more of them where it bends. */
export function sheathe(patch: Patch, { points, facing, lies, hold, radius }: Cord, { region, band, long, from, fault }: Sheath): void {
  const gone = [0];
  for (let i = 1; i < points.length; i++) gone.push(gone[i - 1]! + length(subtract(points[i]!, points[i - 1]!)));
  const side = (i: number) => Math.floor((from + gone[i]!) / long);
  const slice = (i: number, seen: readonly number[]): number => {
    const first = patch.at.length;
    const high = facing[i]!;
    const wide = cross(unit(subtract(points[Math.min(points.length - 1, i + 1)]!, points[Math.max(0, i - 1)]!)), high);
    const share = ((from + gone[i]!) / long) % 1;
    const along = side(i) % 2 ? 1 - share : share;
    for (const turn of seen) {
      const angle = (turn - 0.25) * 2 * Math.PI;
      const out = add(scale(wide, Math.cos(angle)), high, Math.sin(angle));
      patch.at.push(add(points[i]!, out, radius));
      patch.facing.push(out);
      patch.spot.push(onSheet(region, along, band[0] + (band[1] - band[0]) * turn));
      patch.metres.push([along * long, turn * 2 * Math.PI * radius]);
      patch.hold.push(hold[i]!);
    }
    return first;
  };
  const chosen = rings(points, fault, (a, b) => gone[b]! - gone[a]! > 0.1 || side(a) !== side(b - 1) || lies[a] !== lies[b - 1]);
  let seen: readonly number[] = [];
  let before = 0;
  for (const i of chosen) {
    if (i > 0) {
      const next = slice(i, seen);
      for (let k = 0; k < seen.length - 1; k++) patch.index.push(before + k, next + k, before + k + 1, before + k + 1, next + k, next + k + 1);
      before = next;
    }
    const own = lies[i] ? UPPER : WHOLE;
    if (own === seen || i === points.length - 1) continue;
    seen = own;
    before = slice(i, seen);
  }
}

/** The points that are enough to draw a line, so that it is nowhere further away than `fault`. Some places it must not run through. */
function rings(points: readonly Vec3[], fault: number, ends: (from: number, to: number) => boolean): number[] {
  const chosen = [0];
  let start = 0;
  while (start < points.length - 1) {
    let end = start + 1;
    for (; end < points.length - 1; end++) {
      const [a, b] = [points[start]!, points[end + 1]!];
      const way = unit(subtract(b, a));
      const strays = points.slice(start + 1, end + 1).some((at) => {
        const away = subtract(at, a);
        return length(add(away, way, -dot(away, way))) > fault;
      });
      if (strays || ends(start, end + 1)) break;
    }
    chosen.push(end);
    start = end;
  }
  return chosen;
}
