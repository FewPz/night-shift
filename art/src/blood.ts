import { STAIN_ART, type StainArt, type StainName } from "../../apps/web/src/game/building/blood-sheet";
import type { Rgb } from "./image";
import { randomFrom, SIZE, Surface } from "./surface";

// Blood is drawn as a layer of liquid: every stain is a map of how thick it lies, in millimetres.
// Colour, cover and the shine on its edges all follow from that, as they do for real blood.

type Random = () => number;

/** Smooth noise around 0.5 with one bump per unit. */
function noise(x: number, y: number, seed: number): number {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const at = (cx: number, cy: number) => {
    let n = Math.imul(cx, 374761393) + Math.imul(cy, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [fx, fy] = [ease(x - x0), ease(y - y0)];
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
  const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
  return top + (bottom - top) * fy;
}

function rough(x: number, y: number, seed: number, octaves = 4): number {
  let [sum, amount, total] = [0, 1, 0];
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * 2 ** i, y * 2 ** i, seed + i * 31) * amount;
    total += amount;
    amount /= 2;
  }
  return sum / total;
}

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const step = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The part of a sheet that one stain is drawn on, measured in metres from its top left. */
class Stain {
  readonly thick: Float32Array;
  readonly pixel: number;
  readonly width: number;
  readonly height: number;

  constructor(readonly art: StainArt) {
    this.thick = new Float32Array(art.w * art.h);
    [this.width, this.height] = art.metres;
    this.pixel = this.width / art.w;
  }

  /** Lays blood over a part of the stain. Where there is some already, the thicker layer stays. */
  lay([x0, y0, x1, y1]: readonly [number, number, number, number], thickness: (x: number, y: number) => number): void {
    const { w, h } = this.art;
    const [sx, sy] = [this.width / w, this.height / h];
    for (let row = Math.max(0, Math.floor(y0 / sy)); row < Math.min(h, Math.ceil(y1 / sy)); row++) {
      for (let column = Math.max(0, Math.floor(x0 / sx)); column < Math.min(w, Math.ceil(x1 / sx)); column++) {
        const at = row * w + column;
        this.thick[at] = Math.max(this.thick[at]!, thickness((column + 0.5) * sx, (row + 0.5) * sy));
      }
    }
  }

  all(thickness: (x: number, y: number) => number): void {
    this.lay([0, 0, this.width, this.height], thickness);
  }

  /** Nothing may touch the border, where the next stain begins. */
  fadeOut(margin = 0.03): void {
    const { w, h } = this.art;
    for (let row = 0; row < h; row++) {
      for (let column = 0; column < w; column++) {
        const rim = Math.min((column + 0.5) / w, 1 - (column + 0.5) / w, ((row + 0.5) / h) * 1.5, (1 - (row + 0.5) / h) * 1.5);
        this.thick[row * w + column]! *= step(0.004, margin, rim);
      }
    }
  }
}

/** Height of liquid across a drop: round on top, with a dried rim. `d` is 0 in the middle and 1 at the edge. */
const dome = (d: number) => (d >= 1 ? 0 : Math.sqrt(1 - d * d) * 0.85 + step(0.7, 0.93, d) * step(1, 0.96, d) * 0.3);

interface DropOptions {
  /** Direction that it flew in, and how much longer than wide it became. */
  way?: number;
  stretch?: number;
  tail?: number;
  thick?: number;
}

function drop(stain: Stain, x: number, y: number, radius: number, { way = 0, stretch = 1, tail = 0, thick = clamp(radius / 0.008, 0.15, 0.75) }: DropOptions = {}): void {
  const reach = radius * stretch + tail + stain.pixel;
  const [c, s] = [Math.cos(way), Math.sin(way)];
  // Drops of less than a pixel still leave a faint dot.
  const drawn = Math.max(radius, stain.pixel * 0.7);
  const faint = Math.min(1, (radius / drawn) ** 2);
  stain.lay([x - reach, y - reach, x + reach, y + reach], (px, py) => {
    const along = (px - x) * c + (py - y) * s;
    const across = -(px - x) * s + (py - y) * c;
    const body = dome(Math.hypot(along / (drawn * stretch), across / drawn));
    const t = tail > 0 ? (along - radius * stretch * 0.35) / (tail + radius * stretch * 0.65) : -1;
    const thin = t > 0 && t < 1 ? dome(Math.abs(across) / (drawn * 0.92 * (1 - t) ** 1.25)) * (1 - 0.5 * t) : 0;
    return Math.max(body, thin) * thick * faint;
  });
}

/** Blood that ran down: it wanders a little, thins out and collects in a bead at its end. */
function run(stain: Stain, x: number, y: number, length: number, width: number, seed: number, thick = 0.4): void {
  stain.lay([x - 0.05, y, x + 0.05, y + length + width * 2], (px, py) => {
    const t = (py - y) / length;
    const middle = x + (rough(py * 5, seed, 5, 2) - rough(y * 5, seed, 5, 2)) * 0.022;
    const bead = step(1 - (width * 4) / length, 1, t);
    const half = (width / 2) * (0.62 + 0.38 * step(0.12, 0, t) + 0.55 * bead + (rough(py * 22, seed, 9, 2) - 0.5) * 0.35);
    const round = t > 1 ? Math.hypot(px - middle, py - y - length) / half : Math.abs(px - middle) / half;
    return dome(round) * thick * (0.42 + 0.35 * step(0.3, 0, t) + 0.75 * bead);
  });
}

function pool(stain: Stain, random: Random): void {
  const [cx, cy] = [stain.width / 2, stain.height / 2];
  const balls = Array.from({ length: 9 }, (_, i) => {
    const angle = random() * 6.3;
    const far = i === 0 ? 0 : 0.1 + random() * 0.2;
    return { x: cx + Math.cos(angle) * far * 1.25, y: cy + Math.sin(angle) * far, r: i === 0 ? 0.2 : 0.045 + random() * 0.075 };
  });
  stain.all((px, py) => {
    // Floors are never quite level, so the edge creeps along unevenly.
    const x = px + (rough(px * 7, py * 7, 3) - 0.5) * 0.13 + (rough(px * 38, py * 38, 4, 2) - 0.5) * 0.012;
    const y = py + (rough(px * 7, py * 7, 13) - 0.5) * 0.13 + (rough(px * 38, py * 38, 14, 2) - 0.5) * 0.012;
    const field = balls.reduce((sum, ball) => sum + (ball.r * ball.r) / ((x - ball.x) ** 2 + (y - ball.y) ** 2 + 1e-6), 0);
    // For a single round puddle this is exactly how far its edge is away.
    const inside = (1 - 1 / Math.sqrt(field)) * 0.24;
    if (inside < 0) return 0;
    // Thin at its edge, where it has begun to dry in a dark line.
    const rise = 0.16 * Math.sqrt(clamp(inside / 0.006)) + 0.84 * step(0, 0.075, inside);
    const rim = step(0, 0.003, inside) * step(0.012, 0.004, inside) * 0.12;
    return rise * (0.8 + (rough(px * 4, py * 4, 23) - 0.5) * 0.9) + rim;
  });
  for (let i = 0; i < 150; i++) {
    const angle = random() * 6.3;
    const far = 0.3 + random() ** 2 * 0.4;
    drop(stain, cx + Math.cos(angle) * far * 1.15, cy + Math.sin(angle) * far, 0.0011 + random() ** 4 * 0.013, { way: angle, stretch: 1 + random() * 0.4 });
  }
}

function splat(stain: Stain, random: Random): void {
  const [cx, cy] = [stain.width * 0.45, stain.height * 0.5];
  const spikes = Array.from({ length: 64 }, () => ({ angle: random() * 6.283, width: 0.025 + random() * 0.045, length: 0.006 + random() ** 3 * 0.085 }));
  const reach = (angle: number) => {
    let far = 0.045 + rough(Math.cos(angle) * 2.6 + 5, Math.sin(angle) * 2.6 + 5, 41) * 0.11 + rough(Math.cos(angle) * 14 + 9, Math.sin(angle) * 14 + 9, 42, 2) * 0.016;
    for (const spike of spikes) {
      const off = Math.abs(((angle - spike.angle + 9.425) % 6.283) - 3.1416) / spike.width;
      if (off < 1) far += spike.length * (1 - off) ** 1.6;
    }
    return far;
  };
  stain.lay([cx - 0.3, cy - 0.3, cx + 0.3, cy + 0.3], (x, y) => {
    const inside = reach(Math.atan2(y - cy, x - cx)) - Math.hypot(x - cx, y - cy);
    return inside < 0 ? 0 : 0.1 * Math.sqrt(clamp(inside / 0.004)) + step(0, 0.05, inside) * step(0.25, 0.75, rough(x * 13, y * 13, 45)) * 0.75;
  });
  for (let i = 0; i < 460; i++) {
    // It came from one side, so more of it flew to the other.
    const spike = spikes[Math.floor(random() * spikes.length)]!;
    const angle = random() < 0.6 ? spike.angle + (random() - 0.5) * 0.25 : random() * 6.283;
    const forward = 0.65 + 0.35 * Math.cos(angle);
    const far = 0.1 + -Math.log(1 - random() * 0.97) * 0.12 * forward;
    const radius = (0.0009 + random() ** 5 * 0.0125) * clamp(1.25 - far, 0.35, 1);
    drop(stain, cx + Math.cos(angle) * far, cy + Math.sin(angle) * far, radius, {
      way: angle, stretch: 1.1 + random() * 1.6 * forward, tail: random() < 0.5 ? radius * (2 + random() * 5) : 0,
    });
  }
}

function drips(stain: Stain, random: Random): void {
  // Something bled against the wall here, and the rest found its way down.
  const top = 0.17;
  stain.lay([0, 0, stain.width, 0.36], (x, y) => {
    const middle = top + (rough(x * 3, 2, 51) - 0.5) * 0.1;
    const half = 0.085 * step(0.06, 0.32, x) * step(stain.width - 0.05, stain.width - 0.4, x) * (0.6 + rough(x * 9, 1, 52) * 0.9);
    const inside = half - Math.abs(y - middle) * (1 + rough(x * 30, y * 30, 54) * 0.5);
    if (inside <= 0) return 0;
    // Wiped along the wall and back, so the lines bend.
    const bent = y + Math.sin(x * 4.1) * 0.02 + (rough(x * 6, y * 4, 55, 2) - 0.5) * 0.05;
    const streaks = rough(x * 4, bent * 130, 53, 3) * 0.75 + rough(x * 16, y * 16, 56, 2) * 0.25;
    return step(0, 0.03, inside) * (0.02 + step(0.36, 0.74, streaks) * 0.42);
  });
  for (let i = 0; i < 17; i++) {
    const x = 0.14 + ((i + random() * 0.8) / 17) * (stain.width - 0.28);
    const length = 0.12 + random() ** 1.8 * 1.15;
    run(stain, x, top + 0.02 + random() * 0.04, length, 0.0075 + random() * 0.007, i * 7 + 3, 0.3 + random() * 0.3);
  }
  for (let i = 0; i < 60; i++) drop(stain, random() * stain.width, 0.02 + random() * 0.6, 0.0012 + random() ** 3 * 0.005);
}

function spray(stain: Stain, random: Random): void {
  // Thrown off something that swung in an arc.
  for (let i = 0; i < 190; i++) {
    const t = random();
    const lane = (random() + random() + random() - 1.5) * 0.2;
    const x = 0.1 + t * 1.3 - lane * 0.25;
    const y = 0.95 - Math.sin(0.25 + t * 1.5) * 0.72 + lane;
    const way = -Math.atan2(Math.cos(0.25 + t * 1.5) * 1.08, 1.3) + (random() - 0.5) * 0.3;
    const radius = 0.0013 + random() ** 3.2 * 0.0095;
    drop(stain, x, y, radius, { way, stretch: 1.3 + t * 2.2 * random(), tail: radius * (1 + random() * 6) });
    if (radius > 0.0058 && random() < 0.75) run(stain, x, y, 0.02 + random() ** 2 * 0.3, radius * 0.95, i, 0.35);
  }
}

function drag(stain: Stain, random: Random): void {
  const middle = stain.height / 2;
  const stops = Array.from({ length: 5 }, (_, i) => 0.35 + i * 0.58 + random() * 0.25);
  stain.all((x, y) => {
    const t = x / stain.width;
    const off = (y - middle - (rough(x * 1.4, 7, 61) - 0.5) * 0.16) / (0.25 + (rough(x * 2.2, 3, 62) - 0.5) * 0.12);
    const edge = step(1, 0.72, Math.abs(off) + (rough(x * 9, y * 60, 67, 2) - 0.5) * 0.25);
    if (edge === 0) return 0;
    // Cloth leaves lines behind that keep to the way it was pulled.
    const lines = rough(x * 1.1, y * 95 + off * 2, 63, 3) * 0.65 + rough(x * 2.6, y * 330, 64, 2) * 0.35;
    const heavy = step(1, 0.35, Math.abs(Math.abs(off) - 0.45) * 1.6);
    const left = step(0.02, 0.1, t) * (1 - 0.62 * t) * step(1, 0.8, t);
    let thick = step(0.62 - 0.32 * left - 0.14 * heavy, 0.86, lines) * 0.3 * left + 0.022 * left * step(0.3, 0.6, lines);
    // Wherever the pulling paused, more of it was left, pushed into a curve.
    for (const stop of stops) {
      const ridge = Math.abs(x - stop + off * off * 0.09 + (rough(y * 24, stop, 65, 2) - 0.5) * 0.05);
      thick += step(0.022, 0.002, ridge) * 0.42 * left * step(0.32, 0.7, rough(y * 34, stop * 3, 66, 2));
    }
    return thick * edge;
  });
  for (let i = 0; i < 60; i++) drop(stain, 0.1 + random() * 2.9, middle + (random() - 0.5) * 0.68, 0.0012 + random() ** 3 * 0.007);
}

function fingers(stain: Stain, random: Random): void {
  // A hand that lost its hold, from left to right.
  [-0.085, -0.036, 0.012, 0.058].forEach((offset, i) => {
    const length = [0.62, 0.86, 0.78, 0.5][i]!;
    const start = [0.1, 0.06, 0.07, 0.13][i]!;
    const seed = 70 + i * 5;
    const width = 0.0085 + random() * 0.002;
    stain.lay([start - 0.02, 0, start + length, stain.height], (x, y) => {
      const t = (x - start) / length;
      const middle = stain.height / 2 + offset * (1 - 0.35 * t) + Math.sin(t * 2.4 + i * 0.2) * 0.05 + (rough(x * 8, i, seed) - 0.5) * 0.018;
      const half = width * (t < 0.03 ? 1.15 : 1 - 0.3 * t);
      const off = t < 0 ? Math.hypot(x - start, y - middle) / half : Math.abs(y - middle) / half;
      if (off >= 1) return 0;
      const lines = rough(x * 4, (y - middle) * 700, seed + 1, 2);
      const left = 1 - step(0.25, 1, t);
      return (step(0.75 - 0.6 * left, 0.95, lines) * 0.2 + step(0.55, 0.95, off) * step(1, 0.93, off) * 0.18 * left + 0.35 * step(0.06, 0, t)) * step(1, 0.85, off);
    });
  });
}

/** Middle, radii and turn of every part of the skin that touches, in metres. */
type Pad = readonly [x: number, y: number, rx: number, ry: number, turn: number];

const finger = (x: number, y: number, turn: number, pads: readonly (readonly [far: number, rx: number, ry: number])[]): Pad[] =>
  pads.map(([far, rx, ry]): Pad => [x + Math.sin(turn) * far, y - Math.cos(turn) * far, rx, ry, turn]);

/** A hand on a wall, with its fingers up and its thumb to the left. */
const handPads = (spread: number): Pad[] => [
  [-0.024, 0.02, 0.0165, 0.03, 0.42],
  [0.024, 0.024, 0.0155, 0.033, -0.12],
  [0.004, 0.047, 0.021, 0.0125, 0],
  [-0.027, -0.021, 0.0128, 0.0145, 0], [-0.009, -0.027, 0.0125, 0.0145, 0], [0.0095, -0.025, 0.012, 0.014, 0], [0.027, -0.016, 0.0112, 0.014, 0],
  ...finger(-0.03, -0.041, -0.13 - 0.17 * spread, [[0.011, 0.0082, 0.0116], [0.035, 0.0078, 0.0104], [0.0575, 0.0083, 0.0106]]),
  ...finger(-0.01, -0.047, -0.03 - 0.04 * spread, [[0.012, 0.0083, 0.0122], [0.0385, 0.0079, 0.0112], [0.0635, 0.0084, 0.0108]]),
  ...finger(0.0105, -0.045, 0.06 + 0.09 * spread, [[0.011, 0.0078, 0.0116], [0.0355, 0.0074, 0.0106], [0.0585, 0.0079, 0.0102]]),
  ...finger(0.0295, -0.033, 0.22 + 0.2 * spread, [[0.009, 0.0067, 0.0095], [0.0275, 0.0063, 0.0083], [0.045, 0.0068, 0.0086]]),
  ...finger(-0.041, 0.004, -0.8 - 0.3 * spread, [[0.012, 0.0095, 0.0135], [0.0375, 0.0102, 0.0132]]),
];

/** The sole of a right foot, seen from above, with its toes up. */
const SOLE: readonly Pad[] = [
  [0.004, 0.093, 0.0265, 0.032, 0], [0.0185, 0.045, 0.0155, 0.046, 0.06], [-0.001, -0.043, 0.0405, 0.027, -0.22],
  [-0.0265, -0.097, 0.0142, 0.019, -0.05], [-0.0045, -0.1065, 0.0094, 0.012, 0], [0.0115, -0.1015, 0.0085, 0.0105, 0.08],
  [0.0245, -0.0925, 0.0079, 0.0095, 0.15], [0.0355, -0.0805, 0.0072, 0.0085, 0.2],
];

/** The lines of a palm, which stay clean. */
const CREASES: readonly (readonly (readonly [x: number, y: number])[])[] = [
  [[-0.04, -0.006], [-0.022, -0.008], [-0.008, 0.008], [-0.003, 0.03], [-0.006, 0.05]],
  [[-0.04, -0.008], [-0.016, -0.006], [0.01, 0.004], [0.032, 0.014]],
  [[-0.012, -0.04], [-0.002, -0.024], [0.016, -0.014], [0.038, -0.009]],
];

function awayFrom(lines: typeof CREASES, x: number, y: number): number {
  let near = 1;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1]!;
      const [bx, by] = [line[i]![0] - ax, line[i]![1] - ay];
      const t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by));
      near = Math.min(near, Math.hypot(x - ax - bx * t, y - ay - by * t));
    }
  }
  return near;
}

/** Skin pressed on a surface: the blood is squeezed out to its edges, and does not reach every hollow. */
function press(stain: Stain, pads: readonly Pad[], x: number, y: number, turn: number, seed: number, wet: number, creases = CREASES): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  stain.all((px, py) => {
    const [dx, dy] = [px - x, py - y];
    const lx = dx * c + dy * s + (rough(px * 90, py * 90, seed, 2) - 0.5) * 0.0035;
    const ly = -dx * s + dy * c + (rough(px * 90, py * 90, seed + 1, 2) - 0.5) * 0.0035;
    let inside = -1;
    for (const [cx, cy, rx, ry, lean] of pads) {
      const [ox, oy] = [lx - cx, ly - cy];
      const [cl, sl] = [Math.cos(lean), Math.sin(lean)];
      const own = (1.08 - Math.hypot((ox * cl + oy * sl) / rx, (-ox * sl + oy * cl) / ry)) * Math.min(rx, ry);
      // Neighbouring parts of the skin flow into each other.
      const joined = Math.max(0, 0.0055 - Math.abs(inside - own)) / 0.0055;
      inside = Math.max(inside, own) + joined * joined * 0.0055 * 0.25;
    }
    if (inside <= 0) return 0;
    const touch = rough(px * 210, py * 210, seed + 2, 3) * 0.5 + rough(px * 34, py * 34, seed + 3, 2) * 0.5;
    const squeezed = step(0.003, 0.0008, inside) * 0.05;
    const clean = 1 - 0.8 * step(0.0016, 0.0006, awayFrom(creases, lx, ly));
    return step(0, 0.0015, inside) * clean * (step(0.66 - wet * 0.42, 0.86 - wet * 0.3, touch) * (0.1 + wet * 0.16) + squeezed * touch + 0.008);
  });
}

/** Pulls everything that is there to the right, the way a hand slides along. */
function slide(stain: Stain, length: number, seed: number): void {
  const { w, h } = stain.art;
  for (let row = 0; row < h; row++) {
    const y = row * stain.pixel;
    const hold = 0.35 + rough(3, y * 330, seed, 3) * 0.9;
    let carried = 0;
    for (let column = 0; column < w; column++) {
      const at = row * w + column;
      const own = stain.thick[at]!;
      const x = column * stain.pixel;
      carried = Math.max(carried * Math.exp(-stain.pixel / (length * hold)), own * 0.8);
      const broken = step(0.3, 0.62, rough(x * 7, y * 420, seed + 1, 2));
      stain.thick[at] = Math.max(own, carried * broken * 0.75);
    }
  }
}

function drops(stain: Stain, random: Random): void {
  // They fell straight down from somebody who walked, so they are round, with a crown of specks.
  for (let i = 0; i < 13; i++) {
    const x = 0.1 + (i + random() * 0.7) * 0.112;
    const y = stain.height / 2 + Math.sin(i * 0.9) * 0.05 + (random() - 0.5) * 0.16;
    const radius = 0.006 + random() * 0.009;
    drop(stain, x, y, radius, { thick: 0.6 });
    for (let k = 0; k < 11; k++) {
      const angle = random() * 6.283;
      drop(stain, x + Math.cos(angle) * radius * (1.15 + random() * 0.9), y + Math.sin(angle) * radius * (1.15 + random() * 0.9), 0.0008 + random() ** 2 * 0.0016, { way: angle, stretch: 1.6 });
    }
  }
}

type Stroke = readonly (readonly [x: number, y: number])[];

/** Thai letters as somebody would smear them on a wall. The body of a letter is 1 high. */
const LETTERS: Record<string, { width: number; strokes: readonly Stroke[] }> = {
  "อ": { width: 0.86, strokes: [[[0.33, 0.45], [0.24, 0.35], [0.14, 0.44], [0.2, 0.55], [0.31, 0.5]], [[0.13, 0.48], [0.1, 0.78], [0.2, 0.97], [0.45, 1.01], [0.66, 0.93], [0.71, 0.65], [0.7, 0.28], [0.6, 0.06], [0.38, 0], [0.16, 0.07], [0.07, 0.19]]] },
  "ยู่": {
    width: 0.88,
    strokes: [
      [[0.26, 0.14], [0.16, 0.03], [0.07, 0.13], [0.15, 0.25], [0.27, 0.17]],
      [[0.09, 0.2], [0.12, 0.4], [0.33, 0.49], [0.13, 0.6], [0.09, 0.82], [0.18, 0.99], [0.45, 1.01], [0.68, 0.95], [0.7, 0.5], [0.69, -0.02]],
      [[0.45, 1.16], [0.44, 1.28], [0.55, 1.36], [0.68, 1.3], [0.7, 1.13]],
      [[0.7, -0.34], [0.69, -0.14]],
    ],
  },
  "เ": { width: 0.32, strokes: [[[0.09, -0.02], [0.08, 0.5], [0.09, 0.88], [0.17, 1.01], [0.26, 0.93], [0.18, 0.84], [0.09, 0.91]]] },
  "ว": { width: 0.82, strokes: [[[0.08, 0.24], [0.17, 0.06], [0.4, -0.01], [0.6, 0.09], [0.66, 0.4], [0.65, 0.84], [0.55, 1], [0.44, 0.91], [0.53, 0.8], [0.65, 0.87]]] },
  "ร": { width: 0.8, strokes: [[[0.66, -0.02], [0.44, 0.09], [0.23, 0.01], [0.09, 0.15], [0.19, 0.31], [0.45, 0.33], [0.6, 0.47], [0.61, 0.84], [0.51, 1], [0.4, 0.91], [0.49, 0.8], [0.61, 0.86]]] },
  "ท": { width: 0.86, strokes: [[[0.26, 0.13], [0.16, 0.02], [0.07, 0.12], [0.15, 0.24], [0.26, 0.16], [0.25, 0.6], [0.24, 1.02]], [[0.25, 0.46], [0.42, 0.1], [0.58, 0.01], [0.69, 0.14], [0.7, 0.6], [0.68, 1.03]]] },
  "น": { width: 0.94, strokes: [[[0.26, 0.13], [0.16, 0.02], [0.07, 0.12], [0.15, 0.24], [0.26, 0.16], [0.25, 0.6], [0.24, 1]], [[0.25, 0.97], [0.5, 0.82], [0.72, 0.8], [0.78, 0.92], [0.67, 1.01], [0.59, 0.9], [0.68, 0.7], [0.7, 0.3], [0.69, -0.02]]] },
  "ค้": {
    width: 0.86,
    strokes: [
      [[0.4, 0.5], [0.31, 0.38], [0.21, 0.48], [0.31, 0.59], [0.4, 0.5], [0.25, 0.7], [0.13, 1.02]],
      [[0.13, 1], [0.07, 0.6], [0.1, 0.25], [0.25, 0.04], [0.45, -0.01], [0.62, 0.08], [0.7, 0.3], [0.71, 0.7], [0.69, 1.05]],
      [[0.6, -0.27], [0.53, -0.37], [0.45, -0.28], [0.52, -0.2], [0.68, -0.22], [0.8, -0.45]],
    ],
  },
  "ห": {
    width: 0.92,
    strokes: [
      [[0.26, 0.13], [0.16, 0.02], [0.07, 0.12], [0.15, 0.24], [0.26, 0.16], [0.25, 0.6], [0.24, 1.03]],
      [[0.25, 0.66], [0.4, 0.45], [0.62, 0.32], [0.78, 0.16], [0.7, 0.01], [0.57, 0.11], [0.66, 0.3], [0.73, 0.55], [0.73, 1.04]],
    ],
  },
  "ลื": {
    width: 0.86,
    strokes: [
      [[0.09, 0.2], [0.22, 0.04], [0.42, -0.01], [0.62, 0.08], [0.7, 0.3], [0.71, 0.7], [0.7, 1.03]],
      [[0.69, 0.6], [0.48, 0.43], [0.22, 0.49], [0.09, 0.7], [0.12, 0.94], [0.25, 1.01], [0.35, 0.89], [0.25, 0.78], [0.12, 0.85]],
      [[0.72, -0.15], [0.1, -0.13], [0.24, -0.27], [0.5, -0.31], [0.72, -0.17]],
      [[0.54, -0.46], [0.54, -0.29]],
      [[0.73, -0.46], [0.73, -0.18]],
    ],
  },
  "กิ": {
    width: 0.84,
    strokes: [
      [[0.13, 1.03], [0.12, 0.6], [0.23, 0.42], [0.06, 0.27], [0.2, 0.07], [0.42, -0.01], [0.61, 0.07], [0.69, 0.3], [0.69, 1.03]],
      [[0.72, -0.15], [0.1, -0.13], [0.24, -0.27], [0.5, -0.31], [0.73, -0.16]],
    ],
  },
  "ที": {
    width: 0.86,
    strokes: [
      [[0.26, 0.13], [0.16, 0.02], [0.07, 0.12], [0.15, 0.24], [0.26, 0.16], [0.25, 0.6], [0.24, 1.02]],
      [[0.25, 0.46], [0.42, 0.1], [0.58, 0.01], [0.69, 0.14], [0.7, 0.6], [0.68, 1.03]],
      [[0.72, -0.15], [0.1, -0.13], [0.24, -0.27], [0.5, -0.31], [0.72, -0.17]],
      [[0.72, -0.44], [0.72, -0.18]],
    ],
  },
};
/** "Take my shift": whoever dies on duty has to find somebody to stay in their place. */
const TAKE_MY_SHIFT = ["อ", "ยู่", "เ", "ว", "ร", "เ", "เ", "ท", "น", "ที"];
/** "So full of hatred". */
const HATRED = ["เ", "เ", "ค้", "น", "เ", "ห", "ลื", "อ", "เ", "กิ", "น"];

/** `wild` is how badly the hand shakes that writes. */
function write(stain: Stain, random: Random, letters: readonly string[], size: number, top: number, wild: number, runs: boolean): void {
  const wide = letters.reduce((sum, letter) => sum + LETTERS[letter]!.width, 0) * size;
  let left = (stain.width - wide) / 2;
  const shake = (amount: number) => (random() - 0.5) * 2 * amount * wild;
  letters.forEach((letter, index) => {
    const { width, strokes } = LETTERS[letter]!;
    const [lift, big, lean, slant] = [top + shake(0.035), size * (1 + shake(0.1)), shake(0.07), shake(0.1) - 0.04 * wild];
    strokes.forEach((stroke, k) => {
      const seed = index * 17 + k * 5 + 100;
      const points = curve(stroke).map(([x, y], i) => {
        const [wx, wy] = [(rough(i * 0.17, seed, 7, 2) - 0.5) * 0.1 * wild, (rough(i * 0.17, seed, 8, 2) - 0.5) * 0.1 * wild];
        return [left + (x + wx + (0.5 - y) * -slant) * big, lift + (y + wy + (x - 0.4) * lean) * big] as const;
      });
      brush(stain, points, 0.027 + random() * 0.007 + wild * 0.003, seed);
      if (!runs) return;
      // Too much of it ends up where the hand stops and at every low point.
      const low = points.reduce((a, b) => (b[1] > a[1] ? b : a));
      for (const [x, y] of [low, ...points.filter(() => random() < 0.012)]) {
        run(stain, x + (random() - 0.5) * 0.015, y, 0.05 + random() ** 2 * 0.42 * (0.6 + wild * 0.6), 0.008 + random() * 0.006, seed + 3, 0.4);
      }
    });
    left += width * size;
  });
}

/** Blood that came over an edge above and ran down everywhere. */
function curtain(stain: Stain, random: Random): void {
  stain.lay([0, 0, stain.width, 0.3], (x, y) => {
    const low = 0.02 + rough(x * 2.4, 1, 121, 3) ** 2 * 0.42 * step(0.05, 0.5, x) * step(stain.width - 0.05, stain.width - 0.5, x);
    const inside = low - y;
    return inside <= 0 ? 0 : 0.05 * step(0, 0.006, inside) + step(0, 0.12, inside) * step(0.2, 0.75, rough(x * 14, y * 5, 122, 3)) * 0.6;
  });
  for (let i = 0; i < 46; i++) {
    const t = (i + random()) / 46;
    const middle = Math.sin(t * Math.PI) ** 0.6;
    run(stain, 0.12 + t * (stain.width - 0.24), random() * 0.03, (0.12 + random() ** 1.6 * 1.25) * middle + 0.05, 0.007 + random() ** 2 * 0.013, i * 5 + 131, 0.25 + random() * 0.4);
  }
}

function curve(points: Stroke): (readonly [number, number])[] {
  const at = (i: number) => points[clamp(i, 0, points.length - 1)]!;
  return points.slice(1).flatMap((_, i) =>
    Array.from({ length: 10 }, (_, k) => {
      const t = k / 10;
      const mix = (n: 0 | 1) => {
        const [a, b, c, d] = [at(i - 1)[n], at(i)[n], at(i + 1)[n], at(i + 2)[n]];
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      };
      return [mix(0), mix(1)] as const;
    }),
  ).concat([at(points.length - 1)]);
}

/** Fingers held together and drawn along a line. */
function brush(stain: Stain, points: readonly (readonly [number, number])[], half: number, seed: number): void {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  const total = lengths[lengths.length - 1]!;
  const box = [0, 1].map((n) => points.map((point) => point[n]!));
  const reach = half * 1.6;
  stain.lay([Math.min(...box[0]!) - reach, Math.min(...box[1]!) - reach, Math.max(...box[0]!) + reach, Math.max(...box[1]!) + reach], (px, py) => {
    let [near, along, side] = [Number.POSITIVE_INFINITY, 0, 0];
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = [points[i]![0] - ax, points[i]![1] - ay];
      const t = clamp(((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by || 1));
      const far = Math.hypot(px - ax - bx * t, py - ay - by * t);
      if (far < near) [near, along, side] = [far, lengths[i - 1]! + t * Math.hypot(bx, by), Math.sign((px - ax) * by - (py - ay) * bx) * far];
    }
    const off = (near / half) * (1 + (rough(px * 30, py * 30, seed, 3) - 0.5) * 0.9);
    if (off >= 1) return 0;
    const t = along / total;
    // Every finger leaves a line of its own, and all of them run dry before the end.
    const lines = rough(along * 6, side * 130, seed + 1, 2) * 0.55 + rough(along * 9, side * 520, seed + 2, 2) * 0.45;
    const full = 1 - 0.45 * step(0.2, 1, t + (rough(along * 9, 1, seed + 3, 2) - 0.5) * 0.5);
    return step(1, 0.7, off) * (0.03 + step(0.74 - 0.58 * full, 0.95 - 0.25 * full, lines) * (0.12 + 0.32 * full) + 0.3 * step(0.045, 0, t));
  });
}

const DRAW: Record<StainName, (stain: Stain, random: Random) => void> = {
  pool, splat, drips, spray, drag, fingers, drops, curtain,
  // On a floor, where nothing runs down.
  writing(stain, random) {
    write(stain, random, TAKE_MY_SHIFT, 0.52, 0.36, 0.7, false);
    for (let i = 0; i < 50; i++) drop(stain, 0.1 + random() * 3.8, 0.1 + random() * 0.95, 0.0015 + random() ** 3 * 0.008);
  },
  grudge: (stain, random) => write(stain, random, HATRED, 0.545, 0.36, 1.25, true),
  hand: (stain) => press(stain, handPads(0), 0.107, 0.151, 0, 81, 0.75),
  handSpread: (stain) => press(stain, handPads(1), 0.107, 0.153, 0.06, 91, 0.35),
  foot: (stain) => press(stain, SOLE, 0.054, 0.142, 0, 95, 0.7, []),
  slide(stain) {
    // The hand points to the left and slides to the right.
    press(stain, handPads(0.5), 0.15, stain.height / 2, -Math.PI / 2, 97, 0.85);
    slide(stain, 0.16, 98);
  },
};

const THIN: Rgb = [0.23, 0.0095, 0.006];
const THICK: Rgb = [0.03, 0.0012, 0.001];

/** One sheet of stains. The alpha channel says how much of the surface below they cover. */
export function bloodSheet(name: StainArt["sheet"]): Surface {
  const surface = new Surface();
  for (const [stainName, art] of Object.entries(STAIN_ART) as [StainName, StainArt][]) {
    if (art.sheet !== name) continue;
    const stain = new Stain(art);
    DRAW[stainName](stain, randomFrom(stainName.length * 101 + stainName.charCodeAt(0)));
    stain.fadeOut();
    const { thick } = stain;
    const { x, y, w, h } = art;
    const [sx, sy] = [art.metres[0] / w, art.metres[1] / h];
    for (let row = 0; row < h; row++) {
      for (let column = 0; column < w; column++) {
        const at = row * w + column;
        const to = ((y + row) * SIZE + x + column) * 7;
        const own = thick[at]!;
        const deep = Math.exp(-own * 5.5);
        for (let k = 0; k < 3; k++) surface.data[to + k] = THICK[k]! + (THIN[k]! - THICK[k]!) * deep;
        const right = thick[row * w + Math.min(w - 1, column + 1)]! - thick[row * w + Math.max(0, column - 1)]!;
        const below = thick[Math.min(h - 1, row + 1) * w + column]! - thick[Math.max(0, row - 1) * w + column]!;
        surface.data[to + 3] = -right / (2 * sx * 1000);
        surface.data[to + 4] = -below / (2 * sy * 1000);
        surface.data[to + 5] = 1 - Math.exp(-own * 22);
        surface.data[to + 6] = 1;
      }
    }
  }
  return surface;
}
