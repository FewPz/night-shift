import { type Finish, PARTS } from "../finishes";
import { leaning, type MeshWriter, standing, type Vec3 } from "../mesh";
import { box } from "../shapes";
import { type Draw, fallen, papers, pile } from "./disorder";
import type { Models } from "./index";
import { BIG, coil, FLAT, oldComputer, OPEN, SMALL } from "./storage";
import { BLACK_OFFICE, classroom, foldTable, SEAT_TOP, studyDesk, tower, upturned } from "./tables";

// What the faculty does not need any more and never threw away. It was carried to the landing of the stairs, and then
// piled up higher and higher.

const GLASS_FACE: Finish = { layer: "plastic", color: "#141816", rough: 0.3, wear: 1.4 };
const YELLOWED: Finish = { layer: "plastic", color: "#a39c86", rough: 1.1 };

/** A screen from the time when they were as deep as they were wide. */
const oldScreen: Draw = (mesh) => {
  box(mesh, YELLOWED, [-0.12, 0, -0.14], [0.12, 0.03, 0.1], { soft: 0.01 });
  box(mesh, YELLOWED, [-0.195, 0.03, 0.02], [0.195, 0.37, 0.18], { soft: 0.014 });
  box(mesh, YELLOWED, [-0.15, 0.06, -0.21], [0.15, 0.32, 0.02], { soft: 0.02, skip: ["front"] });
  box(mesh, GLASS_FACE, [-0.155, 0.085, 0.18], [0.155, 0.335, 0.1835], { soft: 0.006, skip: ["back"] });
};

const put = (mesh: MeshWriter, draw: Draw, at: Vec3, turn = 0): void => mesh.within(standing(at, turn), () => draw(mesh));
/** So many of the same on top of each other, none of them quite straight. */
function stack(mesh: MeshWriter, random: () => number, draw: Draw, [x, y, z]: Vec3, high: number, count: number, turn = 0): void {
  for (let i = 0; i < count; i++) put(mesh, draw, [x + (random() - 0.5) * 0.05, y + i * high, z + (random() - 0.5) * 0.04], turn + (random() - 0.5) * 12);
}
/** Upside down, on its own top. */
const onItsHead = (mesh: MeshWriter, draw: Draw, [x, y, z]: Vec3, high: number, turn: number): void =>
  mesh.within(standing([x, y, z], turn), () => mesh.within({ x: [1, 0, 0], y: [0, -1, 0], z: [0, 0, -1], at: [0, high, 0] }, () => draw(mesh)));

const RED_WOOD: Finish = { layer: "wainscot", color: "#7c3a28", rough: 0.75 };

export const heaps: Models = {
  // It came out of the office of somebody important, and is too heavy for anybody to carry any further.
  longDesk: {
    build(mesh, random) {
      const [w, h, d] = [1.05, 0.78, 0.375];
      box(mesh, RED_WOOD, [-w, h - 0.045, -d], [w, h, d], { soft: 0.008, step: 0.5 });
      box(mesh, RED_WOOD, [-w + 0.05, 0.07, -d + 0.05], [w - 0.05, h - 0.045, d - 0.05], { skip: ["top", "bottom"], step: 0.5 });
      box(mesh, RED_WOOD, [-w + 0.02, 0, -d + 0.02], [w - 0.02, 0.07, d - 0.02], { soft: 0.006, skip: ["top"], step: 0.5 });
      // Frames on its front, and posts between them.
      for (let i = 0; i < 4; i++) {
        const x = -w + 0.08 + i * 0.48;
        box(mesh, RED_WOOD, [x + 0.045, 0.14, d - 0.05], [x + 0.415, h - 0.11, d - 0.036], { soft: 0.008, skip: ["back"], step: 0.4 });
        box(mesh, RED_WOOD, [x + 0.1, 0.2, d - 0.036], [x + 0.36, h - 0.17, d - 0.026], { soft: 0.006, skip: ["back"], step: 0.4 });
      }
      for (let i = 0; i < 5; i++) box(mesh, RED_WOOD, [-w + 0.055 + i * 0.4775, 0.07, d - 0.05], [-w + 0.095 + i * 0.4775, h - 0.045, d - 0.03], { soft: 0.004, skip: ["back"], step: 0.4 });
      put(mesh, FLAT, [-0.62, h, -0.02], 8);
      put(mesh, oldComputer, [0.42, h, -0.03], -6);
      put(mesh, oldScreen, [0.42, h + 0.132, -0.02], 14);
      papers(mesh, random, [-0.05, h, 0.05], 4, 0.2);
    },
  },

  heap: {
    variants: 3,
    build(mesh, random, variant = 0) {
      const [big, flat, computer] = [0.342, 0.222, 0.132];
      if (variant === 0) {
        // Boxes along the back, with chairs thrown on top, and a table that leans on its side in front of them.
        for (const [x, count] of [[-0.82, 3], [-0.32, 3], [0.18, 2]] as const) stack(mesh, random, BIG, [x, 0, -0.53], big, count);
        stack(mesh, random, oldComputer, [0.76, 0, -0.5], computer, 5, 90);
        put(mesh, oldScreen, [0.76, 5 * computer, -0.48], 24);
        put(mesh, OPEN, [0.2, 2 * big, -0.52], -14);
        upturned(mesh, classroom, [-0.58, -0.32], 3 * big, SEAT_TOP.classroom, 1, 5);
        fallen(mesh, foldTable, { front: 90 }, [-0.1, 0, 0.06], 3);
        stack(mesh, random, FLAT, [0.78, 0, 0.12], flat, 3);
        put(mesh, SMALL, [0.78, 3 * flat, 0.1], 22);
        fallen(mesh, classroom, { right: -92 }, [-0.62, 0, 0.55], 24);
        put(mesh, tower, [0.3, 0, 0.56], 38);
        coil(mesh, random, [0.02, 0, 0.6], 0.13);
      } else if (variant === 1) {
        // A desk on its head on top of another one, and what fits around them.
        put(mesh, studyDesk, [-0.3, 0, -0.46], 2);
        onItsHead(mesh, studyDesk, [-0.27, 0.745, -0.44], 0.745, -3);
        stack(mesh, random, BIG, [-0.62, 0, -0.4], big, 2);
        stack(mesh, random, FLAT, [0.02, 0, -0.42], flat, 3);
        stack(mesh, random, BIG, [0.8, 0, -0.52], big, 4);
        fallen(mesh, BLACK_OFFICE, { right: 92, front: 6 }, [-0.62, 0, 0.42], 150);
        stack(mesh, random, tower, [0.84, 0, 0.12], 0.402, 2, 8);
        put(mesh, oldScreen, [0.42, 0, 0.32], -32);
        put(mesh, oldScreen, [0.8, 0.804, 0.1], 12);
        fallen(mesh, OPEN, { front: 95 }, [0.1, 0, 0.55], 20);
        // The door of a cupboard that is not here.
        mesh.within(leaning([-0.94, 0, -0.02], 90, -11), () => box(mesh, PARTS.creamSteel, [-0.42, 0.004, -0.01], [0.42, 1.42, 0.01], { soft: 0.003, step: 0.5 }));
      } else {
        // Nothing but boxes: some gave way under those above them.
        for (const [x, z, count] of [[-0.84, -0.54, 4], [-0.36, -0.52, 4], [0.14, -0.55, 3], [0.64, -0.52, 4], [-0.82, -0.08, 3], [-0.32, -0.06, 2], [0.7, -0.06, 2]] as const) stack(mesh, random, BIG, [x, 0, z], big, count);
        put(mesh, OPEN, [0.14, 3 * big, -0.54], 9);
        put(mesh, SMALL, [-0.3, 2 * big, -0.08], -24);
        stack(mesh, random, FLAT, [0.7, 2 * big, -0.04], flat, 2);
        stack(mesh, random, FLAT, [0.2, 0, -0.04], flat, 2, 90);
        fallen(mesh, OPEN, { right: 95 }, [-0.72, 0, 0.5], -18);
        put(mesh, FLAT, [-0.18, 0, 0.5], 14);
        upturned(mesh, classroom, [0.62, 0.18], 2 * big + 2 * flat, SEAT_TOP.classroom, 1, -8);
        put(mesh, tower, [0.62, 0, 0.5], -16);
        pile(mesh, random, [-0.18, flat, 0.5], 4);
      }
      papers(mesh, random, [0.2, 0, 0.6], 5, 0.5);
    },
  },
};
