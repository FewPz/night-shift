// Pictures of wet hair: it sticks together in heavy locks that end in points, and only a few hairs stand off.
import { randomFrom } from "../../surface";
import { clamp, noise, step } from "../../noise";
import { base, color, times } from "../brushes";
import { Sheet } from "../sheet";
import { REGIONS } from "./regions";

/** From where on the region a picture lies, and how much of its width it takes. */
type Strip = readonly [from: number, wide: number];
/** The hairs of a head that is not washed any more: heavy locks, thinner ones, and single hairs. */
export const LOCKS = {
  heavy: [0, 0.27],
  split: [0.285, 0.255],
  loose: [0.555, 0.19],
  thin: [0.76, 0.1],
  single: [0.875, 0.125],
} satisfies Record<string, Strip>;

/** Something that runs down the picture: where it starts and ends across it, how wide it is there, and how far down it goes. */
interface Line {
  from: number;
  to: number;
  /** Nothing for a single hair. */
  half: number;
  long: number;
  start: number;
  wave: number;
  seed: number;
}
interface Look {
  /** Ends that the hair is drawn together to. */
  tails: number;
  /** How much of the width they fill at the top. */
  full: number;
  /** Hairs beside them. */
  single: number;
}
const LOOKS: Record<keyof typeof LOCKS, Look> = {
  heavy: { tails: 4, full: 1.05, single: 20 },
  split: { tails: 3, full: 0.86, single: 20 },
  loose: { tails: 3, full: 0.58, single: 16 },
  thin: { tails: 1, full: 0.62, single: 6 },
  single: { tails: 0, full: 0, single: 12 },
};

const WET = color("#141210");
const GREY = color("#4b4842");
const WIDE = REGIONS.hair.w - 16;

/** The place of a line across the picture, so far down. It never leaves its strip, or its edge would be a straight cut. */
const across = ({ from, to, half, wave, seed }: Line, v: number) => {
  const free = from + (to - from) * step(0.1, 1, v) + wave * (noise(v * 3.1, seed, 201) + 0.5 * noise(v * 8.3, seed, 203) - 0.75);
  const edge = half < 0.3 ? half + 0.03 : 0.03;
  return clamp(free, edge, 1 - edge);
};

function lines(name: keyof typeof LOCKS): { tails: Line[]; hairs: Line[] } {
  const { tails, full, single } = LOOKS[name];
  const random = randomFrom(name.length * 97 + tails);
  const between = (low: number, high: number) => low + (high - low) * random();
  return {
    tails: Array.from({ length: tails }, (_, k) => {
      const from = (k + 0.5) / tails + between(-0.05, 0.05);
      return { from, to: from + (0.5 - from) * between(-0.1, 0.35), half: (0.5 / tails) * full * between(0.85, 1.12), long: between(0.8, 1), start: 0, wave: 0.07, seed: k * 7 + tails * 31 };
    }),
    hairs: Array.from({ length: single }, (_, k) => {
      const from = between(0.05, 0.95);
      return { from, to: 0.5 + (from - 0.5) * between(0.5, 1.02), half: 0, long: between(0.55, 0.99), start: between(-0.1, 0.1), wave: between(0.04, 0.16), seed: k * 13 + tails * 57 + 5 };
    }),
  };
}

function paintLock(sheet: Sheet, name: keyof typeof LOCKS): void {
  const [left, wide] = LOCKS[name];
  const { tails, hairs } = lines(name);
  const pixels = wide * WIDE;
  const seed = name.length * 11;
  const region = { x: REGIONS.hair.x + Math.round(left * WIDE), y: REGIONS.hair.y, w: Math.round(wide * WIDE) + 16, h: REGIONS.hair.h };
  sheet.plain(region, (x, v, dab) => {
    // Single hairs in the mass, which all run with the lock that they stick to.
    let [solid, crest, drift] = [0, 0, 0];
    for (const tail of tails) {
      const { half, long, start } = tail;
      const middle = across(tail, v);
      const own = half * (1 - 0.35 * step(0.3, 0.75, v)) * (1 - step(long - 0.34, long, v) ** 1.5) * (0.88 + 0.24 * noise(v * 9, tail.seed, 205));
      const inside = (own - Math.abs(x - middle)) * pixels;
      if (v < start || clamp(inside + 0.5) <= solid) continue;
      solid = clamp(inside + 0.5);
      crest = 1 - Math.min(1, Math.abs(x - middle) / Math.max(own, 1e-6)) ** 2;
      drift = x - middle;
    }
    const strand = noise((drift + 3) * pixels * 0.71, v * 1.9, seed) * 0.55 + noise((drift + 3) * pixels * 0.29, v * 1.3, seed + 1) * 0.45;
    // Water parts it here and there. At the skin every hair stands for itself, and not all of them grow in one row.
    const parted = step(0.24, 0.17, noise((drift + 3) * pixels * 0.33, v * 2.1, seed + 2)) * step(0.12, 0.4, v);
    const rooted = step(0.35, 0.6, 0.65 * noise((drift + 3) * pixels * 0.62, 1.5, seed + 3) + 0.35 * noise((drift + 3) * pixels * 0.17, 4.5, seed + 4) + (v - 0.06) * 8);
    let opacity = solid * (1 - parted) * rooted;
    let light = 0.12 + 1.75 * strand ** 1.4 + 0.4 * (crest - 0.5);
    let grey = 0;
    let high = strand * 0.00006 + crest * 0.0003;
    for (const hair of hairs) {
      if (v < hair.start || v > hair.long) continue;
      const far = Math.abs(x - across(hair, v)) * pixels;
      const on = clamp((0.4 + 0.45 * noise(hair.seed, 9, 209)) * (1 - 0.6 * step(hair.long - 0.3, hair.long, v)) + 0.5 - far);
      if (on <= 0.05) continue;
      opacity = Math.max(opacity, on);
      light += (0.7 + 1.1 * noise(hair.seed, 3, 207) - light) * on * 0.8;
      grey = Math.max(grey, hair.seed % 5 === 0 ? on : 0);
      high += on * 0.00005;
    }
    base(dab, WET);
    times(dab, light * (0.85 + 0.3 * v));
    dab.color = dab.color.map((value, k) => value + (GREY[k]! - value) * grey * 0.4) as typeof dab.color;
    dab.open = 0.5 + 0.5 * clamp(0.35 + strand * 0.5 + crest * 0.4);
    dab.height = high;
    // Hair has no roughness of its own. This says where there is any.
    dab.rough = opacity;
  });
  sheet.emboss(region, [0.02 * (wide / LOCKS.heavy[1]), 0.4]);
}

export function paintHair(): Sheet {
  const sheet = new Sheet(REGIONS.hair);
  sheet.plain(REGIONS.hair, (_, __, dab) => {
    base(dab, WET);
    dab.rough = 0;
  });
  for (const name of Object.keys(LOCKS) as (keyof typeof LOCKS)[]) paintLock(sheet, name);
  return sheet;
}
