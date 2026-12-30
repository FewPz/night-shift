import { CLOSET_SIZE } from "@night-shift/shared/map";
import { type Finish, PARTS } from "../finishes";
import { LEAF, SHEET, THICK } from "../leaves";
import type { MeshWriter, Vec3 } from "../mesh";
import { box, cylinder, tube } from "../shapes";
import { niche } from "./storage";

// The steel cupboards that survivors hide in. Nothing else in the building has their colour, so that they are known from
// far away. Their two leaves are drawn on their own, because they open during a match. At the height of the eyes they have
// slits: whoever is inside can see out, and nobody can see in.

const STEEL: Finish = { layer: "paintedMetal", color: "#4f7a72", rough: 1.05, wear: 1.25 };
const INSIDE: Finish = { layer: "paintedMetal", color: "#28322f", rough: 1.25 };
const PLATE: Finish = { layer: "plastic", color: "#c3c0b2", rough: 1.1, wear: 1.2 };

const { width: W, height: H, depth: D } = CLOSET_SIZE;
/** How high its foot is, and how high a leaf is. */
const FOOT = 0.075;
const TALL = H - FOOT - 2 * SHEET;
/** The slits, from the lowest to the highest, above the floor. */
const SLITS = { low: 1.3, high: 1.64, count: 9, edge: 0.065 };

/** All of a closet but its leaves. */
export function closetBody(mesh: MeshWriter, variant: number): void {
  const [x, back, front] = [W / 2, -D / 2, D / 2];
  box(mesh, PARTS.skirting, [-x + 0.02, 0, back + 0.02], [x - 0.02, FOOT, front - 0.035], { skip: ["top", "bottom"] });
  box(mesh, STEEL, [-x, FOOT, back], [x, H, front], { soft: 0.004, step: 0.5, skip: ["front"] });
  niche(mesh, INSIDE, [-x + SHEET, x - SHEET], [FOOT + SHEET, H - SHEET], [back + SHEET, front]);
  for (const way of [-1, 1]) box(mesh, STEEL, [Math.min(way * x, way * (x - SHEET)), FOOT, front - 0.001], [Math.max(way * x, way * (x - SHEET)), H, front], { skip: ["back"], step: 0.5 });
  for (const y of [FOOT, H - SHEET]) box(mesh, STEEL, [-x + SHEET, y, front - 0.001], [x - SHEET, y + SHEET, front], { skip: ["back"] });
  // A rail with what is left on it, above the head of whoever stands in there.
  tube(mesh, PARTS.steel, [[-x + SHEET, 1.84, -0.06], [x - SHEET, 1.84, -0.06]], 0.011, { sides: 7, caps: false });
  for (const at of variant === 1 ? [-0.31, 0.33] : [-0.34, -0.29, 0.3]) {
    tube(mesh, PARTS.blackSteel, [[at, 1.852, -0.06], [at, 1.81, -0.06], [at + 0.01, 1.78, -0.2], [at + 0.01, 1.77, 0.08], [at, 1.81, -0.06]], 0.0025, { sides: 4, caps: false });
  }
  for (const side of [-1, 1]) for (const y of [0.32, 1.05, 1.76]) cylinder(mesh, PARTS.steel, [side * (x - SHEET), y, front - 0.004], 0.007, 0.07, 7);
}

/** One of its leaves, from its hinge to the side that `hand` tells. The hinge stands on the floor. */
export function closetLeaf(mesh: MeshWriter, hand: 1 | -1): void {
  const { width } = LEAF;
  const bottom = FOOT + SHEET + 0.002;
  const top = bottom + TALL - 0.004;
  const part = (x0: number, x1: number, y0: number, y1: number, finish = STEEL, z: readonly [number, number] = [0, THICK]) =>
    box(mesh, finish, [Math.min(hand * x0, hand * x1), y0, z[0]], [Math.max(hand * x0, hand * x1), y1, z[1]], { soft: 0.0025, step: 0.45 });
  const { low, high, count, edge } = SLITS;
  part(0, width, bottom, low);
  part(0, width, high, top);
  part(0, edge, low, high);
  part(width - edge, width, low, high);
  // Slats that slope down to the outside.
  const [length, pitch] = [width - 2 * edge, (high - low) / count];
  const [c, s] = [Math.cos(0.5), Math.sin(0.5)];
  for (let i = 0; i < count; i++) {
    const at: Vec3 = [hand * (edge + length / 2), low + (i + 0.5) * pitch, THICK / 2];
    mesh.within({ x: [1, 0, 0], y: [0, c, s], z: [0, -s, c], at }, () => box(mesh, STEEL, [-length / 2, -0.0012, -0.0115], [length / 2, 0.0012, 0.0115], { step: 0.3 }));
  }
  // Pressed panels below, and more slits near the foot.
  part(0.05, width - 0.05, 0.36, 1.2, STEEL, [THICK, THICK + 0.003]);
  for (let i = 0; i < 5; i++) part(0.1, width - 0.1, 0.16 + i * 0.034, 0.17 + i * 0.034, PARTS.blackPlastic, [THICK, THICK + 0.0008]);
  if (hand > 0) {
    part(width - 0.055, width - 0.03, 0.98, 1.14, PARTS.steel, [THICK + 0.022, THICK + 0.032]);
    for (const y of [0.995, 1.115]) part(width - 0.051, width - 0.034, y, y + 0.012, PARTS.steel, [THICK, THICK + 0.024]);
  } else part(0.12, 0.3, 1.7, 1.78, PLATE, [THICK, THICK + 0.002]);
}
