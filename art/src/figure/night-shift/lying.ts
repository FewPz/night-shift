// What cables and hair lie on: the triangles of skin and gown, just as the game draws them. Lying on the fine
// cloth instead would let them sink into the coarse one that is seen.
import { add, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Hold } from "../bones";
import type { Patch } from "../patch";

/** A place on the skin or on the gown. */
export interface Rest {
  facing: Vec3;
  hold: Hold;
  /** How far away it is. Less than nothing means that it covers what was asked about. */
  far: number;
}

interface Corner {
  at: Vec3;
  facing: Vec3;
  hold: Hold;
}
type Triangle = readonly [Corner, Corner, Corner];

const mirrored = ({ at, facing, hold }: Corner): Corner => ({
  at: [-at[0], at[1], at[2]], facing: [-facing[0], facing[1], facing[2]],
  hold: hold.map(([bone, share]) => [bone.replace(/[LR]$/, (side) => (side === "L" ? "R" : "L")), share]),
});

/** Much faster than `Math.hypot`, which counts here. */
export const length = ([x, y, z]: Vec3) => Math.sqrt(x * x + y * y + z * z);

/** What a place follows that lies between others. */
export function together(parts: readonly (readonly [hold: Hold, share: number])[]): Hold {
  const shares = new Map<string, number>();
  for (const [hold, own] of parts) for (const [bone, share] of hold) shares.set(bone, (shares.get(bone) ?? 0) + share * own);
  return [...shares].filter(([, share]) => share > 1e-4);
}

/** The cells that the triangles are sorted into: their size in metres, and how many there are to all sides. */
const CELL = 0.02;
const [WIDE, HIGH] = [64, 96];
const cell = (value: number) => Math.floor(value / CELL);
/** The figure stands in the middle of the lowest cells. */
const cellAt = (x: number, y: number, z: number) => ((x + WIDE / 2) * HIGH + y + 2) * WIDE + z + WIDE / 2;

export class Ground {
  private readonly triangles: Triangle[] = [];
  /** First corner and the two edges that leave it, nine numbers for every triangle. */
  private readonly numbers: Float64Array;
  private readonly cells: number[][] = [];
  /** Which question a triangle was looked at for, so that nobody looks twice. */
  private readonly seen: Int32Array;
  private question = 0;

  /** Only what hangs on certain bones, because nothing can lie on a card that swings. */
  constructor(patches: readonly Patch[], counts: (hold: Hold) => boolean) {
    for (const patch of patches) {
      const corners = patch.at.map((at, i): Corner => ({ at, facing: patch.facing[i]!, hold: patch.hold[i]! }));
      for (let i = 0; i < patch.index.length; i += 3) {
        const [a, b, c] = [corners[patch.index[i]!]!, corners[patch.index[i + 1]!]!, corners[patch.index[i + 2]!]!];
        if (!counts(a.hold)) continue;
        this.triangles.push([a, b, c]);
        if (patch.mirrored) this.triangles.push([mirrored(a), mirrored(c), mirrored(b)]);
      }
    }
    this.numbers = Float64Array.from(this.triangles.flatMap(([{ at: a }, { at: b }, { at: c }]) => [...a, b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    this.seen = new Int32Array(this.triangles.length);
    this.triangles.forEach((triangle, number) => {
      const [low, high] = [Math.min, Math.max].map((pick) => [0, 1, 2].map((k) => cell(pick(...triangle.map(({ at }) => at[k]!))))) as [number[], number[]];
      for (let x = low[0]!; x <= high[0]!; x++) for (let y = low[1]!; y <= high[1]!; y++) for (let z = low[2]!; z <= high[2]!; z++) (this.cells[cellAt(x, y, z)] ??= []).push(number);
    });
  }

  /** The last place where a line goes out through the surface, for somebody who starts in the middle of a limb. */
  outermost([x, y, z]: Vec3, [wx, wy, wz]: Vec3, reach: number, counts: (hold: Hold) => boolean): Rest | undefined {
    const { numbers, seen } = this;
    const question = ++this.question;
    let best: { number: number; s: number; t: number; far: number } | undefined;
    for (let along = 0; along <= reach; along += CELL / 3) {
      for (const number of this.cells[cellAt(cell(x + wx * along), cell(y + wy * along), cell(z + wz * along))] ?? []) {
        if (seen[number] === question) continue;
        seen[number] = question;
        const i = number * 9;
        const [ux, uy, uz, vx, vy, vz] = [numbers[i + 3]!, numbers[i + 4]!, numbers[i + 5]!, numbers[i + 6]!, numbers[i + 7]!, numbers[i + 8]!];
        const [px, py, pz] = [wy * vz - wz * vy, wz * vx - wx * vz, wx * vy - wy * vx];
        const size = ux * px + uy * py + uz * pz;
        if (Math.abs(size) < 1e-14) continue;
        const [dx, dy, dz] = [x - numbers[i]!, y - numbers[i + 1]!, z - numbers[i + 2]!];
        const s = (dx * px + dy * py + dz * pz) / size;
        const [qx, qy, qz] = [dy * uz - dz * uy, dz * ux - dx * uz, dx * uy - dy * ux];
        const t = (wx * qx + wy * qy + wz * qz) / size;
        const far = (vx * qx + vy * qy + vz * qz) / size;
        if (s < 0 || t < 0 || s + t > 1 || far < 0 || far > reach || far <= (best?.far ?? 0) || !counts(this.triangles[number]![0].hold)) continue;
        best = { number, s, t, far };
      }
    }
    return best && { ...this.mixed(best.number, best.s, best.t), far: best.far };
  }

  /** The nearest place of the surface that is not further away than `reach`. */
  nearest([x, y, z]: Vec3, reach: number): Rest | undefined {
    const { numbers, seen } = this;
    const question = ++this.question;
    let least = reach * reach;
    let [found, bestS, bestT] = [-1, 0, 0];
    for (let cx = cell(x - reach); cx <= cell(x + reach); cx++) {
      for (let cy = cell(y - reach); cy <= cell(y + reach); cy++) {
        for (let cz = cell(z - reach); cz <= cell(z + reach); cz++) {
          const list = this.cells[cellAt(cx, cy, cz)];
          if (!list) continue;
          for (const number of list) {
            if (seen[number] === question) continue;
            seen[number] = question;
            // The nearest point of a triangle, as shares of its two edges.
            const i = number * 9;
            const ux = numbers[i + 3]!;
            const uy = numbers[i + 4]!;
            const uz = numbers[i + 5]!;
            const vx = numbers[i + 6]!;
            const vy = numbers[i + 7]!;
            const vz = numbers[i + 8]!;
            const px = x - numbers[i]!;
            const py = y - numbers[i + 1]!;
            const pz = z - numbers[i + 2]!;
            const uu = ux * ux + uy * uy + uz * uz;
            const uv = ux * vx + uy * vy + uz * vz;
            const vv = vx * vx + vy * vy + vz * vz;
            const up = ux * px + uy * py + uz * pz;
            const vp = vx * px + vy * py + vz * pz;
            const size = uu * vv - uv * uv;
            let s = (vv * up - uv * vp) / size;
            let t = (uu * vp - uv * up) / size;
            if (!(s >= 0 && t >= 0 && s + t <= 1)) {
              // Outside of it: the nearest point of one of its three sides.
              let closest = Number.POSITIVE_INFINITY;
              const [first, second, third] = [Math.min(1, Math.max(0, up / uu)), Math.min(1, Math.max(0, vp / vv)), Math.min(1, Math.max(0, (vp - up + uu - uv) / (uu - 2 * uv + vv)))];
              for (let side = 0; side < 3; side++) {
                const a = side === 0 ? first : side === 1 ? 0 : 1 - third;
                const b = side === 0 ? 0 : side === 1 ? second : third;
                const square = (ux * a + vx * b - px) ** 2 + (uy * a + vy * b - py) ** 2 + (uz * a + vz * b - pz) ** 2;
                if (square < closest) [closest, s, t] = [square, a, b];
              }
            }
            const square = (ux * s + vx * t - px) ** 2 + (uy * s + vy * t - py) ** 2 + (uz * s + vz * t - pz) ** 2;
            if (square < least) [least, found, bestS, bestT] = [square, number, s, t];
          }
        }
      }
    }
    if (found < 0) return undefined;
    const rest = this.mixed(found, bestS, bestT);
    const [a, b, c] = this.triangles[found]!;
    const out = [x, y, z].reduce((sum, value, k) => sum + (value - a.at[k]! - (b.at[k]! - a.at[k]!) * bestS - (c.at[k]! - a.at[k]!) * bestT) * rest.facing[k]!, 0);
    return { ...rest, far: Math.sign(out || 1) * Math.sqrt(least) };
  }

  private mixed(number: number, s: number, t: number): Omit<Rest, "far"> {
    const [a, b, c] = this.triangles[number]!;
    return { facing: unit(add(add(scale(a.facing, 1 - s - t), b.facing, s), c.facing, t)), hold: together([[a.hold, 1 - s - t], [b.hold, s], [c.hold, t]]) };
  }
}

/** A limb that something is wound around: a point in its middle, the way along it, how far it reaches out from there, and what belongs to it. */
export interface Core {
  middle: Vec3;
  along: Vec3;
  reach: number;
  belongs: (hold: Hold) => boolean;
}

/** How far around itself a moving place looks for the ground, in metres. At first it may be far below it. */
const REACH = 0.01;
const FIRST = 0.03;
/** Around a limb it looks for it from so far below itself. */
const BELOW = 0.04;

/** Knows what a moving place lies on, and asks again only when it has moved on, because asking is slow. */
export class Feeler {
  /** The way out of it. */
  facing: Vec3 = [0, 1, 0];
  /** What the place follows that it lies on. */
  hold: Hold | undefined;
  private asked: { at: Vec3; far: number } | undefined;

  /** Whoever is wound around a `core` stays outside of everything that belongs to it, also of folds that are thinner than one step. */
  constructor(private readonly ground: Ground, private readonly core?: Core) {}

  /** Moves a place out of the ground until it is so far `away` from it. */
  out(at: Vec3, away: number): Vec3 {
    if (!this.asked || length(subtract(at, this.asked.at)) > Math.max(0.0015, (this.asked.far - away) * (this.core ? 0.3 : 1))) {
      const rest = this.core ? this.around(at, this.core) : this.ground.nearest(at, this.asked ? REACH : FIRST);
      if (rest) this.facing = rest.facing;
      this.hold = rest?.hold;
      this.asked = { at, far: rest?.far ?? REACH };
    }
    const far = this.asked.far + dot(subtract(at, this.asked.at), this.facing);
    return far < away ? add(at, this.facing, away - far) : at;
  }

  /** Whether the ground was so near when it was last asked about that nobody can look below it. */
  get touches(): boolean {
    return (this.asked?.far ?? REACH) < REACH;
  }

  private around(at: Vec3, { middle, along, reach, belongs }: Core): Rest | undefined {
    const from = add(middle, along, dot(subtract(at, middle), along));
    const [far, out] = [length(subtract(at, from)), unit(subtract(at, from))];
    const low = Math.max(0, Math.min(far, reach) - BELOW);
    const rest = this.ground.outermost(add(from, out, low), out, reach - low, belongs);
    return rest && { facing: out, hold: rest.hold, far: (far - low - rest.far) * Math.max(0.4, dot(rest.facing, out)) };
  }
}
