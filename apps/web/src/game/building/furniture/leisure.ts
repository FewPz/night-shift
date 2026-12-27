import { type Finish, PARTS } from "../finishes";
import { GLASS } from "../glass";
import { add, type Corner, cross, dot, leaning, lying, type MeshWriter, type Placement, pointing, scale, standing, subtract, unit, type Vec2, type Vec3 } from "../mesh";
import { box, lathe, shell, tube } from "../shapes";
import { type Draw, fallen, PAPER, papers, swung } from "./disorder";
import type { Models } from "./index";
import { niche } from "./storage";

// Where people sat together, ate and trained: booths and stools, the glass study pods, the
// drinks machines and the gym.

const NAVY: Finish = { layer: "linen", color: "#2a3750", rough: 1.05 };
const LINING: Finish = { layer: "twill", color: "#17181a" };
const FOAM: Finish = { layer: "linen", color: "#a88f56", rough: 1.1 };
const PLY: Finish = { layer: "veneer", color: "#8d734f", rough: 1.3 };
const WHITE: Finish = { layer: "plastic", color: "#c6c5be", rough: 0.85 };
const LIGHT_WOOD: Finish = { layer: "veneer", color: "#ac9170", rough: 1.15 };
const HOLE: Finish = { layer: "plastic", color: "#0b0c0c", rough: 1.6 };
const LEATHER: Finish = { layer: "leather", color: "#1c1c1e", rough: 1.1 };
const GYM_STEEL: Finish = { layer: "paintedMetal", color: "#a9aaa6", rough: 1.05 };
const RACK_STEEL: Finish = { layer: "paintedMetal", color: "#26282b", rough: 1.1 };
const IRON: Finish = { layer: "plastic", color: "#1f2022", rough: 1.25, wear: 1.3 };
const CABLE: Finish = { layer: "plastic", color: "#141517", rough: 0.9 };
const BIKE_WHITE: Finish = { layer: "paintedMetal", color: "#bcbcb6", rough: 1.05 };
const BIKE_ORANGE: Finish = { layer: "paintedMetal", color: "#b0541f", rough: 1.05 };
const YELLOW: Finish = { layer: "plastic", color: "#c39a24", rough: 1.1 };
const CRACK: Finish = { layer: "plastic", color: "#8b9497", rough: 0.9 };
const CUP: Finish = { layer: "plastic", color: "#b9ad96", rough: 1.3 };

const plastic = (color: string): Finish => ({ layer: "plastic", color, rough: 1.05 });

const put = (mesh: MeshWriter, draw: Draw, at: Vec3, turn = 0): void => mesh.within(standing(at, turn), () => draw(mesh));
const span = (a: number, b: number): Vec2 => (a < b ? [a, b] : [b, a]);
/** Lies along x: what pointed up points to the right. */
const alongX = (at: Vec3): Placement => ({ x: [0, 1, 0], y: [1, 0, 0], z: [0, 0, -1], at });

// How a chair was tipped when it fell.
const BACK = { front: -96 };
const FACE = { front: 100 };
const LEFT = { right: -92 };
const RIGHT = { right: 92, front: 6 };

/** A flat convex outline that faces the front, such as a sticker. */
function sticker(mesh: MeshWriter, finish: Finish, outline: readonly Vec2[], z: number): void {
  const corners = outline.map(([x, y]) => ({ at: [x, y, z] as Vec3, normal: [0, 0, 1] as Vec3, uv: [x, -y] as Vec2 }));
  mesh.shape(finish, corners, outline.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
}

/** The same with a thickness and hard edges. The outline runs counter-clockwise, seen from the front. */
function plate(mesh: MeshWriter, finish: Finish, outline: readonly Vec2[], back: number, front: number): void {
  sticker(mesh, finish, outline, front);
  const corners: Corner[] = outline.map(([x, y]) => ({ at: [x, y, back], normal: [0, 0, -1], uv: [x, -y] }));
  const triangles = outline.slice(2).flatMap((_, i) => [0, i + 1, i + 2]);
  outline.forEach(([x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length]!;
    const length = Math.hypot(x1 - x0, y1 - y0);
    const normal: Vec3 = [(y1 - y0) / length, (x0 - x1) / length, 0];
    const start = corners.length;
    for (const [x, y, z, u] of [[x0, y0, back, 0], [x1, y1, back, length], [x1, y1, front, length], [x0, y0, front, 0]] as const) {
      corners.push({ at: [x, y, z], normal, uv: [u, z] });
    }
    triangles.push(start, start + 1, start + 2, start, start + 2, start + 3);
  });
  mesh.shape(finish, corners, triangles);
}

/** Points around an upright axis: a circle when `square` is 1, closer to a box when it is smaller. */
const around = ([x, y, z]: Vec3, w: number, d: number, square = 0.55, count = 12): Vec3[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [x + w * Math.sign(c) * Math.abs(c) ** square, y, z + d * Math.sign(s) * Math.abs(s) ** square];
  });

/** A skin over closed rows of points, such as the side of a bag. `way` is -1 where it is seen from the inside. */
function skin(mesh: MeshWriter, finish: Finish, rows: readonly (readonly Vec3[])[], way: 1 | -1 = 1): void {
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const count = rows[0]!.length;
  let down = 0;
  rows.forEach((row, i) => {
    const middle = scale(row.reduce<Vec3>((sum, point) => add(sum, point), [0, 0, 0]), 1 / count);
    const [before, after] = [rows[Math.max(0, i - 1)]!, rows[Math.min(rows.length - 1, i + 1)]!];
    if (i > 0) down += Math.hypot(...subtract(row[0]!, before[0]!));
    let travelled = 0;
    for (let k = 0; k <= count; k++) {
      const at = row[k % count]!;
      const last = row[(k + count - 1) % count]!;
      if (k > 0) travelled += Math.hypot(...subtract(at, last));
      const normal = unit(cross(subtract(row[(k + 1) % count]!, last), subtract(after[k % count]!, before[k % count]!)));
      corners.push({ at, normal: dot(normal, subtract(at, middle)) * way < 0 ? scale(normal, -1) : normal, uv: [travelled, down] });
      const here = corners.length - 1;
      if (i > 0 && k > 0) triangles.push(here, here - 1, here - count - 2, here, here - count - 2, here - count - 1);
    }
  });
  mesh.shape(finish, corners, triangles);
}

/** Closes a row of points. */
function lid(mesh: MeshWriter, finish: Finish, row: readonly Vec3[], normal: Vec3): void {
  mesh.shape(finish, row.map((at) => ({ at, normal, uv: [at[0], at[2]] })), row.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
}

/** A round face that looks up or down. The texture lies flat on it instead of running around. */
function round(mesh: MeshWriter, finish: Finish, r: number, y: number, sides: number, way: 1 | -1 = 1): void {
  const corner = (x: number, z: number): Corner => ({ at: [x, y, z], normal: [0, way, 0], uv: [x, z] });
  const rim = Array.from({ length: sides }, (_, i) => corner(Math.cos((i / sides) * Math.PI * 2) * r, Math.sin((i / sides) * Math.PI * 2) * r));
  mesh.shape(finish, [corner(0, 0), ...rim], rim.flatMap((_, i) => [0, i + 1, ((i + 1) % sides) + 1]));
}

/** Outline of a cut, in lengths and widths of it. */
const TORN: readonly Vec2[] = [
  [-0.5, 0.06], [-0.3, -0.28], [-0.1, -0.19], [0.12, -0.5], [0.31, -0.2], [0.5, -0.08], [0.3, 0.3], [0.08, 0.22], [-0.1, 0.5], [-0.32, 0.2],
];

/** A cut in a cover that faces the front. The foam shows, and the cover curls up around it. */
function slash(mesh: MeshWriter, cover: Finish, at: Vec3, long: number, wide: number, degrees: number): void {
  const angle = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  mesh.within({ x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1], at }, () => {
    const count = TORN.length;
    const outline = TORN.map(([a, b]): Vec2 => [a * long, b * wide]);
    /** Away from the cut, at each of its corners. */
    const outwards = outline.map((_, i): Vec3 => {
      const [[x0, y0], [x1, y1]] = [outline[(i + count - 1) % count]!, outline[(i + 1) % count]!];
      return unit([y1 - y0, x0 - x1, 0]);
    });
    const ring = (grow: number, out: number) => outline.map(([x, y], i): Vec3 => add([x, y, out], outwards[i]!, grow));
    const [edge, curl, end] = [ring(0, 0.0012), ring(0.006, 0.009), ring(0.02, 0.0003)];
    const foam = ([x, y]: Vec3): Corner => ({ at: [x, y, 0.0012], normal: [0, 0, 1], uv: [x, y] });
    mesh.shape(FOAM, [foam([0, 0, 0]), ...edge.map(foam)], edge.flatMap((_, i) => [0, i + 1, ((i + 1) % count) + 1]));
    const corners: Corner[] = [];
    const triangles: number[] = [];
    for (const [low, high, way] of [[edge, curl, -0.8], [curl, end, 0.6]] as const) {
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        const start = corners.length;
        for (const [row, k] of [[low, i], [low, j], [high, j], [high, i]] as const) {
          const point = row[k]!;
          corners.push({ at: point, normal: unit(add([0, 0, 0.7], outwards[k]!, way)), uv: [point[0], point[1]] });
        }
        triangles.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }
    mesh.shape(cover, corners, triangles);
  });
}

/** Glass that was hit but held: cracks run from there to the frame, and next to it the pane is crushed. */
function shatter(mesh: MeshWriter, random: () => number, [x, y, z]: Vec3, [x0, x1]: Vec2, [y0, y1]: Vec2): void {
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const line = ([ax, ay]: Vec2, [bx, by]: Vec2, wide: number) => {
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [(-(by - ay) / length) * wide, ((bx - ax) / length) * wide];
    const start = corners.length;
    for (const [px, py] of [[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]] as const) corners.push({ at: [px, py, z], normal: [0, 0, 1], uv: [px, py] });
    triangles.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  /** Follows a crack until it ends or meets the frame. */
  const run = (from: Vec2, way: number, stride: number, most: number, wide: number): Vec2[] => {
    const points = [from];
    let angle = way;
    for (let i = 0; i < most; i++) {
      const [ax, ay] = points[i]!;
      angle += (random() - 0.5) * 0.4;
      const [dx, dy] = [Math.cos(angle) * stride, Math.sin(angle) * stride];
      const left = Math.min(1, dx > 0 ? (x1 - ax) / dx : (x0 - ax) / dx, dy > 0 ? (y1 - ay) / dy : (y0 - ay) / dy);
      const next: Vec2 = [ax + dx * left, ay + dy * left];
      line([ax, ay], next, wide);
      points.push(next);
      if (left < 1) break;
      wide *= 0.8;
      stride *= 1.6;
    }
    return points;
  };
  const count = 12;
  const rays = Array.from({ length: count }, (_, i) => {
    const angle = ((i + random() * 0.75) / count) * Math.PI * 2;
    const ray = run([x, y], angle, 0.022 + random() * 0.016, random() < 0.25 ? 3 : 7, 0.0017);
    if (ray[4] && random() < 0.6) run(ray[3]!, angle + (random() < 0.5 ? -0.6 : 0.6), 0.09, 3, 0.0008);
    return ray;
  });
  rays.forEach((ray, i) => {
    const other = rays[(i + 1) % count]!;
    if (ray[1] && other[1]) line(ray[1], other[1], 0.0011);
    if (ray[2] && other[2] && random() < 0.55) line(ray[2], other[2], 0.0009);
    if (ray[3] && other[2] && random() < 0.25) line(ray[3], other[2], 0.0007);
  });
  mesh.shape(CRACK, corners, triangles);
}

const cup: Draw = (mesh) => lathe(mesh, CUP, [[0, 0], [0.027, 0], [0.039, 0.1], [0.036, 0.1], [0.026, 0.006], [0, 0.006]], { sides: 8 });

// --- The common room -------------------------------------------------------------------

const CHANNEL = 2.13 / 6;
const channel: Draw = (mesh) => box(mesh, NAVY, [-CHANNEL / 2 + 0.002, 0, -0.05], [CHANNEL / 2 - 0.002, 0.86, 0.05], { soft: 0.03, step: 0.45 });
const seatCushion: Draw = (mesh) => box(mesh, NAVY, [0, 0, 0], [1.063, 0.13, 0.485], { soft: 0.03, step: 0.54 });

/** A round padded stool. One leg may have lost its end. */
const stool = (cover: Finish, broken = 0): Draw => (mesh) => {
  lathe(mesh, cover, [[0, 0.352], [0.178, 0.352], [0.2, 0.366], [0.206, 0.4], [0.195, 0.434], [0.17, 0.449]], { sides: 18 });
  round(mesh, cover, 0.17, 0.449, 18);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const end = x > 0 && z > 0 ? broken : 0;
      const foot = 0.142 - (0.032 * end) / 0.353;
      tube(mesh, PARTS.chrome, [[x * 0.11, 0.353, z * 0.11], [x * foot, end, z * foot]], 0.011, { sides: 6 });
    }
    tube(mesh, PARTS.chrome, [[x * 0.127, 0.16, -0.127], [x * 0.127, 0.16, 0.127]], 0.007, { sides: 5, caps: false });
    tube(mesh, PARTS.chrome, [[-0.127, 0.16, x * 0.127], [0.127, 0.16, x * 0.127]], 0.007, { sides: 5, caps: false });
  }
};
const RED: Finish = { layer: "leather", color: "#8d2b27", rough: 1.05 };
const SUN: Finish = { layer: "leather", color: "#bd922a", rough: 1.05 };
const GREEN: Finish = { layer: "leather", color: "#4d6e3c", rough: 1.05 };
const redStool = stool(RED);
const yellowStool = stool(SUN);
const greenStool = stool(GREEN, 0.035);

/** A chair of bent black wire. */
const wireChair: Draw = (mesh) => {
  const wire = PARTS.blackSteel;
  const edge: Vec3[] = [
    [-0.14, 0.445, 0.2], [-0.19, 0.445, 0.15], [-0.195, 0.436, -0.1], [-0.19, 0.475, -0.18], [-0.185, 0.68, -0.235], [-0.14, 0.795, -0.265],
  ];
  tube(mesh, wire, [...edge, ...edge.map(([x, y, z]): Vec3 => [-x, y, z]).reverse(), edge[0]!], 0.0065, { sides: 5, caps: false });
  for (const x of [-0.13, -0.065, 0, 0.065, 0.13]) {
    tube(mesh, wire, [[x, 0.445, 0.2], [x, 0.424, -0.02], [x, 0.468, -0.19], [x, 0.68, -0.248], [x, 0.795, -0.265]], 0.0028, { sides: 3, caps: false });
  }
  for (const [y, z] of [[0.437, 0.11], [0.427, 0.01], [0.435, -0.09], [0.55, -0.212], [0.64, -0.236], [0.73, -0.253]] as const) {
    tube(mesh, wire, [[-0.19, y + 0.004, z], [0.19, y + 0.004, z]], 0.0028, { sides: 3, caps: false });
  }
  for (const side of [-1, 1]) {
    for (const [z, foot] of [[0.12, 0.185], [-0.12, -0.225]] as const) tube(mesh, wire, [[side * 0.16, 0.432, z], [side * 0.192, 0, foot]], 0.0075, { sides: 5 });
    tube(mesh, wire, [[side * 0.16, 0.429, 0.13], [side * 0.16, 0.429, -0.13]], 0.0065, { sides: 4, caps: false });
  }
};

const cafeTop: Draw = (mesh) => {
  lathe(mesh, WHITE, [[0, 0.728], [0.385, 0.728], [0.4, 0.736], [0.4, 0.75], [0.392, 0.757]], { sides: 26 });
  round(mesh, WHITE, 0.392, 0.757, 26);
  lathe(mesh, PARTS.chrome, [[0.225, 0], [0.225, 0.008], [0.2, 0.014], [0.05, 0.03], [0.028, 0.06], [0.028, 0.69], [0.09, 0.728]], { sides: 14 });
};

/** A high stool on a gas spring, with a rest for the feet. */
const barStool = (seat: Finish): Draw => (mesh) => {
  round(mesh, PARTS.blackPlastic, 0.195, 0, 12, -1);
  lathe(mesh, PARTS.chrome, [[0.195, 0], [0.195, 0.008], [0.05, 0.026], [0.026, 0.05], [0.026, 0.42]], { sides: 12 });
  lathe(mesh, PARTS.blackSteel, [[0.015, 0.42], [0.015, 0.71]], { sides: 6 });
  lathe(mesh, seat, [[0, 0.7], [0.14, 0.706], [0.185, 0.735], [0.186, 0.765], [0.15, 0.757]], { sides: 12 });
  round(mesh, seat, 0.15, 0.757, 12);
  const ring = Array.from({ length: 5 }, (_, i): Vec3 => [Math.cos((i / 4) * Math.PI) * 0.13, 0.27, 0.05 + Math.sin((i / 4) * Math.PI) * 0.09]);
  tube(mesh, PARTS.chrome, [[0.02, 0.3, 0], ...ring, [-0.02, 0.3, 0]], 0.008, { sides: 4, caps: false });
};
const whiteStool = barStool(plastic("#bdbbb0"));
const blackStool = barStool(plastic("#222224"));

// --- The study pods ----------------------------------------------------------------------

/** How high the seat of an upturned chair is, where it lies on a table. */
const HOOKED = 0.457;
const BENT: readonly Vec2[] = [[0.215, 0.43], [0.175, 0.447], [-0.1, 0.424], [-0.18, 0.447], [-0.235, 0.62], [-0.27, 0.81]];
const podChair = (seat: Finish, wooden = false): Draw => (mesh) => {
  shell(mesh, seat, BENT, 0.45, 0.02, 0.022);
  const legs = wooden ? LIGHT_WOOD : PARTS.chrome;
  for (const side of [-1, 1]) {
    if (wooden) {
      for (const [z, foot] of [[0.1, 0.19], [-0.1, -0.22]] as const) tube(mesh, legs, [[side * 0.13, 0.415, z], [side * 0.21, 0, foot]], 0.0135, { sides: 6 });
    } else {
      tube(mesh, legs, [[side * 0.225, 0, 0.2], [side * 0.18, 0.406, 0.15], [side * 0.18, 0.402, -0.13], [side * 0.222, 0, -0.23]], 0.0095, { sides: 5 });
    }
  }
  for (const z of wooden ? [0.1, -0.1] : [0.12, -0.1]) tube(mesh, wooden ? PARTS.blackSteel : legs, [[-0.18, 0.404, z], [0.18, 0.404, z]], 0.008, { sides: 4, caps: false });
};
const beigeChair = podChair(plastic("#aea28b"));
const redChair = podChair(plastic("#8f3a30"), true);
const yellowChair = podChair(plastic("#bb952f"), true);
const tealChair = podChair(plastic("#3f6f74"), true);
const greyChair = podChair(plastic("#a9aaa4"), true);

const PODTOP = 0.73;
const podDesk = (top: Finish): Draw => (mesh) => {
  box(mesh, top, [-0.4, PODTOP - 0.026, -0.4], [0.4, PODTOP, 0.4], { soft: 0.005, step: 0.42 });
  box(mesh, PARTS.blackSteel, [-0.14, PODTOP - 0.036, -0.14], [0.14, PODTOP - 0.026, 0.14], { skip: ["top"] });
  tube(mesh, PARTS.blackSteel, [[0, 0.03, 0], [0, PODTOP - 0.036, 0]], 0.03, { sides: 9, caps: false });
  for (const turn of [45, 135]) {
    // One lies a hair higher, where they cross.
    mesh.within(standing([0, turn / 1e5, 0], turn), () => {
      box(mesh, PARTS.blackSteel, [-0.31, 0.006, -0.025], [0.31, 0.034, 0.025], { soft: 0.006 });
    });
  }
};

/** An upturned chair whose back hangs over the edge of the table, towards that side. */
function upturned(mesh: MeshWriter, chair: Draw, turn: number, along = 0): void {
  mesh.within(standing([0, 0, 0], turn), () => {
    mesh.within({ x: [1, 0, 0], y: [0, -1, 0], z: [0, 0, -1], at: [along, PODTOP + HOOKED, 0.4 - 0.168] }, () => chair(mesh));
  });
}

// --- Drinks machine --------------------------------------------------------------------

const CASE: Finish = { layer: "paintedMetal", color: "#202429", rough: 1.05 };
const COLD: Finish = { layer: "plastic", color: "#83878a", rough: 1.1 };
const TEAL: Finish = { layer: "plastic", color: "#2b7880", rough: 1, wear: 1.4 };
const AMBER: Finish = { layer: "plastic", color: "#b9812c", rough: 1, wear: 1.4 };
const bottle = (drink: Finish): Draw => (mesh) => {
  lathe(mesh, drink, [[0, 0], [0.031, 0], [0.031, 0.125], [0.012, 0.165], [0.012, 0.19], [0, 0.19]], { sides: 7 });
};
const can = (look: Finish): Draw => (mesh) => lathe(mesh, look, [[0, 0], [0.031, 0], [0.031, 0.113], [0, 0.113]], { sides: 8 });
const DRINKS: readonly Draw[] = [
  bottle(plastic("#4c6a3a")), can(plastic("#7f2a26")), bottle(plastic("#6d4a26")), can(plastic("#3b5a7a")), bottle(plastic("#8f9a98")), can(plastic("#b08a35")),
];
const drop = ([x, y]: Vec2, r: number): Vec2[] => [
  [x, y + r * 1.75], ...[155, 200, 245, 295, 340, 25].map((degrees): Vec2 => [x + Math.cos((degrees * Math.PI) / 180) * r, y + Math.sin((degrees * Math.PI) / 180) * r]),
];

// --- The gym -----------------------------------------------------------------------------

const hexagon = (r: number): Vec2[] => Array.from({ length: 6 }, (_, k) => [Math.cos((k * Math.PI) / 3) * r, Math.sin((k * Math.PI) / 3) * r]);

/** Lies along z on a flat side of its heads. */
function dumbbell(mesh: MeshWriter, r: number, half: number): void {
  mesh.within(standing([0, r * 0.866, 0]), () => {
    const heavy = hexagon(r);
    const head = 0.045 + r * 0.55;
    plate(mesh, IRON, heavy, half - head, half);
    plate(mesh, IRON, heavy, -half, head - half);
    sticker(mesh, GYM_STEEL, hexagon(r * 0.42), half + 0.0008);
    tube(mesh, PARTS.steel, [[0, 0, head - half], [0, 0, half - head]], 0.014, { sides: 5, caps: false });
  });
}

/** A disc for a barbell, around an upright axis through its hole. */
const disc = (r: number): Draw => (mesh) =>
  lathe(mesh, IRON, [[0.024, 0], [r, 0], [r, 0.034], [r - 0.028, 0.034], [r - 0.036, 0.022], [0.024, 0.022]], { sides: 16 });
const bigDisc = disc(0.2);
const smallDisc = disc(0.15);

const benchBody: Draw = (mesh) => {
  box(mesh, LEATHER, [-0.14, 0.4, -0.61], [0.14, 0.465, 0.17], { soft: 0.02, step: 0.4 });
  box(mesh, LEATHER, [-0.14, 0.4, 0.185], [0.14, 0.465, 0.6], { soft: 0.02, step: 0.4 });
  for (const [from, to] of [[-0.6, 0.16], [0.195, 0.59]] as const) box(mesh, PLY, [-0.125, 0.388, from], [0.125, 0.401, to]);
  box(mesh, GYM_STEEL, [-0.03, 0.33, -0.55], [0.03, 0.389, 0.56], { soft: 0.004, step: 0.6 });
  box(mesh, GYM_STEEL, [-0.025, 0.04, -0.485], [0.025, 0.331, -0.435]);
  box(mesh, GYM_STEEL, [-0.22, 0, -0.495], [0.22, 0.045, -0.425], { soft: 0.004 });
  for (const side of [-1, 1]) box(mesh, PARTS.blackPlastic, [side * 0.225 - 0.012, -0.002, -0.498], [side * 0.225 + 0.012, 0.049, -0.422]);
  // The stump of the foot that broke off.
  box(mesh, PARTS.steel, [-0.022, 0.304, 0.43], [0.022, 0.331, 0.474]);
};
const benchFoot: Draw = (mesh) => {
  box(mesh, GYM_STEEL, [-0.025, 0.04, -0.025], [0.025, 0.29, 0.025]);
  box(mesh, GYM_STEEL, [-0.22, 0, -0.035], [0.22, 0.045, 0.035], { soft: 0.004 });
};

/** Around a line through two wheels, such as the cover of a chain. */
const cover = ([z0, y0, r0]: Vec3, [z1, y1, r1]: Vec3): Vec2[] => {
  const tilt = Math.atan2(y1 - y0, z1 - z0);
  const arc = (x: number, y: number, r: number, from: number) =>
    Array.from({ length: 6 }, (_, i): Vec2 => [x + Math.cos(tilt + from + (i / 5) * Math.PI) * r, y + Math.sin(tilt + from + (i / 5) * Math.PI) * r]);
  return [...arc(z0, y0, r0, Math.PI / 2), ...arc(z1, y1, r1, -Math.PI / 2)];
};
const CRANK: Vec3 = [-0.07, 0.35, 0.095];
const HUB: Vec3 = [0.25, 0.31, 0.07];
/** Drawn with its outline in the plane of the wheels, facing its right. */
const sideways: Placement = { x: [0, 0, 1], y: [0, 1, 0], z: [-1, 0, 0], at: [0, 0, 0] };
const chainCover: Draw = (mesh) => mesh.within(sideways, () => plate(mesh, BIKE_WHITE, cover(CRANK, HUB), -0.098, -0.056));

const saddle: Draw = (mesh) => {
  const rows = ([[-0.13, 0.05, 0.03], [-0.115, 0.085, 0.045], [-0.03, 0.075, 0.045], [0.06, 0.03, 0.035], [0.13, 0.02, 0.022]] as const).map(([z, w, h]) =>
    Array.from({ length: 7 }, (_, k): Vec3 => {
      const angle = (k / 7) * Math.PI * 2 + 0.22;
      return [Math.cos(angle) * w, Math.sin(angle) * h * (Math.sin(angle) > 0 ? 0.6 : 0.9), z];
    }));
  skin(mesh, LEATHER, rows);
  lid(mesh, LEATHER, rows[0]!, [0, 0, -1]);
  lid(mesh, LEATHER, rows[rows.length - 1]!, [0, 0, 1]);
};

const handlebar: Draw = (mesh) => {
  tube(
    mesh, PARTS.blackSteel,
    [[-0.09, 0.075, 0.2], [-0.2, 0.05, 0.18], [-0.215, 0.012, 0.02], [0, 0, 0], [0.215, 0.012, 0.02], [0.2, 0.05, 0.18], [0.09, 0.075, 0.2]],
    0.0145, { sides: 6 },
  );
  box(mesh, PARTS.blackPlastic, [-0.03, -0.03, -0.03], [0.03, 0.025, 0.03], { soft: 0.006 });
  // A holder for a drink and a small display.
  mesh.within(leaning([0, 0.03, 0.05], 0, 28), () => {
    box(mesh, PARTS.blackPlastic, [-0.07, 0, -0.01], [0.07, 0.09, 0.01], { soft: 0.004 });
    mesh.grid(PARTS.darkGlass, [0.055, 0.02, -0.0106], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [0, 0.11], [0, 0.055]);
  });
};

/** One side of the crank, its middle at the axle. `side` is the side of the bike. */
function pedal(mesh: MeshWriter, side: 1 | -1, degrees: number, whole: boolean): void {
  const x = side * 0.112;
  mesh.within(leaning([x, CRANK[1], CRANK[0]], 0, degrees), () => {
    box(mesh, PARTS.steel, [-0.009, -0.17, -0.013], [0.009, 0.015, 0.013]);
    if (!whole) return;
    // The pedal itself stays level.
    mesh.within(leaning([side * 0.05, -0.16, 0], 0, -degrees), () => {
      box(mesh, PARTS.blackPlastic, [-0.045, -0.012, -0.05], [0.045, 0.012, 0.05], { soft: 0.004 });
    });
  });
}

export const leisure: Models = {
  booth: {
    variants: 2,
    build(mesh, _random, variant = 0) {
      const w = 1.1;
      box(mesh, PARTS.blackPlastic, [-w + 0.04, 0, -0.33], [w - 0.04, 0.09, 0.28], { skip: ["bottom", "top"], step: 0.6 });
      box(mesh, NAVY, [-w, 0.09, -0.35], [w, 0.33, 0.345], { soft: 0.012, step: 0.55 });
      for (const side of [-1, 1]) {
        const [a, b] = span(side * w, side * (w - 0.03));
        box(mesh, NAVY, [a, 0.33, -0.35], [b, 1.2, -0.13], { soft: 0.008, step: 0.5 });
      }
      box(mesh, NAVY, [-w + 0.03, 0.33, -0.35], [w - 0.03, 1.2, -0.325], { step: 0.55 });
      box(mesh, NAVY, [-w, 1.199, -0.355], [w, 1.25, -0.195], { soft: 0.018, step: 0.55 });
      for (let i = 0; i < 6; i++) {
        mesh.within(leaning([(i - 2.5) * CHANNEL, 0.332, -0.178], 0, -6), () => {
          channel(mesh);
          if (variant === 0 && i === 1) slash(mesh, NAVY, [0.01, 0.52, 0.05], 0.32, 0.05, 74);
          if (variant === 0 && i === 4) slash(mesh, NAVY, [-0.03, 0.3, 0.05], 0.13, 0.03, 20);
          if (variant === 1 && i === 2) slash(mesh, NAVY, [0.0, 0.6, 0.05], 0.24, 0.07, -58);
        });
      }
      put(mesh, seatCushion, [-1.066, 0.331, -0.122]);
      if (variant === 0) {
        put(mesh, seatCushion, [0.003, 0.331, -0.122]);
        mesh.within(lying([0.52, 0.461, 0.16], 0), () => slash(mesh, NAVY, [0, 0, 0], 0.27, 0.06, 12));
        return;
      }
      // Somebody looked for something: the other cushion stands upside down against the back.
      box(mesh, PLY, [0.02, 0.33, -0.1], [1.05, 0.337, 0.325]);
      const [c, s] = [Math.cos(0.36), Math.sin(0.36)];
      mesh.within({ x: [1, 0, 0], y: [0, -s, -c], z: [0, c, -s], at: [0.003, 0.327 + 0.13 * s, 0.112] }, () => {
        seatCushion(mesh);
        mesh.within({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [0, 0, 0] }, () => {
          mesh.grid(LINING, [0.035, 0.035, 0.0006], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0.5, 0.993], [0, 0.415]);
          slash(mesh, LINING, [0.45, 0.25, 0.001], 0.4, 0.075, 8);
        });
      });
    },
  },

  stoolRed: {
    build(mesh) {
      redStool(mesh);
      mesh.within(lying([0.02, 0.449, 0.03], 35), () => slash(mesh, RED, [0, 0, 0], 0.19, 0.045, 0));
    },
  },
  stoolYellow: { build: (mesh) => fallen(mesh, yellowStool, { right: 95 }, [0.1, 0, -0.04], 28) },
  // It stands on the leg that lost its end.
  stoolGreen: { build: (mesh) => fallen(mesh, greenStool, { front: 3, right: 3 }, [0, 0, 0]) },

  cafeTable: {
    variants: 2,
    build(mesh, random, variant = 0) {
      const top: Vec3 = [0, 0.757, -0.275];
      put(mesh, cafeTop, [0, 0, -0.275]);
      if (variant === 0) {
        put(mesh, wireChair, [0.06, 0, 0.42], 164);
        put(mesh, cup, add(top, [-0.17, 0, 0.06]));
        fallen(mesh, cup, { front: 95 }, add(top, [0.13, 0, -0.1]), 60);
      } else {
        fallen(mesh, wireChair, BACK, [0, 0, 0.42], 84);
        papers(mesh, random, add(top, [0.05, 0, 0.02]), 3, 0.25);
        fallen(mesh, cup, { front: 95 }, add(top, [-0.22, 0, 0.12]), 200);
      }
    },
  },

  barTable: {
    build(mesh, random) {
      box(mesh, WHITE, [-1.1, 1.022, -0.3], [1.1, 1.06, 0.3], { soft: 0.005, step: 0.5 });
      for (const x of [-0.72, 0.72]) {
        box(mesh, PARTS.blackSteel, [x - 0.12, 1.012, -0.2], [x + 0.12, 1.022, 0.2], { skip: ["top"] });
        lathe(mesh, PARTS.chrome, [[0.2, 0], [0.2, 0.009], [0.06, 0.028], [0.035, 0.06], [0.035, 1.013]], { at: [x, 0, 0], sides: 12 });
      }
      tube(mesh, PARTS.chrome, [[-0.69, 0.3, 0], [0.69, 0.3, 0]], 0.016, { sides: 6, caps: false });
      put(mesh, whiteStool, [-0.52, 0, 0.42], 175);
      put(mesh, blackStool, [0.84, 0, 0.41], 205);
      fallen(mesh, blackStool, { right: 95 }, [0.08, 0, 0.43], 6);
      put(mesh, whiteStool, [-0.18, 0, -0.43], 20);
      // Stools were put on the table when they cleaned here for the last time. One is still there.
      mesh.within({ x: [1, 0, 0], y: [0, -1, 0], z: [0, 0, -1], at: [0.42, 1.06 + 0.7665, -0.06] }, () => whiteStool(mesh));
      papers(mesh, random, [-0.55, 1.06, 0.02], 4, 0.36);
      fallen(mesh, cup, { front: 95 }, [-0.12, 1.06, 0.12], 150);
    },
  },

  podTable: {
    variants: 2,
    build(mesh, random, variant = 0) {
      podDesk(WHITE)(mesh);
      if (variant === 0) {
        put(mesh, beigeChair, [0.04, 0, -0.56], 9);
        put(mesh, beigeChair, [-0.08, 0, 0.56], 168);
        fallen(mesh, beigeChair, BACK, [0.61, 0, 0.0], 8);
        upturned(mesh, beigeChair, 270, 0.04);
        papers(mesh, random, [0.2, PODTOP, 0.05], 3, 0.24);
      } else {
        fallen(mesh, beigeChair, LEFT, [-0.03, 0, -0.58], 4);
        put(mesh, beigeChair, [-0.55, 0, 0.1], 74);
        fallen(mesh, beigeChair, FACE, [0.6, 0, -0.02], 176);
        put(mesh, beigeChair, [0.02, 0, 0.55], 196);
        fallen(mesh, cup, { front: 95 }, [0.29, PODTOP, -0.27], 20);
        papers(mesh, random, [-0.05, PODTOP, 0.08], 5, 0.4);
      }
    },
  },
  podTableBright: {
    build(mesh, random) {
      podDesk(LIGHT_WOOD)(mesh);
      put(mesh, redChair, [-0.06, 0, -0.56], -8);
      fallen(mesh, yellowChair, RIGHT, [0.04, 0, 0.6], 3);
      upturned(mesh, tealChair, 90, -0.05);
      put(mesh, greyChair, [-0.53, 0, 0.02], 62);
      papers(mesh, random, [-0.18, PODTOP, -0.05], 4, 0.26);
    },
  },

  displayCounter: {
    variants: 2,
    build(mesh, random, variant = 0) {
      const [w, d] = [0.95, 0.375];
      const third = 1.84 / 3;
      const [low, high] = [0.12, 0.955];
      const inner: Finish = { layer: "plastic", color: "#8d8a80", rough: 1.2 };
      box(mesh, PARTS.blackPlastic, [-w + 0.06, 0, -d + 0.06], [w - 0.06, 0.1, d - 0.06], { skip: ["bottom", "top"], step: 0.6 });
      box(mesh, WHITE, [-w, high, -d], [w, 1, d], { soft: 0.004, step: 0.48 });
      box(mesh, WHITE, [-w + 0.008, 0.1, -d + 0.012], [w - 0.008, low, d - 0.012], { skip: ["top"], step: 0.6 });
      for (const side of [-1, 1]) {
        const [a, b] = span(side * (w - 0.008), side * 0.92);
        box(mesh, WHITE, [a, low, -d + 0.012], [b, high, d - 0.012], { skip: ["bottom", "top"], step: 0.45 });
      }
      const front = (i: number) => box(mesh, WHITE, [-0.92 + i * third + 0.003, low + 0.004, 0.345], [-0.92 + (i + 1) * third - 0.003, high - 0.004, 0.363], { soft: 0.002, step: 0.45 });
      const door = (x: number, y: number) => {
        box(mesh, WHITE, [x + 0.003, y, 0.345], [x + third - 0.003, y + high - low - 0.008, 0.363], { soft: 0.002, step: 0.45 });
        box(mesh, PARTS.aluminium, [x + third - 0.06, y + 0.52, 0.363], [x + third - 0.045, y + 0.7, 0.378]);
      };
      const back = (draw: () => void) => mesh.within(standing([0, 0, 0], 180), draw);
      const shelf = (degrees: number) =>
        swung(mesh, [-third / 2 + 0.004, 0.52, 0], degrees, () => box(mesh, inner, [0, 0, -0.33], [third - 0.03, 0.016, 0.28], { step: 0.4 }));

      // Darkness behind the gaps of what is closed.
      box(mesh, HOLE, [-0.918, low, -0.344], [-third / 2 - 0.012, high, 0.344], { skip: ["bottom", "top"] });
      box(mesh, HOLE, [third / 2 + 0.012, low, -0.344], [0.918, high, 0.344], { skip: ["bottom", "top"] });
      front(0);
      front(2);
      back(() => {
        door(-0.92, low + 0.004);
        door(-0.92 + 2 * third, low + 0.004);
      });
      if (variant === 0) {
        // The middle door hangs from its upper hinge.
        front(1);
        back(() => {
          niche(mesh, inner, [-third / 2, third / 2], [low, high], [-0.344, 0.345]);
          shelf(0);
          swung(mesh, [-third / 2 + 0.03, high - 0.03, 0.021], 8, () => door(-0.03, 0.034 - (high - low)));
          mesh.within(standing([0.02, low, 0.1], 24), () => box(mesh, { layer: "linen", color: "#8f7150" }, [-0.15, 0, -0.11], [0.15, 0.2, 0.11], { soft: 0.004 }));
        });
        papers(mesh, random, [0.35, 1, 0.05], 5, 0.42);
        fallen(mesh, cup, { front: 95 }, [-0.35, 1, 0.1], 35);
      } else {
        // The panel in the middle of the front came off, and leans there on its long side.
        back(() => door(-third / 2, low + 0.004));
        niche(mesh, inner, [-third / 2, third / 2], [low, high], [-0.34, 0.345]);
        shelf(19);
        mesh.within(leaning([0.2, 0, 0.363 + (third - 0.006) * Math.sin(0.115)], 0, -(0.115 * 180) / Math.PI), () => {
          box(mesh, WHITE, [-0.41, 0, 0], [0.41, third - 0.006, 0.018], { soft: 0.002, step: 0.45 });
        });
        papers(mesh, random, [-0.5, 1, -0.02], 3, 0.3);
      }
    },
  },

  vending: {
    variants: 2,
    build(mesh, random, variant = 0) {
      const w = 0.5;
      const [x0, x1, y0, y1] = [-0.45, 0.2, 0.36, 1.7];
      const smashed = variant === 1;
      box(mesh, PARTS.blackPlastic, [-0.46, 0, -0.37], [0.46, 0.07, 0.3], { skip: ["bottom", "top"], step: 0.6 });
      // It reaches as far into the front as its edges are rounded, so that no light comes through.
      box(mesh, CASE, [-w, 0.07, -0.41], [w, 1.9, 0.356], { soft: 0.006, skip: ["front"], step: 0.5 });
      const face = (a: number, low: number, b: number, high: number, soft = 0) => box(mesh, CASE, [a, low, 0.35], [b, high, 0.41], { soft, step: 0.5 });
      face(-w, y1, w, 1.9, 0.006);
      face(-w, y0, x0, y1);
      face(x1, y0, w, y1);
      // Around the opening where the drinks come out.
      face(-w, 0.3, w, y0);
      face(-w, 0.07, w, 0.13);
      face(-w, 0.13, -0.38, 0.3);
      face(0.12, 0.13, w, 0.3);
      niche(mesh, HOLE, [-0.38, 0.12], [0.13, 0.3], [0.12, 0.35]);
      mesh.within(leaning([-0.13, 0.3, 0.395], 0, smashed ? 38 : 4), () => box(mesh, PARTS.blackPlastic, [-0.245, -0.165, -0.006], [0.245, 0, 0.004]));

      // Shelves behind the glass.
      niche(mesh, COLD, [x0, x1], [y0, y1], [-0.12, 0.35]);
      [0.62, 0.88, 1.14, 1.4].forEach((y, row) => {
        const loose = smashed && row === 2;
        swung(mesh, [x0 + 0.004, y, 0], loose ? 11 : 0, () => {
          box(mesh, COLD, [0, -0.012, -0.11], [x1 - x0 - (loose ? 0.02 : 0.008), 0, 0.26], { skip: ["back"] });
          box(mesh, PARTS.whitePlastic, [0, -0.034, 0.26], [x1 - x0 - (loose ? 0.02 : 0.008), 0.012, 0.268], { skip: ["back"] });
        });
        if (loose) return;
        for (let i = 0; i < 6; i++) {
          if (random() > (smashed ? 0.16 : 0.46)) continue;
          put(mesh, DRINKS[(i + row * 2) % DRINKS.length]!, [x0 + 0.06 + i * 0.106, y, 0.2 - random() * 0.09]);
        }
      });
      for (const [x, z, turn, i] of smashed ? ([[-0.3, 0.2, 12, 4]] as const) : ([[-0.27, 0.23, -14, 0], [0.02, 0.17, 25, 1]] as const)) {
        mesh.within(standing([x, y0 + 0.0295, z], turn), () => mesh.within(alongX([-0.09, 0, 0]), () => DRINKS[i]!(mesh)));
      }

      const pane = 0.387;
      if (smashed) {
        // What is left of the glass sticks in its frame.
        const teeth: readonly (readonly Vec2[])[] = [
          [[x0, y1], [x0 + 0.26, y1], [x0, y1 - 0.34]], [[x0 + 0.26, y1], [x0 + 0.4, y1], [x0 + 0.29, y1 - 0.12]], [[x1 - 0.2, y1], [x1, y1], [x1, y1 - 0.42]],
          [[x0, y1 - 0.5], [x0, y1 - 0.72], [x0 + 0.09, y1 - 0.58]], [[x0, y0], [x0 + 0.33, y0], [x0, y0 + 0.4]], [[x0 + 0.33, y0], [x0 + 0.48, y0], [x0 + 0.37, y0 + 0.14]],
          [[x1 - 0.13, y0], [x1, y0], [x1, y0 + 0.3]], [[x1, y0 + 0.42], [x1, y0 + 0.6], [x1 - 0.07, y0 + 0.5]],
        ];
        for (const [a, b, c] of teeth as readonly (readonly [Vec2, Vec2, Vec2])[]) {
          mesh.shard(GLASS.shard, [...a, pane] as unknown as Vec3, [...b, pane] as unknown as Vec3, [...c, pane] as unknown as Vec3);
        }
        for (let i = 0; i < 5; i++) {
          const [x, z] = [x0 + 0.08 + random() * 0.5, 0.1 + random() * 0.2];
          const [p, q] = [0.03 + random() * 0.05, 0.03 + random() * 0.05];
          mesh.shard(GLASS.shard, [x - p, y0 + 0.003, z], [x + p * 0.4, y0 + 0.003, z + q], [x + p * 0.5, y0 + 0.005, z - q]);
        }
        mesh.within(standing([0.2, 0.0295, 0.45], 4), () => mesh.within(alongX([-0.09, 0, 0]), () => DRINKS[2]!(mesh)));
      } else {
        mesh.pane(GLASS.window, [x0, y0, pane], [x1 - x0, 0, 0], [0, y1 - y0, 0]);
        shatter(mesh, random, [-0.05, 1.21, pane + 0.001], [x0, x1], [y0, y1]);
      }

      // Keys, display and the slot for coins.
      const z = 0.41;
      box(mesh, PARTS.blackPlastic, [0.25, 1.02, z - 0.002], [0.45, 1.4, z + 0.008], { soft: 0.003 });
      mesh.grid(PARTS.darkGlass, [0.265, 1.31, z + 0.0086], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0.17], [0, 0.07]);
      for (let i = 0; i < 12; i++) {
        if (smashed && i === 7) continue;
        const [x, y] = [0.274 + (i % 3) * 0.054, 1.05 + Math.floor(i / 3) * 0.058];
        box(mesh, PARTS.greyPlastic, [x, y, z + 0.008], [x + 0.042, y + 0.042, z + 0.012], { skip: ["back", "bottom", "left"] });
      }
      box(mesh, PARTS.steel, [0.3, 0.86, z - 0.002], [0.4, 0.96, z + 0.006]);
      box(mesh, HOLE, [0.346, 0.885, z + 0.006], [0.354, 0.935, z + 0.0066], { skip: ["back"] });
      box(mesh, HOLE, [0.29, 0.5, z - 0.002], [0.41, 0.6, z + 0.001], { skip: ["back"] });
      box(mesh, PARTS.steel, [0.285, 0.495, z - 0.002], [0.415, 0.51, z + 0.022]);
      // Nobody's brand: drops and slanted bands.
      for (const [x, tall, finish] of [[-0.42, 0.13, TEAL], [-0.35, 0.13, AMBER], [-0.28, 0.13, TEAL]] as const) {
        sticker(mesh, finish, [[x, 1.735], [x + 0.045, 1.735], [x + 0.095, 1.735 + tall], [x + 0.05, 1.735 + tall]], z + 0.0008);
      }
      sticker(mesh, TEAL, drop([0.0, 1.775], 0.042), z + 0.0008);
      sticker(mesh, AMBER, drop([0.1, 1.765], 0.03), z + 0.0008);
      sticker(mesh, TEAL, drop([0.35, 1.53], 0.06), z + 0.0008);
    },
  },

  cleaningCart: {
    build(mesh, random) {
      const grey: Finish = { layer: "plastic", color: "#5d6266", rough: 1.1 };
      const bag: Finish = { layer: "plastic", color: "#1a1c1f", rough: 0.75, wear: 1.3 };
      const mop: Finish = { layer: "linen", color: "#7d7667", rough: 1.2 };
      box(mesh, grey, [-0.25, 0.115, -0.46], [0.25, 0.16, 0.47], { soft: 0.012, step: 0.5 });
      for (const x of [-0.19, 0.19]) {
        for (const z of [-0.37, 0.38]) {
          mesh.within(standing([x, 0, z], x * 200 + z * 90), () => {
            mesh.within(alongX([-0.012, 0.038, 0]), () => lathe(mesh, PARTS.blackPlastic, [[0, 0], [0.038, 0], [0.038, 0.024], [0, 0.024]], { sides: 9 }));
            box(mesh, PARTS.steel, [-0.018, 0.04, -0.012], [0.018, 0.116, 0.016], { skip: ["top"] });
          });
        }
      }
      // Shelves in the middle.
      for (const side of [-1, 1]) {
        const [a, b] = span(side * 0.25, side * 0.228);
        box(mesh, grey, [a, 0.159, -0.12], [b, 1, 0.14], { soft: 0.005, step: 0.45 });
      }
      for (const y of [0.42, 0.7]) box(mesh, grey, [-0.228, y, -0.12], [0.228, y + 0.018, 0.14], { skip: ["left", "right"] });
      box(mesh, grey, [-0.228, 0.93, -0.12], [0.228, 0.95, 0.14], { skip: ["left", "right"], step: 0.3 });

      // The bag hangs in a frame of its own.
      const [bx, bz] = [0, -0.295];
      tube(mesh, PARTS.steel, [[-0.235, 0.965, -0.121], [-0.235, 0.965, -0.45], [-0.2, 0.965, -0.475], [0.2, 0.965, -0.475], [0.235, 0.965, -0.45], [0.235, 0.965, -0.121]], 0.009, { sides: 6, caps: false });
      const row = (y: number, w: number, d: number, rough: number) => around([bx, y, bz], w, d, 0.5).map(([x, h, z]): Vec3 => [x + (random() - 0.5) * rough, h, z + (random() - 0.5) * rough]);
      skin(mesh, bag, [row(0.162, 0.12, 0.08, 0.03), row(0.22, 0.19, 0.135, 0.05), row(0.4, 0.205, 0.145, 0.055), row(0.56, 0.175, 0.125, 0.06), row(0.76, 0.185, 0.135, 0.055), row(0.9, 0.212, 0.158, 0.012), row(0.972, 0.222, 0.168, 0)]);
      skin(mesh, bag, [row(0.972, 0.222, 0.168, 0), row(0.74, 0.185, 0.135, 0.02)], -1);
      lid(mesh, HOLE, row(0.75, 0.2, 0.15, 0), [0, 1, 0]);

      // Bucket with a wringer on its rim, and the mop still in it.
      const [ux, uz] = [0, 0.312];
      const wall = (y: number, w: number, d: number) => around([ux, y, uz], w, d, 0.5);
      skin(mesh, YELLOW, [wall(0.161, 0.135, 0.105), wall(0.41, 0.168, 0.138), wall(0.416, 0.184, 0.153), wall(0.436, 0.184, 0.153)]);
      skin(mesh, YELLOW, [wall(0.436, 0.184, 0.153), wall(0.43, 0.155, 0.126), wall(0.2, 0.128, 0.098)], -1);
      lid(mesh, HOLE, wall(0.21, 0.13, 0.1), [0, 1, 0]);
      box(mesh, YELLOW, [-0.13, 0.36, 0.17], [0.13, 0.53, 0.262], { soft: 0.008 });
      box(mesh, HOLE, [-0.108, 0.53, 0.188], [0.108, 0.5306, 0.246], { skip: ["bottom"] });
      tube(mesh, PARTS.steel, [[0.135, 0.45, 0.2], [0.17, 0.46, 0.2], [0.17, 0.7, 0.155]], 0.008, { sides: 5 });
      // The handle leans on the edge of the top shelf.
      const from: Vec3 = [0.05, 0.27, 0.36];
      const way = unit(subtract([-0.07, 0.95, 0.153], from));
      tube(mesh, LIGHT_WOOD, [from, add(from, way, 1.02)], 0.0115, { sides: 6 });
      mesh.within(pointing(add(from, way, -0.02), way), () => box(mesh, PARTS.greyPlastic, [-0.05, -0.02, -0.016], [0.05, 0.05, 0.016], { soft: 0.004 }));
      const lump = (y: number, r: number) => around([from[0] - 0.01, y, from[2] - 0.035], r, r * 0.75, 1, 10).map(([x, h, z]): Vec3 => [x + (random() - 0.5) * 0.025, h + (random() - 0.5) * 0.02, z + (random() - 0.5) * 0.02]);
      skin(mesh, mop, [lump(0.21, 0.105), lump(0.3, 0.098), lump(0.345, 0.05), lump(0.36, 0.014)]);
      // Some of its strands hang over the rim.
      for (let i = 0; i < 5; i++) {
        const z = 0.27 + i * 0.026;
        const low = 0.36 - random() * 0.13;
        tube(mesh, mop, [[0.08, 0.31, z + 0.01], [0.15, 0.425, z], [0.187, 0.447, z], [0.198, 0.415, z], [0.193, low, z + (random() - 0.5) * 0.03]], 0.0095, { sides: 4 });
      }

      // On the shelves: two bottles, rolls of paper and a rag.
      const spray: Draw = (part) => {
        lathe(part, plastic("#9fb0b2"), [[0, 0], [0.034, 0], [0.036, 0.13], [0.014, 0.17], [0.014, 0.185]], { sides: 7 });
        box(part, PARTS.whitePlastic, [-0.013, 0.18, -0.03], [0.013, 0.215, 0.045]);
        box(part, PARTS.whitePlastic, [-0.006, 0.145, 0.026], [0.006, 0.18, 0.034]);
      };
      put(mesh, spray, [0.15, 0.95, -0.03], 30);
      put(mesh, spray, [0.14, 0.438, 0.02], -60);
      const roll: Draw = (part) => lathe(part, PAPER, [[0.02, 0], [0.056, 0], [0.056, 0.1], [0.02, 0.1], [0.02, 0]], { sides: 10 });
      put(mesh, roll, [-0.12, 0.718, 0]);
      put(mesh, roll, [0.01, 0.718, 0.03]);
      mesh.within(standing([0.13, 0.774, 0.01], 70), () => mesh.within(alongX([-0.05, 0, 0]), () => roll(mesh)));
      const rag: Finish = { layer: "linen", color: "#8a4f43", rough: 1.1 };
      const fold = [[-0.08, 0.952], [0.05, 0.954], [0.141, 0.952], [0.149, 0.943], [0.152, 0.86], [0.149, 0.77]] as const;
      const wide = 5;
      for (const face of [1, -1]) {
        mesh.shape(
          rag,
          fold.flatMap(([z, y], i) => Array.from({ length: wide }, (_, k): Corner => {
            const [gather, ripple] = [1 - i * 0.05, i < 3 ? 0 : 0.012 * (i - 2)];
            return {
              at: [-0.13 + (k - 2) * 0.042 * gather + i * 0.004, y + (i === 5 ? 0.02 * k - 0.03 * (k % 2) : 0), z + ripple * (1 + Math.sin(k * 2.4))],
              normal: i < 3 ? [0, face, 0] : unit([-Math.cos(k * 2.4) * 0.6 * face, 0, face]), uv: [k * 0.042, i * 0.09],
            };
          })),
          fold.slice(1).flatMap((_, i) => Array.from({ length: wide - 1 }, (__, k) => [0, 1, wide + 1, 0, wide + 1, wide].map((n) => n + i * wide + k)).flat()),
        );
      }
    },
  },

  multiGym: {
    build(mesh) {
      const beam = (min: Vec3, max: Vec3, soft = 0.005) => box(mesh, GYM_STEEL, min, max, { soft, step: 0.7 });
      beam([-0.45, 0, -0.84], [0.45, 0.06, -0.77]);
      beam([-0.3, 0, 0.62], [0.3, 0.06, 0.69]);
      beam([-0.035, 0, -0.77], [0.035, 0.06, 0.62], 0);
      beam([-0.035, 0.06, -0.8], [0.035, 2.035, -0.73], 0);
      beam([-0.035, 0.06, -0.31], [0.035, 2.035, -0.24]);
      beam([-0.035, 2.035, -0.82], [0.035, 2.1, 0.34]);
      for (const x of [-0.3, 0.3]) {
        for (const z of [-0.805, 0.655]) box(mesh, PARTS.blackPlastic, [x * (z < 0 ? 1.5 : 1.02) - 0.014, 0, z - 0.04], [x * (z < 0 ? 1.5 : 1.02) + 0.014, 0.065, z + 0.04]);
      }

      // The weights and the rods that they slide on.
      box(mesh, GYM_STEEL, [-0.17, 0.06, -0.59], [0.17, 0.085, -0.45]);
      for (const x of [-0.115, 0.115]) tube(mesh, PARTS.chrome, [[x, 0.085, -0.52], [x, 2.036, -0.52]], 0.011, { sides: 6, caps: false });
      box(mesh, GYM_STEEL, [-0.15, 2.0, -0.55], [0.15, 2.035, -0.49], { skip: ["top"] });
      for (let i = 0; i < 11; i++) box(mesh, IRON, [-0.165, 0.086 + i * 0.0345, -0.585], [0.165, 0.086 + i * 0.0345 + 0.031, -0.455], { skip: ["bottom"] });
      box(mesh, PARTS.steel, [-0.03, 0.465, -0.545], [0.03, 0.5, -0.495]);
      tube(mesh, YELLOW, [[0, 0.24, -0.455], [0, 0.24, -0.42]], 0.012, { sides: 6 });

      // Seat, back and the rollers for the legs.
      box(mesh, GYM_STEEL, [-0.03, 0.375, -0.24], [0.03, 0.43, 0.36], { step: 0.7 });
      box(mesh, GYM_STEEL, [-0.03, 0.06, 0.29], [0.03, 0.375, 0.35]);
      box(mesh, LEATHER, [-0.17, 0.43, -0.05], [0.17, 0.495, 0.35], { soft: 0.022, step: 0.35 });
      box(mesh, LEATHER, [-0.14, 0.6, -0.241], [0.14, 1.32, -0.175], { soft: 0.022, step: 0.4 });
      slash(mesh, LEATHER, [0.01, 1.05, -0.175], 0.34, 0.06, 82);
      tube(mesh, GYM_STEEL, [[0, 0.4, 0.36], [0, 0.38, 0.42], [0, 0.13, 0.47]], 0.018, { sides: 6 });
      for (const [y, z] of [[0.385, 0.42], [0.145, 0.49]] as const) tube(mesh, LEATHER, [[-0.2, y, z], [0.2, y, z]], 0.045, { sides: 9 });

      // Arms to push. The right one has come loose and hangs down.
      for (const side of [-1, 1]) {
        mesh.within(leaning([0, 1.56, -0.275], 0, side > 0 ? 17 : 0), () => {
          tube(mesh, GYM_STEEL, [[side * 0.036, 0, 0], [side * 0.36, -0.02, 0.04], [side * 0.43, -0.09, 0.09], [side * 0.43, -0.56, 0.4]], 0.02, { sides: 6 });
          tube(mesh, PARTS.rubber, [[side * 0.44, -0.55, 0.392], [side * 0.27, -0.55, 0.42]], 0.018, { sides: 6 });
        });
      }

      // The cable runs over two wheels and has snapped behind the second.
      for (const z of [-0.475, 0.28]) {
        mesh.within(alongX([-0.012, 1.982, z]), () => lathe(mesh, PARTS.blackPlastic, [[0, 0], [0.047, 0], [0.047, 0.024], [0, 0.024]], { sides: 11 }));
        for (const x of [-0.02, 0.016]) box(mesh, PARTS.steel, [x, 1.965, z - 0.014], [x + 0.004, 2.036, z + 0.014], { skip: ["top"] });
      }
      tube(
        mesh, CABLE,
        [[0, 0.5, -0.522], [0, 1.982, -0.525], [0, 2.032, -0.475], [0, 2.032, 0.28], [0, 1.985, 0.33], [0.004, 1.84, 0.334], [0.034, 1.62, 0.322], [0.014, 1.43, 0.35]],
        0.0038, { sides: 4, caps: false },
      );
      for (const [x, z] of [[-0.012, 0.36], [0.03, 0.365], [0.02, 0.335]] as const) tube(mesh, PARTS.steel, [[0.014, 1.432, 0.35], [x, 1.395, z]], 0.0012, { sides: 3, caps: false });
      // Its bar fell on the seat.
      mesh.within(standing([0.02, 0.5085, 0.16], 24), () => {
        tube(mesh, PARTS.chrome, [[-0.52, -0.11, 0], [-0.35, 0, 0], [0.35, 0, 0], [0.52, -0.11, 0]], 0.0135, { sides: 6 });
        tube(mesh, CABLE, [[0, 0.014, 0], [0.02, 0.02, 0.05], [0.05, -0.005, 0.11], [0.02, -0.008, 0.16]], 0.0038, { sides: 4, caps: false });
      });
    },
  },

  powerRack: {
    build(mesh) {
      const [x, z, top] = [0.63, 0.6, 2.15];
      const half = 0.03;
      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
          box(mesh, RACK_STEEL, [side * x - half, 0, end * z - half], [side * x + half, top, end * z + half], { soft: 0.004, step: 0.75 });
        }
        for (const y of [0, top - 0.06]) box(mesh, RACK_STEEL, [side * x - 0.025, y, -z + half], [side * x + 0.025, y + 0.055, z - half], { step: 0.6 });
        // Holes for the hooks.
        for (let i = 0; i < 13; i++) {
          const y = 0.4 + i * 0.12;
          sticker(mesh, HOLE, hexagon(0.0095).map(([a, b]) => [side * x + a, y + b] as const), z + half + 0.0006);
        }
      }
      for (const y of [0, top - 0.06]) box(mesh, RACK_STEEL, [-x + half, y, -z - 0.025], [x - half, y + 0.055, -z + 0.025], { step: 0.6 });
      tube(mesh, PARTS.steel, [[-x + half, top - 0.05, z], [x - half, top - 0.05, z]], 0.017, { sides: 8, caps: false });

      // One hook is left. The other lies on the floor.
      const hook: Draw = (part) => {
        box(part, PARTS.steel, [-0.033, -0.05, 0], [0.033, 0.09, 0.006]);
        box(part, IRON, [-0.028, 0, 0.006], [0.028, 0.02, 0.062]);
        box(part, IRON, [-0.028, 0.02, 0.05], [0.028, 0.055, 0.062]);
      };
      put(mesh, hook, [x, 1.18, z + half]);
      mesh.within(lying([-0.12, 0, 0.52], 40), () => hook(mesh));
      // Safety bars. The left one slipped out in front.
      const strap = 0.017;
      tube(mesh, PARTS.steel, [[0.55, 0.7, -z - 0.03], [0.55, 0.7, z + 0.03]], strap, { sides: 8 });
      for (const end of [-1, 1]) {
        const [a, b] = span(end * (z - 0.02), end * (z + 0.02));
        box(mesh, PARTS.steel, [0.53, 0.672, a], [0.601, 0.684, b]);
      }
      box(mesh, PARTS.steel, [-0.601, 0.672, -z - 0.02], [-0.53, 0.684, -z + 0.02]);
      tube(mesh, PARTS.steel, [[-0.55, 0.703, -z - 0.03], [-0.42, 0.016, 0.44]], strap, { sides: 8 });

      // The barbell leans on a post with one end, and stands on the edge of the disc that is
      // still on the other.
      const r = 0.2;
      const corner: Vec3 = [x - half - 0.0131, 1.5, -z + half + 0.0131];
      const foot: Vec2 = [-0.158, 0.188];
      let low: Vec3 = [foot[0], 0.15, foot[1]];
      let way = unit(subtract(corner, low));
      // How high the middle of a leaning disc is depends on how far it leans.
      for (let i = 0; i < 6; i++) {
        low = [foot[0], r * Math.hypot(way[0], way[2]), foot[1]];
        way = unit(subtract(corner, low));
      }
      tube(mesh, PARTS.steel, [add(low, way, -0.05), add(low, way, 0.28)], 0.0235, { sides: 9 });
      const long = Math.hypot(...subtract(corner, low));
      tube(mesh, PARTS.steel, [add(low, way, 0.28), add(low, way, long - 0.24)], 0.014, { sides: 7, caps: false });
      for (const at of [0.27, long - 0.265]) tube(mesh, PARTS.steel, [add(low, way, at), add(low, way, at + 0.025)], 0.036, { sides: 9 });
      tube(mesh, PARTS.steel, [add(low, way, long - 0.24), corner], 0.0235, { sides: 9 });
      mesh.within(pointing(low, way), () => bigDisc(mesh));

      // Other discs: two on the floor, one against the rail.
      put(mesh, bigDisc, [-0.3, 0, -0.26]);
      put(mesh, smallDisc, [-0.24, 0.0342, -0.23], 15);
      const tilt = 0.32;
      mesh.within(pointing([0.605 - 0.15 * Math.sin(tilt) - 0.034 * Math.cos(tilt) - 0.062, 0.15 * Math.cos(tilt) + 0.001, 0.24], [-Math.cos(tilt), Math.sin(tilt), 0]), () => smallDisc(mesh));
    },
  },

  dumbbells: {
    build(mesh, random) {
      const tiers = [[0.2, 0.02], [0.52, -0.06], [0.84, -0.14]] as const;
      const lean = 12;
      for (const side of [-1, 1]) {
        const px = side * 0.89;
        // A sloping post with a foot, on each side.
        box(mesh, RACK_STEEL, [px - 0.028, 0, -0.29], [px + 0.028, 0.045, 0.16], { soft: 0.004 });
        mesh.within(leaning([px, 0.02, -0.03], 0, -13.5), () => box(mesh, RACK_STEEL, [-0.026, 0, -0.03], [0.026, 0.965, 0.03], { soft: 0.004, step: 0.5 }));
      }
      tiers.forEach(([y, z], tier) => {
        mesh.within(leaning([0, y, z + 0.06], 0, lean), () => {
          for (const rail of [-0.095, 0.085]) {
            box(mesh, RACK_STEEL, [-0.865, -0.036, rail - 0.022], [0.865, 0, rail + 0.022], { step: 0.6 });
          }
          // What keeps them from sliding off.
          box(mesh, RACK_STEEL, [-0.865, -0.036, 0.107], [0.865, 0.014, 0.113], { step: 0.6 });
          const r = [0.072, 0.062, 0.05][tier]!;
          for (let i = 0; i < 9; i++) {
            if (random() > 0.44) continue;
            put(mesh, (part) => dumbbell(part, r, 0.105 + r * 0.4), [-0.74 + i * 0.185, 0.0004, -0.026], (random() - 0.5) * 8);
          }
        });
        // Arms that carry the shelf.
        for (const side of [-1, 1]) {
          mesh.within(leaning([side * 0.89, y, z + 0.06], 0, lean), () => box(mesh, RACK_STEEL, [-0.02, -0.075, -0.14], [0.02, -0.036, 0.12]));
        }
      });
      // On the floor in front of it.
      for (const [px, pz, turn, r] of [[-0.62, 0.27, 74, 0.062], [-0.2, 0.25, -58, 0.05], [0.24, 0.29, 97, 0.072], [0.66, 0.25, 38, 0.05]] as const) {
        put(mesh, (part) => dumbbell(part, r, 0.105 + r * 0.4), [px, 0, pz], turn);
      }
    },
  },

  spinBike: {
    variants: 3,
    build(mesh, _random, variant = 0) {
      const bar = (finish: Finish, points: readonly Vec3[], r = 0.03, sides = 7) => tube(mesh, finish, points, r, { sides });
      for (const z of [-0.5, 0.47]) {
        bar(BIKE_WHITE, [[-0.2, 0.034, z], [0.2, 0.034, z]], 0.03, 8);
        for (const side of [-1, 1]) bar(PARTS.blackPlastic, [[side * 0.2, 0.034, z], [side * 0.245, 0.034, z]], 0.034, 8);
      }
      bar(BIKE_WHITE, [[0, 0.05, -0.49], [0, 0.33, -0.12], [0, 0.35, 0.02]]);
      bar(BIKE_WHITE, [[0, 0.3, -0.06], [0, 0.78, -0.21]], 0.031);
      bar(BIKE_ORANGE, [[0, 0.46, -0.1], [0, 0.72, 0.17]], 0.028);
      bar(BIKE_WHITE, [[0, 0.62, 0.15], [0, 0.88, 0.21]], 0.033);
      // A fork holds the wheel from both sides.
      for (const side of [-1, 1]) bar(BIKE_WHITE, [[side * 0.016, 0.64, 0.15], [side * 0.04, 0.5, 0.19], [side * 0.04, HUB[1], HUB[0]], [side * 0.034, 0.05, 0.46]], 0.0135, 5);
      mesh.within(alongX([0, HUB[1], HUB[0]]), () => {
        lathe(mesh, PARTS.steel, [[0.16, -0.017], [0.215, -0.017], [0.215, 0.017], [0.16, 0.017]], { sides: 18 });
        lathe(mesh, BIKE_ORANGE, [[0, -0.008], [0.161, -0.008]], { sides: 18 });
        lathe(mesh, BIKE_ORANGE, [[0.161, 0.008], [0, 0.008]], { sides: 18 });
        lathe(mesh, PARTS.steel, [[0, -0.058], [0.02, -0.058], [0.02, 0.058], [0, 0.058]], { sides: 7 });
      });

      // Crank and pedals.
      mesh.within(alongX([-0.112, CRANK[1], CRANK[0]]), () => lathe(mesh, PARTS.steel, [[0, 0], [0.014, 0], [0.014, 0.224], [0, 0.224]], { sides: 6 }));
      pedal(mesh, 1, variant === 1 ? 160 : 35, true);
      pedal(mesh, -1, variant === 1 ? -20 : 215, variant !== 2);

      const post: Vec3 = [0, 0.93, -0.257];
      bar(PARTS.chrome, [[0, 0.76, -0.204], post], 0.019);
      bar(PARTS.chrome, [[0, 0.86, 0.205], [0, 1.0, 0.24]], 0.021);
      bar(PARTS.blackPlastic, [[0.028, 0.74, -0.2], [0.075, 0.74, -0.2]], 0.014, 6);
      if (variant === 1) {
        // The saddle came off, and the bars dropped to the front.
        fallen(mesh, saddle, { right: 160 }, [0.14, 0, -0.33], 60);
        mesh.within(leaning([0, 1.0, 0.24], 0, 62, 9), () => handlebar(mesh));
      } else {
        mesh.within(leaning(add(post, [0, 0.02, 0.01]), variant === 2 ? 24 : 0, 0), () => saddle(mesh));
        put(mesh, handlebar, [0, 1.0, 0.24]);
      }

      if (variant < 2) {
        chainCover(mesh);
      } else {
        // Without its cover the chain hangs loose.
        mesh.within(alongX([0.05, CRANK[1], CRANK[0]]), () => lathe(mesh, PARTS.steel, [[0.02, 0], [0.078, 0], [0.078, 0.005], [0.02, 0.005]], { sides: 14 }));
        const chain = [[0.428, -0.06], [0.392, 0.09], [0.334, 0.255], [0.292, 0.262], [0.222, 0.2], [0.176, 0.13], [0.162, 0.06], [0.186, 0.0], [0.272, -0.06]] as const;
        tube(mesh, PARTS.steel, chain.map(([y, z]): Vec3 => [0.053, y, z]), 0.0045, { sides: 4, caps: false });
        fallen(mesh, chainCover, { right: 88 }, [0.2, 0, -0.2], 9);
      }
    },
  },

  gymBench: {
    build(mesh) {
      mesh.within(standing([0, 0, -0.03]), () => mesh.within(benchPose(), () => {
        benchBody(mesh);
        mesh.within(lying([0.01, 0.4655, -0.2], 0), () => slash(mesh, LEATHER, [0, 0, 0], 0.36, 0.075, 82));
        mesh.within(lying([-0.05, 0.4655, 0.42], 0), () => slash(mesh, LEATHER, [0, 0, 0], 0.13, 0.04, -20));
      }));
      fallen(mesh, benchFoot, { front: 96 }, [0.03, 0, -0.1], 96);
    },
  },
};

/** The bench without its front foot: the end of its beam lies on the floor. */
function benchPose(): Placement {
  // It turns around the front edge of the foot that is left.
  const [y, z] = [0, -0.425];
  const angle = Math.atan2(0.33, 0.56 - z);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return { x: [1, 0, 0], y: [0, c, s], z: [0, -s, c], at: [0, y - (y * c - z * s), z - (y * s + z * c)] };
}
