import { type Finish, PARTS } from "../finishes";
import { leaning, type MeshWriter, standing, type Vec3 } from "../mesh";
import { box, cushion, cylinder, shell, tube } from "../shapes";
import { type Draw, fallen, papers } from "./disorder";
import type { Models } from "./index";

const RED: Finish = { layer: "plastic", color: "#7d2824", rough: 1.1 };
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

/** Four seats on one beam. The one that is `missing` has been torn off. */
const linked = (missing?: number): ((mesh: MeshWriter, random?: () => number) => void) => (mesh, random = () => 0.5) => {
  box(mesh, PARTS.blackSteel, [-1.1, 0.335, -0.06], [1.1, 0.385, 0.0], { soft: 0.004, step: 0.6 });
  for (const x of [-0.78, 0.78]) {
    box(mesh, PARTS.chrome, [x - 0.022, 0.05, -0.05], [x + 0.022, 0.335, -0.01], { soft: 0.004 });
    tube(mesh, PARTS.chrome, [[x, 0.02, 0.27], [x, 0.045, 0.2], [x, 0.055, -0.03], [x, 0.045, -0.24], [x, 0.02, -0.29]], 0.018, { sides: 10 });
    for (const z of [0.265, -0.285]) cylinder(mesh, PARTS.rubber, [x, 0, z], 0.022, 0.018, 10);
  }
  for (let i = 0; i < 4; i++) {
    if (i === missing) continue;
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
};
const [WHOLE, TORN] = [linked(), linked(2)];
const overturned: Draw = (mesh) => WHOLE(mesh);
const looseSeat: Draw = (mesh) => shell(mesh, PARTS.blackPlastic, SEAT, 0.49, 0.008, 0.026);

/** One of the two seat cushions, around its own middle. */
const seatCushion: Draw = (mesh) => {
  cushion(mesh, BLACK_LEATHER, [-0.343, 0, -0.3], [0.343, 0.21, 0.3], { round: 0.045, puff: 0.022 });
  seam(mesh, BLACK_LEATHER, [-0.343, 0, -0.3], [0.343, 0.17, 0.3]);
};
const ottoman: Draw = (mesh) => {
  for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]] as const) cylinder(mesh, PARTS.blackPlastic, [x, 0, z], 0.025, 0.05, 10);
  cushion(mesh, ORANGE_LEATHER, [-0.29, 0.045, -0.29], [0.29, 0.42, 0.29], { round: 0.035, puff: 0.012 });
  seam(mesh, ORANGE_LEATHER, [-0.292, 0, -0.292], [0.292, 0.385, 0.292]);
};
const redShell: Draw = (mesh) => shellChair(mesh, RED);
/** A square top on one post. */
const smallTable: Draw = (mesh) => {
  box(mesh, { layer: "plastic", color: "#c9c9c2", rough: 0.85, wear: 1.3 }, [-0.4, 0.715, -0.4], [0.4, 0.74, 0.4], { soft: 0.008, step: 0.27 });
  box(mesh, PARTS.blackPlastic, [-0.402, 0.717, -0.402], [0.402, 0.735, 0.402], { soft: 0.004, skip: ["top", "bottom"] });
  cylinder(mesh, PARTS.chrome, [0, 0.03, 0], 0.03, 0.685, 16);
  for (let i = 0; i < 4; i++) {
    mesh.within(standing([0, 0, 0], 45 + i * 90), () => {
      tube(mesh, PARTS.chrome, [[0, 0.05, 0.02], [0, 0.038, 0.2], [0, 0.022, 0.37]], 0.017, { sides: 8 });
      cylinder(mesh, PARTS.rubber, [0, 0, 0.36], 0.02, 0.012, 10);
      tube(mesh, PARTS.chrome, [[0, 0.7, 0.02], [0, 0.706, 0.3]], 0.012, { sides: 6 });
    });
  }
};

export const seating: Models = {
  linkedChairs: {
    variants: 3,
    build(mesh, random) {
      if (random() < 0.6) return WHOLE(mesh, random);
      TORN(mesh, random);
      fallen(mesh, looseSeat, { front: -60 }, [0.42, 0, 0.62], 38);
    },
    odd: [
      // Two of those along the glass were pushed over.
      { at: [28, 15.35], build: (mesh) => fallen(mesh, overturned, { front: 95 }, [0.05, 0, 0.12], 7) },
      { at: [31.75, 22.05], build: (mesh) => fallen(mesh, overturned, { front: -96 }, [0, 0, 0.1], -5) },
    ],
  },

  sofa: {
    variants: 2,
    build(mesh, random) {
      // One of them has been searched: a cushion lies in front of it.
      const torn = random() < 0.5;
      for (const [x, z] of [[-0.76, 0.3], [0.76, 0.3], [-0.76, -0.31], [0.76, -0.31]] as const) cylinder(mesh, PARTS.chrome, [x, 0, z], 0.022, 0.1, 12);
      box(mesh, BLACK_LEATHER, [-0.82, 0.09, -0.36], [0.82, 0.24, 0.36], { soft: 0.015 });
      for (const side of [-1, 1]) {
        const [a, b] = side < 0 ? [-0.85, -0.69] : [0.69, 0.85];
        cushion(mesh, BLACK_LEATHER, [a, 0.1, -0.38], [b, 0.6, 0.39], { round: 0.045, puff: 0.01 });
        const x = side * 0.34;
        if (torn && side > 0) mesh.within(leaning([x + 0.12, 0.13, 0.66], 24, 0, 0), () => mesh.within({ x: [1, 0, 0], y: [0, 0.5, 0.866], z: [0, -0.866, 0.5], at: [0, 0.1, 0] }, () => seatCushion(mesh)));
        else {
          cushion(mesh, BLACK_LEATHER, [x - 0.343, 0.23, -0.2], [x + 0.343, 0.44, 0.4], { round: 0.045, puff: 0.022 });
          seam(mesh, BLACK_LEATHER, [x - 0.343, 0, -0.2], [x + 0.343, 0.4, 0.4]);
        }
        mesh.within(leaning([x, 0.42, -0.2], 0, -7), () =>
          cushion(mesh, BLACK_LEATHER, [-0.34, 0, -0.1], [0.34, 0.36, 0.09], { round: 0.05, puff: 0.025 }),
        );
      }
      cushion(mesh, BLACK_LEATHER, [-0.7, 0.1, -0.4], [0.7, 0.7, -0.27], { round: 0.04, puff: 0.004 });
    },
  },

  ottoman: {
    build: ottoman,
    odd: [{ at: [26.2, 20.5], build: (mesh) => fallen(mesh, ottoman, { right: 88 }, [0, 0, 0], 0) }],
  },

  redTable: {
    variants: 3,
    build(mesh, random) {
      smallTable(mesh);
      // Two chairs still stand at the table. The others fell over when somebody jumped up.
      const spots = [[0, 0.62, 180], [0, -0.62, 0], [0.62, 0, 270], [-0.62, 0, 90]] as const;
      const first = Math.floor(random() * 4);
      chairsAround(mesh, random, [spots[first]!, spots[(first + 1) % 4]!], redShell, { shift: 0.16, turn: 24 });
      for (const k of [2, 3]) {
        const [x, z, turn] = spots[(first + k) % 4]!;
        fallen(mesh, redShell, k === 2 ? { front: -96 } : { right: random() < 0.5 ? 92 : -92 }, [x * 1.25, 0, z * 1.25], turn + (random() - 0.5) * 50);
      }
      papers(mesh, random, [0.05, 0.741, -0.05], 3, 0.36);
    },
    odd: [{
      // Turned over completely.
      at: [29.6, 28.6],
      build(mesh, random) {
        fallen(mesh, smallTable, { front: 88 }, [0, 0, 0.1], 24);
        fallen(mesh, redShell, { right: 92 }, [0.72, 0, 0.42], 200);
        fallen(mesh, redShell, { front: 100 }, [-0.62, 0, -0.5], 70);
        mesh.within(standing([-0.72, 0, 0.55], 128), () => redShell(mesh));
        fallen(mesh, redShell, { front: -96 }, [0.42, 0, -0.78], 330);
        papers(mesh, random, [0, 0, 0.7], 6, 1.4);
      },
    }],
  },
};
