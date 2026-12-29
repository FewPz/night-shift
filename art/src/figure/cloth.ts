// Lets clothes fall onto a body, so that their folds come from the cloth itself: it is a little
// wider and longer than what it covers, and has to go somewhere.
import type { Vec3 } from "../../../apps/web/src/game/building/mesh";
import { randomFrom } from "../surface";

/** Rings of points, from the first row to the last. */
export interface Tube {
  around: number;
  rows: number;
  at: Float32Array;
}

export interface Cloth {
  /** The shape that it is cut to, for places around and along it from 0 to 1. */
  cut: (u: number, v: number) => Vec3;
  /** How much longer it is than that, around and along. */
  loose: (u: number, v: number) => readonly [around: number, along: number];
  /** Sewn on: stays where it is. A number below 1 is how far it goes back to its place in every step, where a body carries it. */
  held: (u: number, v: number) => boolean | number;
  /** Moves point `i` out of the body, and tells whether it touched it. */
  touch: (at: Float32Array, i: number) => boolean;
  /** From 0 for silk to 1 for canvas. */
  stiff: number;
  /** Finer and finer: points around, rows and steps. */
  levels: readonly (readonly [around: number, rows: number, steps: number])[];
  seed: number;
}

/** A limb that bends below cloth that has fallen already. */
export interface Bending {
  from: Tube;
  /** After a share of the way: moves points out of the body, and takes along what is sewn on. */
  body: (share: number) => { touch: Cloth["touch"]; hold: (at: Vec3) => Vec3 };
}

export function letFall({ cut, loose, held, touch: out, stiff, levels, seed }: Cloth, bending?: Bending): Tube {
  const random = randomFrom(seed);
  let tube = bending?.from;
  levels.forEach(([around, rows, steps], level) => {
    const count = around * rows;
    const shape = new Float32Array(count * 3);
    const free = new Uint8Array(count);
    const kept = new Float32Array(count);
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < around; i++) {
        const [u, v] = [i / around, row / (rows - 1)];
        shape.set(cut(u, v), (row * around + i) * 3);
        kept[row * around + i] = Number(held(u, v));
        free[row * around + i] = kept[row * around + i] === 1 ? 0 : 1;
      }
    }
    const p = tube ? finer(tube, around, rows) : shape.slice();
    // Wherever it is held it goes back to its exact place, and small bumps tell folds where to start.
    const bump = (0.25 * Math.PI) / around;
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) p[i * 3 + k] = free[i] ? p[i * 3 + k]! + (random() - 0.5) * bump * 0.05 : shape[i * 3 + k]!;
    }

    // How far every point should be from the next one around, along, and across.
    const next = (i: number, by: number) => (i % around) + by < around ? i + by : i + by - around;
    const length = (a: number, b: number) => Math.hypot(shape[a * 3]! - shape[b * 3]!, shape[a * 3 + 1]! - shape[b * 3 + 1]!, shape[a * 3 + 2]! - shape[b * 3 + 2]!);
    const [wide, long, down, up, wide2, long2] = Array.from({ length: 6 }, () => new Float32Array(count)) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / around);
      const [ease, stretch] = loose((i % around) / around, row / (rows - 1));
      wide[i] = length(i, next(i, 1)) * (1 + ease);
      if (row < rows - 1) {
        long[i] = length(i, i + around) * (1 + stretch);
        down[i] = up[i] = Math.hypot(wide[i]!, long[i]!);
        // Straight cloth would fold where a body carries it: there it is cut to that shape.
        if (kept[i]! > 0 && kept[i]! < 1) [down[i], up[i]] = [length(i, next(i, 1) + around), length(next(i, 1), i + around)];
      }
    }
    for (let i = 0; i < count; i++) {
      wide2[i] = wide[i]! + wide[next(i, 1)]!;
      if (i < count - 2 * around) long2[i] = long[i]! + long[i + around]!;
    }

    const before = p.slice();
    /** Brings two points to a distance. Cloth hardly stretches, and gives way when it is pushed together. */
    const pull = (a: number, b: number, rest: number, apart: number, together: number): void => {
      // Plain numbers only: this runs hundreds of millions of times.
      const fa = free[a]!;
      const fb = free[b]!;
      if (fa + fb === 0) return;
      const ia = a * 3;
      const ib = b * 3;
      const dx = p[ib]! - p[ia]!;
      const dy = p[ib + 1]! - p[ia + 1]!;
      const dz = p[ib + 2]! - p[ia + 2]!;
      const square = dx * dx + dy * dy + dz * dz;
      const strength = square > rest * rest ? together : apart;
      if (strength === 0 || square < 1e-14) return;
      const move = ((1 - rest / Math.sqrt(square)) / (fa + fb)) * strength;
      if (fa !== 0) {
        p[ia] = p[ia]! + dx * move;
        p[ia + 1] = p[ia + 1]! + dy * move;
        p[ia + 2] = p[ia + 2]! + dz * move;
      }
      if (fb !== 0) {
        p[ib] = p[ib]! - dx * move;
        p[ib + 1] = p[ib + 1]! - dy * move;
        p[ib + 2] = p[ib + 2]! - dz * move;
      }
    };
    // Many short steps with little work in each keep cloth from stretching like rubber. Fine cloth
    // has already found its place, and only its small folds are missing.
    const weight = -9.8 * (1 / 480) ** 2 * [1, 0.35, 0.12][Math.min(2, level)]!;
    const bend = stiff * 0.5;
    for (let step = 0; step < steps; step++) {
      const { touch, hold } = bending?.body(Math.min(1, step / (steps * 0.6))) ?? { touch: out, hold: undefined };
      for (let i = 0; hold && i < count; i++) if (!free[i]) p.set(hold([shape[i * 3]!, shape[i * 3 + 1]!, shape[i * 3 + 2]!]), i * 3);
      const calm = step > steps * 0.7 ? 0.985 : 0.997;
      for (let i = 0; i < count; i++) {
        if (free[i] === 0) continue;
        for (let k = i * 3; k < i * 3 + 3; k++) {
          const now = p[k]!;
          p[k] = now + (now - before[k]!) * calm;
          before[k] = now;
        }
        p[i * 3 + 1] = p[i * 3 + 1]! + weight;
        for (let k = i * 3; kept[i]! > 0 && k < i * 3 + 3; k++) p[k] = p[k]! + (shape[k]! - p[k]!) * kept[i]!;
      }
      for (let turn = step * 2; turn < step * 2 + 2; turn++) {
        const back = turn % 2 === 1;
        const bending = turn % 3 === 0;
        for (let n = 0; n < rows; n++) {
          const row = back ? rows - 1 - n : n;
          const first = row * around;
          for (let m = 0; m < around; m++) {
            const column = back ? around - 1 - m : m;
            const i = first + column;
            const j = column + 1 < around ? i + 1 : first;
            pull(i, j, wide[i]!, 0.9, 1);
            if (row < rows - 1) {
              pull(i, i + around, long[i]!, 0.9, 1);
              pull(i, j + around, down[i]!, 0.25, 0.25);
              pull(j, i + around, up[i]!, 0.25, 0.25);
            }
            if (bending) {
              pull(i, column + 2 < around ? i + 2 : i + 2 - around, wide2[i]!, bend, 0);
              if (row < rows - 2) pull(i, i + 2 * around, long2[i]!, bend, 0);
            }
          }
        }
      }
      for (let i = 0; i < count; i++) {
        if (!free[i] || !touch(p, i)) continue;
        // It rubs on whatever it lies on.
        for (let k = i * 3; k < i * 3 + 3; k++) before[k] = before[k]! + (p[k]! - before[k]!) * 0.3;
      }
    }
    tube = { around, rows, at: p };
  });
  return tube!;
}

/** Reads a tube between its points, smoothly. */
export function along({ around, rows, at }: Tube, u: number, v: number, out: Float32Array, to = 0): void {
  const x = (u - Math.floor(u)) * around;
  const y = Math.min(rows - 1, Math.max(0, v * (rows - 1)));
  const [x0, y0] = [Math.floor(x), Math.min(rows - 2, Math.floor(y))];
  const [fx, fy] = [x - x0, y - y0];
  const weights = (t: number) => [
    ((-t + 2) * t - 1) * t * 0.5, ((3 * t - 5) * t * t + 2) * 0.5, ((-3 * t + 4) * t + 1) * t * 0.5, (t - 1) * t * t * 0.5,
  ] as const;
  const [wx, wy] = [weights(fx), weights(fy)];
  let [sx, sy, sz] = [0, 0, 0];
  for (let j = 0; j < 4; j++) {
    // Past its ends it goes straight on.
    const row = y0 - 1 + j;
    const [r0, r1, mix] = row < 0 ? [0, 1, -1] : row > rows - 1 ? [rows - 1, rows - 2, -1] : [row, row, 0];
    for (let i = 0; i < 4; i++) {
      const column = (x0 - 1 + i + around) % around;
      const a = (r0 * around + column) * 3;
      const b = (r1 * around + column) * 3;
      const w = wx[i]! * wy[j]!;
      sx += w * (at[a]! + (at[b]! - at[a]!) * mix);
      sy += w * (at[a + 1]! + (at[b + 1]! - at[a + 1]!) * mix);
      sz += w * (at[a + 2]! + (at[b + 2]! - at[a + 2]!) * mix);
    }
  }
  out[to] = sx;
  out[to + 1] = sy;
  out[to + 2] = sz;
}

function finer(tube: Tube, around: number, rows: number): Float32Array {
  const at = new Float32Array(around * rows * 3);
  for (let row = 0; row < rows; row++) for (let i = 0; i < around; i++) along(tube, i / around, row / (rows - 1), at, (row * around + i) * 3);
  return at;
}
