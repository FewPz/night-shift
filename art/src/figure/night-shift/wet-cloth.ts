// Lets cloth fall that is wet, tied up and torn, of which `letFall` knows nothing: it clings to bones,
// bunches beside a cable, hangs down in strips, and its layers lie on each other.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { randomFrom } from "../../surface";
import { along, type Tube } from "../cloth";
import type { Field } from "./starved";

/** All places are given around and along the cloth, from 0 to 1. */
export interface WetCloth {
  /** The shape that it is cut to. */
  cut: (u: number, v: number) => Vec3;
  /** How much longer it is than that, around and along. */
  loose: (u: number, v: number) => readonly [around: number, along: number];
  /** Sewn on: stays where it is. */
  held: (u: number, v: number) => boolean;
  /** Where nothing is left of it. */
  gone: (u: number, v: number) => boolean;
  /** Whether it is torn between two places that lie beside each other. */
  torn: (u0: number, v0: number, u1: number, v1: number) => boolean;
  /** Narrow rags get no smaller folds on the finest level, where they would only curl up. */
  rag: (u: number, v: number) => boolean;
  /** Cables that are tight around it, and at which height they are. */
  ties: readonly { v: number; height: number }[];
  /** What pulls at it besides its weight, as a share of that. */
  pulled: (u: number, v: number) => Vec3;
  /** How much it sticks to the body, from 0 to 1. */
  clings: (u: number, v: number) => number;
  flesh: Field;
  /** From 0 for silk to 1 for canvas. */
  stiff: number;
  /** Finer and finer: places around, rows and steps. */
  levels: readonly (readonly [around: number, rows: number, steps: number])[];
  seed: number;
}

/** Threads between two places each: their length, and how hard they pull when they are too short or too long. */
interface Threads {
  from: Int32Array;
  to: Int32Array;
  long: Float32Array;
  pushes: Float32Array;
  pulls: Float32Array;
}

/** Metres between the cloth and the skin below it. */
const AWAY = 0.004;
/** From this far it still sticks to wet skin. */
const REACH = 0.02;
/** Cloth below a cable is pressed together to this. */
const TIED = 0.0075;
/** Metres that it moves in one step at most, which is about 1.2 m in a second. */
const FASTEST = 0.0025;

export function fall(cloth: WetCloth): Tube {
  let tube: Tube | undefined;
  cloth.levels.forEach(([around, rows, steps], level) => {
    tube = settle(cloth, tube, around, rows, steps, level);
  });
  return tube!;
}

function settle(cloth: WetCloth, coarse: Tube | undefined, around: number, rows: number, steps: number, level: number): Tube {
  const { cut, held, gone, rag, flesh, seed } = cloth;
  const count = around * rows;
  const place = (i: number) => [(i % around) / around, Math.floor(i / around) / (rows - 1)] as const;
  const shape = new Float32Array(count * 3);
  /** 1 where it can move, 0 where it is held, and -1 where it is gone. */
  const free = new Int8Array(count);
  for (let i = 0; i < count; i++) {
    const [u, v] = place(i);
    shape.set(cut(u, v), i * 3);
    free[i] = gone(u, v) ? -1 : held(u, v) || (level > 1 && rag(u, v)) ? 0 : 1;
  }
  const p = shape.slice();
  const read = coarse && reader(coarse, cloth);
  const random = randomFrom(seed + level);
  for (let i = 0; i < count; i++) {
    if (held(...place(i))) continue;
    read?.(...place(i), p, i * 3);
    if (free[i] === 0) continue;
    // Small bumps tell the folds where to start.
    for (let k = 0; k < 3; k++) p[i * 3 + k]! += (random() - 0.5) * 0.0004;
  }
  const threads = weave(cloth, shape, free, around, rows);
  const ties = cloth.ties.map(({ v, height }) => ({ row: Math.round(v * (rows - 1)), height }));
  const sticks = Float32Array.from({ length: count }, (_, i) => cloth.clings(...place(i)));
  // Fine cloth has already found its place, and only its small folds are missing.
  const weight = 9.8 * (1 / 480) ** 2 * [1, 0.4, 0.15][Math.min(2, level)]!;
  const force = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = cloth.pulled(...place(i));
    force.set([x * weight, (y - 1) * weight, z * weight], i * 3);
  }
  const layers = level > 0 ? stacker(p, free, around, rows) : undefined;

  // What does not fit yet is put right before it may move, or it would fling the rags away.
  for (let n = 0; n < 40; n++) {
    tighten(threads, p, free, n % 2 === 1);
    if (n % 4 === 3) layers?.();
  }
  const before = p.slice();
  for (let step = 0; step < steps; step++) {
    const calm = step > steps * 0.7 ? 0.975 : 0.99;
    for (let i = 0; i < count; i++) {
      if (free[i]! < 1) continue;
      for (let k = i * 3; k < i * 3 + 3; k++) {
        const now = p[k]!;
        p[k] = now + Math.max(-FASTEST, Math.min(FASTEST, (now - before[k]!) * calm)) + force[k]!;
        before[k] = now;
      }
    }
    tighten(threads, p, free, false);
    tighten(threads, p, free, true);
    if (layers && step % 5 === 4) layers();
    for (let i = 0; i < count; i++) {
      if (free[i]! < 1) continue;
      const k = i * 3;
      flesh.look(p[k]!, p[k + 1]!, p[k + 2]!);
      const gap = flesh.far - AWAY;
      if (gap > REACH) continue;
      // It is pushed out of the body, and sucked onto it with about its own weight.
      const move = gap < 0 ? -gap : -Math.min(gap, weight * sticks[i]! * 2);
      p[k]! += flesh.x * move;
      p[k + 1]! += flesh.y * move;
      p[k + 2]! += flesh.z * move;
      const rubs = gap < 0.001 ? 0.15 + 0.35 * sticks[i]! : 0;
      for (let n = k; n < k + 3; n++) before[n]! += (p[n]! - before[n]!) * rubs;
    }
    for (const { row, height } of ties) {
      for (let i = row * around; i < (row + 1) * around; i++) {
        const k = i * 3;
        flesh.look(p[k]!, p[k + 1]!, p[k + 2]!);
        const press = Math.max(0, flesh.far - TIED) * 0.5;
        p[k]! -= flesh.x * press;
        p[k + 1]! += (height - p[k + 1]!) * 0.5;
        p[k + 2]! -= flesh.z * press;
        for (let n = k; n < k + 3; n++) before[n]! += (p[n]! - before[n]!) * 0.5;
      }
    }
  }
  return { around, rows, at: patched(p, free, around, rows) };
}

/** Reads fallen cloth between its places, without looking across a tear or at where it is gone. */
export function reader({ around, rows, at }: Tube, { gone, torn }: Pick<WetCloth, "gone" | "torn">): (u: number, v: number, out: Float32Array, to?: number) => void {
  const missing = Uint8Array.from({ length: around * rows }, (_, i) => Number(gone((i % around) / around, Math.floor(i / around) / (rows - 1))));
  /** Whether the sixteen places around a field all belong to one piece. */
  const whole = new Int8Array(around * rows).fill(-1);
  const isWhole = (x0: number, y0: number): boolean => {
    const field = y0 * around + ((x0 + around) % around);
    if (whole[field] === -1) {
      const [u, v] = [(x0 + 0.5) / around, (y0 + 0.5) / (rows - 1)];
      whole[field] = 1;
      for (let n = 0; n < 16; n++) {
        const [column, row] = [x0 - 1 + (n & 3), y0 - 1 + (n >> 2)];
        if (row < 0 || row >= rows) continue;
        if (missing[row * around + ((column + around) % around)] || torn(u, v, column / around, row / (rows - 1))) whole[field] = 0;
      }
    }
    return whole[field] === 1;
  };
  const point = (column: number, row: number, k: number) => at[(row * around + ((column + around) % around)) * 3 + k]!;
  return (u, v, out, to = 0) => {
    const [x, y] = [u * around, v * (rows - 1)];
    const [x0, y0] = [Math.floor(x), Math.max(0, Math.min(rows - 2, Math.floor(y)))];
    if (isWhole(x0, y0)) return along({ around, rows, at }, u, v, out, to);
    const mine = (column: number, row: number) => row >= 0 && row < rows && !missing[row * around + ((column + around) % around)] && !torn(u, v, column / around, row / (rows - 1));
    const sum = [0, 0, 0];
    let total = 0;
    for (let n = 0; n < 4; n++) {
      const [column, row] = [x0 + (n & 1), y0 + (n >> 1)];
      if (!mine(column, row)) continue;
      // Goes on from here the way it came from the places beside and above, which belong to the same piece.
      const [across, up] = [column + (n & 1 ? 1 : -1), row - 1];
      const dx = mine(across, row) ? Math.abs(x - column) : 0;
      const dy = mine(column, up) ? y - row : 0;
      const weight = Math.max(0.01, 1.01 - Math.abs(x - column)) * Math.max(0.01, 1.01 - Math.abs(y - row));
      for (let k = 0; k < 3; k++) {
        const own = point(column, row, k);
        sum[k]! += weight * (own + (dx > 0 ? (own - point(across, row, k)) * dx : 0) + (dy === 0 ? 0 : (own - point(column, up, k)) * dy));
      }
      total += weight;
    }
    if (total === 0) return along({ around, rows, at }, u, v, out, to);
    for (let k = 0; k < 3; k++) out[to + k] = sum[k]! / total;
  };
}

/** Ties every place to its neighbours, wherever the cloth is whole. */
function weave({ loose, torn, stiff }: WetCloth, shape: Float32Array, free: Int8Array, around: number, rows: number): Threads {
  const [from, to, long, pushes, pulls]: number[][] = [[], [], [], [], []];
  const length = (a: number, b: number) => Math.hypot(shape[a * 3]! - shape[b * 3]!, shape[a * 3 + 1]! - shape[b * 3 + 1]!, shape[a * 3 + 2]! - shape[b * 3 + 2]!);
  const whole = (column: number, row: number, across: number, down: number) => {
    const [a, b] = [row * around + column, (row + down) * around + ((column + across + around) % around)];
    if (free[a]! < 0 || free[b]! < 0 || free[a]! + free[b]! === 0) return false;
    return !torn(column / around, row / (rows - 1), (column + across) / around, (row + down) / (rows - 1));
  };
  const tie = (a: number, b: number, rest: number, push: number, pull: number) => {
    from!.push(a);
    to!.push(b);
    long!.push(rest);
    pushes!.push(push);
    pulls!.push(pull);
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < around; column++) {
      const i = row * around + column;
      const [ease, stretch] = loose(column / around, row / (rows - 1));
      const at = (across: number, down: number) => (row + down) * around + ((column + across) % around);
      const wide = length(i, at(1, 0)) * (1 + ease);
      if (whole(column, row, 1, 0)) tie(i, at(1, 0), wide, 0.9, 1);
      if (whole(column, row, 2, 0) && whole(column, row, 1, 0)) tie(i, at(2, 0), 2 * wide, stiff * 0.2, 0);
      if (row === rows - 1) continue;
      const tall = length(i, at(0, 1)) * (1 + stretch);
      if (whole(column, row, 0, 1)) tie(i, at(0, 1), tall, 0.9, 1);
      if (whole(column, row, 1, 1)) tie(i, at(1, 1), Math.hypot(wide, tall), 0.2, 0.2);
      if (whole(column + 1, row, -1, 1)) tie(at(1, 0), at(0, 1), Math.hypot(wide, tall), 0.2, 0.2);
      if (row < rows - 2 && whole(column, row, 0, 2) && whole(column, row, 0, 1)) tie(i, at(0, 2), 2 * tall, stiff * 0.2, 0);
    }
  }
  return { from: Int32Array.from(from!), to: Int32Array.from(to!), long: Float32Array.from(long!), pushes: Float32Array.from(pushes!), pulls: Float32Array.from(pulls!) };
}

/** Brings all threads to their length once, from the first to the last or back. */
function tighten({ from, to, long, pushes, pulls }: Threads, p: Float32Array, free: Int8Array, back: boolean): void {
  // Plain numbers only: this runs hundreds of millions of times.
  const count = from.length;
  for (let m = 0; m < count; m++) {
    const n = back ? count - 1 - m : m;
    const a = from[n]! * 3;
    const b = to[n]! * 3;
    const rest = long[n]!;
    const dx = p[b]! - p[a]!;
    const dy = p[b + 1]! - p[a + 1]!;
    const dz = p[b + 2]! - p[a + 2]!;
    const square = dx * dx + dy * dy + dz * dz;
    const strength = square > rest * rest ? pulls[n]! : pushes[n]!;
    if (strength === 0 || square < 1e-14) continue;
    const fa = free[from[n]!]!;
    const fb = free[to[n]!]!;
    const move = ((1 - rest / Math.sqrt(square)) / (fa + fb)) * strength;
    p[a] = p[a]! + dx * move * fa;
    p[a + 1] = p[a + 1]! + dy * move * fa;
    p[a + 2] = p[a + 2]! + dz * move * fa;
    p[b] = p[b]! - dx * move * fb;
    p[b + 1] = p[b + 1]! - dy * move * fb;
    p[b + 2] = p[b + 2]! - dz * move * fb;
  }
}

/** Keeps layers of cloth apart that lie on each other. */
function stacker(p: Float32Array, free: Int8Array, around: number, rows: number): () => void {
  const thick = 0.0045;
  const cell = 0.0055;
  const size = 1 << 17;
  const first = new Int32Array(size);
  const next = new Int32Array(around * rows);
  const slot = (x: number, y: number, z: number) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
  return () => {
    first.fill(-1);
    for (let i = 0; i < free.length; i++) {
      if (free[i]! < 0) continue;
      const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
      const [cx, cy, cz] = [Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)];
      const [column, row] = [i % around, Math.floor(i / around)];
      for (let n = 0; n < 27; n++) {
        for (let j = first[slot(cx + (n % 3) - 1, cy + (Math.floor(n / 3) % 3) - 1, cz + Math.floor(n / 9) - 1)]!; j >= 0; j = next[j]!) {
          const beside = Math.abs((j % around) - column);
          if (Math.min(beside, around - beside) < 3 && Math.abs(Math.floor(j / around) - row) < 3) continue;
          const [dx, dy, dz] = [p[j * 3]! - x, p[j * 3 + 1]! - y, p[j * 3 + 2]! - z];
          const square = dx * dx + dy * dy + dz * dz;
          if (square >= thick * thick || square < 1e-12 || free[i]! + free[j]! === 0) continue;
          const move = ((thick / Math.sqrt(square) - 1) / (free[i]! + free[j]!)) * 0.5;
          for (const [k, way] of [[i, -move * free[i]!], [j, move * free[j]!]] as const) {
            p[k * 3]! += dx * way;
            p[k * 3 + 1]! += dy * way;
            p[k * 3 + 2]! += dz * way;
          }
        }
      }
      const own = slot(cx, cy, cz);
      next[i] = first[own]!;
      first[own] = i;
    }
  };
}

/** Continues the cloth straight down where it is gone, for whoever wants to lay something on it. */
function patched(p: Float32Array, free: Int8Array, around: number, rows: number): Float32Array {
  const at = p.slice();
  for (let i = around; i < around * rows; i++) {
    if (free[i]! >= 0) continue;
    const above = (i - around) * 3;
    const higher = Math.max(0, i - 2 * around) * 3;
    for (let k = 0; k < 3; k++) at[i * 3 + k] = at[above + k]! + (at[above + k]! - at[higher + k]!) * 0.98;
  }
  return at;
}
