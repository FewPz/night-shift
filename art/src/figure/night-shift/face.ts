// Whoever is inside the screen: a starved head that screams and is pressed against the glass. It is modelled, and
// lit the way a glass would see it, because a drawn face would never look as if somebody was there. It is nobody's face.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { blend, brick, carve, type Distance, egg, limb } from "../solid";

const MOUTH = { y: -0.0985, up: 0.031, down: 0.038, wide: 0.0215 };
/** Distance from the rim of the open mouth, seen from the front. */
function rim(x: number, y: number): number {
  const t = clamp((MOUTH.y - y) / MOUTH.down, -0.8, 1);
  // Narrow below the nose and square at the jaw, and pulled further open on one side.
  const w = MOUTH.wide * (1 + 0.17 * t) * (x > 0 ? 1.07 : 0.95);
  const h = y > MOUTH.y ? MOUTH.up : MOUTH.down;
  const p = Math.abs(x) / w;
  const q = Math.abs(y - MOUTH.y) / h;
  const r = (p ** 2.35 + q ** 2.35) ** (1 / 2.35);
  return ((r - 1) * w * h * Math.sqrt(p * p + q * q)) / Math.max(1e-6, Math.sqrt((p * h) ** 2 + (q * w) ** 2));
}
/** Middle of a tooth, half its width, half its length, and how far it stands back. One of them is broken. */
const TEETH = [[-0.0186, 0.0031, 0.0046, 0], [-0.0121, 0.003, 0.0042, 0.0004], [-0.0043, 0.0039, 0.005, 0], [0.0041, 0.0037, 0.003, 0.0012], [0.0115, 0.003, 0.0046, 0]] as const;

/** Metres from between the eyes: x to the right of whoever looks at it, y up, z towards them. Parts are left out where they are too far away to matter. */
const head: Distance = (wx, wy, z) => {
  // The jaw hangs to one side.
  const x = wx - 0.1 * Math.max(0, -wy - 0.05) - 0.0012 * Math.sin(wy * 55 + 1);
  const y = wy - 0.045 * x;
  const a = Math.abs(x);
  const skull = egg(a, y, z, [0, 0.04, -0.084], [0.07, 0.088, 0.084]);
  if (skull > 0.12) return skull - 0.05;
  // The forehead is flat, and the long lower face is one piece with it.
  let d = blend(skull, egg(a, y, z, [0, 0.036, -0.046], [0.056, 0.05, 0.046]), 0.03);
  d = blend(d, egg(a, y, z, [0, -0.078, -0.064], [0.056, 0.094, 0.062]), 0.035);
  if (y < 0.05 && y > -0.075) {
    // Cheekbones, and the outer rims of the eyes. They stand forward, so that the holes have a bright rim all around even from afar.
    d = blend(d, limb(a, y, z, [0.037, -0.029, -0.016], [0.056, -0.021, -0.029], 0.0135, 0.0115), 0.022);
    d = blend(d, limb(a, y, z, [0.0585, -0.02, -0.032], [0.0575, 0.011, -0.025], 0.0085, 0.008), 0.016);
  }
  if (y < -0.06) {
    // Corners of the jaw, and the chin.
    d = blend(d, limb(a, y, z, [0.05, -0.1, -0.066], [0.018, -0.15, -0.024], 0.0115, 0.013), 0.026);
    d = blend(d, egg(a, y, z, [0, -0.158, -0.018], [0.025, 0.0165, 0.0185]), 0.018);
  }
  // Starved: below the cheekbones and at the temples there is nothing left.
  if (a > 0.015 && y < 0) d = carve(d, egg(a, y, z, [0.049, -0.076, -0.008], [0.0125, 0.032, 0.021]), 0.03);
  if (a > 0.035 && y > -0.02) d = carve(d, egg(a, y, z, [0.071, 0.03, -0.034], [0.012, 0.024, 0.024]), 0.025);
  if (y > -0.035 && y < 0.055) {
    // The inner ends of the brow are pulled up a little, as in people who suffer.
    d = blend(d, limb(a, y, z, [0.01, 0.0225, -0.004], [0.034, 0.0215, -0.0075], 0.0085, 0.009), 0.018);
    d = blend(d, limb(a, y, z, [0.034, 0.0225, -0.0075], [0.0575, 0.012, -0.023], 0.009, 0.0085), 0.018);
    // Eyes are only holes, one a little larger and lower.
    const [ex, ey, more] = x > 0 ? [0.0352, -0.0012, 1.07] : [0.034, 0, 1];
    d = carve(d, egg(a, y - (0.034 - a) * 0.1, z, [ex, ey, -0.006], [0.0205 * more, 0.0182 * more, 0.04]), 0.007);
  }
  if (a < 0.045 && y < 0.03 && y > -0.075) {
    // The nose is already flat at its tip.
    let nose = limb(a, y, z, [0, 0.006, -0.0085], [0, -0.034, 0.0072], 0.0052, 0.0078);
    nose = blend(nose, limb(a, y, z, [0, 0, -0.015], [0, -0.038, -0.002], 0.0092, 0.0145), 0.012);
    nose = blend(nose, egg(a, y, z, [0, -0.0405, 0.0085], [0.0108, 0.009, 0.0095]), 0.009);
    nose = blend(nose, egg(a, y, z, [0.0122, -0.0435, -0.0012], [0.0074, 0.0074, 0.0095]), 0.008);
    d = blend(d, nose, 0.013);
    d = carve(d, egg(a, y, z, [0.0074, -0.0502, 0.0065], [0.0056, 0.0046, 0.012]), 0.003);
  }
  const open = y < -0.03 ? rim(x, y) : 1;
  if (open < 0.012) {
    // It is open further than it can be. Its lips are thin above, thicker below, and split.
    const round = Math.atan2(x, y - MOUTH.y);
    const thick = 0.0013 + 0.0019 * step(-0.095, -0.135, y) + 0.0022 * (noise(round * 2.6 + 9, 1, 5) - 0.5);
    d = blend(d, Math.max(d - thick * 0.8, Math.abs(open - thick) - thick), 0.006);
    d = carve(d, Math.max(open, -z - 0.06), 0.0035);
    for (const [at, half, long, back] of TEETH) d = Math.min(d, brick(x, y, z, [at, -0.074 + 3 * at * at + long * 0.3, -0.013 - 16 * at * at - back], [half, long, 0.0028], 0.0018));
  }
  if (a > 0.01 && a < 0.045 && y < -0.03 && y > -0.135) {
    // The folds beside the nose are pulled long, and so are the cheeks.
    d = carve(d, limb(a, y, z, [0.0215, -0.0405, 0.0015], [0.0345, -0.072, -0.005], 0.0009, 0.0012), 0.006);
    d = carve(d, limb(a, y, z, [0.0345, -0.072, -0.005], [0.0345, -0.124, -0.0115], 0.0012, 0.0004), 0.0065);
  }
  return d;
};

const ridge = (value: number) => 1 - Math.abs(value - 0.5) * 2;
/** Creases in its skin, in metres: across the forehead, below the eyes, and where it is stretched around the mouth. */
function creases(x: number, y: number): number {
  const across = (y + 0.06 * Math.abs(x) - 0.0035 * Math.sin(x * 70 + 1)) * 105;
  const forehead = ridge(noise(x * 14 + 3, across, 11)) ** 4 * step(0.024, 0.036, y) * step(0.055, 0.03, Math.abs(x)) * step(0.3, 0.55, noise(x * 30 + 7, across * 0.7, 17));
  const ex = Math.abs(x) - 0.0345;
  const ring = Math.sqrt((ex / 0.0205) ** 2 + (y / 0.0182) ** 2);
  const bags = ring > 0.95 && ring < 1.8 ? ridge(noise(Math.atan2(ex, y) * 1.3 + 5 + x * 20, ring * 7, 13)) ** 4 * step(0.98, 1.15, ring) * step(1.8, 1.35, ring) * step(0.01, -0.006, y) : 0;
  const open = y < -0.03 ? rim(x, y) : 1;
  const pulled = open > 0.003 && open < 0.04 ? ridge(noise(Math.atan2(x, y - MOUTH.y) * 4.5 + 2, open * 18, 7)) ** 6 * step(0.004, 0.011, open) * step(0.04, 0.014, open) : 0;
  return 0.0016 * forehead + 0.0011 * (bags + pulled);
}

/** How the head is held at one moment: turned, nodding and tilted, and where it is behind the glass. */
export interface Moment {
  yaw: number;
  pitch: number;
  roll: number;
  /** Metres from the middle of the glass to between the eyes. */
  at: Vec3;
  size: number;
  /** Whether its fingers are on the glass as well. */
  hand: boolean;
}
/** From the glass into the head. */
function into({ yaw, pitch, roll, at, size }: Moment): (x: number, y: number, z: number) => Vec3 {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  // It turns around the middle of the skull.
  const back = 0.07;
  return (px, py, pz) => {
    const x0 = (px - at[0]) / size;
    const y0 = (py - at[1]) / size;
    const z0 = (pz - at[2]) / size + back;
    const x1 = x0 * cr + y0 * sr;
    const y1 = y0 * cr - x0 * sr;
    const z1 = z0 * cy + x1 * sy;
    return [x1 * cy - z0 * sy, y1 * cp - z1 * sp, z1 * cp + y1 * sp - back];
  };
}

/** Fingers that push against the glass beside the mouth, on the glass itself: where their tips are, and how thick they are. */
const FINGERS = [[-0.0492, -0.0425, 0.0045], [-0.0587, -0.0362, 0.0047], [-0.0681, -0.0398, 0.0045], [-0.0765, -0.0505, 0.0039]] as const;
const hand: Distance = (x, y, z) => {
  if (x > -0.03 || y > -0.02) return Math.max(x + 0.0425, y + 0.0305);
  let d = 1;
  FINGERS.forEach(([tip, top, r], i) => {
    // Only the pads touch it. Right behind them they bend away into the dark.
    const [lean, joint] = [0.0011 * (i - 1.5), top - 0.0105 - 0.0008 * i];
    const pad = limb(x, y, z, [tip, top, 0.0011 - r], [tip - lean, joint, 0.0004 - r], r, r * 1.02);
    d = Math.min(d, blend(pad, limb(x, y, z, [tip - lean, joint, 0.0004 - r], [tip - 3 * lean, joint - 0.02, -r - 0.024], r * 1.05, r * 1.15), 0.004));
  });
  return d;
};
/** They are seen only by somebody who comes close, or from afar the mouth would not look like one. */
const HAND_LIGHT = 0.46;

/** Rows of numbers from the top, over a glass of `wide` by `high` metres. */
export interface Raster {
  columns: number;
  rows: number;
  values: Float32Array;
}
/** Nothing further behind the glass than this is seen. */
const DEEPEST = 0.07;

/** Metres behind the glass, less than 0 where the skin is pressed against it, and whether that is a finger. */
function behind(moment: Moment, wide: number, high: number, columns: number, rows: number): { deep: Float32Array; finger: Uint8Array } {
  const place = into(moment);
  const { size } = moment;
  const skin: Distance = (x, y, z) => {
    const near = head(...place(x, y, z)) * size;
    return moment.hand ? Math.min(near, hand(x, y, z)) : near;
  };
  const deep = new Float32Array(columns * rows);
  const finger = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = ((column + 0.5) / columns - 0.5) * wide;
      const y = (0.5 - (row + 0.5) / rows) * high;
      const first = skin(x, y, 0);
      let z = 0;
      for (let turn = 0, far = first; turn < 34 && far > 0.00008 && z > -DEEPEST; turn++) {
        z -= far * 0.92;
        far = skin(x, y, z);
      }
      const [fx, fy, fz] = place(x, y, z);
      const i = row * columns + column;
      finger[i] = moment.hand && hand(x, y, z) < head(fx, fy, fz) * size ? 1 : 0;
      deep[i] = Math.min(DEEPEST, first < 0 ? first : -z) + (finger[i] ? 0 : creases(fx, fy) * size);
    }
  }
  return { deep, finger };
}

const WAYS = Array.from({ length: 10 }, (_, i) => [Math.cos((i * Math.PI) / 5), Math.sin((i * Math.PI) / 5)] as const);
const REACHES = [0.004, 0.008, 0.014, 0.024];

/**
 * What the glass sees of the head at one moment, from 0 to 1. Light comes from the glass itself and more of it from its
 * lower edge, and does not reach further than `fall` metres: what touches the glass is pale, and every hollow is black.
 */
export function seen(moment: Moment, wide: number, high: number, columns: number, rows: number, fall: number): Raster {
  const { deep, finger } = behind(moment, wide, high, columns, rows);
  const pixel = wide / columns;
  const at = (column: number, row: number) => Math.max(0, deep[Math.min(rows - 1, Math.max(0, row)) * columns + Math.min(columns - 1, Math.max(0, column))]!);
  const values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const here = deep[row * columns + column]!;
      if (here >= DEEPEST) continue;
      const z = Math.max(0, here);
      const right = (at(column + 1, row) - at(column - 1, row)) / (2 * pixel);
      const down = (at(column, row + 1) - at(column, row - 1)) / (2 * pixel);
      const long = Math.sqrt(right * right + down * down + 1);
      // How high its surroundings stand above it.
      let shade = 0;
      for (const [a, b] of WAYS) {
        let steepest = 0;
        for (const reach of REACHES) steepest = Math.max(steepest, (z - at(Math.round(column + (a * reach) / pixel), Math.round(row + (b * reach) / pixel))) / reach);
        shade += steepest / Math.sqrt(1 + steepest * steepest);
      }
      const open = clamp(1 - (1.15 * shade) / WAYS.length) ** 1.5;
      const front = (1 / long) ** 1.6;
      const under = Math.max(0, (0.62 + down * 0.72 - right * 0.2) / long);
      const free = (0.46 * front + 0.5 * under) * Math.exp(-((z / fall) ** 1.3)) * open;
      // Pressed skin is pale and blotched, because the blood is pushed out of it, and most of all where it is pressed hardest.
      const pressed = step(0.0016, -0.0022, here);
      const blotched = 0.4 + 0.3 * rough(column * pixel * 130, row * pixel * 130, 19, 3) + 0.42 * clamp(-here / 0.0085) ** 0.8;
      values[row * columns + column] = (free + (blotched - free) * pressed) * (finger[row * columns + column] ? HAND_LIGHT : 1);
    }
  }
  return { columns, rows, values };
}
