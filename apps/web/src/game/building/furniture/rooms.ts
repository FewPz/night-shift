import { type Finish, PARTS } from "../finishes";
import { GLASS } from "../glass";
import { add, cross, leaning, type MeshWriter, type Placement, standing, subtract, unit, type Vec2, type Vec3 } from "../mesh";
import { box, cylinder, lathe, tube } from "../shapes";
import { sign } from "../signs";
import { cracks, type Draw, fallen, hinged, swung } from "./disorder";
import type { Models } from "./index";

// What belongs to a certain kind of room: boards and screens, the auditorium, the gym, the
// toilets, and doors that never open.

const BOARD: Finish = { layer: "plastic", color: "#c9ccc9", rough: 0.55 };
const CANVAS: Finish = { layer: "poplin", color: "#c2c1ba", rough: 1.1 };
const DARK: Finish = { layer: "plastic", color: "#0c0e10", rough: 0.4, wear: 1.3 };
const CERAMIC: Finish = { layer: "plastic", color: "#c6c7c1", rough: 0.4, wear: 1.3 };
const HOLE: Finish = { layer: "rubber", color: "#0b0c0c" };
const RED_VELVET: Finish = { layer: "velvet", color: "#6d1f1f", rough: 1.05 };
const PING_GREEN: Finish = { layer: "plastic", color: "#1f3d33", rough: 1 };
const MATTRESS: Finish = { layer: "leather", color: "#2e4a45", rough: 1.05 };
const FIRE_RED: Finish = { layer: "paintedMetal", color: "#83221d", rough: 1 };
const TURQUOISE: Finish = { layer: "paintedMetal", color: "#3f7f80", rough: 1.05 };
const OLD_WHITE: Finish = { layer: "plastic", color: "#bdbbb0", rough: 1.05 };
const WOOD: Finish = { layer: "veneer", color: "#7c5436", rough: 1.1 };
const COUNTER: Finish = { layer: "granite", color: "#77716b", rough: 1.1 };
/** The silver behind the glass has gone blind in places. */
const MIRROR: Finish = { layer: "plastic", color: "#a3adab", metal: true, rough: 0.32, wear: 1.5 };

/** Lies down: what pointed up points to the front. */
const facingFront = (at: Vec3): Placement => ({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at });

const castor: Draw = (mesh) => {
  mesh.within({ x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1], at: [0, 0.03, 0] }, () => lathe(mesh, PARTS.blackPlastic, [[0, -0.012], [0.029, -0.012], [0.029, 0.012], [0, 0.012]], { sides: 9 }));
  box(mesh, PARTS.steel, [-0.018, 0.03, -0.012], [0.018, 0.07, 0.012], { skip: ["bottom"] });
};
const put = (mesh: MeshWriter, draw: Draw, at: Vec3, turn = 0): void => mesh.within(standing(at, turn), () => draw(mesh));

/** Writing surface in an aluminium frame, with what was left on it. Its lower left corner is the origin. */
const board = (w: number, h: number, left: string): Draw => (mesh) => {
  box(mesh, BOARD, [0.02, 0.02, 0], [w - 0.02, h - 0.02, 0.0192], { skip: ["back", "front"] });
  sign(mesh, left, [w - 0.04, h - 0.04], { x: w / 2, y: h / 2, out: 0.0192, look: { rough: 1.8, wear: 0.55 } });
  for (const x of [0, w - 0.028]) box(mesh, PARTS.aluminium, [x, 0, 0], [x + 0.028, h, 0.03], { soft: 0.004, step: 0.7 });
  for (const y of [0, h - 0.028]) box(mesh, PARTS.aluminium, [0.028, y, 0], [w - 0.028, y + 0.028, 0.03], { soft: 0.004, step: 0.7 });
};
const tray: Draw = (mesh) => {
  box(mesh, PARTS.aluminium, [-0.45, -0.006, 0], [0.45, 0, 0.07], { soft: 0.002 });
  box(mesh, PARTS.aluminium, [-0.45, 0, 0.064], [0.45, 0.014, 0.07]);
};
/** A flat television, its middle at the origin. */
const television = (w: number, h: number): Draw => (mesh) => {
  box(mesh, PARTS.blackPlastic, [-w / 2, -h / 2, 0.01], [w / 2, h / 2, 0.055], { soft: 0.006, step: 0.6 });
  mesh.grid(DARK, [-w / 2 + 0.014, -h / 2 + 0.022, 0.0556], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, w / 2 - 0.014, w - 0.028], [0, h - 0.036]);
};

/** Cloth of a screen between two heights, hanging in slight waves. `cut` gives its lower edge from left to right. */
function cloth(mesh: MeshWriter, [x0, x1]: Vec2, top: number, cut: (t: number) => number, z: number): void {
  const [across, down] = [10, 4];
  for (const way of [1, -1] as const) {
    const corners = Array.from({ length: (across + 1) * (down + 1) }, (_, i) => {
      const [s, t] = [(i % (across + 1)) / across, Math.floor(i / (across + 1)) / down];
      const x = x0 + (x1 - x0) * s;
      const y = top + (cut(s) - top) * t;
      const wave = Math.sin(s * 9 + t * 2) * 0.006 * t;
      return { at: [x, y, z + wave] as Vec3, normal: [-Math.cos(s * 9 + t * 2) * 0.03 * t * way, 0, way] as Vec3, uv: [x, -y] as Vec2 };
    });
    const triangles: number[] = [];
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const here = j * (across + 1) + i;
        triangles.push(here, here + 1, here + across + 2, here, here + across + 2, here + across + 1);
      }
    }
    mesh.shape(CANVAS, corners, triangles);
  }
}

const speakerBox: Draw = (mesh) => {
  box(mesh, PARTS.blackPlastic, [-0.11, -0.18, -0.09], [0.11, 0.18, 0.09], { soft: 0.008 });
  box(mesh, { layer: "linen", color: "#1c1d1f" }, [-0.098, -0.168, 0.09], [0.098, 0.168, 0.096], { soft: 0.004, skip: ["back"] });
};

const looseCushion: Draw = (mesh) => box(mesh, RED_VELVET, [-0.225, 0, -0.2075], [0.225, 0.073, 0.2075], { soft: 0.024 });

/** One seat of the auditorium. Its cushion folds up when nobody sits on it. */
function theatreSeat(mesh: MeshWriter, down: boolean, cushion: boolean, back: boolean): void {
  const black = PARTS.blackPlastic;
  mesh.within(leaning([0, 0.38, -0.1], 0, -12), () => {
    box(mesh, black, [-0.245, 0.02, -0.04], [0.245, 0.56, -0.018], { soft: 0.01, step: 0.6 });
    if (back) box(mesh, RED_VELVET, [-0.23, 0.05, -0.018], [0.23, 0.55, 0.045], { soft: 0.024, step: 0.6 });
  });
  const seat = () => {
    box(mesh, black, [-0.225, -0.05, 0], [0.225, -0.028, 0.4], { soft: 0.008 });
    if (cushion) box(mesh, RED_VELVET, [-0.225, -0.028, 0.005], [0.225, 0.045, 0.42], { soft: 0.024 });
  };
  if (down) mesh.within(leaning([0, 0.4, -0.13], 0, 0), seat);
  else mesh.within({ x: [1, 0, 0], y: [0, 0.31, -0.95], z: [0, 0.95, 0.31], at: [0, 0.4, 0.0] }, seat);
}

/** Half a table for table tennis, from the net to its end. `folded` has its far legs folded away. */
const pingHalf = (folded: boolean): Draw => (mesh) => {
  const [w, l, top] = [1.525, 1.36, 0.76];
  box(mesh, PING_GREEN, [-w / 2, top - 0.022, 0.004], [w / 2, top, l], { soft: 0.002, step: 0.5 });
  const line = (a: Vec2, b: Vec2) => mesh.grid(OLD_WHITE, [a[0], top + 0.0008, a[1]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [0, b[0] - a[0]], [0, b[1] - a[1]]);
  line([-w / 2, l - 0.02], [w / 2, l]);
  line([-w / 2, 0.004], [-w / 2 + 0.02, l - 0.02]);
  line([w / 2 - 0.02, 0.004], [w / 2, l - 0.02]);
  line([-0.0015, 0.004], [0.0015, l - 0.02]);
  for (const x of [-1, 1]) box(mesh, PARTS.blackSteel, [x * 0.7 - 0.012, top - 0.06, 0.02], [x * 0.7 + 0.012, top - 0.022, l - 0.03], { skip: ["top"], step: 0.7 });
  for (const z of [0.02, l - 0.04]) box(mesh, PARTS.blackSteel, [-0.688, top - 0.06, z], [0.688, top - 0.022, z + 0.02], { skip: ["top"], step: 0.7 });
  const pair = (z: number) => {
    for (const x of [-0.55, 0.55]) tube(mesh, PARTS.blackSteel, [[x, 0, z], [x, top - 0.03, z]], 0.017, { sides: 7 });
    tube(mesh, PARTS.blackSteel, [[-0.55, 0.2, z], [0.55, 0.2, z]], 0.012, { sides: 5, caps: false });
  };
  pair(0.12);
  if (folded) for (const x of [-0.55, 0.55]) tube(mesh, PARTS.blackSteel, [[x, top - 0.08, l - 0.1], [x, top - 0.08, 0.34]], 0.017, { sides: 7 });
  else pair(l - 0.14);
};
const [HALF, HALF_FOLDED] = [pingHalf(false), pingHalf(true)];

const toilet: Draw = (mesh) => {
  lathe(mesh, CERAMIC, [[0, 0], [0.13, 0], [0.12, 0.05], [0.1, 0.18], [0.15, 0.3], [0.195, 0.37], [0.2, 0.395], [0.165, 0.4], [0.15, 0.36], [0.07, 0.24], [0, 0.22]], { sides: 18 });
  box(mesh, CERAMIC, [-0.12, 0.02, -0.34], [0.12, 0.36, -0.08], { soft: 0.02 });
  box(mesh, CERAMIC, [-0.2, 0.37, -0.42], [0.2, 0.74, -0.24], { soft: 0.02 });
  box(mesh, CERAMIC, [-0.21, 0.74, -0.43], [0.21, 0.77, -0.23], { soft: 0.01 });
  cylinder(mesh, PARTS.steel, [0, 0.77, -0.33], 0.02, 0.006, 10);
};
const toiletSeat: Draw = (mesh) => lathe(mesh, OLD_WHITE, [[0.125, 0], [0.2, 0], [0.205, 0.012], [0.2, 0.02], [0.13, 0.02], [0.125, 0]], { sides: 18 });

/** A leaf of a fire door with the bar that opens it, its left edge at the origin. */
const fireLeaf = (w: number, h: number): Draw => (mesh) => {
  box(mesh, FIRE_RED, [0.002, 0.006, 0], [w - 0.002, h, 0.044], { soft: 0.004, step: 0.55 });
  box(mesh, PARTS.steel, [0.03, 0.02, 0.044], [w - 0.03, 0.26, 0.0455], { soft: 0.001, skip: ["back"] });
  // Bar to push, on two mounts.
  for (const x of [0.08, w - 0.14]) box(mesh, PARTS.blackSteel, [x, 0.98, 0.044], [x + 0.06, 1.1, 0.09], { soft: 0.006 });
  tube(mesh, PARTS.steel, [[0.1, 1.04, 0.098], [w - 0.1, 1.04, 0.098]], 0.014, { sides: 8 });
  const middle = w * 0.5;
  box(mesh, FIRE_RED, [middle - 0.09, 1.38, 0.044], [middle + 0.09, 1.92, 0.05], { soft: 0.003, skip: ["back"] });
  box(mesh, PARTS.darkGlass, [middle - 0.068, 1.402, 0.05], [middle + 0.068, 1.898, 0.0508], { skip: ["back"] });
  box(mesh, PARTS.greySteel, [0.1, h - 0.1, 0.044], [0.34, h - 0.04, 0.09], { soft: 0.006 });
};
/** Links of steel along a line, each turned a quarter against the one before. */
function chain(mesh: MeshWriter, points: readonly Vec3[]): void {
  const pitch = 0.021;
  let [left, turned] = [0, false];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i]!, points[i + 1]!];
    const line = subtract(b, a);
    const length = Math.hypot(...line);
    const along = unit(line);
    const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
    const other = cross(along, side);
    for (; left < length; left += pitch) {
      const at = add(a, along, left);
      mesh.within(turned ? { x: along, y: side, z: other, at } : { x: along, y: other, z: [-side[0], -side[1], -side[2]], at }, () =>
        box(mesh, PARTS.steel, [-0.0145, -0.0085, -0.003], [0.0145, 0.0085, 0.003]),
      );
      turned = !turned;
    }
    left -= length;
  }
}
/** A line that hangs between two points. */
const hanging = (a: Vec3, b: Vec3, sag: number, forward: number): Vec3[] =>
  Array.from({ length: 9 }, (_, i): Vec3 => {
    const t = i / 8;
    const low = 4 * t * (1 - t);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * low, a[2] + (b[2] - a[2]) * t + forward * low];
  });
function doorFrame(mesh: MeshWriter, finish: Finish, w: number, h: number, size: number, depth: number, back = 0): void {
  for (const way of [-1, 1]) box(mesh, finish, [Math.min((way * w) / 2, way * (w / 2 - size)), 0, back], [Math.max((way * w) / 2, way * (w / 2 - size)), h, back + depth], { soft: 0.004, step: 0.6 });
  box(mesh, finish, [-w / 2 + size, h - size, back], [w / 2 - size, h, back + depth], { soft: 0.004, step: 0.6 });
}

export const rooms: Models = {
  whiteboard: {
    variants: 6,
    build(mesh, _random, place = 0) {
      const variant = [0, 1, 0, 2, 0, 3][place]!;
      const left = ["board-lecture", "board-wiped", "board-keep", "board-wiped", "board-duty", "board-wiped"][place]!;
      const [w, h, low] = [2.6, 1.2, 0.95];
      const whole: Draw = (part) => {
        board(w, h, left)(part);
        if (variant !== 2) put(part, tray, [w / 2, -0.004, 0]);
        for (const [x, color] of [[1.02, "#1d2f5c"], [1.2, "#5c1c1a"]] as const) {
          if (variant === 0) part.within({ x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1], at: [x, 0.006, 0.035] }, () => cylinder(part, { layer: "plastic", color }, [0, 0, 0], 0.0075, 0.125, 7));
        }
        if (variant < 2) box(part, PARTS.blackPlastic, [1.55, -0.004, 0.012], [1.68, 0.028, 0.055], { soft: 0.005 });
      };
      // Hooks give way before screws do, so it hangs from its left corner, or lies against the wall.
      if (variant === 1) swung(mesh, [-w / 2, low + h, 0], 8, () => put(mesh, whole, [0, -h, 0]));
      else if (variant === 3) mesh.within({ x: [1, 0, 0], y: [0, 0.985, -0.174], z: [0, 0.174, 0.985], at: [-w / 2 + 0.06, 0.01, 0.214] }, () => whole(mesh));
      else put(mesh, whole, [-w / 2, low, 0]);
      if (variant === 2) swung(mesh, [-0.42, low - 0.004, 0.002], 41, () => put(mesh, tray, [0.45, 0, 0]));
    },
  },

  projectorScreen: {
    variants: 6,
    build(mesh, _random, place = 0) {
      const variant = [0, 1, 4, 2, 0, 3][place]!;
      const [half, top] = [1.1, 2.82];
      const housing = () => {
        box(mesh, PARTS.whiteFrame, [-half - 0.08, -0.04, 0.005], [half + 0.08, 0.045, 0.09], { soft: 0.012, step: 0.6 });
        for (const x of [-half - 0.095, half + 0.08]) box(mesh, PARTS.blackPlastic, [x, -0.045, 0.002], [x + 0.015, 0.05, 0.095], { soft: 0.004 });
      };
      const bar = (width: number, x: number, y: number, lean: number) => mesh.within(leaning([x, y, 0.045], 0, 0, lean), () => box(mesh, PARTS.blackPlastic, [-width / 2, -0.012, -0.011], [width / 2, 0.012, 0.011], { soft: 0.004, step: 0.7 }));
      if (variant === 1) {
        // Torn from its lower edge up to the middle, and one half has almost come off.
        put(mesh, housing, [0, top, 0]);
        cloth(mesh, [-half, 0.12], top - 0.03, (t) => 1.02 + t * 0.03, 0.045);
        cloth(mesh, [0.12, half], top - 0.03, (t) => 2.1 - 0.95 * t + 0.1 * Math.sin(t * 13), 0.046);
        bar(1.24, -half + 0.6, 1.02, 0);
        return;
      }
      if (variant === 2) {
        // Rolled up, but one end has come off the wall.
        swung(mesh, [-half, top, 0], 14, () => {
          put(mesh, housing, [half, 0, 0]);
          cloth(mesh, [0.02, 2 * half - 0.02], -0.03, () => -0.24, 0.045);
        });
        return;
      }
      put(mesh, housing, [0, top, 0]);
      if (variant === 4) {
        // Nobody has pulled it down since.
        bar(2 * half + 0.05, 0, top - 0.055, 0);
        return;
      }
      const low = variant === 3 ? 1.75 : 1.02;
      const slope = variant === 3 ? 0.22 : 0;
      cloth(mesh, [-half, half], top - 0.03, (t) => low + slope * t, 0.045);
      for (const x of [-half + 0.02, half - 0.02]) {
        const end = low + (x > 0 ? slope : 0);
        mesh.grid(DARK, [x - 0.02, end, 0.0535], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0.04], [0, (top - 0.05 - end) / 2, top - 0.05 - end]);
      }
      bar(2 * half + 0.05, 0, low + slope / 2, (-Math.atan2(slope, 2 * half) * 180) / Math.PI);
    },
  },

  rollingBoard: {
    build(mesh) {
      for (const x of [-0.8, 0.8]) {
        box(mesh, PARTS.aluminium, [x - 0.018, 0.09, -0.018], [x + 0.018, 1.42, 0.018], { soft: 0.004, step: 0.7 });
        box(mesh, PARTS.aluminium, [x - 0.02, 0.07, -0.25], [x + 0.02, 0.1, 0.25], { soft: 0.005 });
        for (const z of [-0.22, 0.22]) put(mesh, castor, [x, 0, z], x > 0 ? 25 : -40);
        mesh.within({ x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1], at: [x + 0.014, 1.3, 0] }, () => cylinder(mesh, PARTS.blackPlastic, [0, 0, 0], 0.028, 0.03, 8));
      }
      box(mesh, PARTS.aluminium, [-0.782, 0.24, -0.014], [0.782, 0.268, 0.014], { soft: 0.003, step: 0.8 });
      // The board has turned over its middle and stayed there.
      mesh.within(leaning([0, 1.3, 0], 0, 24), () => {
        put(mesh, board(1.54, 0.98, "board-wiped"), [-0.77, -0.49, 0]);
        mesh.within(standing([0, 0, 0], 180), () => put(mesh, board(1.54, 0.98, "board-wiped"), [-0.77, -0.49, 0]));
      });
    },
  },

  wallAc: {
    variants: 4,
    build(mesh, _random, place = 0) {
      const variant = [0, 1, 0, 2][place]!;
      const y = 2.36;
      const cover: Draw = (part) => box(part, OLD_WHITE, [-0.61, -0.25, 0], [0.61, 0, 0.016], { soft: 0.008, step: 0.45 });
      const unit: Draw = (part) => {
        box(part, OLD_WHITE, [-0.62, 0, 0], [0.62, 0.32, 0.2], { soft: 0.022, step: 0.45 });
        box(part, HOLE, [-0.54, 0.004, 0.06], [0.54, 0.05, 0.204], { soft: 0.006, step: 0.6 });
        // The flap that blew the air down.
        part.within(leaning([0, 0.012, 0.19], 0, 38), () => box(part, OLD_WHITE, [-0.53, 0, -0.004], [0.53, 0.055, 0.002], { step: 0.6 }));
        if (variant === 0) put(part, cover, [0, 0.312, 0.196]);
        else {
          // Without its cover the fins of the cooler show.
          box(part, HOLE, [-0.56, 0.07, 0.2], [0.56, 0.29, 0.202], { skip: ["back"], step: 0.6 });
          for (let i = 0; i < 15; i++) box(part, PARTS.aluminium, [-0.54 + i * 0.077, 0.075, 0.2015], [-0.522 + i * 0.077, 0.285, 0.2045], { skip: ["back"] });
        }
      };
      put(mesh, unit, [0, y, 0]);
      if (variant === 1) swung(mesh, [-0.58, y + 0.3, 0.226], 27, () => put(mesh, cover, [0.6, 0.004, 0]));
      // Pipes in white tape that go into the wall.
      tube(mesh, OLD_WHITE, [[0.6, y + 0.06, 0.07], [0.69, y + 0.05, 0.06], [0.7, y - 0.05, 0.05], [0.7, y - 0.32, 0.045], [0.7, y - 0.36, 0]], 0.028, { sides: 8 });
      tube(mesh, PARTS.greyPlastic, [[0.62, y + 0.03, 0.05], [0.655, y - 0.1, 0.03], [0.66, y - 0.7, 0.02], [0.64, y - 1.0, 0.03]], 0.009, { sides: 6 });
    },
  },

  projector: {
    variants: 4,
    build(mesh, _random, place = 0) {
      const variant = [0, 1, 0, 2][place]!;
      const body: Draw = (part) => {
        box(part, OLD_WHITE, [-0.16, -0.115, -0.13], [0.16, 0, 0.13], { soft: 0.014 });
        part.within({ x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0], at: [0.07, -0.06, -0.13] }, () => {
          lathe(part, PARTS.blackPlastic, [[0.045, 0], [0.045, 0.022], [0.036, 0.022], [0.032, 0.008]], { sides: 14 });
          lathe(part, PARTS.darkGlass, [[0.034, 0.008], [0, 0.014]], { sides: 14 });
        });
        for (let i = 0; i < 5; i++) box(part, PARTS.blackPlastic, [-0.13 + i * 0.026, -0.09, 0.13], [-0.118 + i * 0.026, -0.03, 0.1312], { skip: ["back"] });
      };
      lathe(mesh, PARTS.whiteFrame, [[0, -0.012], [0.075, -0.012], [0.075, 0]], { sides: 14 });
      tube(mesh, PARTS.whiteFrame, [[0, -0.01, 0], [0, -0.36, 0]], 0.018, { sides: 8 });
      box(mesh, PARTS.whiteFrame, [-0.1, -0.372, -0.02], [0.1, -0.36, 0.02], { soft: 0.002 });
      if (variant === 0) put(mesh, body, [0, -0.372, 0]);
      else if (variant === 1) mesh.within(leaning([0.075, -0.378, 0.01], 0, 9, -34), () => put(mesh, body, [-0.09, 0, 0]));
      // Cables, with or without something at their end.
      const end: Vec3 = variant === 2 ? [0.1, -0.74, 0.05] : [0.06, -0.44, 0.128];
      tube(mesh, PARTS.rubber, [[0.05, 0, 0.03], [0.07, -0.2, 0.09], [0.11, -0.34, 0.14], end], 0.005, { sides: 5 });
      if (variant === 2) {
        tube(mesh, PARTS.rubber, [[0.03, 0, 0.04], [-0.04, -0.24, 0.07], [-0.06, -0.5, 0.04], [-0.09, -0.62, 0.06]], 0.004, { sides: 5 });
        box(mesh, PARTS.blackPlastic, [0.088, -0.785, 0.042], [0.112, -0.735, 0.058], { soft: 0.003 });
      }
    },
  },

  ceilingAc: {
    variants: 4,
    build(mesh, _random, place = 0) {
      const variant = [0, 1, 0, 2][place]!;
      const [half, inner] = [0.45, 0.25];
      const rim: Finish = OLD_WHITE;
      for (let i = 0; i < 4; i++) {
        mesh.within(standing([0, 0, 0], i * 90), () => {
          const end = i % 2 ? half - 0.07 : half;
          box(mesh, rim, [-end, -0.035, half - 0.07], [end, 0, half], { soft: 0.012, step: 0.5 });
          box(mesh, HOLE, [-0.29, -0.012, inner + 0.045], [0.29, -0.002, half - 0.07]);
          mesh.within(leaning([0, -0.034, inner + 0.052], 0, 58), () => box(mesh, rim, [-0.285, 0, -0.002], [0.285, 0.062, 0.002]));
        });
      }
      for (const way of [-1, 1]) {
        box(mesh, rim, [Math.min(way * inner, way * (inner + 0.045)), -0.035, -inner - 0.045], [Math.max(way * inner, way * (inner + 0.045)), 0, inner + 0.045], { soft: 0.006 });
        box(mesh, rim, [-inner, -0.035, Math.min(way * inner, way * (inner + 0.045))], [inner, 0, Math.max(way * inner, way * (inner + 0.045))], { soft: 0.006 });
      }
      const grille: Draw = (part) => {
        box(part, rim, [-inner, -0.012, 0], [inner, 0, 2 * inner], { soft: 0.004 });
        for (let i = 0; i < 9; i++) box(part, HOLE, [-inner + 0.03, -0.0135, 0.04 + i * 0.048], [inner - 0.03, -0.012, 0.062 + i * 0.048], { skip: ["top"] });
      };
      if (variant === 1) {
        // It opened on its own and has been hanging there ever since.
        box(mesh, HOLE, [-inner, -0.004, -inner], [inner, -0.001, inner], { skip: ["top"] });
        mesh.within({ x: [1, 0, 0], y: [0, 0.17, 0.985], z: [0, -0.985, 0.17], at: [0, -0.03, -inner + 0.004] }, () => grille(mesh));
      } else if (variant === 2) {
        box(mesh, HOLE, [-inner, -0.004, -inner], [inner, -0.001, inner], { skip: ["top"] });
        lathe(mesh, PARTS.blackPlastic, [[0, -0.02], [0.16, -0.02], [0.17, -0.004]], { sides: 16 });
      } else put(mesh, grille, [0, -0.02, -inner]);
    },
  },

  pingPong: {
    variants: 2,
    build(mesh, _random, variant = 0) {
      const net: Finish = { layer: "linen", color: "#2c3431" };
      put(mesh, HALF, [0, 0, 0]);
      if (variant === 0) put(mesh, HALF, [0, 0, 0], 180);
      else {
        // The legs at its end gave way, and it slid down.
        fallen(mesh, HALF_FOLDED, { front: 24 }, [0, 0, -0.735], 180);
      }
      if (variant === 1) return;
      for (const x of [-1, 1]) box(mesh, PARTS.blackSteel, [x * 0.79 - 0.012, 0.72, -0.012], [x * 0.79 + 0.012, 0.915, 0.012], { soft: 0.003 });
      mesh.grid(net, [-0.78, 0.765, 0.0015], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0.78, 1.56], [0, 0.135]);
      mesh.grid(net, [-0.78, 0.765, -0.0015], [[1, 0, 0], [0, 1, 0], [0, 0, -1]], [0, 0.78, 1.56], [0, 0.135]);
      box(mesh, OLD_WHITE, [-0.78, 0.898, -0.004], [0.78, 0.912, 0.004], { step: 0.8 });
    },
  },

  clinicBed: {
    build(mesh) {
      const frame: Finish = { layer: "paintedMetal", color: "#9aa09a", rough: 1.1 };
      const [half, l] = [0.4, 0.96];
      for (const x of [-half, half]) {
        tube(mesh, frame, [[x, 0.45, -l], [x, 0.45, l]], 0.02, { sides: 7, caps: false });
        // Rail along the side, let down on one of them.
        const y = x < 0 ? 0.74 : 0.36;
        tube(mesh, frame, [[x * 1.04, y - 0.24, -0.45], [x * 1.04, y, -0.42], [x * 1.04, y, 0.42], [x * 1.04, y - 0.24, 0.45]], 0.011, { sides: 6 });
        for (const z of [-0.2, 0, 0.2]) tube(mesh, frame, [[x * 1.04, y - 0.24, z], [x * 1.04, y, z]], 0.007, { sides: 5, caps: false });
        tube(mesh, frame, [[x * 1.04, y - 0.24, -0.45], [x * 1.04, y - 0.24, 0.45]], 0.009, { sides: 5, caps: false });
      }
      for (const [z, h] of [[-l, 0.83], [l, 0.7]] as const) {
        for (const x of [-half, half]) {
          tube(mesh, frame, [[x, 0.07, z], [x, h, z]], 0.02, { sides: 7 });
          put(mesh, castor, [x, 0, z], x * 80);
        }
        box(mesh, OLD_WHITE, [-half + 0.02, 0.42, z - 0.012], [half - 0.02, h - 0.03, z + 0.012], { soft: 0.006, step: 0.45 });
        tube(mesh, frame, [[-half, h, z], [half, h, z]], 0.02, { sides: 7 });
      }
      for (let i = 0; i < 7; i++) box(mesh, frame, [-half, 0.448, -0.86 + i * 0.28], [half, 0.456, -0.82 + i * 0.28], { skip: ["bottom"] });
      // The mattress has slid half off.
      mesh.within(leaning([0.05, 0.46, 0.005], 5, 0), () => {
        box(mesh, MATTRESS, [-0.37, 0, -0.38], [0.37, 0.09, 0.9], { soft: 0.022, step: 0.42 });
        mesh.within({ x: [1, 0, 0], y: [0, 0.88, 0.47], z: [0, -0.47, 0.88], at: [0, 0.004, -0.4] }, () => box(mesh, MATTRESS, [-0.37, 0, -0.54], [0.37, 0.085, 0], { soft: 0.022, step: 0.42 }));
      });
      mesh.within(leaning([-0.06, 0.55, 0.42], 38, 0), () => box(mesh, { layer: "poplin", color: "#a5a598", rough: 1.1 }, [-0.25, 0, -0.17], [0.25, 0.09, 0.17], { soft: 0.04 }));
    },
  },

  basin: {
    variants: 5,
    build(mesh, _random, place = 0) {
      const variant = [0, 1, 2, 0, 3][place]!;
      const [half, top] = [0.375, 0.79];
      box(mesh, COUNTER, [-half, top - 0.03, -0.25], [half, top, 0.24], { soft: 0.004, step: 0.38 });
      box(mesh, COUNTER, [-half, top - 0.17, 0.215], [half, top - 0.03, 0.235], { soft: 0.003, step: 0.38 });
      box(mesh, COUNTER, [-half, top, -0.25], [half, top + 0.08, -0.235], { soft: 0.002, step: 0.38 });
      lathe(mesh, CERAMIC, [[0.09, 0], [0.17, 0.05], [0.19, 0.105], [0.193, 0.115], [0.178, 0.115], [0.15, 0.06], [0.05, 0.022], [0, 0.02]], { at: [0, top, 0.02], sides: 22 });
      cylinder(mesh, PARTS.steel, [0, top + 0.0205, 0.02], 0.022, 0.003, 10);
      // The tap, one of them broken off.
      cylinder(mesh, PARTS.chrome, [0, top, -0.19], 0.024, 0.02, 12);
      if (variant !== 2) {
        const turn = variant === 1 ? 48 : 0;
        put(mesh, () => {
          tube(mesh, PARTS.chrome, [[0, 0.01, 0], [0, 0.17, 0], [0, 0.205, 0.03], [0, 0.205, 0.11], [0, 0.185, 0.13]], 0.0115, { sides: 9 });
          box(mesh, PARTS.chrome, [-0.008, 0.2, -0.03], [0.008, 0.216, 0.03], { soft: 0.003 });
        }, [0, top, -0.19], turn);
      }
      tube(mesh, PARTS.greyPlastic, [[0, top - 0.03, 0.02], [0, 0.56, 0.02], [0, 0.5, -0.02], [0, 0.5, -0.12], [0, 0.55, -0.16], [0, 0.55, -0.25]], 0.019, { sides: 8 });
      tube(mesh, PARTS.steel, [[-0.12, top - 0.05, -0.18], [-0.13, 0.6, -0.2], [-0.12, 0.48, -0.245]], 0.007, { sides: 5 });
      // Mirror above it.
      const [low, high] = [1.08, 1.94];
      const pane: Draw = (part) => box(part, MIRROR, [0, 0, 0], [0.7, high - low, 0.006], { skip: ["back"], step: 0.36 });
      const clip = (x: number, y: number) => box(mesh, PARTS.steel, [x - 0.012, y - 0.008, -0.25], [x + 0.012, y + 0.008, -0.235], { soft: 0.002 });
      for (const x of [-0.22, 0.22]) for (const y of [low, high]) clip(x, y);
      if (variant === 0 || variant === 2) put(mesh, pane, [-0.35, low, -0.248]);
      else if (variant === 1) swung(mesh, [-0.22, high, -0.246], 7, () => put(mesh, pane, [-0.13, low - high, 0]));
      else {
        // Only a corner of it is left on the wall.
        const corners = ([[-0.35, low], [0.12, low], [-0.02, low + 0.2], [0.06, low + 0.33], [-0.16, low + 0.52], [-0.35, low + 0.6]] as const).map(([x, y]) => ({ at: [x, y, -0.243] as Vec3, normal: [0, 0, 1] as Vec3, uv: [x, y] as Vec2 }));
        mesh.shape(MIRROR, corners, [0, 1, 2, 0, 2, 4, 2, 3, 4, 0, 4, 5]);
        for (const [x, z, turn, size] of [[0.24, 0.12, 20, 0.05], [0.29, -0.04, 75, 0.035], [-0.27, 0.16, -30, 0.04]] as const) {
          mesh.within(standing([x, top + 0.0015, z], turn), () => mesh.shape(MIRROR, ([[-1, -0.6], [1.2, -0.3], [0.1, 1]] as const).map(([a, b]) => ({ at: [a * size, 0, b * size] as Vec3, normal: [0, 1, 0] as Vec3, uv: [a, b] as Vec2 })), [0, 1, 2]));
        }
      }
    },
  },

  cubicle: {
    variants: 5,
    build(mesh, _random, place = 0) {
      const variant = [0, 1, 2, 1, 3][place]!;
      const panel: Finish = { layer: "plastic", color: "#7d8f8c", rough: 1.05 };
      const [half, back, front, low, high] = [0.525, -0.75, 0.72, 0.13, 1.97];
      for (const way of [-1, 1]) {
        box(mesh, panel, [Math.min(way * half, way * (half - 0.018)), low, back], [Math.max(way * half, way * (half - 0.018)), high, front], { soft: 0.002, step: 0.5 });
        const [a, b] = [way * half, way * 0.31];
        box(mesh, panel, [Math.min(a, b), low, front], [Math.max(a, b), high, front + 0.02], { soft: 0.002, step: 0.6 });
        for (const x of [way * 0.35, way * 0.48]) cylinder(mesh, PARTS.steel, [x, 0, front + 0.01], 0.012, low, 8);
      }
      box(mesh, PARTS.aluminium, [-half, high, front - 0.004], [half, high + 0.03, front + 0.024], { soft: 0.003, step: 0.6 });
      const leaf: Draw = (part) => {
        box(part, panel, [0.002, low + 0.02, 0], [0.616, high - 0.02, 0.018], { soft: 0.002, step: 0.5 });
        for (const z of [-0.012, 0.018]) box(part, PARTS.steel, [0.55, 1.02, z], [0.59, 1.06, z + 0.012], { soft: 0.003 });
        for (const y of [0.4, 1.7]) box(part, PARTS.steel, [-0.004, y, -0.004], [0.05, y + 0.07, 0.022], { soft: 0.002 });
      };
      // Doors of empty cubicles fall open to the inside.
      if (variant === 3) {
        // Off its hinges: it stands on the floor and leans on the wall behind the toilet.
        const [foot, length] = [0.3, high - low - 0.04];
        const lean = Math.asin((foot - back) / length);
        const below = low + 0.02;
        mesh.within(leaning([-0.24, -below * Math.cos(lean), foot + below * Math.sin(lean)], 0, (-lean * 180) / Math.PI), () => leaf(mesh));
      }
      else hinged(mesh, [-0.308, 0, front], 1, [0, -38, -74][variant]!, leaf);
      put(mesh, toilet, [0, 0, -0.3]);
      if (variant === 1) put(mesh, toiletSeat, [0, 0.402, -0.3]);
      else if (variant === 2) mesh.within({ x: [1, 0, 0], y: [0, -0.17, 0.985], z: [0, -0.985, -0.17], at: [0, 0.61, -0.505] }, () => toiletSeat(mesh));
      else mesh.within(standing(variant === 3 ? [0.12, 0, 0.53] : [0.24, 0, 0.2]), () => toiletSeat(mesh));
      // Water that stood in the bowl for years.
      lathe(mesh, { layer: "plastic", color: "#2b261a", rough: 0.12 }, [[0.085, 0.262], [0, 0.262]], { at: [0, 0, -0.3], sides: 14 });
      box(mesh, PARTS.steel, [half - 0.1, 0.72, -0.3], [half - 0.018, 0.84, -0.18], { soft: 0.01 });
    },
  },

  urinal: {
    variants: 3,
    build(mesh, _random, place = 0) {
      const variant = place % 2;
      // A shell that is open to the front: turned around an upright line and cut off at the wall.
      const wall = -0.2;
      const levels: readonly (readonly [y: number, outer: number, inner: number])[] = [[0.52, 0.03, 0], [0.56, 0.13, 0.02], [0.64, 0.19, 0.14], [0.76, 0.205, 0.17], [0.84, 0.2, 0.178]];
      const sides = 14;
      for (const which of [1, 2] as const) {
        const out = which === 1 ? 1 : -1;
        const corners = levels.flatMap((level) => Array.from({ length: sides + 1 }, (_, k) => {
          const angle = (k / sides) * Math.PI;
          const r = level[which];
          return { at: [Math.cos(angle) * r, level[0] + (which === 2 ? 0.03 * (r === 0 ? 1 : 0) : 0), wall + Math.sin(angle) * r * 1.35] as Vec3, normal: [Math.cos(angle) * out, which === 1 ? -0.35 : 0.5, Math.sin(angle) * out] as Vec3, uv: [k * 0.05, level[0]] as Vec2 };
        }));
        const triangles: number[] = [];
        for (let j = 0; j + 1 < levels.length; j++) for (let k = 0; k < sides; k++) {
          const here = j * (sides + 1) + k;
          triangles.push(here, here + 1, here + sides + 2, here, here + sides + 2, here + sides + 1);
        }
        mesh.shape(CERAMIC, corners, triangles);
      }
      const rim = Array.from({ length: sides + 1 }, (_, k): Vec3 => {
        const angle = (k / sides) * Math.PI;
        return [Math.cos(angle) * 0.189, 0.84, wall + Math.sin(angle) * 0.189 * 1.35];
      });
      tube(mesh, CERAMIC, rim, 0.0125, { sides: 6 });
      box(mesh, CERAMIC, [-0.2, 0.62, wall], [0.2, 1.24, wall + 0.035], { soft: 0.014, step: 0.35 });
      if (variant === 0) {
        tube(mesh, PARTS.chrome, [[0, 1.12, wall + 0.03], [0, 1.12, wall + 0.075], [0, 1.24, wall + 0.075], [0, 1.24, wall]], 0.011, { sides: 7 });
        box(mesh, PARTS.chrome, [-0.03, 1.16, wall + 0.06], [0.03, 1.2, wall + 0.11], { soft: 0.006 });
      } else tube(mesh, PARTS.steel, [[0.05, 1.27, wall], [0.05, 1.27, wall + 0.05], [0.07, 1.2, wall + 0.06]], 0.009, { sides: 6 });
      tube(mesh, PARTS.greyPlastic, [[0, 0.54, wall + 0.05], [0, 0.44, wall + 0.05], [0, 0.4, wall + 0.02], [0, 0.4, wall]], 0.02, { sides: 8 });
      box(mesh, { layer: "plastic", color: "#8f928e", rough: 0.9 }, [0.28, 0.45, wall], [0.3, 1.3, wall + 0.38], { soft: 0.004, step: 0.45 });
    },
  },

  closedFireDoor: {
    build(mesh) {
      const [w, h, size, back] = [1.8, 2.28, 0.055, -0.07];
      doorFrame(mesh, PARTS.greySteel, w, h, size, 0.14, back);
      const leaf = fireLeaf(w / 2 - size, h - size - 0.004);
      for (const x of [-w / 2 + size, 0]) put(mesh, leaf, [x, 0, -0.03]);
      // Somebody made sure that nobody gets out: a chain around both bars, with a padlock.
      const [bar, z] = [1.04, 0.068];
      for (const x of [-0.17, 0.17]) {
        chain(mesh, Array.from({ length: 9 }, (_, i): Vec3 => {
          const angle = (i / 8) * Math.PI * 2;
          return [x + (i - 4) * 0.004, bar + Math.sin(angle) * 0.025, z + Math.cos(angle) * 0.025];
        }));
      }
      chain(mesh, hanging([-0.17, bar - 0.01, z + 0.028], [0.17, bar - 0.01, z + 0.028], 0.05, 0.004));
      chain(mesh, hanging([-0.165, bar - 0.02, z + 0.03], [0.165, bar - 0.02, z + 0.03], 0.15, 0.01));
      mesh.within(leaning([0.01, bar - 0.24, z + 0.036], 0, 0, 7), () => {
        box(mesh, { layer: "steel", color: "#8d7440", metal: true, rough: 1.2 }, [-0.026, -0.03, -0.011], [0.026, 0.024, 0.011], { soft: 0.005 });
        tube(mesh, PARTS.steel, [[-0.016, 0.022, 0], [-0.016, 0.058, 0], [-0.009, 0.07, 0], [0.009, 0.07, 0], [0.016, 0.058, 0], [0.016, 0.022, 0]], 0.0038, { sides: 6 });
        box(mesh, PARTS.blackPlastic, [-0.004, -0.012, 0.011], [0.004, 0.004, 0.0116], { skip: ["back"] });
      });
    },
  },

  fireDoor: {
    build(mesh) {
      const [w, h, size] = [1, 2.15, 0.05];
      doorFrame(mesh, PARTS.greySteel, w, h, size, 0.07);
      put(mesh, fireLeaf(w - 2 * size, h - size - 0.004), [-w / 2 + size, 0, 0.004]);
    },
  },

  turquoiseDoor: {
    build(mesh) {
      const [w, h, size, bar] = [0.95, 2.6, 0.05, 2.08];
      doorFrame(mesh, PARTS.whiteFrame, w, h, size, 0.075);
      box(mesh, PARTS.whiteFrame, [-w / 2 + size, bar, 0], [w / 2 - size, bar + 0.05, 0.075], { soft: 0.004 });
      box(mesh, PARTS.darkGlass, [-w / 2 + size, bar + 0.05, 0.01], [w / 2 - size, h - size, 0.014], { skip: ["back"], step: 0.5 });
      box(mesh, TURQUOISE, [-w / 2 + size + 0.003, 0.008, 0.004], [w / 2 - size - 0.003, bar - 0.004, 0.042], { soft: 0.004, step: 0.45 });
      // Raised panels, and a grille to let the air through.
      for (const [low, high] of [[0.95, 1.92]] as const) box(mesh, TURQUOISE, [-0.3, low, 0.042], [0.3, high, 0.05], { soft: 0.006, skip: ["back"], step: 0.5 });
      for (let i = 0; i < 8; i++) mesh.within(leaning([0, 0.2 + i * 0.05, 0.043], 0, 40), () => box(mesh, TURQUOISE, [-0.27, 0, -0.002], [0.27, 0.034, 0.002]));
      mesh.within(facingFront([0.36, 0.98, 0.042]), () => {
        lathe(mesh, PARTS.steel, [[0.03, 0], [0.03, 0.006], [0.012, 0.01], [0.012, 0.03], [0.029, 0.04], [0.031, 0.06], [0, 0.066]], { sides: 14 });
      });
    },
  },

  controlWindow: {
    build(mesh) {
      const [half, low, high, size, depth] = [1.2, 1.28, 2.38, 0.07, 0.075];
      for (const x of [-half, half - size]) box(mesh, WOOD, [x, low, 0], [x + size, high, depth], { soft: 0.005, step: 0.6 });
      for (const y of [low, high - size]) box(mesh, WOOD, [-half + size, y, 0], [half - size, y + size, depth], { soft: 0.005, step: 0.6 });
      const third = (2 * half - 2 * size) / 3;
      for (const i of [1, 2]) box(mesh, WOOD, [-half + size + i * third - 0.02, low + size, 0.01], [-half + size + i * third + 0.02, high - size, depth - 0.01], { soft: 0.004 });
      box(mesh, HOLE, [-half + size, low + size, 0.002], [half - size, high - size, 0.004], { skip: ["back"], step: 0.6 });
      // The middle pane was pushed aside and never closed again.
      for (const [i, z] of [[0, 0.03], [0.82, 0.045], [2, 0.03]] as const) mesh.pane(GLASS.screen, [-half + size + i * third + 0.02, low + size, z], [third - 0.04, 0, 0], [0, high - low - 2 * size, 0]);
    },
  },

  speaker: {
    variants: 3,
    build(mesh, _random, place = 0) {
      const variant = place % 2;
      const y = 2.72;
      box(mesh, PARTS.blackSteel, [-0.04, y - 0.06, 0], [0.04, y + 0.06, 0.008], { soft: 0.002 });
      if (variant === 0) {
        box(mesh, PARTS.blackSteel, [-0.015, y - 0.02, 0.008], [0.015, y + 0.02, 0.05]);
        mesh.within(leaning([0, y, 0.13], 0, 14), () => speakerBox(mesh));
        return;
      }
      tube(mesh, PARTS.rubber, [[0, y, 0.008], [0.02, y - 0.03, 0.06], [0.01, y - 0.28, 0.1], [0, y - 0.46, 0.1]], 0.005, { sides: 5, caps: false });
      mesh.within(leaning([0.012, y - 0.63, 0.105], -24, 0, 7), () => speakerBox(mesh));
    },
  },

  tvStand: {
    variants: 2,
    build(mesh, random, variant = 0) {
      for (const x of [-0.36, 0.36]) {
        box(mesh, PARTS.blackSteel, [x - 0.02, 0.07, -0.28], [x + 0.02, 0.1, 0.26], { soft: 0.005 });
        for (const z of [-0.25, 0.23]) put(mesh, castor, [x, 0, z], x * 60);
      }
      box(mesh, PARTS.blackSteel, [-0.34, 0.072, -0.12], [0.34, 0.098, -0.06], { soft: 0.004 });
      for (const x of [-0.12, 0.12]) box(mesh, PARTS.blackSteel, [x - 0.02, 0.098, -0.11], [x + 0.02, 1.5, -0.07], { soft: 0.004, step: 0.7 });
      box(mesh, PARTS.blackSteel, [-0.26, 0.62, -0.13], [0.26, 0.64, 0.12], { soft: 0.004 });
      box(mesh, PARTS.blackSteel, [-0.2, 1.18, -0.07], [0.2, 1.46, -0.055], { soft: 0.003 });
      const screen = television(1.36, 0.78);
      if (variant === 0) put(mesh, screen, [0, 1.34, -0.062]);
      // Half of its bolts are gone.
      else mesh.within(leaning([0.02, 1.3, -0.022], 0, 6, 9), () => {
        screen(mesh);
        cracks(mesh, random, [0.24, -0.08, 0.0566], [-0.66, 0.66], [-0.36, 0.37]);
      });
    },
  },

  tvWall: {
    variants: 2,
    build(mesh, random, variant = 0) {
      box(mesh, PARTS.blackSteel, [-0.26, 1.45, 0], [0.26, 1.72, 0.012], { soft: 0.002 });
      const screen = television(1.46, 0.84);
      if (variant === 0) put(mesh, screen, [0, 1.6, 0.004]);
      else swung(mesh, [-0.24, 1.7, 0.006], 13, () => mesh.within(standing([0.24, -0.1, 0]), () => {
        screen(mesh);
        cracks(mesh, random, [-0.3, 0.11, 0.0566], [-0.71, 0.71], [-0.39, 0.4]);
      }));
    },
  },

  theatreSeats: {
    variants: 12,
    build(mesh, random, variant = 0) {
      const [count, pitch] = [8, 0.575];
      const missing = new Map([[1, 5], [4, 0], [6, 2], [9, 6], [11, 3]]).get(variant);
      box(mesh, PARTS.blackSteel, [-2.3, 0.3, -0.16], [2.3, 0.345, -0.115], { soft: 0.004, step: 0.6 });
      for (let i = 0; i <= count; i++) {
        const x = (i - count / 2) * pitch;
        if (i % 2 === 0) {
          box(mesh, PARTS.blackSteel, [x - 0.018, 0, -0.17], [x + 0.018, 0.6, -0.105], { soft: 0.003 });
          box(mesh, PARTS.blackSteel, [x - 0.05, 0, -0.23], [x + 0.05, 0.012, 0.0], { soft: 0.003 });
        }
        box(mesh, PARTS.blackPlastic, [x - 0.026, 0.58, -0.2], [x + 0.026, 0.615, 0.17], { soft: 0.012 });
        box(mesh, PARTS.blackPlastic, [x - 0.013, 0.34, -0.17], [x + 0.013, 0.585, 0.09], { soft: 0.006 });
      }
      for (let i = 0; i < count; i++) {
        const x = (i - count / 2 + 0.5) * pitch;
        if (i === missing) continue;
        const luck = random();
        mesh.within(standing([x, 0, 0]), () => theatreSeat(mesh, luck < 0.28, luck < 0.84 || luck > 0.92, luck < 0.92));
      }
      // Some cushions that came off lie in front of the row.
      if (variant % 4 === 3) fallen(mesh, looseCushion, { right: 8 }, [random() * 3.4 - 1.7, 0, 0.12], random() * 50 - 25);
    },
  },
};
