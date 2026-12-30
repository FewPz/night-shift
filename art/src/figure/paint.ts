// Colours the student: cloth that was worn for days, skin, hair and leather. Everything is
// painted by where it is on the body, so that dirt sits where people really get dirty.
import { dot, subtract, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../noise";
import type { Look } from "@night-shift/shared";
import { backAt, beyondJoints, CUFF_EDGE, DIGITS, EYE, FACE, HAND, hand, inShoe, nail, nearDigits, shoe } from "./anatomy";
import { JOINTS } from "./body";
import { base, type Color, color, creased, drops, layer, line, over, peak, seam, tideMark, times, truth, wipe } from "./brushes";
import { SEWN_ON, SLEEVE_COLUMNS, SLEEVE_SEAM, TUCK } from "./clothes";
import type { Tube } from "./cloth";
import type { Head } from "./face";
import { FIRST } from "./first-head";
import { PLEATS, SEWN_DOWN } from "./garments";
import type { Grown } from "./grow";
import { hairline } from "./hair";
import { HAND_PICTURE } from "./hand";
import { SIDEBURNS } from "./parted-hair";
import type { Patch } from "./patch";
import { REGIONS } from "./regions";
import { SECOND } from "./second-head";
import { SHIN_SIZE, SKIRT_COLUMNS, SKIRT_SIZE, SOCK } from "./skirt";
import { type Dab, type Painter, type Piece, Sheet } from "./sheet";
import { HAIRLINE } from "./tied-hair";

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
const BLACK_PLASTIC = color("#141315");
const SKIN = color("#c79877");
const HAIR = color("#1b1513");
const BLOOD = color("#64100d");
/** Dirt on skin, which is warmer than on cloth. */
const SOIL = color("#4c3a2b");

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
export type PieceName = "shirt" | "sleeve" | "leg" | "skirt" | "shin" | "firstHead" | "secondHead" | "hand" | "shoe" | "small";
export const PIECES: readonly PieceName[] = ["shirt", "sleeve", "leg", "skirt", "shin", "firstHead", "secondHead", "hand", "shoe", "small"];
/** What a piece needs: the cloth as it fell, or the triangles that lie on the picture. */
export interface Canvas {
  piece: PieceName;
  tube?: Tube;
  patch?: Patch;
}

export function canvasFor(piece: PieceName, raw: Grown, patches: readonly Patch[]): Canvas {
  const patch = patches.find(({ name }) => name === piece);
  return { piece, ...(patch && { patch }), ...((piece === "shirt" || piece === "sleeve" || piece === "leg" || piece === "skirt") && { tube: raw[piece] }) };
}

export function paint({ piece, tube, patch }: Canvas): Piece {
  if (piece === "small") return paintSmall().piece;
  const region = REGIONS[piece];
  const sheet = new Sheet(region);
  if (!patch) throw new Error(`nothing to paint for ${piece}`);
  if (tube) {
    if (piece === "shirt") sheet.cloth(tube, region, (u, v) => [u, TUCK + (1 - v) * (1 - TUCK)], shirtGrid(patch), 52, shirtPainter);
    if (piece === "sleeve") sheet.cloth(tube, region, (u, v) => [u + SLEEVE_SEAM, v], patch, SLEEVE_COLUMNS, sleevePainter);
    if (piece === "leg") sheet.cloth(tube, region, (u, v) => [u, v], withoutHem(patch, 28), 28, legPainter);
    if (piece === "skirt") sheet.cloth(tube, region, (u, v) => [u, v], withoutHem(patch, SKIRT_COLUMNS), SKIRT_COLUMNS, skirtPainter);
  } else {
    if (piece === "firstHead" || piece === "secondHead") {
      const look = piece === "firstHead" ? "trousers" : "skirt";
      sheet.patch(patch, region, headPainters[look], truth(FEATURES[look].head.shape), ([x, , z]) => Math.hypot(x, z - 0.012));
      sheet.soften(region, 3);
    }
    // Fingers move, so half of the shade between them has to do.
    if (piece === "hand") sheet.patch(patch, region, handPainter, (at) => ({ open: 0.5 + 0.5 * truth(hand)(at).open }), () => 0);
    if (piece === "shin") sheet.patch(patch, region, shinPainter, () => ({ open: 1 }), () => 0);
    if (piece === "shoe") sheet.patch(patch, region, shoePainter, truth(shoe), (at) => inShoe(...at)[1]);
  }
  sheet.emboss(region, METRES[piece]);
  return sheet.piece;
}
/** How large the pieces are in the world. */
const METRES: Record<Exclude<PieceName, "small">, readonly [number, number]> = {
  shirt: [1.02, 0.56], sleeve: [0.42, 0.57], leg: [0.5, 1.02], skirt: SKIRT_SIZE, shin: SHIN_SIZE, firstHead: [0.34, 0.24], secondHead: [0.34, 0.24], hand: [HAND_PICTURE[0] * 1.07, HAND_PICTURE[1] * 1.04], shoe: [0.32, 0.33],
};

function paintSmall(): Sheet {
  const { hair, tie, button, frame } = REGIONS;
  const sheet = new Sheet({ x: tie.x, y: hair.y, w: button.x + button.w - tie.x, h: frame.y + frame.h - hair.y });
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
  // The glasses: polished plastic, with the prints of fingers on it.
  sheet.plain(REGIONS.frame, (u, v, dab) => {
    base(dab, BLACK_PLASTIC);
    dab.rough = 0.2 + 0.3 * step(0.5, 0.8, rough(u * 5, v * 9, 191, 4));
  });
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
const withoutHem = (patch: Patch, columns: number): Patch => ({ ...patch, facing: patch.facing.slice(0, patch.facing.length - columns - 1) });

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
  const dusty = rough(around * 8, y * 8, 89, 5) * 0.8 + 0.1 + knee * 0.2 + seat * 0.14 + low * 0.26;
  over(dab, DUST, step(0.5, 1.15, dusty) * 0.5 * speck * (0.55 + 0.45 * noise(around * 34, y * 240, 6)));
  over(dab, GRIME, step(0.5, 0.85, rough(around * 15, y * 9, 93, 4) + low * 0.42 - 0.22) * low * 0.6);
  over(dab, DUST, step(0.984, 0.994, v) * 0.35 * noise(around * 260, 1, 4));
  times(dab, 1 - 0.3 * tideMark(around * 1.2 + 4, y, 97, 0.38));
};

const skirtPainter: Painter = ({ at: [x, y, z], u, v, fold }, dab) => {
  const around = u * SKIRT_SIZE[0];
  base(dab, BLACK_CLOTH);
  dab.rough = 0.84;
  const cloudy = rough(around * 6, y * 5, 201, 4);
  times(dab, 0.85 + 0.3 * cloudy);
  over(dab, DUST, fold * 0.05);
  creased(dab, around, y, 203, 0.3 + 0.6 * peak(y, 0.68, 0.12) + 0.5 * step(0.8, 0.95, y));

  // Every pleat is pressed into an edge, which rubs off its colour, and goes back into the shade behind it. Over the hips it is sewn down.
  const pleat = (u * PLEATS) % 1;
  const edge = ((pleat - 0.75) / PLEATS) * SKIRT_SIZE[0];
  over(dab, DUST, line(edge, 0.0018) * 0.1 * noise(u * 40, y * 60, 205));
  dab.height += line(edge, 0.002) * 0.0004;
  times(dab, 1 - 0.4 * step(0, 0.008, edge) * step(0.018, 0.012, edge));
  if (y > SEWN_DOWN) seam(dab, edge + 0.0035, y, BLACK_CLOTH);
  // The hem is turned up inside.
  const low = (1 - v) * SKIRT_SIZE[1];
  seam(dab, low - 0.032, around, BLACK_CLOTH);
  dab.height += layer(0.033 - low, 0.0003);
  over(dab, DUST, step(0.004, 0.001, low) * 0.35 * noise(around * 260, 1, 4));

  // Dust from kneeling and sitting, and mud from the floor.
  const speck = 0.55 + 0.45 * noise(around * 120, y * 120, 7);
  const knee = z < 0 ? peak(y, 0.47, 0.08) * peak(Math.abs(x), 0.1, 0.06) : 0;
  const seat = z > 0 ? peak(y, 0.84, 0.07) * peak(Math.abs(x), 0.07, 0.08) : 0;
  const dusty = rough(around * 8, y * 8, 209, 5) * 0.8 + 0.06 + knee * 0.32 + seat * 0.3 + step(0.55, 0.36, y) * 0.2;
  over(dab, DUST, step(0.5, 1.15, dusty) * 0.5 * speck * (0.55 + 0.45 * noise(around * 34, y * 240, 6)));
  over(dab, GRIME, step(0.55, 0.85, rough(around * 15, y * 9, 211, 4)) * step(0.5, 0.37, y) * 0.35);
  times(dab, 1 - 0.3 * tideMark(around * 1.2 + 4, y, 213, 0.38));
};

/** A bare leg, and the sock on its foot. */
const shinPainter: Painter = ({ at, u }, dab) => {
  const [x, y, z] = at;
  const around = u * SHIN_SIZE[0];
  if (y < SOCK) {
    base(dab, BLACK_CLOTH);
    dab.rough = 0.92;
    const rib = Math.sin(u * 64 * 2 * Math.PI) * step(SOCK - 0.024, SOCK - 0.02, y);
    dab.height += rib * 0.00025;
    times(dab, 0.95 + 0.12 * rib);
    over(dab, DUST, 0.1 + 0.25 * step(0.5, 0.85, rough(around * 14, y * 14, 221, 4)));
    return;
  }
  skin(dab, at, 223);
  // Knees are rough and red, and the shin is paler than the calf.
  const knee = step(0.02, -0.03, z) * peak(y, 0.487, 0.032) * peak(x, 0.095, 0.03);
  flushed(dab, 0.9 * knee);
  times(dab, 1 + 0.05 * step(0, -0.03, z) * step(0.46, 0.4, y));
  dab.height -= knee * (1 - Math.abs(noise(x * 160, y * 420, 225) - 0.5) * 2) ** 3 * 0.0004;
  over(dab, SOIL, step(0.5, 0.95, rough(around * 16, y * 14, 227, 5) + 0.28 * knee + 0.12 * step(0.3, 0.2, y)) * 0.4);
};

/** Blood below the skin shows where it is thin: nose, cheeks, ears, knuckles. */
const flushed = (dab: Dab, amount: number) => times(dab, 1 + 0.05 * amount, 1 - 0.2 * amount, 1 - 0.18 * amount);

function skin(dab: Dab, at: Vec3, seed: number, tone = SKIN): void {
  base(dab, tone);
  dab.rough = 0.52;
  const [x, y, z] = at;
  const cloudy = rough(x * 30 + z * 17, y * 30 + z * 11, seed, 4);
  times(dab, 0.9 + 0.2 * cloudy, 0.88 + 0.22 * cloudy, 0.88 + 0.22 * cloudy);
  flushed(dab, (rough(x * 60 + z * 40, y * 60, seed + 3, 3) - 0.5) * 0.9);
  // Pores.
  dab.height += (noise(x * 900 + z * 500, y * 900 + z * 300, seed + 7) - 0.5) * 0.00006;
}

/** What makes a face somebody's own, besides its shape. Lengths are in metres, seen from `FACE`. */
interface Features {
  head: Head;
  skin: Color;
  blush: number;
  /** How dark it is below the eyes, and where a beard would grow. */
  tired: number;
  beard: number;
  /** How far above its edge the upper lid has a fold. */
  fold?: number;
  /** Colour of the lips, how far out they go, and the height of the line between them. */
  lips: Color;
  corner: number;
  between: (far: number) => number;
  /** Where the brows begin beside the nose, how long and how dense they are, and how dark. */
  brow: readonly [from: number, long: number, dense: number, dark: number];
  /** The middle of a brow and half its width, after a share of its way to the temple. */
  arch: (along: number) => readonly [height: number, half: number];
  /** 1 where the hair ends, and less where it grows. */
  hairline: (at: Vec3) => number;
  moles: readonly (readonly [x: number, y: number, r: number])[];
  /** A scratch on the cheek. */
  cut?: readonly [x: number, y: number];
}
const FEATURES: Record<Look, Features> = {
  trousers: {
    head: FIRST, skin: color("#d0a182"), blush: 1, tired: 0.22, beard: 0.6, lips: [0.86, 0.47, 0.57], corner: 0.0278, between: (far) => -0.0681 + 0.07 * Math.max(0, far - 0.0125),
    brow: [0.0105, 0.0425, 0.16, 0.88], arch: (along) => [0.0182 + 0.0042 * Math.sin(clamp(along) * 2.35) - 0.0016 * along, 0.005 * (0.62 + 0.38 * step(-0.12, 0.22, along)) * (1 - 0.6 * Math.max(0, along) ** 2)],
    hairline: (at) => hairline(at, SIDEBURNS), moles: [[0.047, -0.034, 0.0009], [-0.03, -0.079, 0.0007]],
  },
  skirt: {
    head: SECOND, skin: color("#d5a78a"), blush: 1.1, tired: 0.08, beard: 0, fold: 0.0027, lips: [0.9, 0.53, 0.57], corner: 0.0228, between: (far) => -0.0621 + 0.13 * Math.max(0, far - 0.0106),
    brow: [0.0115, 0.0375, 0.1, 0.82], arch: (along) => [0.0186 + 0.0034 * Math.sin(clamp(along) * 2.3) - 0.0018 * along, 0.0036 * (0.7 + 0.3 * step(-0.12, 0.22, along)) * (1 - 0.6 * Math.max(0, along) ** 2)],
    hairline: (at) => 0.97 * hairline(at, HAIRLINE), moles: [[-0.0365, -0.0285, 0.0007]], cut: [0.0465, -0.0265],
  },
};

const headPainter = ({ head: { lids, mouth, nostril }, ...face }: Features): Painter => ({ at, facing }, dab) => {
  const [x, y, z] = subtract(at, FACE);
  const far = Math.abs(x);
  skin(dab, at, 101, face.skin);
  const inFront = step(-0.03, -0.055, z);

  // Cheeks, nose and ears are redder, the forehead yellower, and the chin has a shadow of a beard.
  flushed(dab, 0.75 * face.blush * peak(far, 0.036, 0.02) * peak(y, -0.028, 0.02) * inFront + 0.9 * peak(x, 0, 0.012) * peak(y, -0.036, 0.012) * step(-0.08, -0.095, z) + 0.8 * step(0.071, 0.078, far) * step(-0.05, -0.03, y));
  times(dab, 1, 1, 1 - 0.07 * step(0.02, 0.05, y) * inFront);
  const beard = inFront * (step(-0.045, -0.056, y) * step(-0.13, -0.1, y)) * (0.35 + 0.65 * step(0.03, 0.0, Math.abs(far - 0.018))) * face.beard;
  times(dab, 1 - 0.13 * beard, 1 - 0.1 * beard, 1 - 0.06 * beard);

  // Has not slept: dark below the eyes, and red around them.
  const [ex, ey, ez] = [far - EYE[0], y - EYE[1], z - EYE[2]];
  const socket = peak(ex, -0.002, 0.017) * peak(ey, -0.009, 0.0085) * inFront * face.tired;
  times(dab, 1 - 0.3 * socket, 1 - 0.4 * socket, 1 - 0.33 * socket);
  const lid = peak(ex, 0, 0.017) * peak(ey, 0.008, 0.006) * inFront;
  times(dab, 1 - 0.14 * lid, 1 - 0.22 * lid, 1 - 0.2 * lid);
  if (Math.abs(ex) < 0.018 && ez < 0.004) {
    const [upper, lower] = lids(ex);
    const rim = Math.max(line(ey - upper, 0.0016), line(ey - lower, 0.0014)) * step(0.0165, 0.013, Math.abs(ex));
    flushed(dab, 1.6 * rim);
    // The roots of the lashes.
    times(dab, 1 - 0.82 * line(ey - upper - 0.0007, 0.0013) * step(0.0162, 0.013, Math.abs(ex)) - 0.25 * line(ey - lower + 0.0006, 0.0009) * step(0.0145, 0.011, Math.abs(ex)));
    if (face.fold) times(dab, 1 - 0.3 * line(ey - upper - face.fold * (1 - 0.35 * (ex / 0.0145) ** 2), 0.0009) * step(0.016, 0.011, Math.abs(ex)));
    dab.rough -= rim * 0.25;
  }

  // Lips.
  const lips = step(0.0021, 0.0004, mouth(at[0], at[1], at[2])) * step(face.corner, face.corner - 0.0048, far);
  if (lips > 0) {
    const [r, g, b] = face.lips;
    times(dab, 1 - (1 - r) * lips, 1 - (1 - g) * lips, 1 - (1 - b) * lips);
    dab.height -= lips * 0.00009 * (1 - Math.abs(noise(x * 640, 3, 5) - 0.5) * 2) ** 3;
    over(dab, face.skin, lips * 0.35 * step(0.62, 0.8, rough(x * 260, y * 200, 9, 3)));
    times(dab, 1 - 0.55 * lips * line(y - face.between(far), 0.0012));
  }

  // Eyebrows, hair by hair: thick beside the nose, and thinning out to the temples.
  const [from, long, dense, dark] = face.brow;
  const along = (far - from) / long;
  if (along > -0.15 && along < 1.15 && inFront > 0.1 && y > 0.005 && y < 0.035) {
    const [arch, half] = face.arch(along);
    const inside = 1 - Math.abs(y - arch) / half;
    // Hairs lean outwards, and lie flatter towards the end. They are not finer than what the sheet can show.
    const hairs = noise((far + (y - arch) * (0.9 + along)) * 620, y * 90, 13) * 0.7 + noise(far * 300, y * 240, 14) * 0.4;
    const cover = step(0.25, 0.75, hairs * 0.7 + inside * 0.62 - 0.13 + dense) * step(-0.18, 0.3, inside) * step(-0.14, 0.08, along) * step(1.14, 0.75, along);
    over(dab, HAIR, cover * dark);
    dab.height += cover * 0.00025;
  }

  // Short hair lies down and to the back, and gets thinner over two fingers where the hair ends.
  const t = face.hairline(at);
  const [down, back] = [y * 0.94 + z * 0.34, z * 0.94 - y * 0.34];
  const short = noise(back * 1150 + x * 400, down * 190, 17) * 0.6 + noise(back * 520, down * 90, 18) * 0.4;
  const covered = step(1.075, 0.9, t + (short - 0.5) * 0.1);
  over(dab, HAIR, covered * (0.5 + 0.48 * step(1.02, 0.86, t) + 0.3 * (short - 0.5)));
  dab.rough += covered * 0.2;

  const inside = 0.93 * step(0.0015, 0.0005, nostril(at[0], at[1], at[2]));
  times(dab, 1 - inside, 1 - inside * 1.05, 1 - inside * 1.07);
  dab.rough += (0.95 - dab.rough) * inside;
  // The forehead and the nose shine.
  dab.rough -= inFront * (0.1 * peak(x, 0, 0.022) * step(-0.045, -0.03, y) + 0.06 * step(0.02, 0.04, y));
  for (const [mx, my, r] of face.moles) {
    if (z < 0) over(dab, HAIR, 0.75 * step(r * 1.25, r * 0.8, Math.hypot(x - mx, y - my)));
  }

  // Dirt from hiding places, wiped across with a hand, and a scratch.
  const wiped = noise((x + y * 0.4) * 46, (y - x * 0.4) * 210, 23);
  const cheek = peak(x, -0.043, 0.02) * peak(y, -0.032, 0.017) + peak(x, 0.022, 0.024) * peak(y, 0.045, 0.012) * 0.8 + step(-0.1, -0.13, y) * 0.35;
  over(dab, SOIL, step(0.45, 1.05, cheek * 0.85 + wiped * 0.42) * 0.17);
  if (face.cut && z < -0.02) {
    const [cx, cy] = [x - face.cut[0], y - face.cut[1]];
    const [a, b] = [cx * 0.86 - cy * 0.5, cx * 0.5 + cy * 0.86];
    const cut = line(b + 0.0005 * Math.sin(a * 900), 0.0009) * step(0.0085, 0.005, Math.abs(a));
    flushed(dab, 0.8 * peak(a, 0, 0.009) * peak(b, 0, 0.0035));
    over(dab, BLOOD, cut * 0.8);
    dab.height -= cut * 0.0003;
    if (cut > 0.3) dab.rough = 0.3;
  }
  dab.open = 0.32 + 0.68 * dab.open;
  if (facing[1] < -0.5 && y < -0.08) dab.open *= 0.85;
};
export const headPainters: Record<Look, Painter> = { trousers: headPainter(FEATURES.trousers), skirt: headPainter(FEATURES.skirt) };

/** The digit that a place belongs to. */
const digitAt = (at: Vec3) => {
  const near = nearDigits(at);
  return near.indexOf(Math.min(...near));
};
const handPainter: Painter = ({ at, facing }, dab) => {
  skin(dab, at, 131);
  const from = subtract(at, JOINTS.wrist);
  const [along, thumb] = [dot(from, HAND.down), dot(from, HAND.thumb)];
  const digit = digitAt(at);
  const joints = beyondJoints(at, digit);
  const palm = step(-0.1, 0.5, -dot(backAt(digit, joints), facing));
  flushed(dab, palm * 0.7);
  times(dab, 1 + palm * 0.08);
  /** A line in the skin, so many metres away and so many wide. */
  const crease = (far: number, wide: number, strength: number) => {
    const on = line(far + (noise(at[0] * 300 + at[2] * 200, at[1] * 300, 133) - 0.5) * 0.0012, wide) * strength;
    dab.height -= on * 0.0004;
    times(dab, 1 - on * 0.2);
  };
  // Knuckles, and the creases on both sides of the joints.
  if (digit > 0) flushed(dab, (1 - palm) * 0.9 * peak(joints[0]!, 0.001, 0.008) * peak(dot(subtract(at, DIGITS[digit]![0]!.a), HAND.thumb), 0, 0.007));
  flushed(dab, (1 - palm) * 0.6 * peak(joints[1]!, 0, 0.005));
  for (const [joint, far] of [[1, -0.0026], [1, 0], [1, 0.0026], [2, -0.0012], [2, 0.0012]] as const) crease(joints[joint]! - far, 0.0009, 1 - palm);
  for (const [joint, far] of [[1, -0.0009], [1, 0.0014], [2, 0]] as const) crease(joints[joint]! - far, 0.0011, palm);
  if (digit > 0) crease(joints[0]! - 0.0195, 0.0011, palm);
  // Where the palm folds.
  if (along < 0.09 && thumb < 0.036) {
    crease(along - 0.073 - 0.35 * thumb - 4 * thumb * thumb, 0.0012, palm * step(0.024, 0.016, thumb));
    crease(along - 0.057 - 0.28 * thumb, 0.0012, palm * step(-0.03, -0.022, thumb));
    crease(Math.hypot(along - 0.026, thumb - 0.04) - 0.0375, 0.0012, palm * step(0.002, 0.012, along));
  }
  const hard = nail(at, facing, digit);
  if (hard > 0) {
    times(dab, 1 + 0.16 * hard, 1 + 0.12 * hard, 1 + 0.12 * hard);
    dab.rough += (0.28 - dab.rough) * hard;
    dab.height += hard * 0.0003;
    over(dab, SOIL, line(hard - 0.5, 0.42) * 0.55);
  }
  // Hands touch everything.
  const [x, y, z] = at;
  over(dab, SOIL, step(0.5, 0.95, rough(x * 30 + z * 26, y * 34 + z * 12, 137, 5) + 0.22 * step(0.08, 0.15, along)) * 0.45);
  over(dab, BLOOD, step(0.7, 0.8, rough(x * 34 + z * 34, y * 46 - z * 9, 139, 3)) * 0.6);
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
export function hairPainter(u: number, v: number, dab: Dab): void {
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
