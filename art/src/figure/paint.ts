// Colours the student: cloth that was worn for days, skin, hair and leather. Everything is
// painted by where it is on the body, so that dirt sits where people really get dirty.
import { subtract, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { hexToLinear } from "../image";
import { clamp, noise, rough, step } from "../noise";
import { CUFF_EDGE, downHand, EYE, FACE, HAND, head, hand, inShoe, lids, mouth, nails, shoe } from "./anatomy";
import { JOINTS } from "./body";
import { SEWN_ON, SLEEVE_SEAM, TUCK } from "./clothes";
import type { Tube } from "./cloth";
import type { Grown } from "./grow";
import { hairline } from "./hair";
import type { Patch } from "./patch";
import { REGIONS } from "./regions";
import { type Dab, type Painter, type Piece, Sheet } from "./sheet";
import { type Distance, outwards } from "./solid";

type Color = readonly [number, number, number];
const color = (hex: string): Color => hexToLinear(hex);

const COTTON = color("#dcdedc");
const GRIME = color("#7d7361");
const SWEAT = color("#b9ae8c");
const BLACK_CLOTH = color("#23242a");
const DUST = color("#8b8474");
const NAVY = color("#141c36");
const LEATHER = color("#1a1817");
const WORN_LEATHER = color("#5a5148");
const SOLE = color("#232120");
const NICKEL = color("#a6a39a");
const PEARL = color("#d9d8d2");
const SKIN = color("#c79877");
const HAIR = color("#1b1513");
const BLOOD = color("#64100d");
/** Dirt on skin, which is warmer than on cloth. */
const SOIL = color("#4c3a2b");

/** Mixes a colour into what is there. */
function over(dab: Dab, [r, g, b]: Color, amount: number): void {
  const t = clamp(amount);
  dab.color[0] += (r - dab.color[0]) * t;
  dab.color[1] += (g - dab.color[1]) * t;
  dab.color[2] += (b - dab.color[2]) * t;
}
function times(dab: Dab, r: number, g = r, b = r): void {
  dab.color[0] *= r;
  dab.color[1] *= g;
  dab.color[2] *= b;
}
const base = (dab: Dab, [r, g, b]: Color) => {
  dab.color = [r, g, b];
};
/** 1 on a line and 0 further away than its half width, with soft edges. */
const line = (distance: number, half: number) => 1 - step(half * 0.4, half, Math.abs(distance));
/** Something that lies on top: high on the positive side of an edge. */
const layer = (distance: number, thick: number) => thick * step(-0.0008, 0.0008, distance);
const peak = (value: number, middle: number, wide: number) => Math.exp(-(((value - middle) / wide) ** 2));

/** A seam with its stitches: `across` is the distance to it and `along` runs along it, in metres. */
function seam(dab: Dab, across: number, along: number, thread: Color): void {
  const near = line(across, 0.0011);
  if (near <= 0) return;
  const stitch = step(0.25, 0.4, Math.abs(((along / 0.0032) % 1) - 0.5) * 2 < 0.62 ? 1 : 0);
  over(dab, thread, near * stitch * 0.35);
  times(dab, 1 - near * (1 - stitch) * 0.22);
  dab.height -= near * 0.00035;
}

/** Small creases that stay in cloth that was sat and slept in. */
function creased(dab: Dab, x: number, y: number, seed: number, strength: number): void {
  const bent = rough(x * 9, y * 9, seed + 5, 2) * 1.4;
  const ridge = (scale: number, s: number) => 1 - Math.abs(noise(x * scale + bent * 2, y * scale * 0.7 + bent, s) - 0.5) * 2;
  dab.height += (ridge(22, seed) ** 5 * 0.0011 + ridge(51, seed + 1) ** 4 * 0.0005) * strength;
}

/** Old water: a pale brown patch whose edge is darker than its middle. */
function tideMark(x: number, y: number, seed: number, amount: number): number {
  const level = rough(x * 5, y * 5, seed, 4);
  const edge = 1 - amount;
  return 0.35 * step(edge, edge + 0.05, level) + 0.65 * line(level - edge - 0.012, 0.02);
}

/** Round drops of all sizes, at most one in a cell and only in some of the cells. */
function drops(x: number, y: number, cell: number, seed: number, share: number): number {
  let on = 0;
  const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
  for (let j = cy - 1; j <= cy + 1; j++) {
    for (let i = cx - 1; i <= cx + 1; i++) {
      if (noise(i, j, seed) > share) continue;
      const r = cell * (0.07 + 0.22 * noise(i, j, seed + 1) ** 2);
      const [dx, dy] = [x - (i + 0.25 + 0.5 * noise(i, j, seed + 2)) * cell, y - (j + 0.25 + 0.5 * noise(i, j, seed + 3)) * cell];
      // The larger ones ran down a little.
      const far = Math.hypot(dx, dy > 0 ? dy : dy / (1 + 45 * r)) * (0.88 + 0.24 * noise(x * 900, y * 900, seed));
      on = Math.max(on, 1 - step(r * 0.86, r, far));
    }
  }
  return on;
}
/** Something wet that was wiped across: strands of it, thinner towards the end. */
function wipe(along: number, across: number, long: number, wide: number, seed: number): number {
  if (along < 0 || along > long || Math.abs(across) > wide) return 0;
  const t = along / long;
  const strands = noise(across * 520, along * 9, seed) * 0.6 + noise(across * 1300, along * 22, seed + 1) * 0.4;
  return step(0.2 + 0.42 * t, 0.42 + 0.42 * t, strands) * step(1, 0.72, Math.abs(across) / wide) * step(0, 0.08, t) * (1 - 0.45 * t);
}

function cotton(dab: Dab, x: number, y: number, seed: number, fold: number): void {
  base(dab, COTTON);
  dab.rough = 0.86;
  const cloudy = rough(x * 4, y * 4, seed, 4);
  times(dab, 0.93 + 0.12 * cloudy, 0.93 + 0.115 * cloudy, 0.92 + 0.1 * cloudy);
  // Dirt settles in the folds and along whatever sticks out.
  over(dab, GRIME, 0.14 * step(0.42, 0.8, cloudy) + fold * 0.24);
  dab.open *= 1 - 0.25 * fold;
}

/** The pieces of the pictures that are painted at the same time. */
export type PieceName = "shirt" | "sleeve" | "leg" | "head" | "hand" | "shoe" | "small";
export const PIECES: readonly PieceName[] = ["shirt", "sleeve", "leg", "head", "hand", "shoe", "small"];
/** What a piece needs: the cloth as it fell, or the triangles that lie on the picture. */
export interface Canvas {
  piece: PieceName;
  tube?: Tube;
  patch?: Patch;
}

export function canvasFor(piece: PieceName, raw: Grown, patches: readonly Patch[]): Canvas {
  const patch = patches.find(({ name }) => name === piece);
  return { piece, ...(patch && { patch }), ...((piece === "shirt" || piece === "sleeve" || piece === "leg") && { tube: raw[piece] }) };
}

export function paint({ piece, tube, patch }: Canvas): Piece {
  if (piece === "small") return paintSmall().piece;
  const region = REGIONS[piece];
  const sheet = new Sheet(region);
  if (!patch) throw new Error(`nothing to paint for ${piece}`);
  if (tube) {
    if (piece === "shirt") sheet.cloth(tube, region, (u, v) => [u, TUCK + (1 - v) * (1 - TUCK)], shirtGrid(patch), 52, shirtPainter);
    if (piece === "sleeve") sheet.cloth(tube, region, (u, v) => [u + SLEEVE_SEAM, v], patch, 26, sleevePainter);
    if (piece === "leg") sheet.cloth(tube, region, (u, v) => [u, v], legGrid(patch), 28, legPainter);
  } else {
    if (piece === "head") {
      sheet.patch(patch, region, headPainter, truth(head), ([x, , z]) => Math.hypot(x, z - 0.012));
      sheet.soften(region, 3);
    }
    if (piece === "hand") sheet.patch(patch, region, handPainter, truth(hand), () => 0);
    if (piece === "shoe") sheet.patch(patch, region, shoePainter, truth(shoe), (at) => inShoe(...at)[1]);
  }
  sheet.emboss(region, METRES[piece]);
  return sheet.piece;
}
/** How large the pieces are in the world. */
const METRES: Record<Exclude<PieceName, "small">, readonly [number, number]> = {
  shirt: [1.02, 0.56], sleeve: [0.42, 0.57], leg: [0.5, 1.02], head: [0.48, 0.36], hand: [0.24, 0.26], shoe: [0.32, 0.33],
};

function paintSmall(): Sheet {
  const { hair, tie, button } = REGIONS;
  const sheet = new Sheet({ x: tie.x, y: hair.y, w: button.x + button.w - tie.x, h: tie.y + tie.h - hair.y });
  sheet.plain(REGIONS.collar, collarPainter);
  sheet.emboss(REGIONS.collar, [0.5, 0.09]);
  sheet.plain(REGIONS.cuff, cuffPainter);
  sheet.emboss(REGIONS.cuff, [0.23, 0.09]);
  sheet.plain(REGIONS.tie, (u, v, dab) => silk(dab, u * 0.16, v * 0.4, v));
  sheet.emboss(REGIONS.tie, [0.16, 0.4]);
  sheet.plain(REGIONS.knot, (u, v, dab) => {
    silk(dab, u * 0.1 + v * 0.03, v * 0.05, 1);
    dab.height += 0.0012 * Math.sin((u * 3 + v * 0.9) * 2 * Math.PI);
  });
  sheet.emboss(REGIONS.knot, [0.1, 0.05]);
  sheet.plain(REGIONS.belt, beltPainter);
  sheet.emboss(REGIONS.belt, [0.95, 0.045]);
  sheet.plain(REGIONS.loop, (u, v, dab) => {
    base(dab, BLACK_CLOTH);
    dab.rough = 0.85;
    seam(dab, (v - 0.12) * 0.055, u * 0.01, DUST);
    seam(dab, (v - 0.86) * 0.055, u * 0.01, DUST);
    over(dab, DUST, 0.12 * rough(u * 3, v * 9, 3));
  });
  sheet.plain(REGIONS.metal, (u, v, dab) => {
    base(dab, NICKEL);
    dab.rough = 0.3 + 0.25 * rough(u * 40, v * 5, 5);
    const dull = rough(u * 7, v * 7, 9, 4);
    over(dab, GRIME, step(0.5, 0.75, dull) * 0.5);
    dab.rough += step(0.5, 0.75, dull) * 0.25;
  });
  sheet.plain(REGIONS.button, buttonPainter);
  sheet.emboss(REGIONS.button, [0.012, 0.012]);
  sheet.plain(REGIONS.eye, eyePainter);
  sheet.plain(REGIONS.hair, hairPainter);
  sheet.emboss(REGIONS.hair, [0.055, 0.06]);
  return sheet;
}

/** The shirt grows upwards and its picture downwards, so its rows are the other way around. */
function shirtGrid(patch: Patch): Patch {
  const wide = 53;
  const rows = patch.facing.length / wide;
  return { ...patch, facing: patch.facing.map((_, i) => patch.facing[(rows - 1 - Math.floor(i / wide)) * wide + (i % wide)]!) };
}
/** Without the row that is turned in at the hem. */
const legGrid = (patch: Patch): Patch => ({ ...patch, facing: patch.facing.slice(0, patch.facing.length - 29) });

/** Exact direction and how open a place is, straight from the shape. */
const truth = (shape: Distance) => (at: Vec3) => {
  const facing = outwards(shape, ...at);
  let open = 1;
  for (const [far, weight] of [[0.0035, 0.55], [0.009, 0.4], [0.02, 0.3], [0.042, 0.22]] as const) {
    const left = shape(at[0] + facing[0] * far, at[1] + facing[1] * far, at[2] + facing[2] * far);
    open -= weight * clamp(1 - left / far);
  }
  return { facing, open: clamp(open, 0.12) };
};

const shirtPainter: Painter = ({ at: [x, y, z], u, v, fold }, dab) => {
  const up = TUCK + (1 - v) * (1 - TUCK);
  const inFront = z < 0;
  const around = u * 1.02;
  cotton(dab, around, y, 3, fold);
  creased(dab, around, y, 11, step(0.86, 0.7, up) * (0.45 + 0.55 * step(1.3, 1.05, y)));

  // The yoke on the shoulders, and the seams at the sides.
  const yoke = (up - (0.8 + 0.12 * Math.max(0, Math.sin((u - 0.5) * 2 * Math.PI)))) * 0.54;
  dab.height += layer(yoke, 0.0007);
  seam(dab, yoke - 0.0022, around, COTTON);
  const side = Math.min(u, 1 - u, Math.abs(u - 0.5)) * 1.02;
  dab.height += layer(0.004 - side, 0.0006);
  seam(dab, side - 0.003, y, COTTON);

  if (inFront) {
    // The strip with the buttons.
    dab.height += layer(0.0165 - Math.abs(x), 0.0009);
    seam(dab, Math.abs(x) - 0.013, y, COTTON);
    for (const height of [1.405, 1.32, 1.235, 1.15, 1.07]) {
      const far = Math.hypot(x, y - height);
      if (far > 0.0075) continue;
      const on = step(0.0058, 0.0052, far);
      dab.height += on * (0.0018 - (far / 0.0055) ** 2 * 0.0004) - line(far - 0.0046, 0.0008) * 0.0003;
      over(dab, PEARL, on);
      dab.rough = dab.rough + (0.25 - dab.rough) * on;
      if (on < 0.5) times(dab, 0.75);
      if (Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => Math.hypot(x - a * 0.0011, y - height - b * 0.0011)))) < 0.00075) times(dab, 0.25);
    }
    // The breast pocket is on the side of the heart.
    const [px, py] = [Math.abs(x + 0.078), y];
    const low = 1.2 - 0.013 * (1 - px / 0.05);
    const inside = Math.min(0.05 - px, 1.318 - py, py - low);
    if (inside > -0.004) {
      dab.height += layer(inside, 0.0009);
      if (py < 1.314) seam(dab, inside - 0.002, py + px, COTTON);
      seam(dab, 1.293 - py, x, inside > 0 ? COTTON : dab.color);
      // It gapes a little at the top.
      times(dab, 1 - 0.35 * line(py - 1.319, 0.0016) * step(0.05, 0.044, px));
    }
  }

  // Sweat below the arms, older at its edge.
  const armpit = peak(Math.min(u, 1 - u, Math.abs(u - 0.5)), 0, 0.075) * peak(y, 1.29, 0.055) + (rough(around * 14, y * 14, 21) - 0.5) * 0.35;
  over(dab, SWEAT, step(0.3, 0.55, armpit) * 0.3 + line(armpit - 0.32, 0.07) * 0.28);
  // Whoever hides leans against dirty walls.
  const leaned = inFront ? 0 : peak(y, 1.3, 0.1) * 0.55 + peak(y, 1.06, 0.06) * 0.5;
  const smear = step(0.42, 0.85, rough(around * 7 + y * 2, y * 11, 31, 5) + leaned - 0.28) * (0.5 + 0.5 * noise(around * 90, y * 24, 5));
  over(dab, DUST, smear * (inFront ? 0.35 : 0.62));
  const dirty = step(0.46, 0.76, rough(around * 3.2 + 7, y * 4.4, 47, 5) + (inFront ? 0.04 : 0.06));
  over(dab, GRIME, dirty * 0.5 * (0.6 + 0.4 * noise(around * 160, y * 160, 8)));
  over(dab, GRIME, tideMark(around + 3, y, 63, 0.36) * 0.42);
  // The collar rubs on the neck, and the belt on the waist.
  over(dab, GRIME, step(0.975, 1, up) * 0.25 + peak(y, 1.035, 0.02) * 0.16);
  // From the cut in the face: drops that dried long ago, and where they were wiped off.
  if (inFront) {
    over(dab, BLOOD, drops(x, y, 0.017, 91, 0.5 * peak(x, 0.075, 0.06) * peak(y, 1.36, 0.07)) * 0.85);
    over(dab, BLOOD, wipe((1.33 - y) * 0.8 + (x - 0.05) * 0.6, (x - 0.085) * 0.8 - (1.33 - y) * 0.6, 0.12, 0.022, 95) * 0.6);
  }
  dab.rough = clamp(dab.rough + smear * 0.06);
};

const sleevePainter: Painter = ({ at, u, v, fold }, dab) => {
  const [around, down] = [u * 0.42, v * 0.57];
  cotton(dab, around + 5, down, 17, fold);
  creased(dab, around, down, 19, 0.5 + 0.9 * peak(v, 0.56, 0.14));
  const own = (u + SLEEVE_SEAM) % 1;
  seam(dab, (Math.min(u, 1 - u) - 0.008) * 0.42, down, COTTON);
  // Where it is sewn to the shoulder, and the slit above the cuff.
  seam(dab, (v - SEWN_ON - 0.005) * 0.57, around, COTTON);
  if (v > 0.8) {
    const slit = (own - 0.86) * 0.42;
    times(dab, 1 - 0.55 * line(slit, 0.0014));
    dab.height += layer(0.009 - Math.abs(slit - 0.008), 0.0006);
  }
  // Elbows and forearms get dirtiest.
  const elbow = peak(v, 0.58, 0.11) * peak(Math.abs(own - 0.8), 0, 0.2);
  const amount = rough(around * 9, down * 7, 71, 5) + elbow * 0.42 + step(0.7, 1, v) * 0.16;
  over(dab, DUST, step(0.55, 0.95, amount) * 0.62 * (0.6 + 0.4 * noise(around * 110, down * 60, 3)));
  over(dab, GRIME, step(0.55, 0.8, rough(around * 4 + 9, down * 4, 73, 5)) * 0.42);
  over(dab, SWEAT, step(0.12, 0.02, Math.min(u, 1 - u)) * step(0.32, 0.12, v) * 0.35);
  if (at[1] < CUFF_EDGE) over(dab, GRIME, 0.1);
};

function collarPainter(u: number, v: number, dab: Dab): void {
  const around = u * 0.5;
  cotton(dab, around + 11, v * 0.09, 29, 0);
  if (v < 0.69) {
    // Rows of the leaf, of which the fifth is the outer edge.
    const row = (v / 0.68) * 8;
    seam(dab, (row - 5.35) * 0.018, around, COTTON);
    over(dab, GRIME, step(1.4, 0.2, row) * 0.55 + peak(row, 2, 0.8) * 0.12 + step(5.7, 6.2, row) * 0.12);
    seam(dab, (Math.min(u, 1 - u) - 0.012) * 0.5, v, COTTON);
  } else {
    over(dab, GRIME, 0.4);
  }
  over(dab, GRIME, step(0.55, 0.85, rough(around * 12, v * 3, 37, 4)) * 0.35);
}

function cuffPainter(u: number, v: number, dab: Dab): void {
  const around = u * 0.23;
  cotton(dab, around + 17, v * 0.09, 41, 0);
  const row = v * 8;
  seam(dab, (row - 5.15) * 0.017, around, COTTON);
  seam(dab, (row - 2.35) * 0.015, around, COTTON);
  const lap = (((u + 0.5) % 1) - 0.8) * 0.23;
  times(dab, 1 - 0.5 * line(lap, 0.0013));
  dab.height += layer(-lap, 0.0008) * step(-0.05, -0.04, lap);
  over(dab, GRIME, peak(row, 6, 1.1) * 0.45 + step(6.4, 7.4, row) * 0.3 + step(0.5, 0.85, rough(around * 14, v * 3, 43, 4)) * 0.4);
}

function silk(dab: Dab, x: number, y: number, v: number): void {
  base(dab, NAVY);
  dab.rough = 0.5;
  // Its weave runs aslant.
  const rib = Math.sin(((x + y) / 0.0021) * 2 * Math.PI);
  dab.height += rib * 0.00006;
  times(dab, 1 + rib * 0.06);
  // Folds below the knot, which open up further down.
  dab.height += 0.0022 * step(0.5, 0.02, v) * Math.sin((x / 0.16) * 6 * Math.PI + 0.6);
  creased(dab, x, y, 51, 0.6);
  over(dab, DUST, step(0.56, 0.86, rough(x * 24, y * 13, 53, 5)) * 0.32);
  const wet = tideMark(x * 1.5 + 2, y, 57, 0.4);
  times(dab, 1 - wet * 0.35);
}

function beltPainter(u: number, v: number, dab: Dab): void {
  base(dab, LEATHER);
  dab.rough = 0.42;
  const [around, row] = [u * 0.95, v * 7];
  seam(dab, (row - 2.75) * 0.009, around, DUST);
  seam(dab, (row - 4.1) * 0.012, around, DUST);
  // Cracks across it, more of them where it bends beside the buckle.
  const bent = 0.35 + 0.65 * peak(u, 0.75, 0.09);
  const crack = 1 - Math.abs(noise(around * 210, v * 2.4, 61) - 0.5) * 2;
  dab.height -= step(0.86, 0.99, crack) * bent * 0.0004;
  over(dab, WORN_LEATHER, step(0.84, 0.99, crack) * bent * 0.4 + step(0.6, 0.85, rough(around * 22, v * 3, 67, 4)) * 0.35);
  dab.rough += step(0.55, 0.8, rough(around * 9, v * 2, 69, 3)) * 0.25;
}

function buttonPainter(u: number, v: number, dab: Dab): void {
  base(dab, PEARL);
  dab.rough = 0.24;
  const [x, y] = [u - 0.5, v - 0.5];
  times(dab, 0.9 + 0.2 * noise(u * 5, v * 9, 3));
  if (Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => Math.hypot(x - a * 0.1, y - b * 0.1)))) < 0.055) {
    times(dab, 0.12);
    dab.height -= 0.0006;
  }
  if (Math.abs(Math.abs(x) - 0.1) < 0.03 && Math.abs(y) < 0.1) over(dab, COTTON, 0.8);
}

const legPainter: Painter = ({ at: [x, y, z], u, v, fold }, dab) => {
  const around = u * 0.5;
  base(dab, BLACK_CLOTH);
  dab.rough = 0.84;
  const cloudy = rough(around * 6, y * 5, 81, 4);
  times(dab, 0.85 + 0.3 * cloudy);
  over(dab, DUST, fold * 0.05);
  creased(dab, around, y, 83, 0.35 + 0.9 * peak(y, 0.5, 0.12) + 0.6 * step(0.8, 0.95, y));

  // The seam on the outside, and what is left of a pressed crease in front and behind.
  const side = Math.min(u, 1 - u) * 0.5;
  seam(dab, side - 0.001, y, BLACK_CLOTH);
  dab.height += layer(0.0055 - side, 0.0004);
  const crease = (Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)) + 0.004 * Math.sin(y * 9)) * 0.5;
  dab.height += Math.max(0, 1 - crease / 0.009) * 0.0016 * step(0.93, 0.8, y) * (0.35 + 0.65 * step(0.35, 0.6, rough(y * 7, 3, 87, 2)));
  // Pockets: aslant at the front, and a slit behind.
  if (y > 0.86 && y < 1.025) {
    const slant = (u - (0.115 - 0.1 * ((1.02 - y) / 0.15))) * 0.5;
    if (z < 0.03) {
      times(dab, 1 - 0.75 * line(slant, 0.0016));
      dab.height += layer(-slant, 0.0009) * step(-0.03, -0.02, slant);
      seam(dab, slant + 0.005, y, BLACK_CLOTH);
    } else {
      const [across, from] = [Math.abs(x - 0.082), y - 0.945];
      if (across < 0.064) {
        times(dab, 1 - 0.8 * line(from, 0.0013));
        dab.height += layer(0.005 - Math.abs(from), 0.0007);
      }
    }
  }
  // The middle seam below the belt.
  seam(dab, x - 0.0015, y, BLACK_CLOTH);

  // Dust from kneeling, sitting and crawling, and mud at the hems.
  const speck = 0.55 + 0.45 * noise(around * 120, y * 120, 7);
  const knee = z < 0.02 ? peak(y, 0.455, 0.1) * peak(u, 0.25, 0.16) : 0;
  const seat = z > 0 ? peak(y, 0.9, 0.06) * peak(u, 0.74, 0.16) : 0;
  const low = step(0.34, 0.05, y);
  const dusty = rough(around * 8, y * 8, 89, 5) * 0.8 + 0.1 + knee * 0.4 + seat * 0.32 + low * 0.34;
  over(dab, DUST, step(0.5, 1.15, dusty) * 0.5 * speck * (0.55 + 0.45 * noise(around * 34, y * 240, 6)));
  over(dab, GRIME, step(0.5, 0.85, rough(around * 15, y * 9, 93, 4) + low * 0.42 - 0.22) * low * 0.6);
  over(dab, DUST, step(0.984, 0.994, v) * 0.35 * noise(around * 260, 1, 4));
  times(dab, 1 - 0.3 * tideMark(around * 1.2 + 4, y, 97, 0.38));
};

/** Blood below the skin shows where it is thin: nose, cheeks, ears, knuckles. */
const flushed = (dab: Dab, amount: number) => times(dab, 1 + 0.05 * amount, 1 - 0.2 * amount, 1 - 0.18 * amount);

function skin(dab: Dab, at: Vec3, seed: number): void {
  base(dab, SKIN);
  dab.rough = 0.52;
  const [x, y, z] = at;
  const cloudy = rough(x * 30 + z * 17, y * 30 + z * 11, seed, 4);
  times(dab, 0.9 + 0.2 * cloudy, 0.88 + 0.22 * cloudy, 0.88 + 0.22 * cloudy);
  flushed(dab, (rough(x * 60 + z * 40, y * 60, seed + 3, 3) - 0.5) * 0.9);
  // Pores.
  dab.height += (noise(x * 900 + z * 500, y * 900 + z * 300, seed + 7) - 0.5) * 0.00006;
}

const headPainter: Painter = ({ at, facing }, dab) => {
  const [x, y, z] = subtract(at, FACE);
  const far = Math.abs(x);
  skin(dab, at, 101);
  const inFront = step(-0.03, -0.055, z);

  // Cheeks, nose and ears are redder, the forehead yellower, and the chin has a shadow of a beard.
  flushed(dab, 0.75 * peak(far, 0.036, 0.02) * peak(y, -0.028, 0.02) * inFront + 0.9 * peak(x, 0, 0.012) * peak(y, -0.036, 0.012) * step(-0.08, -0.095, z) + 0.8 * step(0.071, 0.078, far) * step(-0.05, -0.03, y));
  times(dab, 1, 1, 1 - 0.07 * step(0.02, 0.05, y) * inFront);
  const beard = inFront * (step(-0.045, -0.056, y) * step(-0.13, -0.1, y)) * (0.35 + 0.65 * step(0.03, 0.0, Math.abs(far - 0.018)));
  times(dab, 1 - 0.13 * beard, 1 - 0.1 * beard, 1 - 0.06 * beard);

  // Has not slept: dark below the eyes, and red around them.
  const [ex, ey, ez] = [far - EYE[0], y - EYE[1], z - EYE[2]];
  const socket = peak(ex, -0.002, 0.017) * peak(ey, -0.009, 0.0085) * inFront;
  times(dab, 1 - 0.3 * socket, 1 - 0.4 * socket, 1 - 0.33 * socket);
  const lid = peak(ex, 0, 0.017) * peak(ey, 0.008, 0.006) * inFront;
  times(dab, 1 - 0.14 * lid, 1 - 0.22 * lid, 1 - 0.2 * lid);
  if (Math.abs(ex) < 0.018 && ez < 0.004) {
    const [upper, lower] = lids(ex);
    const rim = Math.max(line(ey - upper, 0.0016), line(ey - lower, 0.0014)) * step(0.0165, 0.013, Math.abs(ex));
    flushed(dab, 1.6 * rim);
    // The roots of the lashes.
    times(dab, 1 - 0.82 * line(ey - upper - 0.0007, 0.0013) * step(0.0162, 0.013, Math.abs(ex)) - 0.25 * line(ey - lower + 0.0006, 0.0009) * step(0.0145, 0.011, Math.abs(ex)));
    dab.rough -= rim * 0.25;
  }

  // Lips.
  const lips = step(0.0021, 0.0004, mouth(at[0], at[1], at[2])) * step(0.0258, 0.021, far);
  if (lips > 0) {
    times(dab, 1 - 0.1 * lips, 1 - 0.3 * lips, 1 - 0.22 * lips);
    dab.height -= lips * 0.0002 * (1 - Math.abs(noise(x * 640, 3, 5) - 0.5) * 2) ** 3;
    over(dab, SKIN, lips * 0.35 * step(0.62, 0.8, rough(x * 260, y * 200, 9, 3)));
    times(dab, 1 - 0.55 * lips * line(y + 0.0659, 0.0012));
  }

  // Eyebrows, hair by hair: thick beside the nose, and thinning out to the temples.
  const along = (far - 0.0125) / 0.037;
  if (along > -0.15 && along < 1.15 && inFront > 0.1 && y > 0.005 && y < 0.035) {
    const arch = 0.0172 + 0.0062 * Math.sin(Math.min(1, Math.max(0, along)) * 2.2) - 0.0022 * along;
    const half = 0.0046 * (1 - 0.62 * Math.max(0, along) ** 1.5);
    const inside = 1 - Math.abs(y - arch) / half;
    // Hairs lean outwards, and lie flatter towards the end.
    const hairs = noise((far + (y - arch) * (0.9 + along)) * 1500, y * 120, 13) * 0.75 + noise(far * 420, y * 300, 14) * 0.35;
    const cover = step(0.42, 0.62, hairs + inside * 0.55 - 0.2) * step(-0.12, 0.25, inside) * step(-0.12, 0.03, along) * step(1.12, 0.8, along);
    over(dab, HAIR, cover * 0.88);
    dab.height += cover * 0.00025;
  }

  // The scalp shows dark between the hairs, and short hairs run out below the hairline.
  const t = hairline(at);
  if (t < 1.12) {
    const stubble = step(1.1, 0.97, t + (noise(x * 170 + z * 120, y * 200, 17) - 0.5) * 0.12);
    over(dab, HAIR, stubble * (0.55 + 0.4 * noise(x * 900 + z * 700, y * 260, 19)));
    dab.rough += stubble * 0.2;
  }
  // The forehead and the nose shine.
  dab.rough -= inFront * (0.1 * peak(x, 0, 0.022) * step(-0.045, -0.03, y) + 0.06 * step(0.02, 0.04, y));
  for (const [mx, my, r] of [[0.041, -0.041, 0.0011], [-0.022, -0.082, 0.0009], [-0.05, 0.004, 0.0008]] as const) {
    if (z < 0) over(dab, HAIR, 0.75 * step(r * 1.25, r * 0.8, Math.hypot(x - mx, y - my)));
  }

  // Dirt from hiding places, wiped across with a hand, and a scratch.
  const wiped = noise((x + y * 0.4) * 46, (y - x * 0.4) * 210, 23);
  const cheek = peak(x, -0.043, 0.02) * peak(y, -0.032, 0.017) + peak(x, 0.022, 0.024) * peak(y, 0.045, 0.012) * 0.8 + step(-0.1, -0.13, y) * 0.35;
  over(dab, SOIL, step(0.45, 1.05, cheek * 0.85 + wiped * 0.42) * 0.42);
  if (z < -0.02) {
    const [cx, cy] = [x - 0.0475, y + 0.0095];
    const [a, b] = [cx * 0.86 - cy * 0.5, cx * 0.5 + cy * 0.86];
    const cut = line(b + 0.0006 * Math.sin(a * 900), 0.0011) * step(0.0098, 0.007, Math.abs(a));
    const run = line(cx - 0.001 - 0.0008 * Math.sin(cy * 520), 0.0011) * step(0.002, -0.001, cy) * step(-0.017, -0.012, cy);
    flushed(dab, 1.4 * peak(a, 0, 0.011) * peak(b, 0, 0.0045));
    over(dab, BLOOD, Math.max(cut, run * 0.8) * 0.92);
    dab.height -= cut * 0.0003;
    if (cut > 0.3) dab.rough = 0.3;
  }
  dab.open = 0.32 + 0.68 * dab.open;
  if (facing[1] < -0.5 && y < -0.08) dab.open *= 0.85;
};

const handPainter: Painter = ({ at, facing }, dab) => {
  skin(dab, at, 131);
  const from = subtract(at, JOINTS.wrist);
  const out = (way: Vec3, value: Vec3) => way[0] * value[0] + way[1] * value[1] + way[2] * value[2];
  const [along, thumb] = [downHand(at), out(HAND.thumb, from)];
  const palm = step(-0.1, 0.5, out(HAND.palm, facing));
  flushed(dab, palm * 0.7);
  times(dab, 1 + palm * 0.08);
  // Knuckles, and the creases on both sides of the joints.
  flushed(dab, (1 - palm) * 0.9 * (peak(along, 0.094, 0.008) + peak(along, 0.13, 0.006) * 0.7));
  for (const joint of [0.088, 0.13, 0.156]) {
    const crease = Math.max(line(along - joint - 0.002 * Math.sin(thumb * 160), 0.0009), line(along - joint - 0.0032, 0.0007) * 0.6);
    if (thumb < 0.036) {
      dab.height -= crease * 0.0004;
      times(dab, 1 - crease * 0.18);
    }
  }
  if (palm > 0.4) {
    for (const [slope, at0] of [[0.35, 0.062], [0.16, 0.073], [-1.6, 0.045]] as const) {
      const crease = line(along - at0 - thumb * slope, 0.0012) * step(0.09, 0.08, along);
      dab.height -= crease * 0.0005;
      times(dab, 1 - crease * 0.24);
    }
  }
  const nail = nails(at, facing);
  if (nail > 0) {
    times(dab, 1 + 0.16 * nail, 1 + 0.12 * nail, 1 + 0.12 * nail);
    dab.rough += (0.28 - dab.rough) * nail;
    dab.height += nail * 0.0003;
    over(dab, SOIL, line(nail - 0.5, 0.42) * 0.55);
  }
  // Hands touch everything.
  const dirty = rough(along * 34, thumb * 38 + from[0] * 20, 137, 5) + 0.22 * step(0.08, 0.15, along);
  over(dab, SOIL, step(0.5, 0.95, dirty) * 0.45);
  over(dab, BLOOD, step(0.7, 0.8, rough(along * 46 + 5, thumb * 46, 139, 3)) * 0.6);
};

const shoePainter: Painter = ({ at }, dab) => {
  const [x, y, z] = inShoe(...at);
  base(dab, LEATHER);
  dab.rough = 0.36;
  const seed = rough(x * 26 + 3, z * 26 + y * 19, 151, 5);
  times(dab, 0.85 + 0.3 * seed);
  if (y < 0.0128) {
    base(dab, SOLE);
    dab.rough = 0.9;
  }
  // Creases where the toes bend, the seams of the cap and of the sides.
  const bend = peak(z, -0.128, 0.013) * step(0.03, 0.045, y);
  dab.height -= bend * 0.0012 * (1 - Math.abs(noise(z * 260 + Math.abs(x) * 60, x * 24, 153) - 0.5) * 2) ** 2;
  seam(dab, z + 0.158 - x * x * 9, x, WORN_LEATHER);
  seam(dab, z + 0.154 - x * x * 9, x, WORN_LEATHER);
  seam(dab, (Math.abs(x) - 0.0215 - Math.max(0, z + 0.06) * 0.6) * step(-0.12, -0.1, z), z, WORN_LEATHER);
  dab.height += layer(-(z + 0.156 - x * x * 9), 0.0006);
  // Scuffed at the toe and along the sole, dusty on top.
  const scuff = step(0.52, 0.8, rough(x * 60 + z * 13, y * 70 + z * 30, 157, 5) + step(-0.17, -0.21, z) * 0.22 + step(0.035, 0.015, y) * 0.1);
  over(dab, WORN_LEATHER, scuff * 0.34);
  dab.rough += scuff * 0.38 + 0.16 * step(0.4, 0.7, seed);
  const dust = step(0.35, 0.9, seed) * (0.25 + 0.75 * step(0.5, 0.02, Math.abs(x) * 12));
  over(dab, DUST, dust * 0.16);
  const mud = step(0.52, 0.85, rough(z * 40, y * 50 + x * 9, 159, 4) * 0.75 + step(0.045, 0.008, y) * 0.42);
  over(dab, GRIME, mud * 0.5);
  dab.rough = clamp(dab.rough + mud * 0.3 + dust * 0.14, 0.2);
};

function eyePainter(u: number, v: number, dab: Dab): void {
  const [x, y] = [(u - 0.5) * 2, (v - 0.5) * 2];
  const r = Math.hypot(x, y);
  const angle = Math.atan2(y, x);
  base(dab, color("#ddd3c9"));
  dab.rough = 0.1;
  // Red veins that come in from both corners.
  const vein = 1 - Math.abs(noise(angle * 9 + rough(x * 6, y * 6, 5, 3) * 5, r * 2.6, 171) - 0.5) * 2;
  const redness = step(0.4, 0.95, Math.abs(x)) * 0.8 + 0.2;
  times(dab, 1, 1 - 0.16 * redness, 1 - 0.2 * redness);
  over(dab, color("#96281f"), step(0.86, 0.98, vein) * step(0.38, 0.6, r) * 0.6 * redness);
  if (r < 0.385) {
    const inner = step(0.385, 0.35, r);
    const fibres = 0.6 + 0.8 * noise(angle * 26, r * 5, 173);
    over(dab, color("#3b2114"), inner);
    if (r < 0.35) times(dab, fibres * (0.7 + 0.9 * step(0.35, 0.2, r)));
    over(dab, color("#0b0706"), Math.max(line(r - 0.355, 0.045) * 0.85, step(0.205, 0.18, r)));
  }
  // In the shadow of the upper lid.
  dab.open = 1 - 0.62 * step(0.02, 0.42, y) - 0.25 * step(0.35, 0.75, Math.abs(x));
}

/** Strands from their roots at the top to their ends. Its roughness says where there is hair. */
function hairPainter(u: number, v: number, dab: Dab): void {
  const wave = noise(u * 7, v * 2, 181) * 0.02;
  const strand = noise((u + wave) * 170, v * 1.6, 183);
  const lock = noise((u + wave) * 26, v * 1.2, 185);
  base(dab, HAIR);
  const light = 0.45 + 0.75 * strand + 0.5 * (lock - 0.5);
  times(dab, light * (0.8 + 0.5 * v));
  dab.open = 0.55 + 0.45 * Math.min(1, lock * 0.7 + strand * 0.6);
  dab.height = strand * 0.00009 + lock * 0.00022;
  const end = 0.62 + 0.4 * noise(u * 46, 7, 187) + 0.1 * (noise(u * 190, 3, 189) - 0.5);
  const gap = noise((u + wave) * 105, v * 1.1, 191) < 0.34 * step(0.35, 1, v) ? 0 : 1;
  dab.rough = v < end ? gap : 0;
}
