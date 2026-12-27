import { type Finish, PARTS } from "../finishes";
import { GLASS } from "../glass";
import { leaning, type MeshWriter, standing, steps, type Vec3 } from "../mesh";
import { box, cylinder, lathe, tube } from "../shapes";
import { sign } from "../signs";
import type { Models } from "./index";

export const FIRE_RED: Finish = { layer: "paintedMetal", color: "#a01c18", rough: 0.8 };
const GREEN_LED: Finish = { layer: "plastic", color: "#4dff88", glow: 3, always: true };
const RED_LED: Finish = { layer: "plastic", color: "#ff4a3a", glow: 3, always: true };

/** The steel ring of a pipe that ends in a wall. */
function loop(radius: number, from: number, to: number, pieces: number, at: (c: number, s: number) => Vec3): Vec3[] {
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / pieces;
    return at(Math.cos(angle) * radius, Math.sin(angle) * radius);
  });
}

export const fittings: Models = {
  extinguisher: {
    build(mesh) {
      const z = 0.1;
      box(mesh, PARTS.blackSteel, [-0.02, 0.86, 0], [0.02, 0.98, 0.02], { soft: 0.002 });
      lathe(
        mesh, FIRE_RED,
        [[0, 0], [0.06, 0.004], [0.075, 0.02], [0.078, 0.05], [0.078, 0.38], [0.07, 0.42], [0.045, 0.45], [0.02, 0.462], [0.018, 0.475]],
        { at: [0, 0.5, z], sides: 24 },
      );
      cylinder(mesh, PARTS.steel, [0, 0.97, z], 0.016, 0.03, 12);
      box(mesh, PARTS.blackSteel, [-0.012, 0.995, z - 0.02], [0.012, 1.01, z + 0.1], { soft: 0.003 });
      mesh.within(leaning([0, 1.012, z - 0.02], 0, 74), () => box(mesh, PARTS.blackSteel, [-0.012, 0, -0.004], [0.012, 0.115, 0.004], { soft: 0.003 }));
      cylinder(mesh, PARTS.whitePlastic, [0.03, 0.975, z], 0.014, 0.012, 12);
      // Hose clipped to its side.
      tube(mesh, PARTS.rubber, [[0.02, 0.985, z], [0.075, 0.98, z + 0.02], [0.1, 0.92, z + 0.03], [0.097, 0.7, z + 0.03], [0.094, 0.6, z + 0.03]], 0.008);
      lathe(mesh, PARTS.blackPlastic, [[0.013, 0], [0.013, 0.05], [0.009, 0.075]], { at: [0.094, 0.54, z + 0.03], sides: 10 });
      wrapped(mesh, "extinguisher-label", 0.0785, [0.62, 0.83], z);
      sign(mesh, "extinguisher-sign", [0.2, 0.3], { y: 1.42, out: 0.002, thick: 0.002, edge: PARTS.whitePlastic });
    },
  },

  hoseCabinet: {
    build(mesh) {
      const [w, low, high, d] = [0.42, 0.42, 1.6, 0.22];
      box(mesh, FIRE_RED, [-w, low, 0], [w, high, 0.02]);
      for (const way of [-1, 1]) box(mesh, FIRE_RED, [Math.min(way * w, way * (w - 0.015)), low, 0.02], [Math.max(way * w, way * (w - 0.015)), high, d], { soft: 0.002, step: 0.6 });
      for (const y of [low, high - 0.015]) box(mesh, FIRE_RED, [-w + 0.015, y, 0.02], [w - 0.015, y + 0.015, d], { soft: 0.002, step: 0.6 });
      // The door: a red frame around glass.
      for (const way of [-1, 1]) box(mesh, FIRE_RED, [Math.min(way * w, way * (w - 0.06)), low, d], [Math.max(way * w, way * (w - 0.06)), high, d + 0.018], { soft: 0.003, step: 0.6 });
      for (const [a, b] of [[low, low + 0.06], [high - 0.2, high]] as const) box(mesh, FIRE_RED, [-w + 0.06, a, d], [w - 0.06, b, d + 0.018], { soft: 0.003, step: 0.6 });
      sign(mesh, "hose", [0.62, 0.13], { y: high - 0.1, out: d + 0.018 });
      mesh.pane(GLASS.door, [-w + 0.06, low + 0.06, d + 0.01], [2 * w - 0.12, 0, 0], [0, high - low - 0.26, 0]);
      box(mesh, PARTS.chrome, [w - 0.045, 0.98, d + 0.018], [w - 0.02, 1.08, d + 0.034], { soft: 0.004 });
      // The reel with its hose.
      mesh.within({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [0, 0.94, 0.05] }, () => {
        lathe(mesh, FIRE_RED, [[0.03, 0], [0.29, 0], [0.29, 0.006], [0.12, 0.01], [0.12, 0.11], [0.29, 0.114], [0.29, 0.12], [0.03, 0.12]], { sides: 32 });
        lathe(mesh, PARTS.rubber, [0, 1, 2, 3].flatMap((i) => [[0.255, 0.016 + i * 0.024], [0.268, 0.027 + i * 0.024], [0.255, 0.039 + i * 0.024]] as const), { sides: 32 });
        cylinder(mesh, PARTS.steel, [0, 0.1, 0], 0.035, 0.03, 14);
      });
      tube(mesh, PARTS.steel, [[-0.33, 0.45, 0.08], [-0.33, 1.25, 0.08], [-0.2, 1.33, 0.08]], 0.016, { sides: 10 });
      tube(mesh, PARTS.rubber, [[0.255, 0.95, 0.13], [0.3, 0.7, 0.14], [0.2, 0.52, 0.15], [0.02, 0.5, 0.15]], 0.012, { sides: 8 });
      lathe(mesh, { layer: "steel", color: "#b08d3e", metal: true }, [[0.013, 0], [0.016, 0.03], [0.008, 0.14]], { at: [0.0, 0.47, 0.15], sides: 12 });
    },
  },

  alarm: {
    build(mesh) {
      // Call point with its little pane of glass, and the bell above it.
      box(mesh, FIRE_RED, [-0.05, 1.36, 0], [0.05, 1.46, 0.045], { soft: 0.006 });
      sign(mesh, "call-point", [0.07, 0.07], { y: 1.41, out: 0.0455 });
      tube(mesh, PARTS.greyPlastic, [[0, 1.46, 0.012], [0, 2.18, 0.012]], 0.009, { sides: 8 });
      mesh.within({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [0, 2.27, 0] }, () => {
        lathe(mesh, PARTS.blackSteel, [[0.055, 0], [0.055, 0.02], [0.03, 0.024]], { sides: 20 });
        lathe(mesh, FIRE_RED, [[0.078, 0.022], [0.08, 0.03], [0.074, 0.048], [0.05, 0.062], [0.012, 0.068], [0, 0.068]], { sides: 28 });
        lathe(mesh, PARTS.chrome, [[0.009, 0.066], [0.009, 0.074], [0, 0.076]], { sides: 10 });
      });
    },
  },

  emergencyLight: {
    build(mesh) {
      const y = 2.36;
      box(mesh, PARTS.whiteFrame, [-0.17, y - 0.12, 0], [0.17, y + 0.06, 0.075], { soft: 0.008 });
      for (const x of [-0.1, 0.1]) {
        mesh.within(leaning([x, y + 0.06, 0.045], x * 160, 26), () => {
          cylinder(mesh, PARTS.blackPlastic, [0, 0, 0], 0.012, 0.03, 10);
          mesh.within({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [0, 0.075, -0.02] }, () => {
            lathe(mesh, PARTS.whiteFrame, [[0, -0.03], [0.03, -0.025], [0.052, 0.02], [0.055, 0.05], [0.05, 0.052]], { sides: 20 });
            lathe(mesh, PARTS.steel, [[0.05, 0.048], [0.02, 0.012], [0, 0.01]], { sides: 20 });
          });
        });
      }
      box(mesh, GREEN_LED, [0.12, y - 0.085, 0.075], [0.127, y - 0.078, 0.077]);
      box(mesh, RED_LED, [0.135, y - 0.085, 0.075], [0.142, y - 0.078, 0.077]);
      sign(mesh, "emergency", [0.16, 0.06], { x: -0.05, y: y - 0.07, out: 0.0755 });
    },
  },

  exitSign: {
    lights: (["front", "back"] as const).map((towards) => ({ at: [0, -0.26, towards === "front" ? 0.03 : -0.03], towards, size: [0.57, 0.21], candela: 7, zone: "exits" })),
    build(mesh) {
      for (const x of [-0.2, 0.2]) tube(mesh, PARTS.steel, [[x, 0, 0], [x, -0.14, 0]], 0.004, { sides: 6, caps: false });
      box(mesh, PARTS.aluminium, [-0.3, -0.38, -0.03], [0.3, -0.14, 0.03], { soft: 0.005 });
      for (const turn of [0, 180]) {
        mesh.within(standing([0, 0, 0], turn), () => {
          sign(mesh, "exit", [0.57, 0.21], { y: -0.26, out: 0.031, look: { glow: 2.2, always: true, wear: 0.3 } });
        });
      }
    },
  },

  vent: {
    build(mesh) {
      const [w, d] = [0.6, 0.2];
      for (const way of [-1, 1]) {
        box(mesh, PARTS.whiteFrame, [-w, -0.012, Math.min(way * d, way * (d - 0.035))], [w, 0, Math.max(way * d, way * (d - 0.035))], { soft: 0.003, step: 0.6 });
        box(mesh, PARTS.whiteFrame, [Math.min(way * w, way * (w - 0.035)), -0.012, -d + 0.035], [Math.max(way * w, way * (w - 0.035)), 0, d - 0.035], { soft: 0.003 });
      }
      mesh.grid(PARTS.rubber, [-w + 0.035, -0.001, -d + 0.035], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], steps(2 * w - 0.07, 0.6), [0, 2 * d - 0.07]);
      for (let i = 0; i < 9; i++) {
        const z = -d + 0.055 + i * 0.0365;
        mesh.within({ x: [1, 0, 0], y: [0, 0.8, 0.6], z: [0, -0.6, 0.8], at: [0, -0.006, z] }, () =>
          box(mesh, PARTS.whiteFrame, [-w + 0.035, -0.008, -0.001], [w - 0.035, 0.008, 0.001], { step: 0.6 }),
        );
      }
    },
  },

  roundSpeaker: {
    build(mesh) {
      lathe(mesh, PARTS.whiteFrame, [[0.15, 0], [0.148, -0.01], [0.128, -0.014], [0.122, -0.006]], { sides: 32 });
      lathe(mesh, { layer: "linen", color: "#c9cac6" }, [[0.122, -0.006], [0.06, -0.011], [0, -0.013]], { sides: 32 });
    },
  },
};

/** A label that goes around the front of a cylinder. */
function wrapped(mesh: MeshWriter, name: string, radius: number, [low, high]: readonly [number, number], z: number): void {
  const pieces = 8;
  const points = loop(radius, 0.35 * Math.PI, 0.65 * Math.PI, pieces, (c, s) => [c, 0, z + s]);
  // Drawn as narrow upright strips.
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [points[i]!, points[i + 1]!];
    const turn = (Math.atan2((a[0] + b[0]) / 2, (a[2] + b[2]) / 2 - z) * 180) / Math.PI;
    mesh.within(standing([(a[0] + b[0]) / 2, (low + high) / 2, (a[2] + b[2]) / 2], turn), () =>
      sign(mesh, name, [Math.hypot(a[0] - b[0], a[2] - b[2]), high - low], { out: 0.0004, part: [1 - (i + 1) / pieces, 1 - i / pieces] }),
    );
  }
}
