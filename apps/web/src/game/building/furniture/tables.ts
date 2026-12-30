import { type Finish, PARTS } from "../finishes";
import { leaning, type MeshWriter, type Placement, standing, type Vec2, type Vec3 } from "../mesh";
import { box, cylinder, lathe, shell, tube } from "../shapes";
import { randomFrom } from "../spaces";
import { cracks, type Draw, fallen, papers, pile, swung, type Tip } from "./disorder";
import type { Models } from "./index";

// Tables with everything that belongs to them. People sit on the south side and look north,
// towards the board, unless there are chairs on both sides.

const WHITE_TOP: Finish = { layer: "plastic", color: "#c6c5be", rough: 0.85 };
const EDGE: Finish = { layer: "rubber", color: "#2a2a2b" };
const DARK_WOOD: Finish = { layer: "walnut", color: "#4c3627", rough: 1.1 };
const LIGHT_WOOD: Finish = { layer: "veneer", color: "#ac9170", rough: 1.15 };
const LEATHER: Finish = { layer: "leather", color: "#1e1e1f", rough: 1.05 };
const BLACK_CLOTH: Finish = { layer: "linen", color: "#212226" };
const BLUE_CLOTH: Finish = { layer: "linen", color: "#36496a" };
const FELT: Finish = { layer: "linen", color: "#5b6a80" };
const SCREEN: Finish = { layer: "plastic", color: "#0d1012", rough: 0.35, wear: 1.2 };
const FILES = ["#8a7d5c", "#55644f", "#7c4a3c"].map((color): Finish => ({ layer: "linen", color, rough: 1.1 }));
const shellOf = (color: string): Finish => ({ layer: "plastic", color, rough: 1.05 });

/** A moulded seat from its front edge to the top of its back. */
const SEAT: readonly Vec2[] = [[0.22, 0.425], [0.19, 0.441], [0.05, 0.432], [-0.12, 0.421], [-0.19, 0.457], [-0.225, 0.6], [-0.26, 0.78], [-0.268, 0.81]];

/** A stacking chair: a plastic seat on four legs. */
const stacking = (seat: Finish, legs: Finish = PARTS.chrome): Draw => (mesh) => {
  shell(mesh, seat, SEAT, 0.44, 0.008, 0.02);
  for (const side of [-1, 1]) {
    tube(mesh, legs, [[side * 0.225, 0, 0.205], [side * 0.185, 0.408, 0.15], [side * 0.185, 0.402, -0.13], [side * 0.222, 0, -0.235]], 0.0095, { sides: 6 });
  }
  for (const z of [0.12, -0.1]) tube(mesh, legs, [[-0.185, 0.402, z], [0.185, 0.402, z]], 0.008, { sides: 5, caps: false });
};

/** Two pads on a frame of one bent tube, without back legs. */
const cantilever: Draw = (mesh) => {
  const line: readonly Vec2[] = [[0.79, -0.24], [0.5, -0.2], [0.44, -0.165], [0.43, 0.17], [0.4, 0.212], [0.05, 0.232], [0.0125, 0.195], [0.0125, -0.2]];
  const side = (x: number) => line.map(([y, z]): Vec3 => [x, y, z]);
  tube(mesh, PARTS.blackSteel, [...side(-0.2), [-0.165, 0.0125, -0.232], [0.165, 0.0125, -0.232], ...side(0.2).reverse()], 0.012, { sides: 6 });
  box(mesh, LEATHER, [-0.215, 0.44, -0.165], [0.215, 0.482, 0.222], { soft: 0.014 });
  mesh.within(leaning([0, 0.5, -0.197], 0, -8), () => box(mesh, LEATHER, [-0.215, 0, -0.012], [0.215, 0.315, 0.018], { soft: 0.012 }));
};

/** A classroom chair with cloth on its seat and back. */
export const classroom: Draw = (mesh) => {
  for (const x of [-0.2, 0.2]) {
    tube(mesh, PARTS.blackSteel, [[x * 1.08, 0, 0.2], [x, 0.415, 0.185], [x, 0.415, -0.2]], 0.0105, { sides: 6 });
    tube(mesh, PARTS.blackSteel, [[x * 1.08, 0, -0.255], [x, 0.42, -0.2], [x * 0.98, 0.83, -0.262]], 0.0105, { sides: 6 });
  }
  tube(mesh, PARTS.blackSteel, [[-0.2, 0.2, -0.228], [0.2, 0.2, -0.228]], 0.008, { sides: 5, caps: false });
  box(mesh, BLUE_CLOTH, [-0.22, 0.425, -0.205], [0.22, 0.468, 0.215], { soft: 0.014 });
  mesh.within(leaning([0, 0.52, -0.205], 0, -8.5), () => box(mesh, BLUE_CLOTH, [-0.21, 0, -0.012], [0.21, 0.31, 0.016], { soft: 0.01 }));
};

/** A swivel chair on five castors. */
const office = (cloth: Finish): Draw => (mesh) => {
  for (let i = 0; i < 5; i++) {
    mesh.within(standing([0, 0, 0], i * 72 + 18), () => {
      box(mesh, PARTS.blackPlastic, [-0.017, 0.062, 0.02], [0.017, 0.094, 0.285], { skip: ["back"] });
      mesh.within({ x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1], at: [0, 0.0275, 0.268] }, () =>
        lathe(mesh, PARTS.blackPlastic, [[0, -0.022], [0.027, -0.022], [0.027, 0.022], [0, 0.022]], { sides: 8 }),
      );
    });
  }
  lathe(mesh, PARTS.blackPlastic, [[0.045, 0.06], [0.04, 0.12], [0.027, 0.125], [0.027, 0.41]], { sides: 9 });
  box(mesh, PARTS.blackPlastic, [-0.1, 0.405, -0.13], [0.1, 0.43, 0.12]);
  box(mesh, cloth, [-0.24, 0.43, -0.2], [0.24, 0.5, 0.25], { soft: 0.025 });
  tube(mesh, PARTS.blackPlastic, [[0, 0.417, -0.1], [0, 0.42, -0.24], [0, 0.66, -0.262]], 0.016, { sides: 5, caps: false });
  shell(mesh, cloth, [[-0.205, 0.56], [-0.232, 0.66], [-0.246, 0.8], [-0.272, 0.955]], 0.45, 0.03, 0.03);
  for (const side of [-1, 1]) {
    tube(mesh, PARTS.blackPlastic, [[side * 0.18, 0.425, -0.02], [side * 0.285, 0.43, -0.02], [side * 0.285, 0.66, -0.02]], 0.013, { sides: 5, caps: false });
    box(mesh, PARTS.blackPlastic, [side * 0.285 - 0.03, 0.655, -0.14], [side * 0.285 + 0.03, 0.68, 0.11], { soft: 0.008 });
  }
};

const BLACK_SHELL = stacking(shellOf("#222224"));
const RED_SHELL = stacking(shellOf("#8f2f29"));
const BEIGE_SHELL = stacking(shellOf("#aea28b"));
export const BLACK_OFFICE = office(BLACK_CLOTH);
const BLUE_OFFICE = office(BLUE_CLOTH);
/** What stands in the computer rooms, one row in this colour and the next in the other. */
const LAB_OFFICE = [{ layer: "linen", color: "#26365e" }, { layer: "linen", color: "#1f6f66" }].map((cloth) => office(cloth as Finish)) as [Draw, Draw];

/** On its back, on its face and on its side. */
const BACK: Tip = { front: -96 };
const FACE: Tip = { front: 100 };
const LEFT: Tip = { right: -92 };
const RIGHT: Tip = { right: 92, front: 6 };

interface Seat {
  chair?: Draw;
  at: Vec2;
  /** Which way it faces: 0 is south, 180 looks at a table that lies to the north. */
  turn: number;
  /** It fell over. */
  tip?: Tip;
}

/** Chairs the way they were left behind. */
function seats(mesh: MeshWriter, random: () => number, usual: Draw, list: readonly Seat[]): void {
  for (const { chair = usual, at: [x, z], turn, tip } of list) {
    const off = () => random() - 0.5;
    if (tip) fallen(mesh, chair, tip, [x, 0, z], turn);
    else mesh.within(standing([x + off() * 0.05, 0, z + off() * 0.05], turn + off() * 18), () => chair(mesh));
  }
}

/** A chair that was put on a table upside down, with its back over the edge. `side` is the edge: 1 is the south. */
export function upturned(mesh: MeshWriter, chair: Draw, [x, edge]: Vec2, top: number, seat: number, side: 1 | -1, turn = 0): void {
  // Its back must clear the edge when the chair stands at an angle.
  const out = 0.23 * Math.abs(Math.sin((turn * Math.PI) / 180)) - 0.175;
  const place: Placement = { x: [1, 0, 0], y: [0, -1, 0], z: [0, 0, -1], at: [0, top + seat, out] };
  mesh.within(standing([x, 0, edge], (side > 0 ? 0 : 180) + turn), () => mesh.within(place, () => chair(mesh)));
}
/** Height of the highest part of each seat. */
export const SEAT_TOP = { cantilever: 0.482, classroom: 0.468, stacking: 0.457 };

/** A flat screen on its foot, looking south. */
const monitor: Draw = (mesh) => {
  box(mesh, PARTS.blackPlastic, [-0.12, 0, -0.09], [0.12, 0.012, 0.09], { soft: 0.004 });
  box(mesh, PARTS.blackPlastic, [-0.022, 0.012, -0.045], [0.022, 0.16, -0.022]);
  box(mesh, PARTS.blackPlastic, [-0.265, 0.095, -0.022], [0.265, 0.415, 0.02], { soft: 0.007 });
  mesh.grid(SCREEN, [-0.253, 0.11, 0.0206], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0.506], [0, 0.293]);
};
const brokenMonitor: Draw = (mesh) => {
  monitor(mesh);
  cracks(mesh, randomFrom(23), [0.07, 0.29, 0.0214], [-0.25, 0.25], [0.112, 0.4], 0.55);
};
export const keyboard: Draw = (mesh) => {
  box(mesh, PARTS.blackPlastic, [-0.22, 0, -0.065], [0.22, 0.016, 0.065], { soft: 0.004 });
  for (let i = 0; i < 4; i++) box(mesh, PARTS.skirting, [-0.21, 0.016, -0.053 + i * 0.027], [i === 3 ? 0.06 : 0.21, 0.021, -0.031 + i * 0.027], { skip: ["bottom"] });
};
const mouse: Draw = (mesh) => box(mesh, PARTS.blackPlastic, [-0.029, 0, -0.05], [0.029, 0.032, 0.05], { soft: 0.012 });
export const tower: Draw = (mesh) => {
  box(mesh, PARTS.blackSteel, [-0.09, 0, -0.2], [0.09, 0.4, 0.2], { soft: 0.004 });
  box(mesh, PARTS.blackPlastic, [-0.084, 0.01, 0.2], [0.084, 0.39, 0.208], { soft: 0.003, skip: ["back"] });
  box(mesh, PARTS.greyPlastic, [-0.07, 0.33, 0.208], [0.07, 0.365, 0.2095], { skip: ["back"] });
  box(mesh, PARTS.steel, [-0.012, 0.25, 0.208], [0.012, 0.274, 0.21], { skip: ["back"] });
};
const cup: Draw = (mesh) => lathe(mesh, PARTS.whitePlastic, [[0, 0], [0.028, 0], [0.039, 0.088], [0.036, 0.088], [0.026, 0.006], [0, 0.006]], { sides: 10 });

/** A keyboard that slid off the edge of a table and still hangs on its cable. */
function dangling(mesh: MeshWriter, [x, edge]: Vec2, top: number): void {
  const [length, z] = [0.24, edge + 0.014];
  tube(mesh, PARTS.rubber, [[x + 0.05, top + 0.004, edge - 0.32], [x - 0.04, top + 0.004, edge - 0.12], [x, top + 0.005, edge - 0.01], [x, top + 0.003, edge + 0.006], [x + 0.004, top - 0.02, z], [x, top - length, z]], 0.003, { sides: 4, caps: false });
  mesh.within({ x: [0.06, -0.998, 0], y: [0, 0, 1], z: [-0.998, -0.06, 0], at: [x, top - length - 0.215, z - 0.004] }, () => keyboard(mesh));
}

/** Four square legs, a little inside the corners of a top. */
function legs(mesh: MeshWriter, finish: Finish, [w, d]: Vec2, height: number, size = 0.04): void {
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const [cx, cz] = [x * (w / 2 - size / 2), z * (d / 2 - size / 2)];
      box(mesh, finish, [cx - size / 2, 0, cz - size / 2], [cx + size / 2, height, cz + size / 2], { soft: 0.003, skip: ["top"] });
    }
  }
}
/** Rails that join the legs below the top. */
function rails(mesh: MeshWriter, finish: Finish, [w, d]: Vec2, height: number): void {
  for (const z of [-1, 1]) box(mesh, finish, [-w / 2, height - 0.05, z * (d / 2 - 0.03) - 0.01], [w / 2, height, z * (d / 2 - 0.03) + 0.01], { skip: ["top"], step: 0.8 });
  for (const x of [-1, 1]) box(mesh, finish, [x * (w / 2 - 0.03) - 0.01, height - 0.05, -d / 2 + 0.04], [x * (w / 2 - 0.03) + 0.01, height, d / 2 - 0.04], { skip: ["top"] });
}

const darkTable: Draw = (mesh) => {
  box(mesh, DARK_WOOD, [-1.2, 0.725, -0.375], [1.2, 0.76, 0.375], { soft: 0.005, step: 0.42 });
  rails(mesh, PARTS.blackSteel, [2.2, 0.66], 0.725);
  legs(mesh, PARTS.blackSteel, [2.24, 0.68], 0.725, 0.045);
};

/** One end of a folding table: a bent tube with a bar. */
const foldingLeg: Draw = (mesh) => {
  tube(mesh, PARTS.blackSteel, [[0, 0, -0.25], [0, -0.68, -0.25], [0, -0.7, -0.23], [0, -0.7, 0.23], [0, -0.68, 0.25], [0, 0, 0.25]], 0.0125, { sides: 6, caps: false });
  tube(mesh, PARTS.blackSteel, [[0, -0.22, -0.25], [0, -0.22, 0.25]], 0.009, { sides: 5, caps: false });
};
const foldingTop: Draw = (mesh) => {
  box(mesh, WHITE_TOP, [-0.9, 0.712, -0.3], [0.9, 0.74, 0.3], { soft: 0.003, step: 0.45 });
  box(mesh, EDGE, [-0.902, 0.715, -0.302], [0.902, 0.737, 0.302], { skip: ["top", "bottom"], step: 2 });
  for (const z of [-0.27, 0.27]) box(mesh, PARTS.blackSteel, [-0.82, 0.68, z - 0.012], [0.82, 0.712, z + 0.012], { skip: ["top"], step: 0.9 });
};
export const foldTable: Draw = (mesh) => {
  foldingTop(mesh);
  for (const x of [-0.72, 0.72]) mesh.within(standing([x, 0.7125, 0]), () => foldingLeg(mesh));
};
/** The legs of its right end are folded away. */
const halfFolded: Draw = (mesh) => {
  foldingTop(mesh);
  mesh.within(standing([-0.72, 0.7125, 0]), () => foldingLeg(mesh));
  mesh.within({ x: [0, 1, 0], y: [1, 0, 0], z: [0, 0, -1], at: [0.72, 0.692, 0] }, () => foldingLeg(mesh));
};

/** Table with a shelf below it and a panel that hides the legs of whoever sits there. */
const deskOf = (w: number, d: number, top: Finish): Draw => (mesh) => {
  box(mesh, top, [-w / 2, 0.72, -d / 2], [w / 2, 0.745, d / 2], { soft: 0.004, step: 0.42 });
  box(mesh, EDGE, [-w / 2 - 0.001, 0.723, d / 2 - 0.01], [w / 2 + 0.001, 0.742, d / 2 + 0.0015], { skip: ["top", "bottom", "back"], step: 2 });
  for (const x of [-1, 1]) {
    const at = x * (w / 2 - 0.05);
    box(mesh, PARTS.greySteel, [at - 0.02, 0.03, -0.03], [at + 0.02, 0.72, 0.03], { soft: 0.004, skip: ["top"] });
    box(mesh, PARTS.greySteel, [at - 0.025, 0, -d / 2 + 0.03], [at + 0.025, 0.035, d / 2 - 0.02], { soft: 0.005 });
  }
};
const modesty = (w: number, d: number): Draw => (mesh) => box(mesh, WHITE_TOP, [-w / 2 + 0.08, 0.3, -d / 2 + 0.03], [w / 2 - 0.08, 0.7, -d / 2 + 0.045], { soft: 0.002, step: 0.6 });

const studyTop = deskOf(1.5, 0.6, WHITE_TOP);
export const studyDesk: Draw = (mesh) => {
  studyTop(mesh);
  modesty(1.5, 0.6)(mesh);
};
const lectureTop = deskOf(2.4, 0.45, WHITE_TOP);
const lecturePanel = modesty(2.4, 0.45);
const middleLeg: Draw = (mesh) => {
  box(mesh, PARTS.greySteel, [-0.02, 0.03, -0.03], [0.02, 0.72, 0.03], { soft: 0.004, skip: ["top"] });
  box(mesh, PARTS.greySteel, [-0.025, 0, -0.195], [0.025, 0.035, 0.205], { soft: 0.005 });
};

/** Drawers on castors. `out` is how far each of them stands open. */
function pedestal(mesh: MeshWriter, random: () => number, out: readonly number[]): void {
  box(mesh, PARTS.greySteel, [-0.2, 0.05, -0.26], [0.2, 0.62, 0.24], { soft: 0.004 });
  for (const [x, z] of [[-0.16, -0.2], [0.16, -0.2], [-0.16, 0.19], [0.16, 0.19]] as const) cylinder(mesh, PARTS.blackPlastic, [x, 0, z], 0.022, 0.05, 7);
  const rows = [0.06, 0.32, 0.47, 0.615];
  out.forEach((open, i) => {
    const [low, high] = [rows[2 - i]! + 0.004, rows[3 - i]! - 0.004];
    const z = 0.24 + open;
    box(mesh, PARTS.greySteel, [-0.196, low, z], [0.196, high, z + 0.018], { soft: 0.003 });
    box(mesh, PARTS.blackPlastic, [-0.05, high - 0.035, z + 0.018], [0.05, high - 0.022, z + 0.026]);
    if (open < 0.03) return;
    const inside = high - 0.04;
    for (const x of [-0.18, 0.18]) box(mesh, PARTS.greySteel, [x - 0.002, low + 0.01, 0.24], [x + 0.002, inside, z], { skip: ["back"] });
    box(mesh, PARTS.greySteel, [-0.18, low + 0.008, 0.24], [0.18, low + 0.012, z]);
    // What is left of its files.
    for (let behind = 0.262; behind < z - 0.012; behind += 0.014 + random() * 0.045) {
      const tall = inside - low - 0.018 - random() * 0.02;
      mesh.within(leaning([(random() - 0.5) * 0.03, low + 0.012, behind], 0, -6 - random() * 8), () =>
        box(mesh, FILES[Math.floor(random() * FILES.length)]!, [-0.145, 0, 0], [0.145, tall, 0.0025], { skip: ["bottom"] }),
      );
    }
  });
}

/** Partition, top and drawers of a desk in the office. */
function officeDesk(mesh: MeshWriter, random: () => number, out: readonly number[]): void {
  box(mesh, FELT, [-0.72, 0.36, -0.735], [0.72, 1.18, -0.705], { soft: 0.004, step: 0.42 });
  box(mesh, PARTS.aluminium, [-0.735, 0, -0.745], [0.735, 0.36, -0.695], { soft: 0.004, step: 0.8 });
  for (const x of [-0.7275, 0.7275]) box(mesh, PARTS.aluminium, [x - 0.0125, 0.36, -0.745], [x + 0.0125, 1.2, -0.695], { soft: 0.004 });
  box(mesh, PARTS.aluminium, [-0.715, 1.18, -0.745], [0.715, 1.2, -0.695], { soft: 0.004, step: 0.8 });
  mesh.within(standing([0, 0, -0.35]), () => deskOf(1.4, 0.68, WHITE_TOP)(mesh));
  mesh.within(standing([0.42, 0, -0.33]), () => pedestal(mesh, random, out));
}
const tray: Draw = (mesh) => {
  for (const y of [0, 0.075]) {
    box(mesh, PARTS.blackPlastic, [-0.125, y, -0.165], [0.125, y + 0.004, 0.165]);
    for (const x of [-0.125, 0.122]) box(mesh, PARTS.blackPlastic, [x, y, -0.165], [x + 0.003, y + 0.05, 0.165]);
  }
  for (const [x, z] of [[-0.12, -0.16], [0.12, -0.16]] as const) box(mesh, PARTS.steel, [x - 0.003, 0, z - 0.003], [x + 0.003, 0.08, z + 0.003]);
};

const at = (mesh: MeshWriter, place: Vec3, turn: number, draw: Draw): void => mesh.within(standing(place, turn), () => draw(mesh));

/** Desks with three computers. The dark channel along the back hides the cables. */
const pcDesk: Draw = (mesh) => {
  mesh.within(standing([0, 0, -0.275]), () => {
    deskOf(2.84, 0.64, WHITE_TOP)(mesh);
    middleLeg(mesh);
    box(mesh, WHITE_TOP, [-1.36, 0.36, -0.29], [1.36, 0.7, -0.275], { soft: 0.002, step: 0.6 });
    box(mesh, PARTS.blackPlastic, [-1.4, 0.745, -0.318], [1.4, 0.785, -0.262], { soft: 0.006, step: 0.9 });
  });
};

/** A trapezoid with its long side to the north, on four legs. */
const trapezoid: Draw = (mesh) => {
  const [low, high] = [0.72, 0.745];
  const rim: readonly Vec2[] = [[-0.89, 0.005], [0.89, 0.005], [0.5, 0.62], [-0.5, 0.62]];
  const face = (y: number, up: number) => {
    // Cut into strips, because light is stored at the corners.
    const corners = [0, 0.33, 0.66, 1].flatMap((t) =>
      [0, 0.25, 0.5, 0.75, 1].map((s) => {
        const half = 0.89 - 0.39 * t;
        const [x, z] = [-half + 2 * half * s, 0.005 + 0.615 * t];
        return { at: [x, y, z] as Vec3, normal: [0, up, 0] as Vec3, uv: [z, x] as Vec2 };
      }),
    );
    const triangles = [0, 1, 2].flatMap((j) => [0, 1, 2, 3].flatMap((i) => [j * 5 + i, j * 5 + i + 1, j * 5 + i + 6, j * 5 + i, j * 5 + i + 6, j * 5 + i + 5]));
    mesh.shape(LIGHT_WOOD, corners, triangles);
  };
  face(high, 1);
  face(low, -1);
  rim.forEach(([x0, z0], i) => {
    const [x1, z1] = rim[(i + 1) % 4]!;
    const length = Math.hypot(x1 - x0, z1 - z0);
    const normal: Vec3 = [(z1 - z0) / length, 0, -(x1 - x0) / length];
    mesh.shape(EDGE, ([[x0, low, z0], [x1, low, z1], [x1, high, z1], [x0, high, z0]] as const).map((point, k) => ({ at: point, normal, uv: [k % 3 === 0 ? 0 : length, point[1]] as Vec2 })), [0, 1, 2, 0, 2, 3]);
  });
  for (const [x, z] of [[-0.74, 0.06], [0.74, 0.06], [-0.43, 0.55], [0.43, 0.55]] as const) {
    tube(mesh, PARTS.greySteel, [[x, 0.004, z], [x, 0.72, z]], 0.02, { sides: 8 });
    cylinder(mesh, PARTS.blackPlastic, [x, 0, z], 0.026, 0.03, 8);
  }
  tube(mesh, PARTS.greySteel, [[-0.74, 0.69, 0.06], [0.74, 0.69, 0.06], [0.43, 0.69, 0.55], [-0.43, 0.69, 0.55], [-0.74, 0.69, 0.06]], 0.012, { sides: 5, caps: false });
};

const meetingTable: Draw = (mesh) => {
  box(mesh, DARK_WOOD, [-1.3, 0.715, -0.5], [1.3, 0.755, 0.5], { soft: 0.01, step: 0.4 });
  for (const x of [-0.85, 0.85]) {
    box(mesh, DARK_WOOD, [x - 0.03, 0.04, -0.3], [x + 0.03, 0.715, 0.3], { soft: 0.004, step: 0.5 });
    box(mesh, PARTS.blackSteel, [x - 0.045, 0, -0.38], [x + 0.045, 0.04, 0.38], { soft: 0.006 });
  }
  box(mesh, DARK_WOOD, [-0.82, 0.42, -0.015], [0.82, 0.7, 0.015], { step: 0.8 });
};

const creativeTable: Draw = (mesh) => {
  box(mesh, WHITE_TOP, [-1.4, 0.715, -0.35], [1.4, 0.745, 0.35], { soft: 0.004, step: 0.42 });
  rails(mesh, PARTS.whiteFrame, [2.6, 0.62], 0.715);
  legs(mesh, PARTS.whiteFrame, [2.66, 0.64], 0.715, 0.045);
};

/** Both sides of a long table. */
const around = (xs: readonly number[], z: number): Seat[] => [...xs.map((x): Seat => ({ at: [x, z], turn: 180 })), ...xs.map((x): Seat => ({ at: [x, -z], turn: 0 }))];

export const tables: Models = {
  darkTable: {
    variants: 4,
    build(mesh, random, variant = 0) {
      const all = around([-0.8, 0, 0.8], 0.63);
      if (variant === 3) {
        // Somebody turned it over, perhaps to hide behind it.
        fallen(mesh, darkTable, { front: 94 }, [0.02, 0, -0.22], 2);
        seats(mesh, random, cantilever, [{ at: [-0.72, 0.62], turn: 152 }, { at: [0.55, 0.62], turn: 96, tip: BACK }, { at: [-0.1, -0.78], turn: 8, tip: LEFT }]);
        return;
      }
      darkTable(mesh);
      if (variant === 0) {
        seats(mesh, random, cantilever, [...all.slice(0, 2), { at: [0.86, 0.7], turn: 138 }, all[3]!, all[5]!]);
        pile(mesh, random, [-0.5, 0.76, -0.05], 3);
        papers(mesh, random, [0.3, 0.76, 0.1], 4, 0.3);
      } else if (variant === 1) {
        seats(mesh, random, cantilever, [all[0]!, { at: [0.42, 0.72], turn: 84, tip: BACK }, ...all.slice(4), { at: [-0.72, -0.7], turn: 192, tip: LEFT }]);
        papers(mesh, random, [-0.2, 0.76, 0], 3, 0.5);
      } else {
        upturned(mesh, cantilever, [-0.8, 0.375], 0.76, SEAT_TOP.cantilever, 1, 3);
        upturned(mesh, cantilever, [0.1, -0.375], 0.76, SEAT_TOP.cantilever, -1, -5);
        seats(mesh, random, cantilever, [all[2]!, all[3]!, { at: [0.6, -0.74], turn: 268, tip: BACK }]);
      }
    },
  },

  foldTable: {
    variants: 3,
    build(mesh, random, variant = 0) {
      if (variant === 1) {
        fallen(mesh, halfFolded, { right: 20 }, [-0.02, 0, 0]);
        return;
      }
      if (variant === 2) {
        // Turned upside down.
        fallen(mesh, foldTable, { front: 178 }, [0, 0, 0], 4);
        return;
      }
      foldTable(mesh);
      pile(mesh, random, [-0.55, 0.74, 0.02], 4);
      papers(mesh, random, [0.2, 0.74, 0], 5, 0.35);
      fallen(mesh, cup, { right: 80 }, [0.62, 0.74, 0.08], 40);
    },
  },

  studyDesk: {
    variants: 4,
    build(mesh, random, variant = 0) {
      const usual: Seat[] = [{ at: [-0.38, 0.13], turn: 180 }, { at: [0.38, 0.13], turn: 180 }];
      if (variant === 3) {
        fallen(mesh, studyDesk, { front: 94 }, [0, 0, -0.16], 0);
        seats(mesh, random, BLACK_SHELL, [{ at: [0.12, 0.44], turn: 188, tip: RIGHT }]);
        return;
      }
      at(mesh, [0, 0, -0.42], 0, studyDesk);
      if (variant === 0) {
        seats(mesh, random, BLACK_SHELL, [usual[0]!, { at: [0.45, 0.28], turn: 142 }]);
        papers(mesh, random, [0.3, 0.745, -0.4], 4, 0.3);
      } else if (variant === 1) {
        seats(mesh, random, BLACK_SHELL, [{ at: [-0.3, 0.32], turn: 86, tip: BACK }, usual[1]!]);
      } else {
        upturned(mesh, BLACK_SHELL, [-0.36, -0.12], 0.745, SEAT_TOP.stacking, 1, 4);
        seats(mesh, random, BLACK_SHELL, [{ at: [0.3, 0.34], turn: 214, tip: LEFT }]);
      }
    },
  },

  officeDesk: {
    variants: 4,
    build(mesh, random, variant = 0) {
      const top = 0.745;
      officeDesk(mesh, random, [[0, 0, 0], [0, 0.16, 0], [0.24, 0.1, 0.2], [0, 0, 0.22]][variant]!);
      if (variant === 1) {
        fallen(mesh, brokenMonitor, { front: -82 }, [-0.12, top, -0.32], 12);
        seats(mesh, random, BLACK_OFFICE, [{ at: [-0.18, 0.38], turn: 78, tip: BACK }]);
        papers(mesh, random, [-0.45, top, -0.25], 5, 0.25);
      } else {
        at(mesh, [-0.14, top, -0.52], variant === 2 ? 34 : -6, monitor);
        seats(mesh, random, BLACK_OFFICE, [variant === 3 ? { at: [-0.14, 0.36], turn: 170, tip: LEFT } : { at: [-0.1, 0.36], turn: variant === 2 ? 40 : 205 }]);
        if (variant === 0) {
          at(mesh, [-0.14, top, -0.2], 4, keyboard);
          at(mesh, [0.16, top, -0.2], -8, mouse);
        } else dangling(mesh, [-0.2, -0.01], top);
        at(mesh, [0.5, top, -0.5], 8, tray);
        papers(mesh, random, [0.42, top, -0.2], 4, 0.2);
      }
      if (variant > 1) pile(mesh, random, [-0.56, top, -0.4], 4);
    },
  },

  lectureDesk: {
    variants: 5,
    build(mesh, random, variant = 0) {
      const usual = [-0.8, 0, 0.8].map((x): Seat => ({ at: [x, 0.14], turn: 180 }));
      mesh.within(standing([0, 0, -0.345]), () => {
        lectureTop(mesh);
        middleLeg(mesh);
        // In the last one the panel has come loose at one end.
        if (variant === 4) swung(mesh, [-1.08, 0.69, 0], 7.9, () => mesh.within(standing([1.08, -0.69, 0]), () => lecturePanel(mesh)));
        else lecturePanel(mesh);
      });
      if (variant === 0) seats(mesh, random, classroom, usual);
      else if (variant === 1) {
        seats(mesh, random, classroom, [usual[0]!, { at: [0.22, 0.24], turn: 88, tip: BACK }]);
        papers(mesh, random, [0.7, 0.745, -0.33], 4, 0.3);
      } else if (variant === 2) {
        upturned(mesh, classroom, [-0.78, -0.12], 0.745, SEAT_TOP.classroom, 1, -3);
        seats(mesh, random, classroom, [usual[1]!, { at: [0.86, 0.24], turn: 128 }]);
      } else if (variant === 3) {
        seats(mesh, random, classroom, [{ at: [-0.66, 0.22], turn: 12, tip: LEFT }, usual[2]!]);
        pile(mesh, random, [0.1, 0.745, -0.36], 2);
      } else {
        seats(mesh, random, classroom, [{ at: [-0.72, 0.26], turn: 230 }, { at: [0.5, 0.25], turn: 274, tip: FACE }]);
      }
    },
  },

  teacherDesk: {
    variants: 3,
    build(mesh, random, variant = 0) {
      const top = 0.745;
      box(mesh, WHITE_TOP, [-0.88, 0.72, -0.35], [0.88, top, 0.35], { soft: 0.004, step: 0.42 });
      for (const x of [-0.86, 0.86]) box(mesh, LIGHT_WOOD, [x - 0.012, 0, -0.33], [x + 0.012, 0.72, 0.33], { soft: 0.002, step: 0.4 });
      box(mesh, LIGHT_WOOD, [-0.848, 0.1, 0.3], [0.848, 0.72, 0.318], { soft: 0.002, step: 0.45 });
      mesh.within(standing([-0.5, 0, 0.0], 180), () => pedestal(mesh, random, variant === 1 ? [0, 0, 0.12] : [0, 0, 0]));
      // Cable cover that lies loose on top.
      box(mesh, PARTS.blackPlastic, [-0.2, top, 0.27], [0.7, top + 0.025, 0.33], { soft: 0.004 });
      if (variant === 0) {
        at(mesh, [0.22, top, 0.08], 172, monitor);
        at(mesh, [0.22, top, -0.2], 176, keyboard);
        papers(mesh, random, [-0.45, top, 0], 4, 0.3);
      } else if (variant === 1) {
        fallen(mesh, brokenMonitor, { front: -85 }, [0.16, top, -0.04], 104);
        fallen(mesh, cup, { right: 80 }, [-0.55, top, 0.1], 100);
      } else {
        at(mesh, [0.3, top, 0.05], 214, monitor);
        pile(mesh, random, [-0.5, top, 0.02], 5);
        mesh.within(standing([0, 0, 0], 180), () => dangling(mesh, [0.1, 0.35], top));
      }
    },
  },

  podium: {
    build(mesh) {
      const wood: Finish = { layer: "veneer", color: "#7d5434", rough: 1.1 };
      box(mesh, wood, [-0.27, 0.05, -0.2], [0.27, 0.92, 0.2], { soft: 0.004, step: 0.45 });
      box(mesh, PARTS.skirting, [-0.29, 0, -0.22], [0.29, 0.05, 0.22], { soft: 0.004 });
      box(mesh, wood, [-0.2, 0.22, 0.2], [0.2, 0.78, 0.21], { soft: 0.004 });
      // Whoever speaks stands on its north side, where the top is lower.
      const rise = 0.28 / 0.96;
      for (const x of [-1, 1]) {
        const corner = (z: number, y: number) => ({ at: [x * 0.27, y, z] as Vec3, normal: [x, 0, 0] as Vec3, uv: [z, -y] as Vec2 });
        mesh.shape(wood, [corner(-0.2, 0.92), corner(0.2, 0.92), corner(0.2, 0.982 + 0.2 * rise), corner(-0.2, 0.982 - 0.2 * rise)], [0, 1, 2, 0, 2, 3]);
      }
      mesh.grid(wood, [-0.27, 0.92, 0.2], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0.27, 0.54], [0, 0.062 + 0.2 * rise]);
      mesh.within({ x: [1, 0, 0], y: [0, 0.96, -0.28], z: [0, 0.28, 0.96], at: [0, 0.98, 0] }, () => {
        box(mesh, wood, [-0.32, 0, -0.24], [0.32, 0.025, 0.24], { soft: 0.004, step: 0.4 });
        box(mesh, wood, [-0.3, 0.025, -0.235], [0.3, 0.045, -0.22], { soft: 0.003 });
      });
      tube(mesh, PARTS.blackSteel, [[0.18, 1.03, 0.14], [0.18, 1.16, 0.12], [0.16, 1.24, 0.04], [0.13, 1.22, -0.06], [0.11, 1.15, -0.1]], 0.0055, { sides: 6 });
      mesh.within({ x: [1, 0, 0], y: [-0.25, -0.86, -0.44], z: [0, -0.46, 0.89], at: [0.11, 1.15, -0.1] }, () => lathe(mesh, PARTS.rubber, [[0.008, 0], [0.018, 0.012], [0.02, 0.045], [0, 0.06]], { sides: 9 }));
    },
  },

  pcRow: {
    variants: 5,
    build(mesh, random, variant = 0) {
      const top = 0.745;
      const xs = [-0.95, 0, 0.95] as const;
      pcDesk(mesh);
      const chairs: Seat[] = xs.map((x) => ({ at: [x + (random() - 0.5) * 0.1, 0.275], turn: 180 + (random() - 0.5) * 50 }));
      const screens = [true, true, true];
      const machines = xs.map((x) => x + 0.36);
      if (variant === 1) {
        chairs[1] = { at: [0.18, 0.32], turn: 80, tip: BACK };
        chairs.splice(2, 1);
        fallen(mesh, monitor, { front: 80 }, [xs[2], top, -0.26], 14);
        screens[2] = false;
      } else if (variant === 2) {
        chairs[0] = { at: [-1.0, 0.29], turn: 152 };
        chairs.splice(1, 1);
        screens[1] = false;
        // Its cable is all that is left.
        tube(mesh, PARTS.rubber, [[0.05, 0.786, -0.56], [0.02, 0.752, -0.42], [0.12, 0.749, -0.28], [-0.06, 0.749, -0.2], [-0.14, 0.749, -0.3]], 0.0035, { sides: 4 });
        dangling(mesh, [0.06, 0.045], top);
      } else if (variant === 3) {
        chairs[0] = { at: [-0.72, 0.33], turn: 186, tip: LEFT };
        chairs[2] = { at: [1.0, 0.385], turn: 14 };
        fallen(mesh, brokenMonitor, { front: -80 }, [xs[1], top, -0.235], -14);
        screens[1] = false;
      } else if (variant === 4) {
        chairs.splice(1, 1);
        screens[0] = false;
        machines.splice(1, 1);
        fallen(mesh, tower, { right: 95 }, [0.32, 0, 0.2], 24);
      }
      seats(mesh, random, LAB_OFFICE[random() < 0.5 ? 0 : 1], chairs);
      xs.forEach((x, i) => {
        if (!screens[i]) return;
        at(mesh, [x, top, -0.42], (random() - 0.5) * 30, random() < 0.2 ? brokenMonitor : monitor);
        if (random() < 0.8) at(mesh, [x - 0.02, top, -0.1], (random() - 0.5) * 24, keyboard);
        at(mesh, [x + 0.29, top, -0.08], random() * 60 - 30, mouse);
      });
      for (const x of machines) at(mesh, [Math.min(x, 1.24), 0, -0.3], 0, tower);
    },
  },

  meetingTable: {
    variants: 3,
    build(mesh, random, variant = 0) {
      const all = around([-0.85, 0, 0.85], 0.76);
      meetingTable(mesh);
      if (variant === 0) seats(mesh, random, BEIGE_SHELL, [all[0]!, all[1]!, { at: [0.75, 0.76], turn: 96, tip: BACK }, all[3]!, all[4]!, { at: [0.95, -0.74], turn: 326 }]);
      else if (variant === 1) {
        upturned(mesh, BEIGE_SHELL, [-0.85, 0.5], 0.755, SEAT_TOP.stacking, 1, 4);
        upturned(mesh, BEIGE_SHELL, [0, 0.5], 0.755, SEAT_TOP.stacking, 1, -3);
        seats(mesh, random, BEIGE_SHELL, [all[2]!, all[4]!, { at: [-0.62, -0.8], turn: 12, tip: LEFT }]);
      } else seats(mesh, random, BEIGE_SHELL, [all[0]!, { at: [0.2, 0.78], turn: 266, tip: BACK }, { at: [-0.2, -0.78], turn: 186, tip: RIGHT }, all[5]!]);
      papers(mesh, random, [0.2, 0.755, 0], 5, 0.7);
      fallen(mesh, cup, { right: 80 }, [-0.4, 0.755, 0.15], 200);
    },
  },

  projectTable: {
    variants: 4,
    build(mesh, random, variant = 0) {
      // Six places around a hexagon of two tables.
      const places: Seat[] = [
        { at: [0, 0.77], turn: 180 }, { at: [0.84, 0.45], turn: 237 }, { at: [0.84, -0.45], turn: 303 },
        { at: [0, -0.77], turn: 0 }, { at: [-0.84, -0.45], turn: 57 }, { at: [-0.84, 0.45], turn: 123 },
      ];
      const pick = (...list: readonly number[]) => list.map((i) => places[i]!);
      if (variant !== 2) mesh.within(standing([0, 0, 0], 180), () => trapezoid(mesh));
      trapezoid(mesh);
      if (variant === 0) seats(mesh, random, BLACK_OFFICE, [...pick(0, 2, 3), { at: [-0.84, 0.56], chair: BLUE_OFFICE, turn: 40 }]);
      else if (variant === 1) seats(mesh, random, BLUE_OFFICE, [...pick(1, 4), { at: [-0.17, 0.835], turn: 84, tip: BACK }, { at: [0.03, -0.72], chair: BLACK_OFFICE, turn: 28 }]);
      else if (variant === 2) {
        fallen(mesh, trapezoid, { front: -94 }, [0, 0, -0.45], 180);
        seats(mesh, random, BLACK_OFFICE, [places[1]!, { at: [-0.68, 0.76], turn: 196, tip: LEFT }]);
      } else seats(mesh, random, BLACK_OFFICE, [...pick(0, 4), { at: [0.66, -0.76], turn: 6, chair: BLUE_OFFICE, tip: RIGHT }]);
      papers(mesh, random, [0.1, 0.745, 0.25], 4, 0.4);
      if (variant === 1) pile(mesh, random, [-0.3, 0.745, -0.2], 3);
    },
  },

  creativeTable: {
    variants: 3,
    build(mesh, random, variant = 0) {
      const all = around([-0.95, 0, 0.95], 0.5).map((seat, i): Seat => ({ ...seat, chair: i % 2 === 0 ? RED_SHELL : BLACK_SHELL }));
      creativeTable(mesh);
      if (variant === 0) seats(mesh, random, RED_SHELL, [all[0]!, { at: [0.1, 0.52], turn: 84, tip: BACK }, all[2]!, all[3]!, all[5]!]);
      else if (variant === 1) {
        upturned(mesh, RED_SHELL, [-0.95, 0.35], 0.745, SEAT_TOP.stacking, 1, 5);
        upturned(mesh, BLACK_SHELL, [0.9, -0.35], 0.745, SEAT_TOP.stacking, -1);
        seats(mesh, random, RED_SHELL, [all[1]!, all[2]!, { at: [-0.7, -0.52], turn: 8, tip: LEFT }]);
      } else seats(mesh, random, RED_SHELL, [all[1]!, { at: [-0.8, 0.52], turn: 190, tip: RIGHT, chair: BLACK_SHELL }, { ...all[3]!, at: [-0.95, -0.455], turn: 24 }, { at: [0.6, -0.41], turn: 88, tip: FACE }]);
      papers(mesh, random, [-0.3, 0.745, 0], 6, 0.5);
      pile(mesh, random, [0.5, 0.745, 0.05], 3);
    },
  },
};
