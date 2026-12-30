import { type Finish, FINISHES, PARTS } from "../finishes";
import { GLASS } from "../glass";
import { leaning, type MeshWriter, standing, type Vec3 } from "../mesh";
import { steelLeaf } from "../openings";
import { box, cylinder, lathe, tube } from "../shapes";
import { sign } from "../signs";
import { HANDLE } from "./chains";
import { type Draw, fallen, papers, pile } from "./disorder";
import type { Models } from "./index";

const WHITE_LAMINATE: Finish = { layer: "plastic", color: "#dcdcd7", rough: 0.6 };
/** Nobody has watered them for years. */
const LEAF: Finish = { layer: "leather", color: "#54452a", rough: 1.5 };
const CANE: Finish = { layer: "bark", color: "#7b6a52" };
const HEADER_BROWN: Finish = { layer: "blackGranite", color: "#5b2c22" };
const AMBER_GLOW: Finish = { layer: "plastic", color: "#ffb347", glow: 3, always: true };

const BOOKS = ["#7a2f2a", "#25496b", "#3d5b3f", "#b89b5e", "#d8d4c8", "#33343a", "#6a4d7c", "#a85a2a", "#1f6f78", "#c3bdb0"].map(
  (color): Finish => ({ layer: "linen", color, rough: 0.9 }),
);
const FILES = ["#1d2d4f", "#20603c", "#8c1f1f", "#2a2a2c", "#d0cfc8"].map((color): Finish => ({ layer: "plastic", color }));

/** Books or files that stand on a shelf, with gaps where some are missing. */
export function bookRow(mesh: MeshWriter, random: () => number, [x0, x1]: readonly [number, number], y: number, depth: number, height: number): void {
  let x = x0;
  const files = random() < 0.45;
  while (x < x1 - 0.02) {
    if (random() < 0.12) {
      x += 0.05 + random() * 0.16;
      continue;
    }
    const w = files ? 0.075 : 0.014 + random() * 0.035;
    if (x + w > x1) break;
    const h = files ? Math.min(height, 0.31) : height * (0.62 + random() * 0.33);
    const d = files ? depth * 0.92 : depth * (0.6 + random() * 0.25);
    const finish = files ? FILES[Math.floor(random() * FILES.length)]! : BOOKS[Math.floor(random() * BOOKS.length)]!;
    // The last ones lean where nothing holds them.
    const roll = random() < 0.14 ? 6 + random() * 7 : 0;
    mesh.within(leaning([x + w / 2 + (roll ? 0.02 : 0), y, depth / 2 - d / 2 - 0.01 - random() * 0.02], 0, 0, roll), () => {
      box(mesh, finish, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { soft: 0.0015, skip: ["bottom", "back"] });
      if (files) box(mesh, WHITE_LAMINATE, [-w * 0.32, h * 0.45, d / 2], [w * 0.32, h * 0.82, d / 2 + 0.001], { skip: ["back"] });
    });
    x += w + (roll ? 0.05 : 0.002);
  }
}

/** A frame around a lift door with its two steel leaves, and what shows the floor above. */
function liftDoor(mesh: MeshWriter, x: number, header: Finish, leaf: Finish): void {
  const [w, h] = [1.1, 2.15];
  for (const way of [-1, 1]) {
    const a = x + way * (w / 2);
    box(mesh, PARTS.steel, [Math.min(a, a + way * 0.07), 0, 0.02], [Math.max(a, a + way * 0.07), h + 0.07, 0.15], { soft: 0.006, step: 0.6 });
    const b = x + way * 0.002;
    box(mesh, leaf, [Math.min(b, x + way * (w / 2)), 0.01, 0.02], [Math.max(b, x + way * (w / 2)), h, 0.055], { soft: 0.004, step: 0.55 });
  }
  box(mesh, PARTS.steel, [x - w / 2, h, 0.02], [x + w / 2, h + 0.07, 0.15], { soft: 0.006, step: 0.6 });
  box(mesh, header, [x - w / 2 - 0.07, h + 0.09, 0.1], [x + w / 2 + 0.07, h + 0.56, 0.135], { soft: 0.004, step: 0.6 });
  box(mesh, PARTS.darkGlass, [x - 0.2, h + 0.24, 0.135], [x + 0.2, h + 0.4, 0.145], { soft: 0.003 });
  sign(mesh, "lift-1", [0.12, 0.12], { x, y: h + 0.32, out: 0.1455, look: { glow: 3, always: true } });
  box(mesh, PARTS.steel, [x - w / 2, 0, 0.02], [x + w / 2, 0.012, 0.16], { soft: 0.003 });
}

function liftPortal(leaf: Finish) {
  return (mesh: MeshWriter): void => {
    const [half, h] = [2.5, 3.2];
    // Slabs of black granite around both doors.
    const openings = [-1.25, 1.25];
    const edges = [-half, openings[0]! - 0.62, openings[0]! + 0.62, openings[1]! - 0.62, openings[1]! + 0.62, half];
    for (let i = 0; i < edges.length; i += 2) box(mesh, FINISHES.blackStone, [edges[i]!, 0, 0], [edges[i + 1]!, h, 0.1], { soft: 0.004, step: 0.6 });
    for (const x of openings) box(mesh, FINISHES.blackStone, [x - 0.62, 2.22, 0], [x + 0.62, h, 0.1], { soft: 0.004, step: 0.6 });
    for (const x of openings) liftDoor(mesh, x, HEADER_BROWN, leaf);
    // Call buttons, and a screen that has not shown anything new for years.
    box(mesh, PARTS.steel, [-0.075, 0.95, 0.1], [0.075, 1.32, 0.112], { soft: 0.005 });
    for (const y of [1.04, 1.13]) {
      box(mesh, AMBER_GLOW, [-0.014, y - 0.014, 0.112], [0.014, y + 0.014, 0.117], { soft: 0.003 });
    }
    box(mesh, PARTS.blackPlastic, [-0.36, 1.62, 0.1], [0.36, 2.06, 0.135], { soft: 0.008 });
    sign(mesh, "lift-screen", [0.68, 0.4], { y: 1.84, out: 0.1355, look: { glow: 1.6, always: true, wear: 0.2 } });
    sign(mesh, "lift-notice", [0.21, 0.297], { x: 0, y: 1.47 + 0.01, out: 0.1008 });
  };
}

/** Louvres at the foot of a service door. */
function louvres(mesh: MeshWriter, x: number, w: number): void {
  for (let i = 0; i < 7; i++) {
    mesh.within(leaning([x, 0.34 + i * 0.035, 0.026], 0, 48), () => box(mesh, PARTS.greySteel, [-w / 2, 0, -0.001], [w / 2, 0.026, 0.001], { step: 0.6 }));
  }
}

function serviceDoors(leaves: number, w: number, h: number) {
  return (mesh: MeshWriter): void => {
    const size = 0.055;
    for (const way of [-1, 1]) box(mesh, PARTS.greySteel, [Math.min(way * w, way * (w - 2 * size)) / 2, 0, 0], [Math.max(way * w, way * (w - 2 * size)) / 2, h, 0.05], { soft: 0.005, step: 0.6 });
    box(mesh, PARTS.greySteel, [-w / 2 + size, h - size, 0], [w / 2 - size, h, 0.05], { soft: 0.005, step: 0.6 });
    const width = (w - 2 * size) / leaves;
    for (let i = 0; i < leaves; i++) {
      const a = -w / 2 + size + i * width;
      const hand = i % 2 === 0 ? 1 : -1;
      if (leaves === 2) mesh.within(standing([0, 0.008, 0.012]), () => steelLeaf(mesh, a + 0.002, a + width - 0.002, h - size - 0.012, hand));
      else {
        box(mesh, PARTS.greySteel, [a + 0.002, 0.008, 0], [a + width - 0.002, h - size - 0.004, 0.026], { soft: 0.004, step: 0.6 });
        const grip = hand > 0 ? a + width - 0.05 : a + 0.05;
        box(mesh, PARTS.steel, [grip - 0.012, 1, 0.026], [grip + 0.012, 1.14, 0.034], { soft: 0.004 });
        louvres(mesh, a + width / 2, width - 0.16);
      }
    }
  };
}

/** `kept` is how much of its books it still holds. */
function shelf(mesh: MeshWriter, random: () => number, kept = 1): void {
  const wood: Finish = { layer: "veneer", color: "#a98259" };
  const [w, h, d] = [1.2, 1.8, 0.38];
  for (const way of [-1, 1]) box(mesh, wood, [Math.min(way * w, way * (w - 0.04)) / 2, 0, -d / 2], [Math.max(way * w, way * (w - 0.04)) / 2, h, d / 2], { soft: 0.003, step: 0.6 });
  box(mesh, wood, [-w / 2 + 0.02, 0.06, -d / 2], [w / 2 - 0.02, h - 0.02, -d / 2 + 0.008], { step: 0.6 });
  const levels = [0.06, 0.42, 0.78, 1.12, 1.45, h - 0.02];
  levels.forEach((y, i) => {
    box(mesh, wood, [-w / 2 + 0.02, y, -d / 2 + 0.008], [w / 2 - 0.02, y + 0.02, d / 2 - 0.004], { soft: 0.002, step: 0.6 });
    const next = levels[i + 1];
    if (next && random() < kept) bookRow(mesh, random, [-w / 2 + 0.03, w / 2 - 0.03], y + 0.02, d - 0.03, next - y - 0.05);
  });
  box(mesh, wood, [-w / 2 + 0.02, 0, d / 2 - 0.05], [w / 2 - 0.02, 0.06, d / 2 - 0.035]);
  if (kept === 1 && random() < 0.7) {
    const cardboard: Finish = { layer: "linen", color: "#a07c54" };
    mesh.within(standing([-0.2 + random() * 0.3, h, 0], random() * 20), () => {
      box(mesh, cardboard, [-0.21, 0, -0.15], [0.21, 0.24, 0.15], { soft: 0.004 });
      box(mesh, { layer: "plastic", color: "#c7a878", rough: 0.7 }, [-0.212, 0.1, -0.025], [0.212, 0.2412, 0.025]);
    });
  }
}

/** A sheet behind glass on a steel post. */
const noticeStand: Draw = (mesh) => {
  lathe(mesh, PARTS.steel, [[0, 0], [0.19, 0.002], [0.19, 0.014], [0.03, 0.024], [0, 0.024]], { sides: 28 });
  cylinder(mesh, PARTS.steel, [0, 0.02, 0], 0.017, 1.08, 14);
  mesh.within(leaning([0, 1.06, 0.02], 0, -24), () => {
    box(mesh, PARTS.steel, [-0.235, 0, -0.012], [0.235, 0.66, 0.0], { soft: 0.004 });
    box(mesh, PARTS.whitePlastic, [-0.215, 0.02, 0], [0.215, 0.64, 0.004]);
    sign(mesh, "stand-exam", [0.42, 0.594], { y: 0.33, out: 0.0045 });
    mesh.pane(GLASS.door, [-0.215, 0.02, 0.009], [0.43, 0, 0], [0, 0.62, 0]);
  });
};

const bin: Draw = (mesh) => {
  lathe(mesh, PARTS.steel, [[0, 0], [0.145, 0], [0.15, 0.01], [0.15, 0.55], [0.146, 0.56]], { sides: 28 });
  lathe(mesh, PARTS.blackPlastic, [[0.152, 0.55], [0.155, 0.575], [0.13, 0.65], [0.07, 0.69], [0, 0.695]], { sides: 28 });
  box(mesh, PARTS.darkGlass, [-0.075, 0.585, 0.09], [0.075, 0.655, 0.139], { soft: 0.006 });
  lathe(mesh, PARTS.rubber, [[0.152, 0], [0.154, 0.004], [0.154, 0.022], [0.15, 0.026]], { sides: 28 });
};
const cup: Draw = (mesh) => lathe(mesh, PARTS.whitePlastic, [[0, 0], [0.028, 0], [0.039, 0.088], [0.036, 0.088], [0.026, 0.006], [0, 0.006]], { sides: 10 });

/** On its side, with what was in it. */
function spilledBin(mesh: MeshWriter, random: () => number): void {
  fallen(mesh, bin, { front: 88, right: 10 }, [0.1, 0, 0.28], 25);
  for (let i = 0; i < 5; i++) fallen(mesh, cup, { right: 90 }, [0.25 + random() * 0.5, 0, 0.55 + random() * 0.55], random() * 360);
  papers(mesh, random, [0.45, 0, 0.85], 7, 0.9);
}

const cone: Draw = (mesh) => {
  const orange: Finish = { layer: "plastic", color: "#d2521c", rough: 1.1 };
  const white: Finish = { layer: "plastic", color: "#d9d9d2", rough: 0.6 };
  box(mesh, orange, [-0.18, 0, -0.18], [0.18, 0.03, 0.18], { soft: 0.008 });
  const radius = (y: number) => 0.13 - (y - 0.03) * 0.158;
  const bands = [[0.03, 0.24, orange], [0.24, 0.35, white], [0.35, 0.44, orange], [0.44, 0.53, white], [0.53, 0.69, orange]] as const;
  for (const [a, b, finish] of bands) lathe(mesh, finish, [[radius(a), a], [radius(b), b]], { sides: 24 });
  lathe(mesh, orange, [[radius(0.69), 0.69], [0.02, 0.7], [0, 0.698]], { sides: 24 });
};

const LIFT_LIGHTS = [{ at: [0, 1.84, 0.13], towards: "front", size: [0.68, 0.4], candela: 14, zone: "screens" }] as const;

const PORTAL: Finish = { layer: "paintedMetal", color: "#1c1d20", rough: 0.8 };

export const hall: Models = {
  liftPortal: { lights: LIFT_LIGHTS, build: liftPortal(PARTS.steel) },
  liftPortalRed: { lights: LIFT_LIGHTS, build: liftPortal({ layer: "paintedMetal", color: "#8e2b25", rough: 0.8 }) },
  steelDoors: { build: serviceDoors(2, 1.7, 2.2) },
  shaftDoors: { build: serviceDoors(4, 2.4, 2.4) },

  reception: {
    build(mesh, random) {
      box(mesh, PARTS.blackSteel, [-1.45, 0, -0.32], [1.45, 0.1, 0.32], { soft: 0.003, step: 0.6 });
      box(mesh, WHITE_LAMINATE, [-1.5, 0.1, -0.1], [1.5, 0.98, 0.36], { soft: 0.02, step: 0.5 });
      // Grooves between its panels.
      for (const x of [-0.75, 0, 0.75]) box(mesh, PARTS.skirting, [x - 0.003, 0.12, 0.355], [x + 0.003, 0.96, 0.3612]);
      box(mesh, WHITE_LAMINATE, [-1.5, 0.7, -0.375], [1.5, 0.735, -0.1], { soft: 0.006, step: 0.5 });
      for (const x of [-1.48, 0, 1.44]) box(mesh, WHITE_LAMINATE, [x, 0.1, -0.36], [x + 0.03, 0.7, -0.1], { soft: 0.003 });
      box(mesh, { layer: "stone", color: "#c7c6c1", rough: 0.45 }, [-1.54, 1.06, -0.14], [1.54, 1.1, 0.4], { soft: 0.012, step: 0.4 });
      box(mesh, PARTS.steel, [-1.4, 0.98, 0.02], [1.4, 1.06, 0.2], { soft: 0.004, step: 0.6 });
      sign(mesh, "reception", [0.9, 0.2], { y: 0.62, out: 0.3605, thick: 0.004, edge: PARTS.whitePlastic });
      // What the staff left when they went home.
      mesh.within(standing([-0.62, 0.735, -0.22], 172 + random() * 10), () => {
        box(mesh, PARTS.blackPlastic, [-0.11, 0, -0.08], [0.11, 0.012, 0.08], { soft: 0.004 });
        box(mesh, PARTS.blackPlastic, [-0.02, 0.01, -0.03], [0.02, 0.14, -0.01], { soft: 0.004 });
        box(mesh, PARTS.blackPlastic, [-0.265, 0.09, -0.01], [0.265, 0.41, 0.025], { soft: 0.006 });
        box(mesh, PARTS.darkGlass, [-0.255, 0.1, 0.025], [0.255, 0.4, 0.027]);
      });
      cylinder(mesh, PARTS.blackPlastic, [0.85, 1.1, 0.12], 0.04, 0.1, 16);
      for (const [x, z, tilt] of [[0.845, 0.12, 9], [0.86, 0.13, -12], [0.85, 0.105, 4]] as const) {
        mesh.within(leaning([x, 1.11, z], 0, tilt, tilt / 2), () => tube(mesh, FILES[Math.abs(tilt) % 4]!, [[0, 0, 0], [0, 0.145, 0]], 0.004, { sides: 6 }));
      }
      lathe(mesh, PARTS.whitePlastic, [[0, 0], [0.034, 0.002], [0.034, 0.12], [0.014, 0.135], [0.012, 0.16], [0, 0.16]], { at: [1.16, 1.1, 0.16], sides: 16 });
      tube(mesh, PARTS.whitePlastic, [[1.16, 1.26, 0.16], [1.16, 1.285, 0.16], [1.16, 1.287, 0.205]], 0.005, { sides: 6 });
      for (let i = 0; i < 4; i++) {
        mesh.within(standing([0.32 + random() * 0.03, 1.1 + i * 0.0009, 0.17 + random() * 0.03], random() * 12), () =>
          box(mesh, WHITE_LAMINATE, [-0.105, 0, -0.148], [0.105, 0.0008, 0.148], { skip: ["bottom"] }),
        );
      }
    },
  },

  shelf: { variants: 4, build: shelf },

  // It fell against the reception, and most of its books lie below it.
  fallenShelf: {
    build(mesh, random) {
      mesh.within({ x: [1, 0, 0], y: [0, 0.46, 0.888], z: [0, -0.888, 0.46], at: [0, 0, -0.71] }, () => mesh.within(standing([0, 0, -0.19]), () => shelf(mesh, random, 0.3)));
      for (let i = 0; i < 7; i++) pile(mesh, random, [(random() - 0.5) * 1.3, 0, -0.55 + random() * 0.75], 1 + Math.floor(random() * 3));
      papers(mesh, random, [0.1, 0, -0.1], 8, 1.3);
    },
  },

  digitalBoard: {
    lights: [{ at: [0, 1.45, 0.03], towards: "front", size: [1.64, 0.92], candela: 34, zone: "screens" }],
    build(mesh) {
      const blue: Finish = { layer: "paintedMetal", color: "#1f4f9e" };
      box(mesh, PARTS.blackSteel, [-0.62, 0, -0.2], [0.62, 0.05, 0.2], { soft: 0.004 });
      box(mesh, blue, [-0.68, 0.05, -0.22], [0.68, 0.82, 0.22], { soft: 0.012, step: 0.5 });
      for (const x of [-0.005, 0.005]) box(mesh, PARTS.skirting, [x - 0.001, 0.08, 0.215], [x + 0.001, 0.79, 0.2212]);
      box(mesh, PARTS.blackSteel, [-0.09, 0.82, -0.1], [0.09, 1.3, -0.04], { soft: 0.004 });
      box(mesh, PARTS.blackPlastic, [-0.85, 0.96, -0.04], [0.85, 1.94, 0.03], { soft: 0.01, step: 0.6 });
      sign(mesh, "board-screen", [1.64, 0.92], { y: 1.45, out: 0.0305, look: { glow: 1.1, always: true, wear: 0.3 } });
      box(mesh, PARTS.greySteel, [0.4, 0.42, 0.22], [0.43, 0.48, 0.228], { soft: 0.003 });
    },
  },

  noticeStand: {
    build: noticeStand,
    odd: [{ at: [12.7, 17.4], build: (mesh) => fallen(mesh, noticeStand, { front: 84, right: 12 }, [0.1, 0, 0.35], 20) }],
  },

  bin: {
    build: bin,
    odd: [
      { at: [12.45, 25.35], build: spilledBin },
      { at: [12.4, 25.4], build: spilledBin },
      { at: [22.5, 57.6], build: spilledBin },
    ],
  },

  cone: { build: cone, odd: [{ at: [11.6, 21.5], build: (mesh) => fallen(mesh, cone, { right: 80, front: 20 }, [0, 0, 0], 30) }] },

  plant: {
    variants: 3,
    build(mesh, random) {
      const pot: Finish = { layer: "stone", color: "#bdbab2", rough: 1.1 };
      lathe(mesh, pot, [[0, 0], [0.15, 0], [0.155, 0.01], [0.2, 0.33], [0.212, 0.34], [0.212, 0.38], [0.19, 0.38], [0.185, 0.33]], { sides: 28 });
      lathe(mesh, { layer: "bark", color: "#3a2f26" }, [[0.187, 0.335], [0, 0.345]], { sides: 20 });
      for (const [x, z, height] of [[0.04, 0.03, 0.46], [-0.06, 0.02, 0.68], [0.01, -0.07, 0.9]] as const) {
        const top: Vec3 = [x * 1.9, 0.34 + height, z * 1.9];
        tube(mesh, CANE, [[x, 0.33, z], [x * 1.4, 0.34 + height * 0.5, z * 1.3], top], 0.016, { sides: 9 });
        const count = 15 + Math.floor(random() * 6);
        for (let i = 0; i < count; i++) {
          const turn = i * 137.5 + random() * 30;
          const rise = 1 - i / count;
          mesh.within(standing([top[0], top[1] - 0.05 + 0.06 * rise, top[2]], turn), () => blade(mesh, 0.3 + random() * 0.14, rise, random));
        }
      }
    },
  },

  closedMainDoor: {
    build(mesh) {
      const [half, h] = [1.45, 2.32];
      // Two fixed panes with the sliding ones in front of them, pulled shut.
      for (const [x0, x1, z] of [[-half, -half / 2, -0.03], [half / 2, half, -0.03], [-half / 2 - 0.03, 0.002, 0.03], [-0.002, half / 2 + 0.03, 0.03]] as const) {
        const rail = 0.05;
        for (const [a, b] of [[x0, x0 + rail], [x1 - rail, x1]] as const) box(mesh, PARTS.blackSteel, [a, 0, z - 0.02], [b, h, z + 0.02], { soft: 0.004, step: 0.6 });
        for (const [a, b] of [[0, 0.1], [h - rail, h]] as const) box(mesh, PARTS.blackSteel, [x0 + rail, a, z - 0.02], [x1 - rail, b, z + 0.02], { soft: 0.004, step: 0.6 });
        mesh.pane(GLASS.door, [x0 + rail, 0.1, z], [x1 - x0 - 2 * rail, 0, 0], [0, h - rail - 0.1, 0]);
      }
      for (const x of [-0.42, 0.42]) sign(mesh, "door-auto", [0.24, 0.24], { x, y: 1.45, out: 0.052 });
      // Handles for the night, with a chain around them. There is one on the inside as well, see `CHAINS`.
      for (const way of [-1, 1]) tube(mesh, PARTS.steel, [[way * HANDLE.x, HANDLE.low, 0.01], [way * HANDLE.x, HANDLE.low, -HANDLE.out], [way * HANDLE.x, HANDLE.high, -HANDLE.out], [way * HANDLE.x, HANDLE.high, 0.01]], 0.009);
      for (const way of [-1, 1]) tube(mesh, PARTS.steel, [[way * 0.03, 0.98, 0.05], [way * 0.03, 0.98, 0.085], [way * 0.03, 1.2, 0.085], [way * 0.03, 1.2, 0.05]], 0.009);
      for (let i = 0; i < 9; i++) {
        const x = -0.055 + i * 0.0138;
        const y = 1.1 - Math.cos(((i - 4) / 4) * 1.4) * 0.03;
        mesh.within(leaning([x, y, 0.095], i % 2 ? 90 : 0, 0, 0), () => box(mesh, PARTS.steel, [-0.009, -0.005, -0.002], [0.009, 0.005, 0.002], { soft: 0.002 }));
      }
      box(mesh, { layer: "steel", color: "#b08d3e", metal: true }, [-0.024, 1.0, 0.088], [0.024, 1.045, 0.108], { soft: 0.004 });
      tube(mesh, PARTS.chrome, [[-0.014, 1.045, 0.098], [-0.014, 1.07, 0.098], [0.014, 1.07, 0.098], [0.014, 1.045, 0.098]], 0.0035, { sides: 6 });
    },
  },

  portal: {
    build(mesh) {
      const [half, h, d] = [2.2, 2.9, 0.7];
      box(mesh, PORTAL, [-half + 0.22, h - 0.38, -d], [half - 0.22, h, d], { soft: 0.006, step: 0.6 });
      for (const x of [-1, 0, 1]) box(mesh, PARTS.rubber, [x - 0.003, h - 0.381, -d - 0.001], [x + 0.003, h + 0.001, d + 0.001]);
      sign(mesh, "main-door", [1.5, 0.21], { y: h - 0.19, out: d + 0.002 });
    },
  },

  portalPost: {
    build(mesh) {
      box(mesh, PORTAL, [-0.11, 0, -0.7], [0.11, 2.9, 0.7], { soft: 0.006, step: 0.6 });
      // Joints between the panels.
      for (const y of [0.97, 1.94]) box(mesh, PARTS.rubber, [-0.111, y - 0.003, -0.701], [0.111, y + 0.003, 0.701]);
    },
  },
};

/** One long leaf that bends under its own weight. */
function blade(mesh: MeshWriter, length: number, rise: number, random: () => number): void {
  const width = 0.019 + random() * 0.009;
  const pieces = 5;
  let angle = 0.05 + rise * 0.7;
  let [z, y] = [0.012, 0];
  const fall = 0.42 + random() * 0.3;
  const line: { z: number; y: number; angle: number; w: number }[] = [{ z, y, angle, w: width * 0.4 }];
  for (let i = 1; i <= pieces; i++) {
    angle -= fall;
    z += (Math.cos(angle) * length) / pieces;
    y += (Math.sin(angle) * length) / pieces;
    line.push({ z, y, angle, w: width * Math.sin(Math.PI * (0.25 + (0.75 * i) / pieces)) + (i === pieces ? 0 : 0.002) });
  }
  for (const way of [1, -1]) {
    const corners = line.flatMap(({ z: cz, y: cy, angle: a, w }, i) =>
      [-1, 0, 1].map((side) => ({
        at: [side * w, cy + Math.abs(side) * w * 0.35 + way * 0.0004, cz] as Vec3,
        normal: [-side * 0.35 * way, Math.cos(a) * way, -Math.sin(a) * way] as Vec3,
        uv: [side * w, (i * length) / pieces] as [number, number],
      })),
    );
    const triangles = line.slice(1).flatMap((_, i) => [0, 1].flatMap((k) => {
      const at = i * 3 + k;
      return [at, at + 1, at + 4, at, at + 4, at + 3];
    }));
    mesh.shape(LEAF, corners, triangles);
  }
}
