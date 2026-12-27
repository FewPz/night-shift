// The larger things that people left behind: an umbrella, a flask, a cap and one shoe.
import { add, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, peak, tideMark, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch, type Region } from "../patch";
import { type Dab, type Painter, Sheet } from "../sheet";
import type { Distance } from "../solid";
import { through } from "../sweep";
import { clouds, DUST, MUD, rust, scratches, soiled } from "./coat";
import { light, openness } from "./light";
import { onto } from "./panels";
import { rod, toThing, toWorld, tube } from "./parts";
import { REGIONS } from "./regions";
import { across, aroundShoe, BOTTLE, bottle, CANOPY, CAP, cap, deep, FLASK_CAP, FLASK_RINGS, flaskAt, heaped, laid, SHOE, UMBRELLA, umbrella, UMBRELLA_RINGS, umbrellaAt } from "./things";

const SEED = 211;
const GREEN = color("#2f5641");
const PALE_GREEN = color("#647f68");
const SHAFT = color("#74746f");
const CANE = color("#3b281a");
const CANE_WORN = color("#7a5c3c");
const BRUSHED = color("#6d6e6a");
const CAP_PLASTIC = color("#1b1c1d");
const KHAKI = color("#73602f");
const SWEAT = color("#3d3119");
const CANVAS = color("#8d8570");
const RUBBER = color("#8d8158");
const STRIPE = color("#2c4046");
const INSOLE = color("#3a332a");
const LACE = color("#b4ad9a");
const inBox = only("base");

const DOWN = 2 * Math.PI;
/** A little dust came in through the gap below the lid, and lies on everything that looks up. */
function dusted(dab: Dab, x: number, z: number, up: number, amount: number): void {
  soiled(dab, DUST, amount * step(0.35, 0.95, up) * (0.35 + 0.65 * step(0.32, 0.66, rough(x * 22, z * 22, SEED, 4))) * (0.7 + 0.3 * noise(x * 170, z * 170, SEED + 1)), 0.95);
}

// The umbrella.
const RINGS = [...UMBRELLA_RINGS, 0.16, 0.29, 0.392, CANOPY.strap, 0.428].sort((a, b) => a - b);
function umbrellaCloth(): Patch {
  const patch = newPatch("umbrella", "tie");
  const last = RINGS.length;
  grid(patch, 12, last, (u, v) => {
    const row = Math.round(v * last);
    const s = RINGS[Math.max(0, row - 1)]!;
    const r = row === 0 ? 0 : umbrellaAt(s, u * DOWN);
    return toWorld(UMBRELLA, [r * Math.cos(u * DOWN), s, r * Math.sin(u * DOWN)]);
  }, { region: REGIONS.umbrella, follow: inBox, closed: true, metres: [0.16, UMBRELLA.long], spot: (u, v) => [RINGS[Math.max(0, Math.round(v * last) - 1)]! / UMBRELLA.long, u] });
  return patch;
}
const umbrellaPainter: Painter = ({ at, facing }, dab) => {
  const [x, s, z] = toThing(UMBRELLA, at);
  const turn = Math.atan2(z, x) / DOWN;
  if (s > CANOPY.from && s < CANOPY.to) {
    base(dab, GREEN);
    dab.rough = 0.8;
    // The backs of the folds were in the sun, and every eighth of the cloth ends in a hem.
    const wound = (((turn * 8 + s * 6.5) % 1) + 1) % 1;
    over(dab, PALE_GREEN, 0.5 * step(0.45, 1, wound) * step(0.25, 0.7, rough(s * 9, turn * 5, SEED + 10, 3)));
    over(dab, PALE_GREEN, 0.5 * line(wound - 0.955, 0.03));
    times(dab, (1 - 0.5 * step(0.2, 0, wound)) * (0.85 + 0.3 * rough(s * 60, turn * 22, SEED + 11, 3)));
    const strap = line(s - CANOPY.strap, 0.0095);
    over(dab, GREEN, strap);
    times(dab, 1 - 0.35 * line(Math.abs(s - CANOPY.strap) - 0.0085, 0.0012));
    dab.height += 0.0011 * strap;
    over(dab, MUD, 0.4 * tideMark(s * 1.7, turn, SEED + 12, 0.4));
    // The tips of its ribs.
    const tip = line(s - CANOPY.to + 0.004, 0.004) * step(0.25, 0.1, Math.abs(wound - 0.5));
    over(dab, SHAFT, tip);
  } else {
    base(dab, SHAFT);
    dab.rough = 0.42;
    rust(dab, s, turn * 0.03, SEED + 13, step(0.5, 0.7, clouds(s * 40, turn * 3, SEED + 14)) * 0.9);
  }
  dusted(dab, at[0], at[2], facing[1], 0.2);
  dab.open *= deep(at[1]);
};

/** The crook at its end lies flat and points to whoever opens the box. */
function crook(): Patch {
  const patch = newPatch("crook", "coat");
  const [start, bend, r] = [0.606, 0.678, 0.0295];
  const on = (x: number, s: number) => toWorld(UMBRELLA, [x, s, 0]);
  const arc = [0.2, 0.42, 0.64, 0.86, 1.02].map((turn) => ({ at: on(-r + r * Math.cos(turn * Math.PI), bend + r * Math.sin(turn * Math.PI)), wide: 0.0096 }));
  const end = [1.02, 0.021] as const;
  tube(patch, [
    { at: on(0, start), wide: 0 }, { at: on(0, start), wide: 0.0076 }, { at: on(0, start + 0.006), wide: 0.0092 }, { at: on(0, bend), wide: 0.0096 }, ...arc,
    { at: on(-r + r * Math.cos(end[0] * Math.PI), bend - end[1]), wide: 0.0098 }, { at: on(-r + r * Math.cos(end[0] * Math.PI), bend - end[1] - 0.003), wide: 0.0068 }, { at: on(-r + r * Math.cos(end[0] * Math.PI), bend - end[1] - 0.003), wide: 0 },
  ], { region: REGIONS.crook, follow: inBox, sides: 8, up: UMBRELLA.z, spot: (around, s) => [s, around] });
  return patch;
}

// The flask.
function flask(): Patch {
  const patch = newPatch("bottle", "coat");
  const rings = [0, ...FLASK_RINGS, BOTTLE.long];
  const last = rings.length - 1;
  grid(patch, 14, last, (u, v) => {
    const row = Math.round(v * last);
    const r = row === 0 || row === last ? 0 : flaskAt(rings[row]! + (row === 1 ? 0 : 1e-6));
    return toWorld(BOTTLE, [r * Math.cos(u * DOWN), rings[row]!, r * Math.sin(u * DOWN)]);
  }, { region: REGIONS.bottle, follow: inBox, closed: true, metres: [0.22, BOTTLE.long], spot: (u, v) => {
    // Its flat ends get a little room of their own.
    const row = Math.round(v * last);
    return [row === 0 ? 0 : row === last ? 1 : 0.05 + (rings[row]! / BOTTLE.long) * 0.9, u];
  } });
  return patch;
}
const flaskPainter: Painter = ({ at, facing }, dab) => {
  const [x, s, z] = toThing(BOTTLE, at);
  const turn = (Math.atan2(z, x) / DOWN) * 0.22;
  if (s < FLASK_CAP) {
    base(dab, BRUSHED);
    times(dab, 0.72 + 0.3 * noise(s * 430, turn * 9, SEED + 20) + 0.18 * rough(s * 14, turn * 14, SEED + 21, 3));
    dab.rough = 0.36 + 0.2 * rough(s * 24, turn * 24, SEED + 22, 3);
    // Brushed steel draws every light out into a band that runs along it, and bends at every dent.
    const lit = facing[1] * 0.86 - facing[2] * 0.5;
    times(dab, 0.62 + 0.95 * peak(lit, 0.93, 0.12) + 0.24 * peak(lit, 0.2, 0.16));
    // What is left of a sticker that somebody scratched off.
    const sticker = Math.max(Math.abs(s - 0.1) - 0.036, Math.abs(turn + 0.028) - 0.026);
    if (sticker < 0) {
      const glue = step(0.44, 0.6, clouds(s * 60, turn * 60, SEED + 23));
      over(dab, DUST, glue * 0.62);
      over(dab, LACE, step(0.6, 0.65, clouds(s * 48, turn * 48, SEED + 24)) * 0.9);
      dab.rough += (0.85 - dab.rough) * glue;
    }
    over(dab, LACE, scratches(turn, s, SEED + 25, 0.24) * 0.3);
    over(dab, SWEAT, 0.5 * line(s - 0.004, 0.003) + 0.5 * line(s - 0.187, 0.003));
  } else {
    base(dab, CAP_PLASTIC);
    dab.rough = 0.5;
    const rib = Math.abs((((turn / 0.0055) % 1) + 1) % 1 - 0.5) * 2;
    const ribbed = step(0.193, 0.196, s) * step(0.226, 0.223, s);
    dab.height += ribbed * 0.0007 * step(0.3, 0.7, rib);
    times(dab, 1 + 0.7 * ribbed * step(0.6, 1, rib));
  }
  dusted(dab, at[0], at[2], facing[1], 0.22);
  dab.open *= deep(at[1]);
};

// The cap.
const CROWN = { columns: 14, rows: 5 };
function crown(): Patch {
  const patch = newPatch("cap", "tie");
  grid(patch, CROWN.columns, CROWN.rows, (u, v) => {
    const [turn, low] = [u * DOWN, v * 1.68];
    const way: Vec3 = [Math.sin(low) * Math.cos(turn), Math.cos(low), Math.sin(low) * Math.sin(turn)];
    const at = toWorld(CAP, [way[0] * 0.083, 0.01 + way[1] * 0.106, 0.006 + way[2] * 0.098]);
    return onto(cap, { at, out: add(toWorld(CAP, way), CAP.at, -1) });
  }, { region: REGIONS.cap, follow: inBox, closed: true, metres: [0.3, 0.2], flip: true, spot: (u, v) => [0.5 + 0.5 * v * Math.cos(u * DOWN), 0.5 + 0.5 * v * Math.sin(u * DOWN)] });
  return patch;
}
const crownPainter: Painter = ({ at, facing, u, v }, dab) => {
  const [x, y, z] = toThing(CAP, at);
  const turn = Math.atan2(z, x) / DOWN;
  base(dab, KHAKI);
  dab.rough = 0.88;
  times(dab, 0.78 + 0.4 * rough(u * 7, v * 7, SEED + 30, 4));
  // Six pieces of cloth, sewn together with a double seam, and a button where they meet.
  const seamAt = Math.abs((((turn * 6 + 0.5) % 1) + 1) % 1 - 0.5) / 6 * DOWN * Math.hypot(x, z);
  over(dab, SWEAT, 0.7 * line(seamAt, 0.0015) + 0.45 * line(seamAt - 0.0045, 0.0011));
  dab.height -= 0.0007 * line(seamAt, 0.0014);
  const button = Math.hypot(x, z - 0.006);
  dab.height += 0.0025 * step(0.0085, 0.006, button);
  times(dab, 1 - 0.4 * line(button - 0.0085, 0.0016));
  over(dab, SWEAT, 0.62 * step(0.034, 0.012, y + 0.018 * rough(turn * 9, 1, SEED + 31, 3)) + 0.5 * line(y - 0.03 - 0.01 * rough(turn * 12, 1, SEED + 32, 3), 0.002));
  // One small hole for the air in every piece.
  const hole = Math.hypot((Math.abs((((turn * 6) % 1) + 1) % 1 - 0.5) / 6) * DOWN * Math.hypot(x, z), y - 0.078);
  over(dab, INSOLE, step(0.0034, 0.0022, hole));
  dusted(dab, at[0], at[2], facing[1], 0.2);
  dab.open *= deep(at[1]);
};
/** Its peak has been bent by many hands. */
function peakAt(u: number, v: number, under: number): Vec3 {
  const turn = (u - 0.5) * 2.1;
  const reach = v * (0.068 * Math.cos(turn * 1.15) + 0.006);
  const root: Vec3 = [0.0835 * Math.sin(turn), 0.017, 0.006 - 0.0985 * Math.cos(turn)];
  return toWorld(CAP, [root[0] * (1 + 0.1 * v), root[1] - 0.02 * Math.sin(turn) ** 2 - 0.012 * v * v - under, root[2] - reach]);
}
function capPeak(): Patch {
  const patch = newPatch("brim", "tie");
  for (const below of [false, true]) {
    grid(patch, 8, 3, (u, v) => peakAt(u, v, below ? 0.0022 : 0), { region: REGIONS.brim, follow: inBox, metres: [0.2, 0.08], flip: !below, spot: (u, v) => [u, (below ? 0.72 : 0) + v * (below ? 0.28 : 0.68)] });
  }
  return patch;
}

// The shoe. Its cross sections run from the heel to the toe, and every one of them from the left edge of the opening
// down, below the sole and up again.
const SHOE_LONG = 0.272;
const read = (list: readonly Vec2[], t: number): number => {
  let i = 1;
  while (i < list.length - 1 && list[i]![0] < t) i++;
  const [[t0, a], [t1, b]] = [list[i - 1]!, list[i]!];
  return a + (b - a) * step(t0, t1, t);
};
const TOP: readonly Vec2[] = [[0, 0.076], [0.1, 0.07], [0.24, 0.058], [0.42, 0.069], [0.52, 0.072], [0.7, 0.054], [0.84, 0.045], [1, 0.03]];
const OPENING: readonly Vec2[] = [[0, 0], [0.03, 0.018], [0.13, 0.026], [0.28, 0.026], [0.42, 0.016], [0.5, 0.0085], [0.68, 0.0062], [0.72, 0]];
function halfWidth(t: number): number {
  const plain = 0.032 + 0.0145 * step(0.3, 0.68, t) - 0.0025 * peak(t, 0.36, 0.1);
  return plain * Math.sqrt(1 - Math.max(0, (0.12 - t) / 0.12) ** 2.4) * Math.sqrt(1 - Math.max(0, (t - 0.75) / 0.25) ** 2.5);
}
const SOLE = 0.023;
/** Half a section, from the opening to the middle of the sole: how far out, and how high. */
function section(t: number): Vec2[] {
  const [w, top, open] = [halfWidth(t), read(TOP, t), Math.min(read(OPENING, t), halfWidth(t))];
  const up = (share: number) => SOLE + (top - SOLE) * share;
  return [[open, top], [open + (w - open) * 0.6, up(0.84)], [w * 0.97, up(0.4)], [w * 0.955, SOLE + 0.001], [w + 0.002 * step(0, 0.02, w), SOLE - 0.0006], [w * 0.985, 0.0012], [0, 0.0004]];
}
const HALF = 6;
const SHOE_ROWS = [0, 0.012, 0.05, 0.13, 0.26, 0.42, 0.56, 0.72, 0.82, 0.92, 0.98, 1] as const;
const readRow = (v: number) => {
  const at = clamp(v) * (SHOE_ROWS.length - 1);
  const i = Math.min(SHOE_ROWS.length - 2, Math.floor(at));
  return SHOE_ROWS[i]! + (SHOE_ROWS[i + 1]! - SHOE_ROWS[i]!) * (at - i);
};
function inShoe(u: number, t: number, points: Vec2[]): Vec3 {
  const at = clamp(u) * 2 * HALF;
  const i = Math.min(2 * HALF - 1, Math.floor(at));
  const point = (k: number): Vec2 => (k <= HALF ? [-points[k]![0], points[k]![1]] : points[2 * HALF - k]!);
  const [[x0, y0], [x1, y1]] = [point(i), point(i + 1)];
  return [x0 + (x1 - x0) * (at - i) + turnsIn(t), y0 + (y1 - y0) * (at - i), (0.5 - t) * SHOE_LONG];
}
/** The toes of a right foot turn to its left. */
const turnsIn = (t: number) => -0.007 * step(0.45, 1, t);
const shoeAt = (u: number, v: number) => { const t = readRow(v); return toWorld(SHOE, inShoe(u, t, section(t))); };
/** The inside goes down from the edge of the opening to the insole. */
const OPEN = { from: 0.012, to: 0.7 };
function insideAt(u: number, v: number): Vec3 {
  const t = OPEN.from + v * (OPEN.to - OPEN.from);
  const [edge, high, side] = section(t) as [Vec2, Vec2, Vec2];
  return toWorld(SHOE, inShoe(u, t, [edge, [Math.max(0, high[0] - 0.004), high[1] - 0.006], [Math.max(0, high[0] - 0.003), (high[1] + SOLE) / 2], [side[0] * 0.86, SOLE + 0.01], [side[0] * 0.6, SOLE + 0.004], [side[0] * 0.3, SOLE + 0.003], [0, SOLE + 0.003]]));
}
/** The tongue lies below the laces and sticks out of the opening. */
function tongueAt(u: number, v: number): Vec3 {
  const t = 0.735 - v * 0.35;
  const side = 2 * u - 1;
  const wide = 0.012 + 0.0095 * step(0, 0.7, v) - 0.007 * step(0.86, 1, v);
  const stands = Math.max(0, 0.47 - t);
  return toWorld(SHOE, [side * wide + turnsIn(t), read(TOP, Math.max(0.47, t)) - 0.003 - 0.0055 * side * side + stands * (0.24 - 0.09 * side * side), (0.5 - t) * SHOE_LONG]);
}
/** Four pairs of holes for the laces: how far along the shoe, and how far down its section. */
const LACES = [0.485, 0.54, 0.595, 0.65] as const;
const EYELET = 0.525;
const OUTER = { high: 0.76 };
const INNER = { top: 0.8, wide: 0.7 };
function shoe(): Patch {
  const patch = newPatch("shoe", "tie");
  const last = SHOE_ROWS.length - 1;
  grid(patch, 2 * HALF, last, shoeAt, { region: REGIONS.shoe, follow: inBox, metres: [0.3, SHOE_LONG], spot: (u, v) => [u, v * OUTER.high] });
  grid(patch, 2 * HALF, 5, insideAt, { region: REGIONS.shoe, follow: inBox, metres: [0.2, 0.15], flip: true, spot: (u, v) => [u * INNER.wide, INNER.top + v * (1 - INNER.top)] });
  grid(patch, 4, 6, tongueAt, { region: REGIONS.shoe, follow: inBox, metres: [0.04, 0.1], flip: true, spot: (u, v) => [0.75 + u * 0.25, INNER.top + v * (1 - INNER.top)] });
  return patch;
}
/** Flat laces that cross from hole to hole. One end has come undone and fell over the side, the other one is short. */
function laces(): Patch {
  const patch = newPatch("laces", "tie");
  const options = { region: REGIONS.small, follow: inBox };
  /** A place above the canvas: `across` is 1 at the holes on one side and -1 at those on the other. */
  const over = (across: number, t: number, high: number): Vec3 => {
    const [[open, top], [out, low]] = section(t) as [Vec2, Vec2];
    const x = across * (open + (out - open) * EYELET);
    return [x + turnsIn(t), top + (low - top) * clamp((Math.abs(x) - open) / (out - open)) + high, (0.5 - t) * SHOE_LONG];
  };
  const band = (from: number, to: number, side: 1 | -1, lift: number) => {
    const places = ([[-1, -0.0012], [-0.72, 0.0009], [0, 0.0019 + lift], [0.72, 0.0009], [1, -0.0012]] as const).map(([across, high]) => over(across * side, from + (to - from) * (0.5 + across / 2), high));
    const [first, end] = [places[0]!, places.at(-1)!];
    const long = Math.hypot(end[0] - first[0], end[2] - first[2]);
    const wide: Vec3 = [(-(end[2] - first[2]) / long) * 0.0033, 0, ((end[0] - first[0]) / long) * 0.0033];
    grid(patch, 1, places.length - 1, (u, v) => toWorld(SHOE, add(places[Math.round(v * (places.length - 1))]!, wide, (u * 2 - 1) * side)), { ...options, metres: [0.0066, long], flip: true, spot: (u, v) => [v, 0.02 + u * 0.2] });
  };
  band(LACES[3], LACES[3], 1, 0);
  for (let i = 0; i < LACES.length - 1; i++) {
    band(LACES[i]!, LACES[i + 1]!, 1, 0);
    band(LACES[i]!, LACES[i + 1]!, -1, 0.0013);
  }
  const rounded = { ...options, sides: 3, spot: (around: number, s: number) => [s, 0.02 + around * 0.2] as const };
  const ground = laid([[0.196, -0.012], [0.178, -0.008], [0.166, 0.012], [0.14, 0.02]], 0.0016, 5);
  const loose = through([over(-1, LACES[0], 0.0004), over(-1.25, 0.45, 0.0055), over(-1.9, 0.43, 0.001), [-0.0455, 0.034, 0.02]].map((at) => toWorld(SHOE, at as Vec3)).concat(ground));
  tube(patch, rod(Array.from({ length: 15 }, (_, i) => loose(i / 14)), 0.0019), rounded);
  const short = through([over(1, LACES[0], 0.0004), over(0.86, 0.45, 0.006), over(0.35, 0.41, 0.01), over(-0.1, 0.35, 0.002)]);
  tube(patch, rod(Array.from({ length: 7 }, (_, i) => toWorld(SHOE, short(i / 6))), 0.0019), rounded);
  return patch;
}

type Paint = (u: number, v: number, dab: Dab) => void;
/** Shades something whose places are given by two numbers before it is painted. */
const shaded = (around: Distance, place: (u: number, v: number) => Vec3, sign: 1 | -1, paint: (u: number, v: number, at: Vec3, up: number, dab: Dab) => void): Paint => (u, v, dab) => {
  const at = place(u, v);
  const out = across(place, u, v);
  const facing: Vec3 = [out[0] * sign, out[1] * sign, out[2] * sign];
  dab.open = openness(around, add(at, facing, 0.001), facing) * deep(at[1]);
  paint(u, v, at, facing[1], dab);
};

function shoePiece(): Sheet {
  const sheet = new Sheet(REGIONS.shoe);
  const outer = (u: number, v: number, at: Vec3, up: number, dab: Dab) => {
    const t = readRow(v);
    // From the opening to the middle of the sole.
    const down = Math.min(u, 1 - u) * 2 * HALF;
    const [x, y, z] = toThing(SHOE, at);
    if (down > 2.98) {
      base(dab, RUBBER);
      dab.rough = 0.72;
      times(dab, 0.72 + 0.4 * rough(z * 40, y * 90 + u, SEED + 40, 3));
      const side = step(3.9, 4.1, down) * step(5.05, 4.9, down);
      over(dab, STRIPE, side * line(y - 0.0148, 0.0026) * step(0.7, 0.45, rough(z * 60, x * 60, SEED + 47, 3)));
      over(dab, SWEAT, side * 0.75 * line(y - 0.0062, 0.0011) + 0.6 * step(4.9, 5.2, down));
      // The tread is worn flat below the ball of the foot.
      if (down > 5) dab.height += 0.0012 * step(0.3, 0.6, Math.abs((((z + Math.abs(x) * 0.5) / 0.0085) % 1) - 0.5) * 2) * (1 - 0.7 * peak(t, 0.7, 0.12));
      over(dab, MUD, 0.55 * step(0.35, 0.7, rough(z * 30, x * 30 + y * 60, SEED + 41, 4)));
      times(dab, 1 - 0.55 * step(3.25, 3, down));
      dab.open *= 1 - 0.45 * step(4.9, 5.4, down);
    } else {
      base(dab, CANVAS);
      dab.rough = 0.92;
      times(dab, 0.8 + 0.3 * rough(z * 26, y * 26 + x * 9, SEED + 42, 4));
      // A cap of rubber over the toes, a strip over the heel, and seams around them.
      const toe = step(0.845, 0.85, t - 0.03 * (down / 3) ** 2);
      const heel = step(0.1, 0.095, t);
      over(dab, RUBBER, Math.max(toe, heel) * 0.9);
      dab.rough -= 0.2 * toe;
      dab.height += 0.0011 * Math.max(toe, heel);
      const seams = Math.max(line(t - 0.37 - 0.035 * down, 0.006), line(t - 0.385 - 0.035 * down, 0.004), line(down - 0.24, 0.05) * step(0.5, 0.4, t));
      dab.height -= 0.0006 * seams;
      times(dab, 1 - 0.3 * seams);
      for (const eyelet of LACES) {
        const far = Math.hypot((t - eyelet) * SHOE_LONG, (down - EYELET) * 0.02);
        over(dab, INSOLE, step(0.0026, 0.0018, far));
        over(dab, BRUSHED, 0.8 * line(far - 0.0032, 0.0011));
      }
      // Folds where the toes bend.
      dab.height -= 0.0012 * (line(t - 0.745 - 0.01 * Math.sin(u * 20), 0.012) + line(t - 0.79 + 0.008 * Math.sin(u * 17), 0.009)) * step(3, 1.4, down);
      over(dab, MUD, 0.75 * step(0.42, 0.72, rough(z * 17, x * 17 + y * 22, SEED + 43, 4) + 0.3 * step(1.4, 3, down)) + 0.5 * tideMark(z * 2, y * 2 + x, SEED + 44, 0.45));
    }
    dusted(dab, at[0], at[2], up, 0.2);
  };
  const inner: Paint = (u, v, dab) => {
    const isTongue = u > 0.725;
    base(dab, isTongue ? CANVAS : INSOLE);
    dab.rough = 0.95;
    times(dab, 0.75 + 0.35 * rough(u * 24, v * 9, SEED + 45, 3));
    if (isTongue) {
      over(dab, MUD, 0.4);
      times(dab, 0.72);
      dab.open = 0.42 + 0.4 * v;
      return;
    }
    // Lighter at the edge of the opening, and dark towards the toes.
    const down = Math.min(u, INNER.wide - u) / (INNER.wide / 2);
    over(dab, CANVAS, step(0.2, 0.05, down) * 0.8);
    dab.open = (0.62 - 0.45 * step(0, 0.5, down)) * step(1, 0.45, v) + 0.06;
  };
  const upper = shaded(aroundShoe, shoeAt, 1, outer);
  sheet.plain(REGIONS.shoe, (u, v, dab) => (v < (OUTER.high + INNER.top) / 2 ? upper(clamp(u), clamp(v / OUTER.high), dab) : inner(u, clamp((v - INNER.top) / (1 - INNER.top)), dab)));
  sheet.emboss(REGIONS.shoe, [0.3, SHOE_LONG / OUTER.high]);
  return sheet;
}

export default {
  files: [],
  patches: () => [umbrellaCloth(), crook(), flask(), crown(), capPeak(), shoe(), laces()],
  paint: {
    umbrella: (_, patches) => {
      const sheet = new Sheet(REGIONS.umbrella);
      sheet.patch(patches[0]!, REGIONS.umbrella, umbrellaPainter, light(umbrella, heaped), () => 0);
      sheet.soften(REGIONS.umbrella, 2);
      sheet.emboss(REGIONS.umbrella, [UMBRELLA.long, 0.16]);
      return sheet;
    },
    crook: () => {
      const sheet = new Sheet(REGIONS.crook);
      sheet.plain(REGIONS.crook, (u, v, dab) => {
        const s = u * 0.22;
        base(dab, CANE);
        dab.rough = 0.4;
        times(dab, 0.8 + 0.4 * noise(s * 30, v * 90, SEED + 50));
        // Lacquer is gone where a hand held it.
        const worn = step(0.42, 0.6, rough(s * 40, v * 4, SEED + 51, 4) + 0.24 * peak(u, 0.55, 0.2) - 0.05);
        over(dab, CANE_WORN, worn * 0.8);
        dab.rough += 0.3 * worn;
        over(dab, SHAFT, step(0.045, 0.04, u));
        // Its upper half has caught the dust, and the lower one lies in the shade.
        const up = Math.sin(v * DOWN);
        over(dab, DUST, 0.35 * step(0.2, 0.9, up));
        dab.open = 0.72 + 0.28 * up;
      });
      return sheet;
    },
    bottle: (_, patches) => {
      const sheet = new Sheet(REGIONS.bottle);
      sheet.patch(patches[2]!, REGIONS.bottle, flaskPainter, light(bottle, heaped), () => 0);
      sheet.emboss(REGIONS.bottle, [BOTTLE.long / 0.9, 0.22]);
      return sheet;
    },
    cap: (_, patches) => {
      const sheet = new Sheet(REGIONS.cap);
      sheet.patch(patches[3]!, REGIONS.cap, crownPainter, light(cap, heaped), () => 0);
      sheet.emboss(REGIONS.cap, [0.3, 0.3]);
      return sheet;
    },
    brim: () => {
      const sheet = new Sheet(REGIONS.brim);
      const painted = (isBelow: boolean) => (u: number, v: number, at: Vec3, up: number, dab: Dab) => {
        base(dab, isBelow ? SWEAT : KHAKI);
        dab.rough = 0.9;
        times(dab, 0.78 + 0.4 * rough(u * 9, v * 5, SEED + 60, 4));
        if (isBelow) return;
        // Rows of stitches that follow its edge, which has frayed.
        const row = Math.abs((((v * 7) % 1) + 1) % 1 - 0.5) * 2;
        dab.height -= 0.0006 * step(0.75, 1, row);
        times(dab, 1 - 0.22 * step(0.75, 1, row));
        over(dab, SWEAT, 0.7 * step(0.22, 0.02, v) + 0.5 * step(0.93, 1, v + 0.05 * noise(u * 60, 1, SEED + 61)));
        dusted(dab, at[0], at[2], up, 0.2);
      };
      const above = shaded(heaped, (u, v) => peakAt(u, v, 0), -1, painted(false));
      const below: Paint = (u, v, dab) => { painted(true)(u, v, [0, 0, 0], 0, dab); dab.open = 0.3 + 0.3 * v; };
      sheet.plain(REGIONS.brim, (u, v, dab) => (v < 0.7 ? above(clamp(u), clamp(v / 0.68), dab) : below(clamp(u), clamp((v - 0.72) / 0.28), dab)));
      sheet.emboss(REGIONS.brim, [0.2, 0.11]);
      return sheet;
    },
    shoe: shoePiece,
    laces: () => {
      const strip: Region = { ...REGIONS.small, h: Math.round(REGIONS.small.h * 0.3) };
      const sheet = new Sheet(strip);
      sheet.plain(strip, (u, v, dab) => {
        base(dab, LACE);
        dab.rough = 0.95;
        times(dab, 0.72 + 0.12 * noise(u * 40, v * 9, SEED + 70));
        over(dab, MUD, 0.16 + 0.22 * step(0.3, 0.75, rough(u * 5, 1, SEED + 71, 3)));
        dab.open = 0.8;
      });
      return sheet;
    },
  },
} satisfies Module;
