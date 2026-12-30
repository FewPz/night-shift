import { type Finish, PARTS } from "../finishes";
import { GLASS } from "../glass";
import { leaning, type MeshWriter, standing, type Vec2, type Vec3 } from "../mesh";
import { box, lathe, tube } from "../shapes";
import { sign } from "../signs";
import { type Draw, fallen, hinged, PAPER, papers, pile, slumped, swung } from "./disorder";
import { bookRow } from "./hall";
import type { Models } from "./index";

// Cupboards, shelves and stands, and what was left in them.

const WOOD: Finish = { layer: "veneer", color: "#a98a63", rough: 1.15 };
const WHITE: Finish = { layer: "plastic", color: "#c6c5be", rough: 0.9 };
const NAVY: Finish = { layer: "plastic", color: "#2a3850", rough: 1 };
const CARTON: Finish = { layer: "linen", color: "#8f7050", rough: 1.1 };
const CARTON_INSIDE: Finish = { layer: "linen", color: "#7c6146", rough: 1.1 };
const TAPE: Finish = { layer: "plastic", color: "#a8895c", rough: 0.8 };
const BLUE_FELT: Finish = { layer: "linen", color: "#33507a" };
const YELLOW: Finish = { layer: "plastic", color: "#c39a24", rough: 1.1 };
const BRASS: Finish = { layer: "steel", color: "#a48545", metal: true, rough: 1.2 };
const CABLE_COLORS = ["#2c4c86", "#8d8f8c", "#a8892e", "#26272a"].map((color): Finish => ({ layer: "rubber", color, rough: 0.8 }));

/** The inside of a box that is open to the front. */
export function niche(mesh: MeshWriter, finish: Finish, [x0, x1]: Vec2, [y0, y1]: Vec2, [back, front]: Vec2): void {
  const [w, h, d] = [[0, x1 - x0], [0, y1 - y0], [0, front - back]] as const;
  mesh.grid(finish, [x0, y0, back], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], w, h);
  mesh.grid(finish, [x0, y0, back], [[0, 0, 1], [0, 1, 0], [1, 0, 0]], d, h);
  mesh.grid(finish, [x1, y0, back], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], d, h);
  mesh.grid(finish, [x0, y0, back], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], w, d);
  mesh.grid(finish, [x0, y1, back], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], w, d);
}

/** A cardboard box, taped shut or with its flaps standing open. */
const carton = (w: number, h: number, d: number, open = false): Draw => (mesh) => {
  if (!open) {
    box(mesh, CARTON, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { soft: 0.004, step: 0.5 });
    box(mesh, TAPE, [-w / 2 - 0.0008, h - 0.06, -0.025], [w / 2 + 0.0008, h + 0.0008, 0.025], { skip: ["bottom"] });
    return;
  }
  box(mesh, CARTON, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: ["top"] });
  mesh.within({ x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0], at: [0, 0, 0] }, () => niche(mesh, CARTON_INSIDE, [-w / 2 + 0.004, w / 2 - 0.004], [-d / 2 + 0.004, d / 2 - 0.004], [0.006, h]));
  const flap = (width: number, length: number, turn: number, out: number, pitch: number) =>
    mesh.within(standing([0, 0, 0], turn), () => mesh.within(leaning([0, h, out], 0, pitch), () => box(mesh, CARTON, [-width / 2, 0, -0.002], [width / 2, length, 0.002])));
  flap(w, d * 0.48, 0, d / 2, 62);
  flap(w, d * 0.48, 180, d / 2, 38);
  flap(d, w * 0.4, 90, w / 2, 167);
  flap(d, w * 0.4, 270, w / 2, -24);
};
export const BIG = carton(0.46, 0.34, 0.4);
export const FLAT = carton(0.42, 0.22, 0.34);
export const SMALL = carton(0.3, 0.24, 0.26);
export const OPEN = carton(0.38, 0.28, 0.34, true);

/** A network cable that was wound up and thrown on a shelf. */
export function coil(mesh: MeshWriter, random: () => number, [x, y, z]: Vec3, radius: number): void {
  const finish = CABLE_COLORS[Math.floor(random() * CABLE_COLORS.length)]!;
  const points = Array.from({ length: 31 }, (_, i): Vec3 => {
    const angle = i * 0.63;
    const r = radius * (0.82 + 0.22 * Math.sin(i * 2.4) * random());
    return [x + Math.cos(angle) * r, y + 0.006 + i * 0.0009 + random() * 0.006, z + Math.sin(angle) * r * 0.8];
  });
  tube(mesh, finish, points, 0.0045, { sides: 4, caps: false });
}

/** An old box-shaped computer lying flat. */
export const oldComputer: Draw = (mesh) => {
  box(mesh, PARTS.creamSteel, [-0.21, 0, -0.2], [0.21, 0.13, 0.19], { soft: 0.004 });
  box(mesh, { layer: "plastic", color: "#a59f8c", rough: 1.1 }, [-0.212, 0.002, 0.19], [0.212, 0.128, 0.205], { soft: 0.004, skip: ["back"] });
  for (const y of [0.075, 0.1]) box(mesh, PARTS.blackPlastic, [0.03, y - 0.008, 0.205], [0.18, y + 0.008, 0.2062], { skip: ["back"] });
  box(mesh, PARTS.greyPlastic, [-0.17, 0.05, 0.205], [-0.14, 0.08, 0.209], { skip: ["back"] });
};

/** A flat door with a grip, drawn from its hinge. */
const door = (finish: Finish, w: number, h: number, hand: 1 | -1, grip: "bar" | "lock"): Draw => (mesh) => {
  const [a, b] = hand > 0 ? [0.001, w - 0.001] : [-w + 0.001, -0.001];
  box(mesh, finish, [a, 0.001, 0], [b, h - 0.001, 0.018], { soft: 0.002, step: 0.6 });
  const x = hand * (w - 0.04);
  if (grip === "bar") box(mesh, PARTS.steel, [x - 0.006, h / 2 - 0.06, 0.018], [x + 0.006, h / 2 + 0.06, 0.036], { soft: 0.003 });
  else {
    box(mesh, PARTS.steel, [x - 0.014, h / 2 - 0.02, 0.018], [x + 0.014, h / 2 + 0.02, 0.0215], { skip: ["back"] });
    box(mesh, PARTS.steel, [x - 0.004, h / 2 - 0.012, 0.0215], [x + 0.004, h / 2 + 0.012, 0.034]);
  }
};

const bottle: Draw = (mesh) => {
  lathe(mesh, { layer: "plastic", color: "#b9c4c2", rough: 0.5 }, [[0, 0], [0.034, 0.002], [0.034, 0.125], [0.014, 0.145], [0.012, 0.165], [0, 0.165]], { sides: 12 });
  lathe(mesh, PARTS.whitePlastic, [[0.016, 0.163], [0.016, 0.18], [0.005, 0.182], [0.005, 0.21], [0, 0.21]], { sides: 9 });
  box(mesh, PARTS.whitePlastic, [-0.008, 0.2, -0.012], [0.008, 0.212, 0.045], { soft: 0.003 });
};

/** Felt board that notices are pinned to. */
const pinboard: Draw = (mesh) => {
  box(mesh, BLUE_FELT, [-0.4, 0, -0.012], [0.4, 1.08, 0.012], { step: 0.55 });
  for (const x of [-0.41, 0.41]) box(mesh, PARTS.aluminium, [x - 0.012, -0.02, -0.018], [x + 0.012, 1.1, 0.018], { soft: 0.003 });
  for (const y of [-0.01, 1.09]) box(mesh, PARTS.aluminium, [-0.398, y - 0.012, -0.018], [0.398, y + 0.012, 0.018], { soft: 0.003 });
};
/** An A4 sheet with a pin at its top, or only at its left (-1) or right corner, from which it hangs. */
function pinned(mesh: MeshWriter, page: number, [x, y]: Vec2, lean: number, corner: number): void {
  swung(mesh, [x, y, 0.0122], corner === 0 ? lean : -corner * 34 + lean, () => {
    sign(mesh, `notice-${page}`, [0.21, 0.297], { x: -corner * 0.095, y: -0.13, out: 0.001 });
    lathe(mesh, PARTS.steel, [[0.006, 0], [0.006, 0.006], [0, 0.007]], { at: [0, 0, 0.002], sides: 6 });
  });
}

/** A round sign with a white bar: no entry. */
function noEntry(mesh: MeshWriter, [x, y, z]: Vec3, radius: number): void {
  mesh.within({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [x, y, z] }, () => {
    lathe(mesh, PARTS.whitePlastic, [[radius, 0], [radius, 0.004], [radius * 0.93, 0.0045]], { sides: 24 });
    lathe(mesh, { layer: "paintedMetal", color: "#97231d", rough: 1.1 }, [[radius * 0.93, 0.0045], [0, 0.0046]], { sides: 24 });
    box(mesh, PARTS.whitePlastic, [-radius * 0.66, 0.0046, -radius * 0.17], [radius * 0.66, 0.0052, radius * 0.17], { skip: ["bottom"] });
  });
}

/** A strip of warning tape that sags between two points. */
function tape(mesh: MeshWriter, from: Vec3, to: Vec3, sag: number, twist: number): void {
  const pieces = 12;
  const colors: readonly Finish[] = [{ layer: "plastic", color: "#a3281f", rough: 1 }, PARTS.whitePlastic];
  const point = (i: number, edge: number): Vec3 => {
    const t = i / pieces;
    const turn = twist * Math.sin(t * Math.PI);
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t) + edge * 0.035 * Math.cos(turn), from[2] + (to[2] - from[2]) * t + edge * 0.035 * Math.sin(turn)];
  };
  for (let i = 0; i < pieces; i++) {
    for (const way of [1, -1] as const) {
      const corners = ([[i, 1], [i + 1, 1], [i + 1, -1], [i, -1]] as const).map(([k, edge]) => ({ at: point(k, edge), normal: [0, 0.25, way * 0.97] as Vec3, uv: [k * 0.1, edge * 0.035] as Vec2 }));
      mesh.shape(colors[i % 2]!, corners, [0, 1, 2, 0, 2, 3]);
    }
  }
}

/** A steel cupboard. `left` and `right` say how far its doors stand open, or that they are gone. */
function cupboard(mesh: MeshWriter, random: () => number, [w, h, d]: Vec3, shelves: number, finish: Finish, left: number | undefined, right: number | undefined): void {
  const front = d / 2 - 0.05;
  const [foot, wall] = [0.06, 0.012];
  box(mesh, PARTS.skirting, [-w / 2 + 0.02, 0, -d / 2 + 0.02], [w / 2 - 0.02, foot, front - 0.03]);
  box(mesh, finish, [-w / 2, foot, -d / 2], [w / 2, h, front], { soft: 0.003, step: 0.6, skip: ["front"] });
  const seen = left === undefined || right === undefined || left > 4 || right > 4;
  if (seen) niche(mesh, finish, [-w / 2 + wall, w / 2 - wall], [foot + wall, h - wall], [-d / 2 + wall, front]);
  // The rim around the opening.
  for (const way of [-1, 1]) box(mesh, finish, [Math.min(way * (w / 2), way * (w / 2 - wall)), foot, front - 0.001], [Math.max(way * (w / 2), way * (w / 2 - wall)), h, front], { skip: ["back"] });
  for (const y of [foot, h - wall]) box(mesh, finish, [-w / 2, y, front - 0.001], [w / 2, y + wall, front], { skip: ["back"] });
  if (seen) {
    const step = (h - foot - 2 * wall) / (shelves + 1);
    for (let i = 0; i <= shelves; i++) {
      const y = foot + wall + i * step;
      if (i > 0) box(mesh, finish, [-w / 2 + wall, y - 0.01, -d / 2 + wall], [w / 2 - wall, y, front - 0.02], { skip: ["back", "left", "right"] });
      const [a, b] = [-w / 2 + wall + 0.01, w / 2 - wall - 0.01];
      const luck = random();
      const middle = -0.03;
      if (luck < 0.42) slumped(mesh, random, [a + random() * 0.2, b], y, middle, d * 0.62, step - 0.03);
      else if (luck < 0.62) bookRow(mesh, random, [a, a + (b - a) * (0.35 + random() * 0.3)], y, d * 0.6, step - 0.04);
      else if (luck < 0.84) pile(mesh, random, [(random() - 0.5) * 0.4, y, middle], 2 + Math.floor(random() * 4));
      else papers(mesh, random, [(random() - 0.5) * 0.3, y, middle], 3, 0.12);
    }
  }
  const leaf = w / 2;
  if (left !== undefined) hinged(mesh, [-w / 2, foot, front], 1, left, door(finish, leaf, h - foot, 1, "bar"));
  if (right !== undefined) hinged(mesh, [w / 2, foot, front], -1, right, door(finish, leaf, h - foot, -1, "bar"));
}

/** Steel shelves on posts with holes. `broken` is a shelf that hangs down at its right end. */
function rack(mesh: MeshWriter, random: () => number, broken: number | undefined): void {
  const [w, h, d] = [1.56, 1.98, 0.5];
  const steel: Finish = { layer: "paintedMetal", color: "#5d6266", rough: 1.1 };
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const [cx, cz] = [(x * w) / 2, (z * d) / 2];
      box(mesh, steel, [Math.min(cx, cx - x * 0.038), 0, Math.min(cz, cz - z * 0.003)], [Math.max(cx, cx - x * 0.038), h, Math.max(cz, cz - z * 0.003)], { step: 0.7 });
      box(mesh, steel, [Math.min(cx, cx - x * 0.003), 0, Math.min(cz, cz - z * 0.038)], [Math.max(cx, cx - x * 0.003), h, Math.max(cz, cz - z * 0.038)], { step: 0.7 });
    }
  }
  const levels = [0.12, 0.6, 1.08, 1.56, 1.95];
  const board: Draw = (part) => box(part, steel, [-w / 2 + 0.005, -0.03, -d / 2 + 0.004], [w / 2 - 0.005, 0, d / 2 - 0.004], { soft: 0.002, step: 0.55 });
  levels.forEach((y, i) => {
    if (i === broken) {
      // One end came off its bolts and rests on the shelf below.
      const drop = (Math.asin(0.43 / (w - 0.03)) * 180) / Math.PI;
      swung(mesh, [-w / 2 + 0.01, y, 0], drop, () => mesh.within(standing([w / 2 - 0.01, 0, 0]), () => board(mesh)));
      return;
    }
    mesh.within(standing([0, y, 0]), () => board(mesh));
    if (i === 4 || i + 1 === broken) return;
    let x = -w / 2 + 0.06 + random() * 0.15;
    while (x < w / 2 - 0.3) {
      const luck = random();
      const turn = (random() - 0.5) * 22;
      if (luck < 0.34) {
        const size = random() < 0.5 ? 0.42 : 0.3;
        if (x + size > w / 2 - 0.05) break;
        mesh.within(standing([x + size / 2, y, (random() - 0.5) * 0.06], turn * 0.4), () => (size > 0.4 ? FLAT : SMALL)(mesh));
        x += size + 0.05;
      } else if (luck < 0.52) {
        if (x + 0.44 > w / 2 - 0.05) break;
        for (let k = 0; k < 2; k++) mesh.within(standing([x + 0.22, y + k * 0.13, 0], turn * (k + 1) * 0.3), () => oldComputer(mesh));
        x += 0.48;
      } else if (luck < 0.72) {
        coil(mesh, random, [x + 0.15, y, (random() - 0.5) * 0.12], 0.12);
        x += 0.32;
      } else if (luck < 0.88) {
        if (x + 0.72 > w / 2 - 0.05) {
          pile(mesh, random, [x + 0.12, y, 0], 3);
          x += 0.3;
          continue;
        }
        // Books need something to lean on.
        slumped(mesh, random, [x, x + 0.4], y, 0, 0.3, 0.3);
        mesh.within(standing([x + 0.551, y, 0.01]), () => SMALL(mesh));
        x += 0.75;
      } else x += 0.25;
    }
  });
}

export const storage: Models = {
  sanitizer: {
    variants: 3,
    build(mesh, _random, variant = 0) {
      box(mesh, PARTS.steel, [-0.14, 0, -0.14], [0.14, 0.01, 0.14], { soft: 0.003 });
      box(mesh, PARTS.steel, [-0.022, 0.01, -0.1], [0.022, 1.04, -0.072], { soft: 0.003, step: 0.6 });
      mesh.within(leaning([0, 0.022, 0.02], 0, 0), () => box(mesh, PARTS.blackSteel, [-0.045, 0, -0.07], [0.045, 0.008, 0.1], { soft: 0.003 }));
      tube(mesh, PARTS.steel, [[0, 0.026, -0.05], [0, 0.99, -0.05]], 0.004, { sides: 5 });
      // Holder with a tray for what drips down.
      box(mesh, PARTS.steel, [-0.045, 0.8, -0.072], [0.045, 0.806, 0.04], { soft: 0.002 });
      for (const y of [0.85, 0.9]) tube(mesh, PARTS.steel, [[-0.036, y, -0.075], [-0.038, y, 0.0], [-0.02, y, 0.034], [0.02, y, 0.034], [0.038, y, 0.0], [0.036, y, -0.075]], 0.003, { sides: 4 });
      box(mesh, PARTS.steel, [-0.06, 0.46, -0.072], [0.06, 0.464, 0.07], { soft: 0.002 });
      const plate: Draw = (part) => box(part, PARTS.whitePlastic, [-0.1, -0.17, 0], [0.1, 0, 0.004], { soft: 0.002 });
      if (variant < 2) mesh.within(standing([0, 1.19, -0.07]), () => plate(mesh));
      else swung(mesh, [-0.085, 1.17, -0.07], 62, () => mesh.within(standing([0.085, 0.02, 0]), () => plate(mesh)));
      if (variant === 0) mesh.within(standing([0, 0.806, -0.011], -20), () => bottle(mesh));
      else if (variant === 1) fallen(mesh, bottle, { front: 90 }, [0.094, 0.01, 0.02], 5);
    },
  },

  posterStand: {
    variants: 3,
    build(mesh, random, variant = 0) {
      for (const x of [-0.42, 0.42]) {
        box(mesh, PARTS.aluminium, [x - 0.02, 0.03, -0.02], [x + 0.02, 1.88, 0.02], { soft: 0.004, step: 0.7 });
        box(mesh, PARTS.aluminium, [x - 0.025, 0, -0.17], [x + 0.025, 0.03, 0.17], { soft: 0.006 });
      }
      type Sheet = readonly [page: number, x: number, y: number, lean: number, corner: number];
      const all: readonly (readonly Sheet[])[] = [
        [[2, -0.24, 1.0, 1, 0], [5, 0.02, 1.02, -2, 0], [8, 0.27, 0.96, 3, 0], [11, -0.2, 0.58, -4, 0], [3, 0.12, 0.6, 2, -1]],
        [[7, -0.1, 0.98, 2, 0], [10, 0.24, 1.0, -3, 1], [4, -0.22, 0.52, 1, -1]],
        [[1, -0.2, 1.0, -1, 0], [6, 0.1, 0.94, 4, 0], [9, 0.24, 0.6, -2, 0]],
      ];
      const sheets = all[variant]!;
      const board: Draw = (part) => {
        pinboard(part);
        for (const [page, x, y, lean, corner] of sheets) pinned(part, page, [x, y], lean, corner);
      };
      // In the last one a screw is gone, and the board slid down on one side.
      if (variant === 2) swung(mesh, [-0.4, 1.76, 0.036], 5.5, () => mesh.within(standing([0.4, -1.02, 0]), () => board(mesh)));
      else mesh.within(standing([0, 0.74, 0]), () => board(mesh));
      if (variant > 0) papers(mesh, random, [0.05, 0, 0.06], 2, 0.2);
    },
  },

  wetFloor: {
    build(mesh) {
      const triangle = (finish: Finish, size: number, z: number) => {
        const corners = ([[0, 0.62], [-0.58, -0.38], [0.58, -0.38]] as const).map(([x, y]) => ({ at: [x * size, 0.36 + y * size, z] as Vec3, normal: [0, 0, 1] as Vec3, uv: [x, y] as Vec2 }));
        mesh.shape(finish, corners, [0, 1, 2]);
      };
      for (const turn of [0, 180]) {
        mesh.within(standing([0, 0, 0], turn), () => mesh.within(leaning([0, 0, 0.165], 0, -14), () => {
          box(mesh, YELLOW, [-0.15, 0, -0.012], [0.15, 0.6, 0.002], { soft: 0.004 });
          triangle(PARTS.blackPlastic, 0.23, 0.0024);
          triangle(YELLOW, 0.17, 0.0028);
          box(mesh, PARTS.blackPlastic, [-0.008, 0.345, 0.0028], [0.008, 0.41, 0.0034], { skip: ["back"] });
          box(mesh, PARTS.blackPlastic, [-0.008, 0.318, 0.0028], [0.008, 0.334, 0.0034], { skip: ["back"] });
          box(mesh, PARTS.blackPlastic, [-0.1, 0.12, 0.002], [0.1, 0.135, 0.0026], { skip: ["back"] });
          box(mesh, PARTS.blackPlastic, [-0.07, 0.09, 0.002], [0.07, 0.102, 0.0026], { skip: ["back"] });
        }));
      }
      tube(mesh, YELLOW, [[-0.05, 0.585, 0], [-0.05, 0.615, 0], [0.05, 0.615, 0], [0.05, 0.585, 0]], 0.009, { sides: 6 });
    },
  },

  stairBarrier: {
    build(mesh) {
      const steel: Finish = { layer: "paintedMetal", color: "#787c7e", rough: 1.1 };
      for (const x of [-0.94, 0.94]) box(mesh, steel, [x - 0.03, 0, -0.12], [x + 0.03, 0.025, 0.12], { soft: 0.004 });
      tube(mesh, steel, [[-0.94, 0.02, 0], [-0.94, 0.88, 0], [-0.88, 0.95, 0], [0.88, 0.95, 0], [0.94, 0.88, 0], [0.94, 0.02, 0]], 0.02, { sides: 8 });
      tube(mesh, steel, [[-0.94, 0.16, 0], [0.94, 0.16, 0]], 0.014, { sides: 6, caps: false });
      for (let i = 1; i < 10; i++) {
        const x = -0.94 + i * 0.188;
        // Somebody has tried to squeeze through.
        const bent = i === 7 ? 0.075 : i === 8 ? -0.05 : 0;
        tube(mesh, steel, [[x, 0.16, 0], [x + bent, 0.52, bent * 0.5], [x, 0.94, 0]], 0.008, { sides: 5, caps: false });
      }
      noEntry(mesh, [-0.28, 0.62, 0.012], 0.17);
      tape(mesh, [-0.94, 0.9, 0.052], [0.94, 0.72, 0.052], 0.16, 1.1);
    },
  },

  lockers: {
    variants: 2,
    build(mesh, random, variant = 0) {
      const [w, h, back, front] = [1.8, 1.55, -0.22, 0.13];
      const [columns, rows, wall] = [5, 4, 0.02];
      box(mesh, PARTS.skirting, [-w / 2 + 0.02, 0, back + 0.02], [w / 2 - 0.02, 0.05, front - 0.03]);
      box(mesh, WOOD, [-w / 2, 0.05, back], [w / 2, h, front], { soft: 0.003, step: 0.6, skip: ["front"] });
      const [cw, ch] = [(w - wall) / columns, (h - 0.05 - wall) / rows];
      for (let i = 0; i <= columns; i++) box(mesh, WOOD, [-w / 2 + i * cw, 0.05, front - 0.002], [-w / 2 + i * cw + wall, h, front], { skip: ["back"] });
      for (let j = 0; j <= rows; j++) box(mesh, WOOD, [-w / 2, 0.05 + j * ch, front - 0.002], [w / 2, 0.05 + j * ch + wall, front], { skip: ["back"] });
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
          const x: Vec2 = [-w / 2 + i * cw + wall, -w / 2 + (i + 1) * cw];
          const y: Vec2 = [0.05 + j * ch + wall, 0.05 + (j + 1) * ch];
          const luck = random();
          const state = luck < 0.16 ? "gone" : luck < 0.34 ? "open" : luck < 0.4 ? "hanging" : "shut";
          const leaf = door(WOOD, x[1] - x[0], y[1] - y[0], 1, "lock");
          if (state !== "shut") {
            niche(mesh, WOOD, x, y, [back + 0.012, front]);
            const middle = (x[0] + x[1]) / 2;
            const left = random();
            if (left < 0.3) pile(mesh, random, [middle, y[0], -0.06], 2);
            else if (left < 0.5) slumped(mesh, random, x, y[0], -0.05, 0.24, 0.27);
            else if (left < 0.65) mesh.within(standing([middle, y[0], -0.06], random() * 50), () => box(mesh, { layer: "poplin", color: "#8b8d88" }, [-0.1, 0, -0.07], [0.1, 0.06, 0.07], { soft: 0.022 }));
          }
          if (state === "shut") mesh.within(standing([x[0], y[0], front - 0.004]), () => leaf(mesh));
          else if (state === "open") hinged(mesh, [x[0], y[0], front], 1, 12 + random() * 15, leaf);
          // Only its lower hinge holds it.
          else if (state === "hanging") swung(mesh, [x[0], y[0] + 0.03, front + 0.002], 11, () => mesh.within(standing([0, -0.03, 0], -9), () => leaf(mesh)));
        }
      }
      if (variant === 1) mesh.within(standing([0.42, h, 0], 12), () => FLAT(mesh));
      else pile(mesh, random, [-0.5, h, -0.05], 4);
    },
  },

  displayCase: {
    build(mesh) {
      const [w, d, low, high] = [1.62, 0.56, 0.44, 0.94];
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        const [cx, cz] = [x * (w / 2 - 0.02), z * (d / 2 - 0.02)];
        box(mesh, PARTS.blackSteel, [cx - 0.018, 0, cz - 0.018], [cx + 0.018, low, cz + 0.018], { soft: 0.003 });
        box(mesh, PARTS.blackSteel, [cx - 0.01, low + 0.04, cz - 0.01], [cx + 0.01, high - 0.02, cz + 0.01], { soft: 0.002 });
      }
      box(mesh, WHITE, [-w / 2, low, -d / 2], [w / 2, low + 0.04, d / 2], { soft: 0.004, step: 0.45 });
      for (const z of [-1, 1]) box(mesh, PARTS.blackSteel, [-w / 2, high - 0.02, z * (d / 2 - 0.02) - 0.02], [w / 2, high, z * (d / 2 - 0.02) + 0.02], { soft: 0.002 });
      for (const x of [-1, 1]) box(mesh, PARTS.blackSteel, [x * (w / 2 - 0.02) - 0.02, high - 0.02, -d / 2 + 0.04], [x * (w / 2 - 0.02) + 0.02, high, d / 2 - 0.04], { soft: 0.002 });
      const [x0, y0, y1, z0] = [w / 2 - 0.03, low + 0.04, high - 0.02, d / 2 - 0.012];
      mesh.pane(GLASS.door, [-x0, high - 0.004, -z0], [0, 0, 2 * z0], [2 * x0, 0, 0]);
      mesh.pane(GLASS.door, [x0, y0, -z0], [-2 * x0, 0, 0], [0, y1 - y0, 0]);
      for (const x of [-1, 1]) mesh.pane(GLASS.door, [x * (w / 2 - 0.012), y0, x * z0], [0, 0, -x * 2 * z0], [0, y1 - y0, 0]);
      // The front is smashed. What is left of it still stands in its frame, or lies in the case.
      const h = y1 - y0;
      const left: readonly (readonly [a: Vec2, b: Vec2, tip: Vec2])[] = [
        [[-x0, 0], [-x0 + 0.44, 0], [-x0, h]], [[-x0, h], [-x0 + 0.27, h], [-x0 + 0.13, h * 0.72]], [[-x0 + 0.44, 0], [-x0 + 0.62, 0], [-x0 + 0.5, 0.11]],
        [[0.02, 0], [0.2, 0], [0.13, 0.07]], [[0.34, h], [0.52, h], [0.47, h - 0.16]], [[x0 - 0.3, 0], [x0, 0], [x0, 0.24]], [[x0, h], [x0, 0.24], [x0 - 0.09, h - 0.05]],
      ];
      for (const [a, b, tip] of left) mesh.shard(GLASS.shard, [a[0], y0 + a[1], z0], [b[0], y0 + b[1], z0], [tip[0], y0 + tip[1], z0]);
      for (const [x, z, turn, size] of [[0.1, 0.17, 20, 0.12], [0.3, 0.18, -35, 0.09], [-0.12, 0.16, 70, 0.1], [0.5, 0.13, 8, 0.15], [-0.3, 0.12, 130, 0.07], [0.02, 0.08, 200, 0.06]] as const) {
        const point = (way: number, reach: number): Vec3 => {
          const angle = ((turn + way) * Math.PI) / 180;
          return [x + Math.cos(angle) * size * reach, y0 + 0.003, z - Math.sin(angle) * size * reach * 0.6];
        };
        mesh.shard(GLASS.shard, point(0, 1), point(115, 0.6), point(230, 0.8));
      }
      const cupOf = (height: number): Draw => (part) => {
        lathe(part, PARTS.blackPlastic, [[0, 0], [0.045, 0], [0.045, 0.045], [0.02, 0.05]], { sides: 10 });
        lathe(part, BRASS, [[0.02, 0.05], [0.009, 0.075], [0.012, 0.1], [0.048, 0.13], [0.052, height], [0.046, height], [0.03, 0.14], [0, 0.13]], { sides: 12 });
      };
      const [tall, short] = [cupOf(0.24), cupOf(0.19)];
      for (const [x, z, height] of [[-0.55, -0.05, 0.1], [0.12, -0.08, 0.14], [0.6, -0.06, 0.08]] as const) box(mesh, WHITE, [x - 0.1, y0, z - 0.1], [x + 0.1, y0 + height, z + 0.1], { soft: 0.003 });
      mesh.within(standing([-0.55, y0 + 0.1, -0.05]), () => tall(mesh));
      fallen(mesh, short, { right: 88 }, [0.36, y0, 0.02], 25);
      mesh.within(leaning([0.6, y0 + 0.08, -0.1], 0, -14), () => {
        box(mesh, { layer: "plastic", color: "#234a35", rough: 0.7 }, [-0.085, 0, -0.003], [0.085, 0.13, 0.003]);
        for (const [x, y, s] of [[-0.03, 0.07, 0.028], [0.04, 0.09, 0.016], [0.045, 0.035, 0.014], [-0.055, 0.025, 0.012]] as const) box(mesh, PARTS.blackPlastic, [x - s, y - s * 0.7, 0.003], [x + s, y + s * 0.7, 0.007], { skip: ["back"] });
      });
    },
  },

  mailShelf: {
    build(mesh, random) {
      const [w, h, d, columns, rows] = [1.28, 1.13, 0.36, 5, 6];
      box(mesh, WOOD, [-w / 2, 0.06, -d / 2], [w / 2, h, -d / 2 + 0.008], { step: 0.6 });
      box(mesh, PARTS.skirting, [-w / 2 + 0.03, 0, -d / 2 + 0.03], [w / 2 - 0.03, 0.06, d / 2 - 0.04]);
      for (let i = 0; i <= columns; i++) {
        const x = -w / 2 + 0.008 + (i * (w - 0.016)) / columns;
        box(mesh, WOOD, [x - 0.008, 0.06, -d / 2 + 0.008], [x + 0.008, h, d / 2], { step: 0.6 });
      }
      const [cw, ch] = [(w - 0.016) / columns, (h - 0.076) / rows];
      for (let j = 0; j <= rows; j++) box(mesh, WOOD, [-w / 2, 0.06 + j * ch, -d / 2 + 0.008], [w / 2, 0.076 + j * ch, d / 2 - 0.002], { step: 0.7 });
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
          const luck = random();
          if (luck < 0.38) continue;
          const at: Vec3 = [-w / 2 + (i + 0.5) * cw + 0.004, 0.076 + j * ch, 0];
          const out = luck > 0.86 ? 0.12 : random() * 0.03;
          mesh.within(standing([at[0], at[1], out], (random() - 0.5) * 9), () => {
            const thick = 0.006 + random() * 0.04;
            box(mesh, PAPER, [-0.1, 0, -0.14], [0.1, thick, 0.14], { skip: ["bottom", "back"] });
          });
        }
      }
      papers(mesh, random, [0.2, h, 0], 4, 0.16);
    },
  },

  cabinet: {
    variants: 4,
    build(mesh, random, variant = 0) {
      const grey: Finish = { layer: "paintedMetal", color: "#878b8b", rough: 1.1 };
      const size: Vec3 = [0.9, 1.88, 0.44];
      const [left, right] = ([[0, 0], [14, 0], [undefined, 9], [0, undefined]] as const)[variant]!;
      cupboard(mesh, random, size, 4, grey, left, right);
      if (variant === 0) mesh.within(standing([-0.14, 1.88, -0.03], 12), () => SMALL(mesh));
      else if (variant === 1) pile(mesh, random, [0.2, 1.88, -0.03], 5);
    },
  },

  navyCabinet: {
    build(mesh, random) {
      for (const x of [-0.45, 0.45]) mesh.within(standing([x, 0, 0]), () => cupboard(mesh, random, [0.9, 0.81, 0.44], 1, NAVY, x < 0 ? 12 : 0, x < 0 ? 0 : undefined));
      box(mesh, WHITE, [-0.91, 0.81, -0.225], [0.91, 0.85, 0.205], { soft: 0.004, step: 0.46 });
      pile(mesh, random, [-0.55, 0.85, -0.02], 3);
      papers(mesh, random, [0.4, 0.85, 0], 4, 0.2);
    },
  },

  metalShelf: {
    variants: 3,
    build(mesh, random, variant = 0) {
      rack(mesh, random, variant === 1 ? 2 : undefined);
      if (variant === 2) mesh.within(standing([0.35, 1.95, 0], -8), () => FLAT(mesh));
    },
  },

  boxes: {
    variants: 3,
    build(mesh, random, variant = 0) {
      const put = (draw: Draw, at: Vec3, turn: number) => mesh.within(standing(at, turn), () => draw(mesh));
      if (variant === 0) {
        put(BIG, [-0.215, 0, -0.13], 4);
        put(FLAT, [-0.21, 0.34, -0.12], 14);
        put(OPEN, [0.25, 0, 0.02], 8);
      } else if (variant === 1) {
        put(BIG, [-0.225, 0, -0.14], -6);
        put(BIG, [-0.23, 0.34, -0.13], 5);
        fallen(mesh, OPEN, { front: 95 }, [0.262, 0, -0.02], 8);
        papers(mesh, random, [-0.12, 0, 0.26], 3, 0.16);
      } else {
        put(BIG, [0.16, 0, -0.1], 8);
        put(SMALL, [-0.28, 0, -0.16], -16);
        put(OPEN, [0.14, 0.34, -0.08], -11);
        fallen(mesh, SMALL, { right: 90 }, [-0.2, 0, 0.18], 28);
      }
    },
  },
};
