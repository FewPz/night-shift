import { type Finish, PARTS } from "../finishes";
import { add, type Corner, cross, leaning, type MeshWriter, pointing, scale, standing, subtract, unit, type Vec2, type Vec3 } from "../mesh";
import { box, lathe, tube } from "../shapes";
import { type Draw, swung } from "./disorder";
import type { Models } from "./index";

// The stage of the auditorium, and what covers walls and ceilings in the open rooms.

const SCREEN: Finish = { layer: "plastic", color: "#dfded8", rough: 1.35, wear: 0.6 };
const BORDER: Finish = { layer: "poplin", color: "#1b1b1d" };
const CASING: Finish = { layer: "paintedMetal", color: "#b7b8b4", rough: 1.05 };
const CURTAIN: Finish = { layer: "velvet", color: "#7d2325", rough: 1.05 };
const LAMP: Finish = { layer: "paintedMetal", color: "#1c1d1f", rough: 1.05 };
const LENS: Finish = { layer: "plastic", color: "#3a4146", rough: 0.35, wear: 1.4 };
const CABLE: Finish = { layer: "plastic", color: "#121314", rough: 1 };
const FOLDED: Finish = { layer: "paint", color: "#cccdc9" };
const NICHE: Finish = { layer: "paint", color: "#2c5296" };
const DARK: Finish = { layer: "plastic", color: "#0c0d0e", rough: 1.6 };
const BATTEN: Finish = { layer: "veneer", color: "#7b6143", rough: 1.35 };
const SLAT: Finish = { layer: "paintedMetal", color: "#7c8186", rough: 1.1 };
const WOOD_SLAT: Finish = { layer: "veneer", color: "#9a6138", rough: 1.1 };
const TIMBERS = ["#6d4a2f", "#64432b", "#775336"].map((color): Finish => ({ layer: "veneer", color, rough: 1.2 }));

interface DrapeOptions {
  /** Leaves out what is torn away, by column and row. */
  gone?: (column: number, row: number) => boolean;
  /** Which sides of it can be seen. */
  sides?: readonly (1 | -1)[];
  /** Hangs straight, so that its texture can follow the wall. */
  straight?: boolean;
}

/** Cloth given by where every point of it hangs: `s` runs to the right and `t` down, both from 0 to 1. */
function drape(mesh: MeshWriter, finish: Finish, columns: number, rows: number, place: (s: number, t: number) => Vec3, { gone, sides = [1, -1], straight = false }: DrapeOptions = {}): void {
  const points = Array.from({ length: (columns + 1) * (rows + 1) }, (_, i) => place((i % (columns + 1)) / columns, Math.floor(i / (columns + 1)) / rows));
  const at = (i: number, j: number) => points[Math.min(rows, Math.max(0, j)) * (columns + 1) + Math.min(columns, Math.max(0, i))]!;
  // Cloth is as long as it was cut, however it hangs.
  const [wide, long] = [2.4 / columns, 5.1 / rows];
  for (const side of sides) {
    const corners: Corner[] = [];
    const triangles: number[] = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const normal = unit(cross(subtract(at(i + 1, j), at(i - 1, j)), subtract(at(i, j - 1), at(i, j + 1))));
        const [x, y] = at(i, j);
        corners.push({ at: at(i, j), normal: scale(normal, side), uv: straight ? [x, -y] : [i * wide * 1.8, j * long] });
        const here = corners.length - 1;
        if (i > 0 && j > 0 && !gone?.(i - 1, j - 1)) triangles.push(here, here - 1, here - columns - 2, here, here - columns - 2, here - columns - 1);
      }
    }
    mesh.shape(finish, corners, triangles);
  }
}

// --- Curtains --------------------------------------------------------------------------

const HOOKS = 5.13;
const smooth = (value: number) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

interface Folds {
  count: number;
  /** Makes some of them wider than others. */
  uneven: Vec2;
  /** How deep every fold is, and how far it wanders to the side on its way down. */
  deep: readonly number[];
  lean: readonly number[];
}
const foldsOf = (random: () => number, count: number): Folds => ({
  count,
  uneven: [random() * 6, random() * 6],
  deep: Array.from({ length: count + 1 }, () => 0.5 + random() * 0.85),
  lean: Array.from({ length: count + 1 }, () => (random() - 0.5) * 2.4),
});

/** The wave of the folds: how far a point is moved to the side and to the front. */
function wave({ count, uneven: [p, q], deep, lean }: Folds, s: number, t: number, size: number): Vec2 {
  const fold = Math.min(1, Math.max(0, s + 0.026 * Math.sin(s * 8.2 + p) + 0.013 * Math.sin(s * 19 + q))) * count;
  const i = Math.min(count - 1, Math.floor(fold));
  const mix = smooth(fold - i);
  const between = (list: readonly number[]) => list[i]! * (1 - mix) + list[i + 1]! * mix;
  const angle = fold * Math.PI * 2 + between(lean) * t;
  // They are pinched at the hooks and open towards the floor.
  const depth = (0.45 + 0.55 * smooth(t * 2.2)) * between(deep) * size;
  return [Math.sin(angle * 2) * depth * 0.26, Math.sin(angle) * depth];
}

/** The rail with its hooks, hanging from the ceiling of the stage. */
function rail(mesh: MeshWriter, hooks: readonly number[]): void {
  box(mesh, PARTS.blackSteel, [-1.2, 5.16, 0.175], [1.2, 5.2, 0.215], { step: 0.8 });
  for (const x of [-0.8, 0.8]) tube(mesh, PARTS.blackSteel, [[x, 5.2, 0.195], [x, 5.5, 0.195]], 0.007, { sides: 4, caps: false });
  for (const x of hooks) box(mesh, PARTS.steel, [x - 0.004, HOOKS - 0.02, 0.19], [x + 0.004, 5.16, 0.2], { skip: ["top"] });
}
const evenly = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => from + ((i + 0.5) * (to - from)) / count);

// --- Folded paper ------------------------------------------------------------------------

type Three = readonly [Vec3, Vec3, Vec3];

/** A flat triangle that faces the room, cut into four so that light can change across it. */
function facet(mesh: MeshWriter, finish: Finish, [a, b, c]: Three, towards: Vec3 = [0, 0, 1]): void {
  let normal = unit(cross(subtract(b, a), subtract(c, a)));
  if (normal[0] * towards[0] + normal[1] * towards[1] + normal[2] * towards[2] < 0) normal = scale(normal, -1);
  const half = (p: Vec3, q: Vec3) => scale(add(p, q), 0.5);
  // The texture lies flat on it.
  const right = unit(Math.abs(normal[1]) > 0.95 ? [1, 0, 0] : cross([0, 1, 0], normal));
  const up = cross(normal, right);
  const corner = (at: Vec3): Corner => ({ at, normal, uv: [at[0] * right[0] + at[1] * right[1] + at[2] * right[2], -(at[0] * up[0] + at[1] * up[1] + at[2] * up[2])] });
  mesh.shape(finish, [a, b, c, half(a, b), half(b, c), half(c, a)].map(corner), [0, 3, 5, 3, 1, 4, 5, 4, 2, 3, 4, 5]);
}
/** Four corners in order around a flat or nearly flat face. */
function quad(mesh: MeshWriter, finish: Finish, [a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3], normal: Vec3): void {
  mesh.shape(finish, [a, b, c, d].map((at) => ({ at, normal, uv: [at[0] + at[2], -at[1]] as Vec2 })), [0, 1, 2, 0, 2, 3]);
}

const shrunk = ([a, b, c]: Three, by: number): Three => {
  const middle = scale(add(add(a, b), c), 1 / 3);
  const pull = (p: Vec3): Vec3 => add(p, subtract(middle, p), by);
  return [pull(a), pull(b), pull(c)];
};

/** Slats on three rails before a wall, from the floor to so high. Some are missing, and some hang down. */
const slats = (finish: Finish, high: number): NonNullable<Models[keyof Models]> => ({
  variants: 4,
  build(mesh, random, variant = 0) {
    for (const y of [0.14, 1.2, high - 0.16]) box(mesh, PARTS.blackSteel, [-1.2, y, 0], [1.2, y + 0.045, 0.04], { skip: ["back"], step: 1.3 });
    // [missing, broken off, hanging by its upper screw]
    const [missing, broken, hanging] = ([
      [[5], [11], [8]], [[2, 3], [9], []], [[12], [], [6]], [[7, 8, 13], [4], []],
    ] as const)[variant]! as readonly (readonly number[])[];
    const slat = (top: number, low: number): Draw => (part) => box(part, finish, [-0.036, low, 0.04], [0.036, top, 0.105], { skip: ["back"], step: 0.9 });
    for (let i = 0; i < 16; i++) {
      const x = -1.125 + i * 0.15;
      const at = (z = 0) => standing([x, 0, z], 0);
      if (missing!.includes(i)) continue;
      if (broken!.includes(i)) {
        // Its lower end is gone.
        mesh.within(at(), () => slat(high, 1.34 + random() * 0.2)(mesh));
      } else if (hanging!.includes(i)) {
        swung(mesh, [x, high - 0.14, 0.067], -7.5, (part) => part.within(standing([0, 0.14 - high, 0]), () => slat(high, 0.01)(part)));
      } else {
        mesh.within(at(), () => slat(high, 0.01)(mesh));
      }
    }
    // One that fell leans on the others.
    if (variant === 1) mesh.within(leaning([-0.42, 0.012, 0.29], 0, -4.4, -9), () => box(mesh, finish, [-0.036, 0, -0.034], [0.036, 2.38, 0.031], { step: 0.9 }));
    if (variant === 3) mesh.within(standing([-0.02, 0, 0.27], 4), () => box(mesh, finish, [-1.19, 0, -0.036], [1.19, 0.065, 0.036], { skip: ["bottom"], step: 0.9 }));
  },
});

export const stage: Models = {
  // It rolls out of a case. One side of that has slipped off its hook, and the bar that kept
  // the cloth straight has fallen down.
  stageScreen: {
    build(mesh, random) {
      const top = 3.5;
      const xs = [-1.98, -1.92, -1.5, -1.05, -0.6, -0.15, 0.25, 0.55, 0.7, 0.83, 0.96, 1.08, 1.2, 1.33, 1.45, 1.58, 1.7, 1.82, 1.92, 1.98];
      const jag = xs.map(() => random());
      /** Its lower edge: the right side is torn off. */
      const edge = (x: number, i: number) => (x < 0.6 ? 1.12 + 0.015 * Math.sin(x * 4) : 1.12 + smooth((x - 0.6) / 1.3) * 1.35 + (jag[i]! - 0.5) * 0.34);
      const place = (s: number, t: number): Vec3 => {
        const i = Math.round(s * (xs.length - 1));
        const x = xs[i]!;
        const low = edge(x, i);
        // A border at the top, and then rows that get closer where it curls.
        const y = t === 0 ? top : top - 0.07 - (top - 0.07 - low) * ((t - 1 / 8) / (7 / 8)) ** 0.8;
        const down = (top - y) / (top - 1.1);
        const curl = t > 0.99 ? 0.05 + 0.03 * Math.sin(x * 5 + 1) : t > 0.86 ? 0.012 : 0;
        return [x + 0.01 * down * Math.sin(y * 3), y + curl * 0.4, 0.038 + down * (0.012 + 0.016 * Math.sin(x * 3.1 + y * 1.7)) + curl];
      };
      const hang: Draw = (part) => {
        box(part, CASING, [-2.1, top - 0.012, 0], [2.1, 3.6, 0.08], { soft: 0.012, step: 0.7 });
        for (const x of [-2.1, 2.075]) box(part, PARTS.blackPlastic, [x, top - 0.02, -0.002], [x + 0.025, 3.606, 0.085]);
        const [columns, rows] = [xs.length - 1, 8];
        const border = (i: number, j: number) => i === 0 || i === columns - 1 || j === 0;
        drape(part, SCREEN, columns, rows, place, { sides: [1], gone: border, straight: true });
        drape(part, BORDER, columns, rows, place, { sides: [1], gone: (i, j) => !border(i, j), straight: true });
        drape(part, BORDER, columns, rows, place, { sides: [-1], gone: (_, j) => j < rows - 2, straight: true });
        // A strip of it hangs by a corner.
        const strip = (s: number, t: number): Vec3 => [1.2 + 0.24 * s * (1 - t * 0.8) + 0.07 * Math.sin(t * 5), 2.02 - t * 1.12 + 0.07 * s, 0.085 + 0.045 * Math.sin(t * 6 + s * 2)];
        drape(part, SCREEN, 2, 5, strip, { straight: true });
      };
      swung(mesh, [2.02, 3.55, 0], -3.4, (part) => part.within(standing([-2.02, -3.55, 0]), () => hang(part)));
      // The hooks, one of them empty.
      for (const x of [-2.02, 2.02]) {
        box(mesh, PARTS.steel, [x - 0.03, 3.54, 0], [x + 0.03, 3.68, 0.006]);
        box(mesh, PARTS.steel, [x - 0.012, 3.6, 0.006], [x + 0.012, 3.612, 0.05]);
        box(mesh, PARTS.steel, [x - 0.012, 3.612, 0.044], [x + 0.012, 3.634, 0.05]);
      }
      // The bar, down on the stage.
      mesh.within(standing([0.1, 0.019, 0.1], 1.6), () => {
        tube(mesh, CASING, [[-1.98, 0, 0], [-0.66, 0, 0], [0.66, 0, 0], [1.98, 0, 0]], 0.019, { sides: 8 });
      });
    },
  },

  curtain: {
    variants: 4,
    build(mesh, random, variant = 0) {
      const folds = foldsOf(random, 7);
      const rows = 8;
      const sway = random() * 6;
      /** Hangs from every hook, between two places on the rail. */
      const whole = (x0: number, x1: number, size: number) => (s: number, t: number): Vec3 => {
        const [dx, dz] = wave(folds, s, t, size);
        const x = x0 + (x1 - x0) * s;
        return [x + dx + 0.03 * t * Math.sin(s * 5 + sway), HOOKS - t * (HOOKS - 0.015), 0.195 + dz + 0.025 * t * Math.sin(s * 3 + sway * 2)];
      };
      const full = whole(-1.17, 1.17, 0.085);

      if (variant === 0) {
        rail(mesh, evenly(-1.17, 1.17, 7));
        drape(mesh, CURTAIN, 42, rows, full);
      } else if (variant === 1) {
        // From the middle on it came off its hooks. All of that hangs from the last one that held.
        const held = 0.5;
        rail(mesh, evenly(-1.17, 1.17, 7));
        drape(mesh, CURTAIN, 21, rows, (s, t) => full(s * held, t));
        const tight = foldsOf(random, 4);
        const [start] = full(held, 0);
        drape(mesh, CURTAIN, 16, rows, (u, down) => {
          // Rows lie closer together at the top, where it opens.
          const t = down ** 1.5;
          const open = smooth(t / 0.4);
          const [dx, dz] = wave(tight, u, 1, 0.1 * (0.15 + 0.85 * open));
          const [left, , depth] = full(held, t);
          const free = smooth(u * 4);
          return [
            (left + (start - left) * free) + u * (0.05 + 0.5 * open) + dx * open * free,
            HOOKS - 0.1 * u * (1 - open) - t * (HOOKS - 0.03),
            depth * (1 - free) + (0.2 + dz + 0.07 * u * open) * free,
          ];
        });
        // Its upper edge has folded over and hangs down in front of that.
        drape(mesh, CURTAIN, 3, 6, (u, t) => {
          const wide = 0.05 + 0.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62);
          return [
            start + 0.05 + 0.09 * t + (u - 0.3) * wide + 0.03 * Math.sin(t * 7), HOOKS - 0.04 - t * 2.15 - 0.34 * u * t,
            0.24 + 0.12 * smooth(t * 3) + 0.045 * Math.sin(u * 4.4 + t * 3),
          ];
        });
        // It is as long as before, so what is too much lies in a heap.
        drape(mesh, CURTAIN, 9, 7, (s, t) => {
          const [a, c] = [s * 2 - 1, t * 2 - 1];
          const bell = Math.max(0, 1 - a * a) ** 0.8 * Math.max(0, 1 - c * c) ** 0.8;
          const crease = 0.6 + 0.3 * Math.sin(a * 6.5 + c * 3) + 0.25 * Math.sin(c * 8 - a * 4 + 1);
          return [
            start + 0.3 + 0.52 * a * (1 - 0.15 * Math.abs(c)) + 0.05 * Math.sin(c * 7), 0.007 + 0.21 * bell * crease,
            0.36 + 0.3 * c * (1 - 0.2 * Math.abs(a)) + 0.05 * Math.sin(a * 8),
          ];
        }, { sides: [1] });
      } else if (variant === 2) {
        // Ripped from below. The right part has lost its lower end, and a strip hangs in the gap.
        rail(mesh, evenly(-1.17, 1.17, 7));
        const rip = 18 / 42;
        const jag = Array.from({ length: 60 }, () => random() - 0.5);
        const gape = (t: number) => smooth((t - 0.2) / 0.8);
        drape(mesh, CURTAIN, 18, rows, (s, t) => {
          const [x, y, z] = full(s * rip, t);
          const edge = s ** 4 * gape(t);
          return [x - edge * (0.17 + 0.09 * jag[Math.round(t * rows)]!), y, z + edge * 0.05];
        });
        drape(mesh, CURTAIN, 24, rows, (s, t) => {
          const [x, y, z] = full(rip + s * (1 - rip), t);
          const edge = (1 - s) ** 4 * gape(t);
          const short = 0.55 + 0.6 * smooth(s * 1.4) + jag[20 + Math.round(s * 24)]! * 0.42;
          return [x + edge * (0.24 + 0.12 * jag[10 + Math.round(t * rows)]!), short + (y * (HOOKS - short)) / HOOKS, z + edge * 0.09];
        });
        const [gap] = full(rip, 0.3);
        drape(mesh, CURTAIN, 2, 7, (s, t) => {
          const angle = 0.35 + t * 3.6;
          const wide = (s - 0.5) * 0.2 * (1 - 0.8 * t ** 3);
          return [gap + 0.02 + 0.05 * Math.sin(t * 4) + Math.cos(angle) * wide, HOOKS - 1.12 - t * 2.5 + 0.1 * s, 0.235 + 0.03 * Math.sin(t * 6) + Math.sin(angle) * wide];
        });
      } else {
        // Pushed aside, with its last hooks empty.
        rail(mesh, evenly(-1.17, 1.17, 9));
        const near = whole(-1.17, 0.42, 0.115);
        drape(mesh, CURTAIN, 42, rows, (s, t) => {
          const [x, y, z] = near(s, t);
          return [x + 0.28 * smooth(t * 1.1) * s, y, z];
        });
      }
    },
  },

  spotRow: {
    build(mesh, random) {
      const bar = -0.3;
      tube(mesh, LAMP, [[-3.95, bar, 0], [-1.95, bar, 0], [0, bar, 0], [1.95, bar, 0], [3.95, bar, 0]], 0.024, { sides: 7 });
      for (const x of [-3.2, -0.78, 0.78, 3.2]) {
        tube(mesh, PARTS.steel, [[x, 0, 0], [x, bar + 0.02, 0]], 0.007, { sides: 4, caps: false });
        box(mesh, PARTS.steel, [x - 0.04, -0.008, -0.04], [x + 0.04, 0, 0.04], { skip: ["top"] });
      }
      // The two big lamps of the stage are on the map. These arms carry them.
      for (const x of [-2.5, 2.5]) {
        box(mesh, LAMP, [x - 0.02, bar - 0.014, -0.085], [x + 0.02, bar + 0.014, -0.015]);
        box(mesh, LAMP, [x - 0.02, -0.41, -0.115], [x + 0.02, bar + 0.014, -0.085]);
      }
      const spots = [-3.55, -1.95, -1.2, -0.4, 0.4, 1.2, 1.95, 3.55];
      // One cable feeds them all.
      const loops = spots.flatMap((x, i): Vec3[] => [[x - 0.03, bar + 0.02, 0.026], [(x + (spots[i + 1] ?? x)) / 2, bar - 0.045 - random() * 0.05, 0.036]]);
      tube(mesh, CABLE, loops.slice(0, -1), 0.007, { sides: 4, caps: false });

      const can: Draw = (part) => {
        lathe(part, LAMP, [[0.068, -0.035], [0.072, -0.125], [0.081, -0.125], [0.077, 0.07], [0.05, 0.118], [0, 0.124]], { sides: 11 });
        lathe(part, LENS, [[0, -0.04], [0.071, -0.04]], { sides: 11 });
        // Flaps that shape its light.
        for (const [side, open] of [[1, 28], [-1, 12]] as const) {
          part.within(leaning([0, -0.125, side * 0.076], side > 0 ? 0 : 180, -open), () => box(part, LAMP, [-0.06, -0.095, 0], [0.06, 0, 0.003]));
        }
      };
      const yoke = (part: MeshWriter) => tube(part, LAMP, [[-0.093, -0.13, 0], [-0.093, 0, 0], [0.093, 0, 0], [0.093, -0.13, 0]], 0.006, { sides: 4 });
      spots.forEach((x, i) => {
        const turn = (random() - 0.5) * 50;
        const down = 0.75 + random() * 0.3;
        box(mesh, LAMP, [x - 0.02, bar - 0.045, -0.03], [x + 0.02, bar + 0.027, 0.03]);
        // One is gone, and one hangs by the wire that is there for that.
        if (i === 2) return;
        const loose = i === 5;
        const at: Vec3 = loose ? [x + 0.03, bar - 0.86, 0.02] : [x, bar - 0.05, 0];
        if (loose) {
          tube(mesh, PARTS.steel, [[x, bar - 0.03, 0.02], add(at, [0.05, 0.02, 0])], 0.0025, { sides: 3, caps: false });
          tube(mesh, CABLE, [[x + 0.06, bar, 0.02], [x + 0.13, bar - 0.4, 0.05], [x + 0.1, bar - 0.8, 0.09], add(at, [0.03, -0.1, 0.1])], 0.007, { sides: 4, caps: false });
        }
        mesh.within(loose ? leaning(at, 40, 8, 24) : standing(at, turn), () => {
          yoke(mesh);
          // They point down at the stage, which lies behind this row.
          mesh.within(pointing([0, -0.13, 0], loose ? [0, 0.98, -0.2] : [0, Math.sin(down), Math.cos(down)]), () => can(mesh));
        });
      });
    },
  },

  facetedWall: {
    build(mesh, random) {
      const [columns, rows] = [4, 5];
      const [w, h] = [3.4, 4.3];
      const points = Array.from({ length: (columns + 1) * (rows + 1) }, (_, k): Vec3 => {
        const [i, j] = [k % (columns + 1), Math.floor(k / (columns + 1))];
        const [side, end] = [i === 0 || i === columns, j === 0 || j === rows];
        return [
          -w / 2 + (i * w) / columns + (side ? 0 : (random() - 0.5) * 0.44),
          (j * h) / rows + (end ? 0 : (random() - 0.5) * 0.4),
          // Folded out and in by turns.
          ((i + j) % 2 === 0 ? 0.3 : 0.1) + (random() - 0.5) * 0.14,
        ];
      });
      const at = (i: number, j: number) => points[j * (columns + 1) + i]!;
      const panels: Three[] = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
          const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
          panels.push(...((i + j) % 2 === 0 ? ([[a, b, c], [a, c, d]] as const) : ([[a, b, d], [b, c, d]] as const)));
        }
      }
      const niches = new Set([5, 10, 19, 22, 29, 36]);
      const broken = 13;
      panels.forEach((panel, i) => {
        if (i === broken) {
          // Behind the paper look there are only battens on a wall.
          const back = panel.map(([x, y]): Vec3 => [x, y, 0.004]) as unknown as Three;
          facet(mesh, DARK, back);
          return;
        }
        if (!niches.has(i)) {
          facet(mesh, FOLDED, panel);
          return;
        }
        const rim = shrunk(panel, 0.2);
        const back = shrunk(panel, 0.3).map(([x, y, z]): Vec3 => [x, y, Math.max(0.01, z - 0.2)]) as unknown as Three;
        const middle = scale(add(add(rim[0], rim[1]), rim[2]), 1 / 3);
        const face = unit(cross(subtract(panel[1], panel[0]), subtract(panel[2], panel[0])));
        const out = face[2] < 0 ? scale(face, -1) : face;
        for (let k = 0; k < 3; k++) {
          const next = (k + 1) % 3;
          quad(mesh, FOLDED, [panel[k]!, panel[next]!, rim[next]!, rim[k]!], out);
          const inwards = unit(subtract(middle, scale(add(rim[k]!, rim[next]!), 0.5)));
          quad(mesh, NICHE, [rim[k]!, rim[next]!, back[next]!, back[k]!], inwards);
        }
        facet(mesh, NICHE, back);
      });

      // Its edges go back to the wall.
      const flat = ([x, y]: Vec3): Vec3 => [x, y, 0];
      for (let j = 0; j < rows; j++) {
        for (const [i, way] of [[0, -1], [columns, 1]] as const) quad(mesh, FOLDED, [at(i, j), at(i, j + 1), flat(at(i, j + 1)), flat(at(i, j))], [way, 0, 0]);
      }
      for (let i = 0; i < columns; i++) quad(mesh, FOLDED, [at(i, rows), at(i + 1, rows), flat(at(i + 1, rows)), flat(at(i, rows))], [0, 1, 0]);

      // Battens in the hole, and the panel that was there on the floor.
      const [a, b, c] = panels[broken]!;
      const middle = scale(add(add(a, b), c), 1 / 3);
      const [left, right] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])];
      box(mesh, BATTEN, [left + 0.12, middle[1] - 0.06, 0.004], [right - 0.12, middle[1] - 0.015, 0.045]);
      box(mesh, BATTEN, [middle[0] - 0.02, middle[1] - 0.3, 0.045], [middle[0] + 0.025, middle[1] + 0.3, 0.075]);
      const [ab, bc, ca] = [subtract(b, a), subtract(c, b), subtract(a, c)].map((side) => Math.hypot(...side)) as [number, number, number];
      const along = (ab * ab + ca * ca - bc * bc) / (2 * ab);
      const shape: readonly Vec2[] = [[0, 0], [ab, 0], [along, Math.sqrt(ca * ca - along * along)]];
      // It came straight down, so it lies close to the wall, with its long side along it.
      const turn = (Math.atan2(shape[2]![1], along) * 180) / Math.PI - 7;
      mesh.within(standing([0.1, 0, 1.16], turn), () => {
        const [low, high] = [0, 0.016].map((y) => shape.map(([x, z]): Vec3 => [x, y, z])) as unknown as [Three, Three];
        facet(mesh, FOLDED, high, [0, 1, 0]);
        shape.forEach(([x0, z0], i) => {
          const j = (i + 1) % 3;
          const [x1, z1] = shape[j]!;
          quad(mesh, BATTEN, [low[i]!, low[j]!, high[j]!, high[i]!], unit([z1 - z0, 0, x0 - x1]));
        });
      });
    },
  },

  slatScreen: slats(SLAT, 2.4),
  woodSlats: slats(WOOD_SLAT, 2.6),

  // Long boards on wires. Lamps are fixed to some of them from below, so those stay in place.
  timberSlats: {
    variants: 13,
    build(mesh, random, variant = 0) {
      const wood = TIMBERS[Math.floor(random() * TIMBERS.length)]!;
      const [low, high, thick] = [-0.045, 0.152, 0.045];
      /** Where the slab is that they hang from. */
      const slab = 1.15;
      const wire = (from: Vec3, to: Vec3) => tube(mesh, PARTS.steel, [from, to], 0.002, { sides: 3, caps: false });
      const board = (x0: number, x1: number) => box(mesh, wood, [x0, low, -thick], [x1, high, thick], { skip: ["top"], step: 0.95 });
      const eye = 1.25;
      /** A piece that turns around the eye of its wire, in degrees clockwise. */
      const turned = (x: number, y: number, degrees: number, x0: number, x1: number) =>
        swung(mesh, [x, y + high, 0], degrees, (part) => part.within(standing([-x, -high, 0]), () => board(x0, x1)));

      if (variant === 2) {
        // The wire on its right has slipped, so that this end hangs low.
        const drop = 0.62;
        const degrees = (Math.asin(drop / (2 * eye)) * 180) / Math.PI;
        turned(-eye, 0, degrees, -1.64, 1.69);
        wire([-eye, high, 0], [-eye, slab, 0]);
        wire([-eye + 2 * eye * Math.cos((degrees * Math.PI) / 180), high - drop, 0], [eye, slab, 0]);
      } else if (variant === 5) {
        // Broken in the middle, and held together by its splinters.
        const degrees = 15;
        for (const side of [-1, 1]) {
          turned(side * eye, 0, -side * degrees, side < 0 ? -1.64 : 0.012, side < 0 ? -0.012 : 1.64);
          wire([side * eye, high, 0], [side * eye, slab, 0]);
        }
        const y = high - eye * Math.sin((degrees * Math.PI) / 180);
        for (const [z, tall] of [[-0.02, 0.05], [0.015, 0.09]] as const) box(mesh, BATTEN, [-0.075, y - tall - 0.04, z - 0.006], [0.07, y - tall, z + 0.006]);
      } else if (variant === 10) {
        // Only one half is left. It has turned over and hangs straight down.
        turned(-eye, 0, 86, -1.69, -0.08);
        wire([-eye, high, 0], [-eye, slab, 0]);
        wire([eye, slab, 0], [eye + 0.05, slab - 0.74, 0.02]);
      } else if (variant === 12) {
        wire([-eye, slab, 0], [-eye + 0.03, slab - 0.95, 0.01]);
        wire([eye, slab, 0], [eye - 0.04, slab - 0.6, -0.02]);
      } else {
        // None of them hangs quite straight any more.
        const degrees = variant === 0 ? 2.4 : (random() - 0.5) * 0.5;
        mesh.within(leaning([0, 0, 0], 0, (random() - 0.5) * 3), () => turned(-eye, 0, degrees, -1.69, 1.69));
        for (const x of [-eye, eye]) wire([x, high - Math.tan((degrees * Math.PI) / 180) * (x + eye), 0], [x, slab, 0]);
      }
    },
  },
};
