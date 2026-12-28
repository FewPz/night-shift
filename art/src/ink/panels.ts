// The comic that is shown before a match. Our own models stand in front of the building, or of what is painted here.
import { type Color, css } from "./plate";
import { fill, type Point, random, stroke } from "./strokes";

export type Place = readonly [x: number, y: number, z: number];
/** Where a place in the building is in the picture, in pixels. */
export type View = (at: Place) => Point;
export type Scenery = (brush: CanvasRenderingContext2D, view: View, side: number) => void;
interface Lamp {
  from: Place;
  to: Place;
  color?: string;
  bright?: number;
}

export interface Panel {
  /** Of the picture, in pixels. */
  size: readonly [width: number, height: number];
  /** Everything else is measured from here. */
  at: Place;
  camera: Place;
  to: Place;
  /** Of the lens, in degrees, for the longer side. */
  wide: number;
  /** Who is there, what they have done until now, and which bones are turned by hand. */
  people: readonly { model: string; at: Place; turn: number; state: Record<string, number>; turns?: Record<string, Place> }[];
  lamps: readonly Lamp[];
  /** Lights up the building. Without it, all that is behind the people is painted. */
  room?: readonly Lamp[];
  /** What the ground is printed with, from dark to light. */
  tones: readonly [Color, Color, Color];
  behind?: Scenery;
  front?: Scenery;
}

const between = (a: number, b: number, t: number) => a + (b - a) * t;
const far = ([ax, ay]: Point, [bx, by]: Point) => Math.hypot(bx - ax, by - ay);

/** Something that shines, on top of what is there. */
function glow(brush: CanvasRenderingContext2D, [x, y]: Point, radius: number, color: Color, alpha: number): void {
  const light = brush.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, css(color, alpha));
  light.addColorStop(0.35, css(color, alpha * 0.4));
  light.addColorStop(1, css(color, 0));
  brush.save();
  brush.globalCompositeOperation = "lighter";
  brush.fillStyle = light;
  brush.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  brush.restore();
}

const [GREEN, AMBER]: [Color, Color] = [[110, 255, 170], [255, 150, 50]];
/** Server racks from one place on the floor to another. `works` says how much of each is running. */
const racks = (from: readonly [x: number, z: number], to: readonly [x: number, z: number], works: readonly number[]): Scenery => (brush, view) => {
  const lights: [Point, number, Color][] = [];
  works.forEach((running, i) => {
    const at = (u: number, y: number): Point => {
      const t = (i + u) / works.length;
      return view([between(from[0], to[0], t), y, between(from[1], to[1], t)]);
    };
    const part = (u: number, v: number, low: number, high: number, color: string) => fill(brush, [at(u, low), at(v, low), at(v, high), at(u, high)], color);
    const metre = far(at(0.5, 0.6), at(0.5, 1.6));
    part(0, 1, 0, 2.1, "#050807");
    for (const u of [0.02, 0.92]) part(u, u + 0.06, 0.03, 2.07, "#2b3835");
    part(0.02, 0.98, 2.04, 2.08, "#3a4a46");
    for (let unit = 0; unit < 22; unit++) {
      const r = (k: number) => random(131 + i * 977 + unit * 31 + k);
      const y = 0.08 + unit * 0.089;
      // Some places are empty.
      if (r(0) < 0.1) continue;
      const shade = 26 + 26 * r(1);
      part(0.09, 0.91, y, y + 0.078, css([shade * 0.75, shade, shade * 0.95]));
      part(0.09, 0.91, y + 0.07, y + 0.078, css([shade * 1.7, shade * 2.1, shade * 2]));
      const holes = r(2) < 0.6 ? 16 : 7;
      for (let k = 0; k < holes; k++) {
        const u = 0.34 + (0.54 * k) / holes;
        part(u, u + 0.3 / holes, y + 0.016, y + 0.058, "#060a09");
      }
      const works = r(3) < running;
      for (let k = 0; k < 2 + Math.floor(4 * r(4)); k++) {
        const color = works ? GREEN : AMBER;
        if (!works && r(5 + k) < 0.62) continue;
        const place = at(0.13 + 0.035 * k, y + 0.04);
        brush.fillStyle = css(color.map((value) => between(value, 255, 0.35)) as unknown as Color);
        brush.beginPath();
        brush.arc(...place, Math.max(1.6, metre * 0.0085), 0, 7);
        brush.fill();
        lights.push([place, metre * 0.075, color]);
      }
    }
    // Cables from one unit to another.
    for (let k = 0; k < 7; k++) {
      const r = (n: number) => random(61 + i * 389 + k * 17 + n);
      const [high, low] = [0.9 + 1.05 * r(0), 0.25 + 0.7 * r(1)];
      const [u, v] = [0.3 + 0.6 * r(2), 0.3 + 0.6 * r(3)];
      const way = [at(u, high), at(between(u, v, 0.3) + 0.1 * (r(4) - 0.5), between(high, low, 0.6)), at(between(u, v, 0.7), low - 0.1 * r(5)), at(v, low)];
      stroke(brush, way, metre * 0.03, "#040605");
      stroke(brush, way, metre * 0.016, k % 3 ? "#2f6d9c" : "#8c6a2a");
    }
  });
  for (const [place, radius, color] of lights) glow(brush, place, radius, color, 0.5);
};

/** Rays that shoot out of one place. They begin `near` it, as a share of the picture. */
const rays = (from: Place, color: string, count: number, near: number): Scenery => (brush, view, side) => {
  const [x, y] = view(from);
  for (let i = 0; i < count; i++) {
    const r = (k: number) => random(53 + i * 7 + k);
    const way = ((i + 0.7 * r(0)) / count) * Math.PI * 2;
    const half = (Math.PI / 2 / count) * (0.4 + r(1));
    const begin = side * near * (0.7 + 0.7 * r(2));
    const point = (angle: number, long: number): Point => [x + Math.cos(angle) * long, y + Math.sin(angle) * long];
    fill(brush, [point(way, begin), point(way - half, side * 1.6), point(way + half, side * 1.6)], color);
  }
};
/** A star with uneven points, where something hits. */
const star = (at: Place, radius: number, points: number, color: string): Scenery => (brush, view, side) => {
  const [x, y] = view(at);
  fill(brush, Array.from({ length: points * 2 }, (_, i): Point => {
    const long = side * radius * (i % 2 ? 0.52 + 0.1 * random(1 + i) : 0.8 + 0.45 * random(1 + i));
    const way = ((i + 0.35 * random(i + 51)) / points) * Math.PI;
    return [x + Math.cos(way) * long, y + Math.sin(way) * long];
  }), color);
};
const all = (...parts: readonly Scenery[]): Scenery => (brush, view, side) => parts.forEach((part) => part(brush, view, side));
/** Darkness on the floor below something. */
const shadow = ([x, y, z]: Place, wide: number, deep: number): Scenery => (brush, view, side) => {
  brush.save();
  brush.filter = `blur(${side * 0.012}px)`;
  fill(brush, Array.from({ length: 24 }, (_, i) => view([x + Math.cos(i / 3.82) * wide, y, z + Math.sin(i / 3.82) * deep])), "rgb(0 0 0 / 0.85)");
  brush.restore();
};

const COMMON: Place = [3, 4.8, 8];
const FIRE_DOOR = { left: -0.9, right: 0.9, high: 2.25, z: 2.98 };
/** The way out stands open, and there is light behind it. */
const openDoor: Scenery = (brush, view, side) => {
  const { left, right, high, z } = FIRE_DOOR;
  const quad = (points: readonly Place[], color: string) => fill(brush, points.map(view), color);
  const wide = side * 0.02;
  brush.save();
  brush.filter = `blur(${wide}px)`;
  // On the floor it spreads towards us.
  quad([[left, 0, z], [right, 0, z], [right + 1.3, 0, -0.6], [left - 1.3, 0, -0.6]], "rgb(240 246 178 / 0.75)");
  quad([[left - 0.12, 0, z], [right + 0.12, 0, z], [right + 0.12, high + 0.1, z], [left - 0.12, high + 0.1, z]], "rgb(236 255 170 / 0.85)");
  brush.restore();
  quad([[left, 0, z], [right, 0, z], [right, high, z], [left, high, z]], "#fffde0");
  for (const [from, to] of [[left, left - 0.5], [right, right + 0.5]] as const) {
    // Both leaves are swung towards us.
    const leaf: Place[] = [[from, 0, z], [to, 0, z - 0.72], [to, high, z - 0.72], [from, high, z]];
    quad(leaf, "#16110c");
    quad(leaf.map(([x, y, depth]): Place => [x + (x === from ? 0 : from > to ? 0.045 : -0.045), y, depth]), "#8f3524");
  }
  glow(brush, view([0, high * 0.6, z]), side * 0.62, [214, 240, 130], 0.5);
  // We look the other way, so that what is left of us has the larger x.
  const [[x, y], [ax, ay], [bx, by]] = [view([0.42, high + 0.52, z]), view([-0.42, high + 0.52, z]), view([0.42, high + 0.2, z])];
  brush.save();
  brush.transform((ax - x) / 84, (ay - y) / 84, (bx - x) / 32, (by - y) / 32, x, y);
  brush.fillStyle = "#06170d";
  brush.fillRect(-3, -3, 90, 38);
  brush.fillStyle = "#19b463";
  brush.fillRect(0, 0, 84, 32);
  brush.fillStyle = "#fff";
  brush.font = "700 25px Sarabun, 'Leelawadee UI', sans-serif";
  brush.textAlign = "center";
  brush.fillText("ทางออก", 42, 25);
  brush.restore();
};
/** Glass that breaks out of the screen. */
const shards = (from: Place): Scenery => (brush, view, side) => {
  const [x, y] = view(from);
  brush.lineJoin = "round";
  for (let i = 0; i < 26; i++) {
    const r = (k: number) => random(71 + i * 11 + k);
    const [way, long] = [-1.9 + 2.5 * r(0), side * (0.12 + 0.13 * r(1))];
    const [cx, cy, size] = [x + Math.cos(way) * long, y + Math.sin(way) * long, side * (0.007 + 0.02 * r(2) ** 2)];
    // The picture ends there, because it is not as high as it is wide.
    if (cy < side * 0.07 + 3 * size) continue;
    brush.beginPath();
    for (let k = 0; k < 3; k++) {
      const turn = r(3) * 6 + k * 2.1 + r(4 + k);
      brush[k ? "lineTo" : "moveTo"](cx + Math.cos(turn) * size * (k ? 1 : 2), cy + Math.sin(turn) * size * (k ? 1 : 2));
    }
    brush.closePath();
    brush.strokeStyle = "#0c0a0b";
    brush.lineWidth = side * 0.007;
    brush.stroke();
    brush.fillStyle = i % 3 ? "#cfe9f4" : "#6fb0d8";
    brush.fill();
  }
};

type Turns = Record<string, Place>;
/** Both hands at the servers. */
const WORKS: Turns = { armR: [1.75, 0, 0.25], elbowR: [0.75, 0, 0], handR: [0.2, 0, 0], armL: [1.15, 0, -0.2], elbowL: [1.1, 0, 0], handL: [0.2, 0, 0], head: [0.12, 0.1, 0], neck: [0.05, 0, 0] };
const HITS: Turns = { spine: [-0.12, 0.25, 0], chest: [-0.12, 0.45, 0.05], neck: [0, -0.35, 0], head: [-0.05, -0.35, 0], armR: [1.8, 0.1, 0.2], elbowR: [0.12, 0, 0], handR: [0, 0, 0], armL: [-0.75, 0, -0.35], elbowL: [1.9, 0, 0], handL: [0.3, 0, 0] };
const IS_HIT: Turns = { spine: [0.2, 0, 0.05], chest: [0.25, 0, 0.1], neck: [0.2, 0.5, -0.1], head: [0.3, 0.9, -0.2], armR: [-0.6, 0, 0.9], elbowR: [0.6, 0, 0], armL: [-0.5, 0, -1], elbowL: [0.5, 0, 0] };
const KEEPS_OUT: Turns = { armL: [0.1, 0, -0.55], elbowL: [0.35, 0, 0], armR: [0.15, 0, 0.5] };
const SHIELDS: Turns = { armL: [1.35, 0, 0.32], elbowL: [0.85, 0, 0], handL: [0, 1.5, 0], spine: [0.15, 0, 0], chest: [0.12, 0, 0] };

export const PANELS: Record<string, Panel> = {
  // For those who want to survive.
  find: {
    size: [616, 1000], at: [0.75, 4.8, 56.75], camera: [0.4, 1.5, -1.15], to: [0, 0.42, 0], wide: 48,
    people: [{ model: "equipment-box", at: [0, 0, 0], turn: 0, state: { seconds: 3, open: 1 } }],
    lamps: [{ from: [1.2, 2.4, -1.6], to: [0, 0.4, 0], bright: 0.62 }, { from: [-1.6, 1.2, 0.8], to: [0, 0.4, 0], color: "#ffd9a0", bright: 1 }],
    room: [{ from: [0.6, 2, -1.8], to: [0, 0.5, 0.6], bright: 0.8 }],
    tones: [[24, 15, 6], [146, 102, 42], [236, 200, 118]],
    behind: shadow([0, 0, 0.05], 0.42, 0.34),
  },
  repair: {
    size: [760, 1000], at: COMMON, camera: [0.8, 1.3, 2.3], to: [0.08, 1.14, 0], wide: 43,
    people: [{ model: "student", at: [0, 0, 0], turn: 0, state: { seconds: 2 }, turns: WORKS }],
    lamps: [{ from: [-1.6, 2.6, 1.6], to: [0, 1, 0], color: "#cfe8ff", bright: 0.16 }, { from: [0.6, 1.9, -1.6], to: [0, 1.2, 0], color: "#7dffb0", bright: 2.2 }, { from: [-1.2, 1.4, -1.2], to: [0, 1.2, 0], color: "#7dffb0", bright: 1.4 }],
    tones: [[2, 8, 7], [6, 26, 24], [120, 210, 170]],
    behind: racks([-2.45, -0.7], [2.35, -0.7], [0.95, 0.95, 0.95, 0.55, 0.1, 0]),
  },
  escape: {
    size: [760, 540], at: [10.5, 1.2, 60], camera: [-1.3, 0.8, -2.3], to: [0.05, 1.08, 0.2], wide: 60,
    people: [{ model: "student", at: [-0.1, 0, 0], turn: 180, state: { seconds: 2.09, speed: 4.6 } }],
    lamps: [{ from: [0.3, 1.6, 2.4], to: [0, 1, 0], color: "#efffb8", bright: 3 }, { from: [1.8, 1.4, 0.6], to: [0, 1, 0], color: "#d8ff9a", bright: 1.2 }, { from: [-1.8, 2.4, -1.6], to: [0, 1, 0], bright: 0.16 }],
    room: [{ from: [0, 2, -2], to: [0, 1.4, 3], bright: 1 }],
    tones: [[3, 12, 9], [24, 58, 44], [150, 196, 120]],
    behind: openDoor,
  },
  fight: {
    size: [790, 680], at: COMMON, camera: [0.05, 1.35, 1.75], to: [0.02, 1.32, 0], wide: 46,
    people: [
      { model: "student", at: [-0.42, 0, 0.1], turn: -98, state: { seconds: 2.18, speed: 4.6 }, turns: HITS },
      { model: "night-shift", at: [0.42, 0, -0.05], turn: 95, state: { seconds: 2 }, turns: IS_HIT },
    ],
    lamps: [{ from: [-1.8, 2.6, 2], to: [0, 1.2, 0], bright: 0.42 }, { from: [1.2, 2, -2], to: [0, 1.2, 0], color: "#ffd27a", bright: 2.4 }, { from: [-1.8, 1.6, -1.6], to: [0, 1.2, 0], color: "#ff9a50", bright: 1.8 }],
    tones: [[38, 6, 4], [150, 26, 14], [255, 170, 60]],
    behind: all(rays([0.2, 1.6, 0], "#e8952a", 34, 0.08), star([0.2, 1.6, 0], 0.26, 13, "#fff3c0")),
    front: shards([0.3, 1.66, 0]),
  },
  // For the ghost.
  guard: {
    size: [1150, 1000], at: COMMON, camera: [0.3, 0.8, 2.55], to: [0.1, 1.08, 0], wide: 46,
    people: [
      { model: "night-shift", at: [0.12, 0, 0], turn: 172, state: { seconds: 2, seek: 0.8 }, turns: KEEPS_OUT },
      { model: "student", at: [-0.66, 0, 0.66], turn: -24, state: { seconds: 2 } },
    ],
    lamps: [{ from: [-1.8, 2.6, 2.2], to: [0, 1.2, 0], color: "#ffe9d0", bright: 0.3 }, { from: [1.6, 1.9, -1.8], to: [0, 1.2, 0], color: "#ff8a3a", bright: 3 }, { from: [-1.8, 1.9, -1.4], to: [-0.4, 1.2, 0], color: "#ff9a50", bright: 1.8 }],
    tones: [[10, 6, 3], [30, 14, 6], [255, 150, 50]],
    behind: racks([-3.6, -1.5], [3.6, -1], [0.1, 0, 0.1, 0.2, 0, 0.1, 0, 0.1, 0]),
  },
  kill: {
    size: [1060, 1000], at: COMMON, camera: [0.22, 1.5, 1.85], to: [-0.07, 1.47, 0], wide: 46,
    people: [
      { model: "night-shift", at: [-0.15, 0, 0], turn: 185, state: { seconds: 2, strike: 0.36, seek: 1 } },
      { model: "student", at: [0.38, 0, 0.9], turn: 18, state: { seconds: 2 }, turns: SHIELDS },
    ],
    lamps: [{ from: [-1.6, 2.4, 2], to: [0, 1.3, 0], bright: 0.28 }, { from: [1.6, 2.2, -1.6], to: [0, 1.3, 0], color: "#c08cff", bright: 2.4 }, { from: [-1.8, 1.8, -1.2], to: [0, 1.3, 0], color: "#7fe0c0", bright: 2 }],
    tones: [[8, 5, 14], [46, 32, 76], [176, 150, 214]],
    behind: rays([-0.15, 1.6, 0], "rgb(10 4 18 / 0.8)", 60, 0.34),
  },
};
