import { type Finish, PARTS } from "../finishes";
import { leaning, type MeshWriter, standing, type Vec3 } from "../mesh";
import { box, cushion, cylinder, shell, tube } from "../shapes";
import type { Models } from "./index";

const RED: Finish = { layer: "plastic", color: "#a3241f", rough: 0.9 };
const BLACK_LEATHER: Finish = { layer: "leather", color: "#1b1a1a", rough: 0.85 };
const ORANGE_LEATHER: Finish = { layer: "leather", color: "#c9622a", rough: 0.95 };

/** Outline of a moulded seat from its front edge to the top of its back. */
const SEAT: readonly (readonly [z: number, y: number])[] = [
  [0.225, 0.425], [0.205, 0.44], [0.13, 0.441], [0.02, 0.43], [-0.09, 0.42], [-0.15, 0.427], [-0.187, 0.455],
  [-0.208, 0.51], [-0.223, 0.6], [-0.24, 0.7], [-0.257, 0.785], [-0.268, 0.81],
];

/** A stacking chair with a plastic seat on chrome legs. */
export function shellChair(mesh: MeshWriter, seat: Finish, legs: Finish = PARTS.chrome): void {
  shell(mesh, seat, SEAT, 0.44, 0.007, 0.022);
  for (const side of [-1, 1]) {
    const x = side * 0.185;
    tube(mesh, legs, [[side * 0.23, 0, 0.21], [x, 0.385, 0.165], [x, 0.412, 0.13], [x, 0.408, -0.1], [x, 0.38, -0.15], [side * 0.225, 0, -0.24]], 0.0095);
    for (const z of [0.21, -0.24]) cylinder(mesh, PARTS.rubber, [side * (z > 0 ? 0.23 : 0.225), 0, z], 0.013, 0.022, 8);
  }
  for (const z of [0.12, -0.09]) tube(mesh, legs, [[-0.185, 0.405, z], [0.185, 0.405, z]], 0.008, { sides: 6 });
}

/** Chairs around a table, each left the way its last guest got up. */
export function chairsAround(
  mesh: MeshWriter,
  random: () => number,
  spots: readonly (readonly [x: number, z: number, turn: number])[],
  chair: (mesh: MeshWriter) => void,
  { shift = 0.07, turn: twist = 14 }: { shift?: number; turn?: number } = {},
): void {
  for (const [x, z, turn] of spots) {
    const angle = ((turn + 0) * Math.PI) / 180;
    // Pulled out a little, away from the table.
    const out = random() * shift;
    const side = (random() - 0.5) * shift;
    const at: Vec3 = [x - Math.sin(angle) * out + Math.cos(angle) * side, 0, z - Math.cos(angle) * out - Math.sin(angle) * side];
    mesh.within(standing(at, turn + (random() - 0.5) * 2 * twist), () => chair(mesh));
  }
}

/** The middle and the direction of a cushion, with a seam around it. */
function seam(mesh: MeshWriter, finish: Finish, [x0, , z0]: Vec3, [x1, y, z1]: Vec3): void {
  const r = 0.035;
  tube(
    mesh, finish,
    [[x0 + r, y, z0], [x1 - r, y, z0], [x1, y, z0 + r], [x1, y, z1 - r], [x1 - r, y, z1], [x0 + r, y, z1], [x0, y, z1 - r], [x0, y, z0 + r], [x0 + r, y, z0]],
    0.0045, { sides: 6, caps: false },
  );
}

export const seating: Models = {
  linkedChairs: {
    variants: 3,
    build(mesh, random) {
      box(mesh, PARTS.blackSteel, [-1.1, 0.335, -0.06], [1.1, 0.385, 0.0], { soft: 0.004, step: 0.6 });
      for (const x of [-0.78, 0.78]) {
        box(mesh, PARTS.chrome, [x - 0.022, 0.05, -0.05], [x + 0.022, 0.335, -0.01], { soft: 0.004 });
        tube(mesh, PARTS.chrome, [[x, 0.02, 0.27], [x, 0.045, 0.2], [x, 0.055, -0.03], [x, 0.045, -0.24], [x, 0.02, -0.29]], 0.018, { sides: 10 });
        for (const z of [0.265, -0.285]) cylinder(mesh, PARTS.rubber, [x, 0, z], 0.022, 0.018, 10);
      }
      for (let i = 0; i < 4; i++) {
        const x = -0.84 + i * 0.56;
        // Years of leaning back have bent some of the seats.
        mesh.within(leaning([x, -0.005, -0.03], 0, (random() - 0.6) * 1.8), () => {
          shell(mesh, PARTS.blackPlastic, SEAT, 0.49, 0.008, 0.026);
          for (const side of [-0.09, 0.09]) box(mesh, PARTS.blackSteel, [side - 0.015, 0.385, -0.14], [side + 0.015, 0.422, 0.1], { soft: 0.003 });
        });
      }
      for (const x of [-1.125, 1.125]) {
        tube(mesh, PARTS.chrome, [[x, 0.36, -0.03], [x, 0.36, 0.15], [x, 0.4, 0.185], [x, 0.6, 0.185], [x, 0.635, 0.15], [x, 0.635, -0.17], [x, 0.6, -0.205]], 0.011);
        box(mesh, PARTS.blackPlastic, [x - 0.026, 0.636, -0.16], [x + 0.026, 0.662, 0.16], { soft: 0.01 });
      }
    },
  },

  sofa: {
    build(mesh) {
      for (const [x, z] of [[-0.76, 0.3], [0.76, 0.3], [-0.76, -0.31], [0.76, -0.31]] as const) cylinder(mesh, PARTS.chrome, [x, 0, z], 0.022, 0.1, 12);
      box(mesh, BLACK_LEATHER, [-0.82, 0.09, -0.36], [0.82, 0.24, 0.36], { soft: 0.015 });
      for (const side of [-1, 1]) {
        const [a, b] = side < 0 ? [-0.85, -0.69] : [0.69, 0.85];
        cushion(mesh, BLACK_LEATHER, [a, 0.1, -0.38], [b, 0.6, 0.39], { round: 0.045, puff: 0.01 });
        const x = side * 0.34;
        cushion(mesh, BLACK_LEATHER, [x - 0.343, 0.23, -0.2], [x + 0.343, 0.44, 0.4], { round: 0.045, puff: 0.022 });
        seam(mesh, BLACK_LEATHER, [x - 0.343, 0, -0.2], [x + 0.343, 0.4, 0.4]);
        mesh.within(leaning([x, 0.42, -0.2], 0, -7), () =>
          cushion(mesh, BLACK_LEATHER, [-0.34, 0, -0.1], [0.34, 0.36, 0.09], { round: 0.05, puff: 0.025 }),
        );
      }
      cushion(mesh, BLACK_LEATHER, [-0.7, 0.1, -0.4], [0.7, 0.7, -0.27], { round: 0.04, puff: 0.004 });
    },
  },

  ottoman: {
    build(mesh) {
      for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]] as const) cylinder(mesh, PARTS.blackPlastic, [x, 0, z], 0.025, 0.05, 10);
      cushion(mesh, ORANGE_LEATHER, [-0.29, 0.045, -0.29], [0.29, 0.42, 0.29], { round: 0.035, puff: 0.012 });
      seam(mesh, ORANGE_LEATHER, [-0.292, 0, -0.292], [0.292, 0.385, 0.292]);
    },
  },

  redTable: {
    variants: 3,
    build(mesh, random) {
      box(mesh, { layer: "plastic", color: "#dfdfda", rough: 0.75 }, [-0.4, 0.715, -0.4], [0.4, 0.74, 0.4], { soft: 0.008, step: 0.27 });
      box(mesh, PARTS.blackPlastic, [-0.402, 0.717, -0.402], [0.402, 0.735, 0.402], { soft: 0.004, skip: ["top", "bottom"] });
      cylinder(mesh, PARTS.chrome, [0, 0.03, 0], 0.03, 0.685, 16);
      for (let i = 0; i < 4; i++) {
        mesh.within(standing([0, 0, 0], 45 + i * 90), () => {
          tube(mesh, PARTS.chrome, [[0, 0.05, 0.02], [0, 0.038, 0.2], [0, 0.022, 0.37]], 0.017, { sides: 8 });
          cylinder(mesh, PARTS.rubber, [0, 0, 0.36], 0.02, 0.012, 10);
          tube(mesh, PARTS.chrome, [[0, 0.7, 0.02], [0, 0.706, 0.3]], 0.012, { sides: 6 });
        });
      }
      const spots = [[0, 0.62, 180], [0, -0.62, 0], [0.62, 0, 270], [-0.62, 0, 90]] as const;
      chairsAround(mesh, random, spots, (part) => shellChair(part, RED));
    },
  },
};
