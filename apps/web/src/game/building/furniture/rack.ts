import { type Finish, PARTS } from "../finishes";
import { leaning, MeshWriter, standing, type Vec2, type Vec3 } from "../mesh";
import { box, lathe, tube } from "../shapes";
import { swung } from "./disorder";
import { niche } from "./storage";
import { keyboard } from "./tables";

// A server rack: a black cabinet without its door, with what is left of the network of the faculty. Halfway up a console is
// pulled out of it, and above that is the panel that the players plug a drive and a cable into. What glows on it is drawn by
// `racks/rack-face.ts`, because it changes during a match. This file says where.

/** Places on a rack that stands on the origin with its front to the south, in metres. */
export const RACK = {
  /** The line of light over everything, which fills up while the rack is repaired. */
  bar: { at: [0, 2.008, 0.3015], size: [0.6, 0.026] },
  /** The screen of the console, which leans back by so many degrees. Its picture stands `raised` over its lower edge. */
  screen: { foot: [0, 1.018, 0.262], lean: -11, raised: [0, 0.146, 0.0135], size: [0.4, 0.25] },
  /** The middle of the keys. */
  keys: [0, 1.03, 0.385],
  /** Where the drive and the cable go in, and the little signs over them. */
  sockets: { usb: [-0.15, 1.398, 0.262], lan: [0.15, 1.398, 0.262] },
  signs: { usb: [-0.15, 1.437, 0.2625], lan: [0.15, 1.437, 0.2625], size: [0.12, 0.034] },
  /** Where the network goes on: a free port of the switch. */
  port: [0.196, 1.79, 0.252],
} as const;

/** What it gives light with, seen from where it stands. Its colour is up to the match. */
export const RACK_LIGHTS = [
  { at: [0, 2.008, 0.3], towards: "front", size: RACK.bar.size, candela: 90 },
  { at: [0, 1.16, 0.26], towards: "front", size: RACK.screen.size, candela: 34 },
] as const;

/** Height of one unit, and where the first of the 42 begins. */
const [UNIT, FIRST] = [0.04445, 0.08];
/** Half the width of what is screwed in, where its face is, and how deep it goes. */
const [HALF, FACE, DEEP] = [0.241, 0.25, -0.3];
/** Front, back and half the width of the cabinet. */
const [FRONT, BACK, WIDE] = [0.3, -0.45, 0.4];

const FRAME: Finish = { layer: "paintedMetal", color: "#1d1e20", wear: 0.55 };
const INSIDE: Finish = { layer: "paintedMetal", color: "#121314", rough: 1.2 };
const HOLE: Finish = { layer: "rubber", color: "#08090a", rough: 1.5, wear: 0.2 };
const DARK: Finish = { layer: "paintedMetal", color: "#26282b", rough: 1.05, wear: 0.6 };
const GREY: Finish = { layer: "paintedMetal", color: "#4c5157", wear: 0.6 };
const SILVER: Finish = { layer: "steel", color: "#7d8287", metal: true, rough: 1.2 };
const SLATE: Finish = { layer: "paintedMetal", color: "#2d3a49", wear: 0.7 };
const SCREEN: Finish = { layer: "plastic", color: "#0a0c0e", rough: 0.35, wear: 1 };
const BLUE: Finish = { layer: "plastic", color: "#1f5fae", rough: 0.8 };
const YELLOW: Finish = { layer: "plastic", color: "#c39a24", rough: 0.9 };
const TIE: Finish = PARTS.whitePlastic;
const CABLES = ["#2f66b5", "#2f66b5", "#9a9c99", "#c09a2c", "#2d2e31", "#8a3830", "#3f8a5b"].map((color): Finish => ({ layer: "rubber", color, rough: 0.8 }));
const POWER: Finish = { layer: "rubber", color: "#17181a", rough: 0.9 };

const height = (unit: number) => FIRST + unit * UNIT;

/** Flat pieces on a face that looks to the front, each given by its middle and its size. */
function pieces(mesh: MeshWriter, finish: Finish, z: number, list: readonly (readonly [x: number, y: number, w: number, h: number])[]): void {
  const corners = list.flatMap(([x, y, w, h]) =>
    ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => ({ at: [x + (a * w) / 2, y + (b * h) / 2, z] as Vec3, normal: [0, 0, 1] as Vec3, uv: [x + (a * w) / 2, y + (b * h) / 2] as Vec2 })),
  );
  mesh.shape(finish, corners, list.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
}

const row = (count: number, first: number, pitch: number) => Array.from({ length: count }, (_, i) => first + i * pitch);

/** Something of so many units that is screwed in, with its two ears. */
function device(mesh: MeshWriter, finish: Finish, unit: number, units: number): [low: number, high: number] {
  const [low, high] = [height(unit) + 0.0012, height(unit + units) - 0.0012];
  box(mesh, finish, [-HALF + 0.02, low, DEEP], [HALF - 0.02, high, FACE], { soft: 0.002, skip: ["back"], step: 0.6 });
  for (const side of [-1, 1]) {
    box(mesh, FRAME, [Math.min(side * HALF, side * (HALF - 0.021)), low, FACE - 0.006], [Math.max(side * HALF, side * (HALF - 0.021)), high, FACE + 0.001], { skip: ["back"] });
    pieces(mesh, PARTS.steel, FACE + 0.0018, (units > 1 ? [low + 0.012, high - 0.012] : [(low + high) / 2]).map((y) => [side * (HALF - 0.009), y, 0.009, 0.009] as const));
  }
  return [low, high];
}

/** A server with rows of drives behind handles. `missing` are the ones that somebody pulled out. */
function drives(mesh: MeshWriter, lamps: Vec3[], unit: number, units: number, [columns, rows]: Vec2, upright: boolean, missing: readonly number[]): void {
  const [low, high] = device(mesh, DARK, unit, units);
  const [x0, x1] = [-0.185, 0.205];
  const [w, h] = [(x1 - x0) / columns, (high - low - 0.008) / rows];
  for (let i = 0; i < columns * rows; i++) {
    const [x, y] = [x0 + (i % columns) * w, low + 0.004 + Math.floor(i / columns) * h];
    if (missing.includes(i)) {
      pieces(mesh, HOLE, FACE + 0.0012, [[x + w / 2, y + h / 2, w - 0.003, h - 0.003]]);
      continue;
    }
    box(mesh, GREY, [x + 0.0015, y + 0.0015, FACE], [x + w - 0.0015, y + h - 0.0015, FACE + 0.007], { soft: 0.0015, skip: ["back"] });
    pieces(mesh, HOLE, FACE + 0.0074, [upright ? [x + w / 2, y + h * 0.6, w * 0.42, h * 0.62] : [x + w * 0.58, y + h / 2, w * 0.66, h * 0.42]]);
  }
  lamps.push([-0.204, low + 0.014, FACE + 0.002], [-0.204, low + 0.028, FACE + 0.002]);
}

/** A flat server: a grille, and a strip with its button and its lamps. */
function flat(mesh: MeshWriter, lamps: Vec3[], unit: number, open = false): void {
  const [low, high] = device(mesh, open ? INSIDE : DARK, unit, 1);
  const y = (low + high) / 2;
  if (open) pieces(mesh, HOLE, FACE + 0.0012, [[0.01, y, 0.4, 0.034]]);
  else pieces(mesh, HOLE, FACE + 0.0012, row(22, -0.142, 0.0158).flatMap((x) => [[x, y + 0.0085, 0.0118, 0.0125], [x, y - 0.0085, 0.0118, 0.0125]] as const));
  pieces(mesh, SILVER, FACE + 0.0013, [[-0.2, y, 0.024, 0.032]]);
  lamps.push([-0.174, y + 0.008, FACE + 0.002], [-0.174, y - 0.008, FACE + 0.002]);
}

/** Two rows of ports. In a switch every pair has its lamp over it. Returns where a cable goes in. */
function ports(mesh: MeshWriter, unit: number, finish: Finish, lamps?: Vec3[]): Vec3[] {
  const [low, high] = device(mesh, finish, unit, 1);
  const y = (low + high) / 2;
  const xs = row(12, -0.152, 0.0268);
  const at = xs.flatMap((x) => [[x, y - 0.0085], [x, y + 0.007]] as const);
  pieces(mesh, lamps ? SILVER : GREY, FACE + 0.0011, xs.map((x) => [x, y - 0.0007, 0.0215, 0.0325] as const));
  pieces(mesh, HOLE, FACE + 0.0017, at.map(([x, high]) => [x, high, 0.0135, 0.0108] as const));
  lamps?.push(...xs.map((x): Vec3 => [x, y + 0.0165, FACE + 0.002]));
  return at.map(([x, y]) => [x, y, FACE + 0.002]);
}

/** A blank plate with slots, which hides an empty place. */
function blank(mesh: MeshWriter, units: number): void {
  const high = units * UNIT - 0.002;
  box(mesh, DARK, [-HALF, 0, 0], [HALF, high, 0.0025], { soft: 0.001, step: 0.6 });
  for (let i = 0; i < units; i++) pieces(mesh, HOLE, 0.0031, row(9, -0.176, 0.044).map((x) => [x, (i + 0.5) * UNIT, 0.034, 0.006] as const));
}

/** A bundle that runs down beside everything, held by ties. */
function bundle(mesh: MeshWriter, random: () => number, x: number, [high, low]: Vec2, finishes: readonly Finish[]): void {
  finishes.forEach((finish, i) => {
    const angle = (i / finishes.length) * Math.PI * 2;
    const points = Array.from({ length: 9 }, (_, k): Vec3 => {
      const loose = k % 3 === 0 ? 0.006 : 0.013;
      return [x + Math.cos(angle) * loose + (random() - 0.5) * 0.008, high + ((low - high) * k) / 8, 0.215 + Math.sin(angle) * loose + (random() - 0.5) * 0.008];
    });
    tube(mesh, finish, points, 0.0036, { sides: 5, caps: false });
  });
  for (const t of [0, 3, 6]) {
    const y = high + ((low - high) * t) / 8;
    lathe(mesh, TIE, [[0.0125, -0.003], [0.0135, -0.003], [0.0135, 0.003], [0.0125, 0.003]], { at: [x, y, 0.215], sides: 8 });
  }
}

/** The console: a tray with keys that is pulled out, and a screen that stands up behind them. */
function terminal(mesh: MeshWriter): void {
  const { foot: [x, y, z], lean } = RACK.screen;
  for (const side of [-1, 1]) box(mesh, SILVER, [Math.min(side * 0.241, side * 0.234), 0.985, -0.1], [Math.max(side * 0.241, side * 0.234), 1.008, 0.44], { step: 0.3 });
  box(mesh, DARK, [-0.233, 0.982, -0.05], [0.233, 1.004, 0.455], { soft: 0.003, step: 0.25 });
  box(mesh, GREY, [-0.12, 0.984, 0.455], [0.12, 0.998, 0.462], { soft: 0.002, skip: ["back"] });
  mesh.within(standing([RACK.keys[0], 1.0045, RACK.keys[2]], 0), () => keyboard(mesh));
  mesh.within(leaning([x, y, z], 0, lean), () => {
    box(mesh, DARK, [-0.225, 0, -0.012], [0.225, 0.292, 0.011], { soft: 0.004, step: 0.25 });
    pieces(mesh, SCREEN, 0.0122, [[0, RACK.screen.raised[1], 0.412, 0.262]]);
    for (const side of [-1, 1]) lathe(mesh, FRAME, [[0, -0.014], [0.011, -0.014], [0.011, 0.014], [0, 0.014]], { at: [side * 0.17, 0, -0.006], sides: 8 });
  });
}

/** The panel with the two sockets, framed in colours that can be seen by the light of a torch. */
function sockets(mesh: MeshWriter, unit: number): void {
  device(mesh, SLATE, unit, 2);
  const { usb, lan } = RACK.sockets;
  for (const [[x, y], finish, [w, h]] of [[usb, BLUE, [0.02, 0.0085]], [lan, YELLOW, [0.019, 0.016]]] as const) {
    box(mesh, finish, [x - 0.026, y - 0.018, FACE], [x + 0.026, y + 0.018, FACE + 0.009], { soft: 0.003, skip: ["back"] });
    pieces(mesh, HOLE, FACE + 0.0094, [[x, y, w, h]]);
  }
  for (const [x, y] of [RACK.signs.usb, RACK.signs.lan]) box(mesh, PARTS.blackPlastic, [x - 0.064, y - 0.02, FACE], [x + 0.064, y + 0.02, FACE + 0.0115], { soft: 0.002, skip: ["back"] });
  // An old label that nobody can read any more.
  pieces(mesh, { layer: "linen", color: "#a9a48f", rough: 1.2 }, FACE + 0.0012, [[0, 1.4, 0.09, 0.03]]);
}

/** What keeps the power on. */
function battery(mesh: MeshWriter, lamps: Vec3[], unit: number): void {
  const [low, high] = device(mesh, PARTS.blackPlastic, unit, 3);
  pieces(mesh, HOLE, FACE + 0.0012, row(6, low + 0.02, 0.0165).flatMap((y) => [[-0.13, y, 0.13, 0.0085], [0.14, y, 0.11, 0.0085]] as const));
  box(mesh, GREY, [-0.045, low + 0.03, FACE], [0.055, high - 0.025, FACE + 0.006], { soft: 0.003, skip: ["back"] });
  pieces(mesh, SCREEN, FACE + 0.0065, [[0.005, high - 0.05, 0.08, 0.034]]);
  pieces(mesh, SILVER, FACE + 0.0066, row(3, -0.02, 0.025).map((x) => [x, low + 0.042, 0.014, 0.008] as const));
  lamps.push([-0.02, low + 0.055, FACE + 0.007], [0.005, low + 0.055, FACE + 0.007], [0.03, low + 0.055, FACE + 0.007]);
}

/** Cables between ports, each of which hangs out as far as it is too long. */
function patches(mesh: MeshWriter, random: () => number, from: readonly Vec3[], to: readonly Vec3[], count: number): void {
  for (let i = 0; i < count; i++) {
    const [a, b] = [from[Math.floor(random() * from.length)]!, to[Math.floor(random() * to.length)]!];
    const [out, drop, aside] = [0.022 + random() * 0.03, 0.015 + random() * 0.07, (random() - 0.5) * 0.06];
    const middle = (a[0] + b[0]) / 2 + aside;
    tube(mesh, CABLES[Math.floor(random() * CABLES.length)]!, [
      a, [a[0], a[1] - 0.003, FACE + 0.02], [(a[0] + middle) / 2, a[1] - drop * 0.6, FACE + out], [middle, (a[1] + b[1]) / 2 - drop, FACE + out],
      [(b[0] + middle) / 2, b[1] - drop * 0.4, FACE + out * 0.9], [b[0], b[1] - 0.003, FACE + 0.02], b,
    ], 0.0038, { sides: 5, caps: false });
    for (const [x, y] of [a, b]) box(mesh, PARTS.greyPlastic, [x - 0.0055, y - 0.0045, FACE + 0.001], [x + 0.0055, y + 0.0045, FACE + 0.016], { skip: ["back"] });
  }
}

/** Cables that were pulled out of something and hang there. */
function loose(mesh: MeshWriter, random: () => number, y: number, count: number, longest: number): void {
  for (let i = 0; i < count; i++) {
    const x = (random() - 0.5) * 0.36;
    const long = longest * (0.4 + 0.6 * random());
    const [out, aside] = [0.015 + random() * 0.03, (random() - 0.5) * 0.1];
    const end: Vec3 = [x + aside, y - long, FACE + out];
    tube(mesh, CABLES[Math.floor(random() * CABLES.length)]!, [[x, y + 0.02, 0.02], [x, y + 0.012, FACE - 0.05], [x + aside * 0.2, y - 0.012, FACE + out * 0.8], [x + aside * 0.7, y - long * 0.5, FACE + out * 1.2], end], 0.0038, { sides: 5 });
    box(mesh, PARTS.greyPlastic, [end[0] - 0.0055, end[1] - 0.018, end[2] - 0.0045], [end[0] + 0.0055, end[1] + 0.002, end[2] + 0.0045]);
  }
}

function cabinet(mesh: MeshWriter): void {
  box(mesh, FRAME, [-WIDE + 0.02, 0, BACK + 0.03], [WIDE - 0.02, 0.055, FRONT - 0.03], { skip: ["top", "bottom"] });
  for (const side of [-1, 1]) {
    const [a, b] = [Math.min(side * WIDE, side * (WIDE - 0.014)), Math.max(side * WIDE, side * (WIDE - 0.014))];
    box(mesh, FRAME, [a, 0.045, BACK], [b, 2.1, FRONT], { soft: 0.003, step: 0.45 });
    // A lock and the seam of the panel, which can be taken off.
    box(mesh, INSIDE, [side > 0 ? b : a - 0.0012, 0.1, BACK + 0.05], [side > 0 ? b + 0.0012 : a, 0.106, FRONT - 0.05]);
    // Posts of the frame, and the rails that everything is screwed to.
    box(mesh, FRAME, [Math.min(side * (WIDE - 0.014), side * (WIDE - 0.05)), 0.055, FRONT - 0.03], [Math.max(side * (WIDE - 0.014), side * (WIDE - 0.05)), 1.965, FRONT], { soft: 0.002, step: 0.5 });
    const [r0, r1] = [Math.min(side * (HALF - 0.012), side * (HALF + 0.028)), Math.max(side * (HALF - 0.012), side * (HALF + 0.028))];
    box(mesh, GREY, [r0, 0.055, FACE - 0.022], [r1, 1.965, FACE - 0.0065], { step: 0.5 });
    pieces(mesh, HOLE, FACE - 0.006, row(42, FIRST + UNIT / 2, UNIT).map((y) => [side * (HALF + 0.012), y, 0.008, 0.008] as const));
  }
  niche(mesh, INSIDE, [-WIDE + 0.014, WIDE - 0.014], [0.055, 1.965], [BACK + 0.014, FRONT - 0.03]);
  box(mesh, FRAME, [-WIDE + 0.014, 0.045, BACK], [WIDE - 0.014, 1.965, BACK + 0.012], { step: 0.5, skip: ["front"] });
  // The head, with the line of light in a groove.
  box(mesh, FRAME, [-WIDE, 2.085, BACK], [WIDE, 2.1, FRONT], { soft: 0.003, step: 0.45 });
  box(mesh, FRAME, [-WIDE + 0.014, 1.963, FRONT - 0.03], [WIDE - 0.014, 2.086, FRONT], { soft: 0.002, step: 0.3, skip: ["back", "top"] });
  const { at: [x, y], size: [w, h] } = RACK.bar;
  pieces(mesh, HOLE, FRONT + 0.0006, [[x, y, w + 0.02, h + 0.016]]);
}

/** A whole rack. Returns where its little lamps are, which is the same on every one. */
export function serverRack(mesh: MeshWriter, random: () => number): Vec3[] {
  const lamps: Vec3[] = [];
  const one = (count: number) => Math.floor(random() * count);
  cabinet(mesh);
  battery(mesh, lamps, 0);
  drives(mesh, lamps, 4, 4, [4, 6], false, [one(24), one(24)]);
  const first = one(14);
  drives(mesh, lamps, 8, 2, [20, 1], true, [first, first + 1, first + 4]);
  loose(mesh, random, height(11), 4, 0.24);
  drives(mesh, lamps, 11, 2, [4, 3], false, [one(12)]);
  flat(mesh, lamps, 13);
  flat(mesh, lamps, 14);
  // It hangs on its last screw.
  swung(mesh, [-HALF + 0.009, height(17) - 0.012, FACE + 0.003], 9 + random() * 8, () => mesh.within(standing([HALF - 0.009, 0.012 - 2 * UNIT, 0], 0), () => blank(mesh, 2)));
  loose(mesh, random, height(20), 6, 0.2);
  terminal(mesh);
  drives(mesh, lamps, 26, 2, [4, 3], false, [one(12)]);
  sockets(mesh, 29);
  flat(mesh, lamps, 31);
  flat(mesh, lamps, 32, true);
  loose(mesh, random, height(36), 7, 0.17);
  const low = ports(mesh, 36, SLATE, lamps);
  const high = ports(mesh, 38, SLATE, lamps);
  const panel = ports(mesh, 40, PARTS.blackPlastic);
  patches(mesh, random, panel, high, 11);
  patches(mesh, random, high, low, 7);
  mesh.within(standing([0, height(41), FACE], 0), () => blank(mesh, 1));
  bundle(mesh, random, 0.317, [1.9, 0.12], [0, 1, 2, 3, 4, 6].map((i) => CABLES[i]!));
  bundle(mesh, random, -0.317, [1.62, 0.12], [POWER, POWER, POWER, CABLES[2]!]);
  return lamps;
}

const WHITE_POST: Finish = { layer: "paintedMetal", color: "#cfd0cb", wear: 0.9 };

/**
 * What a class practised on: a frame of two white posts without any walls, with whatever fitted into it. It stands on the
 * origin with its front to the south, and has not worked for years.
 */
export function openRack(mesh: MeshWriter, random: () => number, variant = 0): void {
  mesh.within(standing([0, 0, -0.12]), () => {
    for (const side of [-1, 1]) {
      const at = (x: number) => side * x;
      const post = (x0: number, x1: number, z0: number, z1: number) =>
        box(mesh, WHITE_POST, [Math.min(at(x0), at(x1)), 0.06, z0], [Math.max(at(x0), at(x1)), 2.02, z1], { soft: 0.003, step: 0.5 });
      post(0.228, 0.29, FACE - 0.012, FACE - 0.006);
      post(0.284, 0.29, FACE - 0.13, FACE - 0.012);
      post(0.244, 0.29, FACE - 0.136, FACE - 0.13);
      box(mesh, WHITE_POST, [Math.min(at(0.215), at(0.3)), 0, FACE - 0.42], [Math.max(at(0.215), at(0.3)), 0.06, FACE + 0.2], { soft: 0.006 });
      pieces(mesh, HOLE, FACE - 0.0054, row(42, FIRST + UNIT / 2, UNIT).map((y) => [side * (HALF + 0.012), y, 0.008, 0.008] as const));
    }
    box(mesh, WHITE_POST, [-0.29, 2.02, FACE - 0.14], [0.29, 2.05, FACE], { soft: 0.004, step: 0.3 });
    const one = (count: number) => Math.floor(random() * count);
    const none: Vec3[] = [];
    // Nothing hides their backs here, or where their power comes from.
    for (const [unit, units] of [[1, 2], [4, 1], [5, 1], [6, 1], [8, 1], [18, 1], [20, 1], [22, 1], [24, 1], [25, 1], [27, 1], [29, 1], [31, 1], [35, 1], [38, 1]] as const) {
      const [low, high] = [height(unit) + 0.0012, height(unit + units) - 0.0012];
      mesh.within(standing([0, 0, DEEP], 180), () => {
        pieces(mesh, INSIDE, 0, [[0, (low + high) / 2, 2 * HALF - 0.04, high - low]]);
        pieces(mesh, HOLE, 0.0012, [[-0.1, (low + high) / 2, 0.12, 0.024], [0.06, (low + high) / 2, 0.08, 0.024], [0.17, (low + high) / 2, 0.03, 0.022]]);
        if (random() < 0.6) tube(mesh, POWER, [[0.17, low + 0.02, 0.004], [0.18, low - 0.01, 0.05], [0.22 + random() * 0.03, low - 0.12, 0.03], [0.25, Math.max(0.1, low - 0.5), 0.01]], 0.0042, { sides: 5 });
      });
    }
    drives(mesh, none, 1, 2, [4, 3], false, [one(12), one(12)]);
    for (const unit of [4, 5, 6, 8]) flat(mesh, none, unit, random() < 0.3);
    // A tray with keys that nobody pushed back.
    box(mesh, WHITE_POST, [-HALF, height(15), -0.1], [HALF, height(15) + 0.018, FACE + 0.17], { soft: 0.003, step: 0.25 });
    if (variant !== 1) mesh.within(standing([0.01, height(15) + 0.019, FACE + 0.07], random() * 16 - 8), () => keyboard(mesh));
    const switches = [[18, SLATE], [20, PARTS.blackPlastic], [22, SLATE], [27, SLATE], [31, PARTS.blackPlastic], [35, SLATE]] as const;
    const found = switches.filter((_, i) => i !== variant + 1).map(([unit, finish]) => ports(mesh, unit, finish));
    patches(mesh, random, found[0]!, found[1]!, 12);
    patches(mesh, random, found[1]!, found[2]!, 10);
    patches(mesh, random, found[3]!, found[4]!, 14);
    for (const unit of [24, 25, 29, 38]) flat(mesh, none, unit, random() < 0.25);
    loose(mesh, random, height(27), 8, 0.4);
    loose(mesh, random, height(18), 7, 0.5);
    if (variant === 2) {
      swung(mesh, [-HALF + 0.009, height(34) - 0.012, FACE + 0.003], 15, () => mesh.within(standing([HALF - 0.009, 0.012 - 2 * UNIT, 0], 0), () => blank(mesh, 2)));
      loose(mesh, random, height(40), 6, 0.9);
    } else flat(mesh, none, 40);
    bundle(mesh, random, 0.262, [1.86, 0.1], [0, 1, 4, 6, 6].map((i) => CABLES[i]!));
    bundle(mesh, random, -0.262, [1.74, 0.5], [6, 6, 3, 2].map((i) => CABLES[i]!));
  });
}

export const rackLamps = (): Vec3[] => serverRack(new MeshWriter(), Math.random);
