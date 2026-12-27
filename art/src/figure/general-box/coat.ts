// Old enamel on steel: brushed on by hand, dull after all those years, and below it primer, bare metal and rust.
import { clamp, noise, rough, step } from "../../noise";
import { base, color, over, times } from "../brushes";
import type { Dab } from "../sheet";

const RED = color("#6b2b20");
const DEEP = color("#4f1c15");
const CHALK = color("#8a5443");
const PRIMER = color("#7b7d75");
export const STEEL = color("#8b8c88");
const DULL_STEEL = color("#5f605c");
const RUST = { dark: color("#3a2116"), middle: color("#6d3f27"), light: color("#96643f") };
export const DUST = color("#87826f");
export const MUD = color("#6a5f4c");
const SOOT = color("#1d1a17");

/** Clouds that do not show the grid on which simple noise is made. */
export function clouds(x: number, y: number, seed: number, octaves = 4): number {
  const bend = noise(x * 0.8 + 3, y * 0.8, seed + 90) * 1.6;
  return rough(x * 0.8 - y * 0.6 + bend, x * 0.6 + y * 0.8 - bend * 0.7, seed, octaves);
}

export interface Wear {
  /** How much of the paint is gone, from 0.1 where nobody touched it to 1 where nothing is left. */
  worn: number;
  /** How much of what is bare has rusted. */
  damp: number;
}

/** Rust as it grows on steel: dark and thin at first, then in scabs of all browns. */
export function rust(dab: Dab, x: number, y: number, seed: number, amount: number): void {
  if (amount <= 0) return;
  const scabs = clouds(x * 85, y * 85, seed + 11, 3);
  const cloudy = clouds(x * 19, y * 19, seed + 12, 3);
  over(dab, RUST.dark, amount);
  over(dab, RUST.middle, amount * step(0.36, 0.62, scabs * 0.6 + cloudy * 0.4));
  over(dab, RUST.light, amount * step(0.56, 0.74, scabs) * 0.6);
  dab.rough += (0.94 - dab.rough) * amount;
  dab.height += (scabs - 0.4) * 0.0007 * amount;
}

/** Steel without paint: pale where it was rubbed not long ago, and dull or rusty where nobody has touched it since. */
export function steel(dab: Dab, x: number, y: number, seed: number, damp: number): void {
  const dull = clouds(x * 24, y * 24, seed + 21);
  base(dab, STEEL);
  dab.rough = 0.4 + 0.25 * dull;
  over(dab, DULL_STEEL, step(0.36, 0.7, dull) * 0.85);
  rust(dab, x, y, seed, step(0.7, 0.84, clouds(x * 38, y * 38, seed + 22) + damp * 0.62));
}

/** Paints enamel, and breaks it open where it is `worn`. Returns how much of the enamel is left. */
export function enamel(dab: Dab, x: number, y: number, seed: number, { worn, damp }: Wear): number {
  // The brush left strokes a few millimetres wide. Anything finer would be lost on the picture, and the game adds a grain of its own.
  const strokes = noise(x * 9, y * 190, seed) * 0.6 + noise(x * 19, y * 370, seed + 1) * 0.4;
  const cloudy = clouds(x * 5, y * 6.5, seed + 2);
  // Large flakes with small bites taken out of their edges.
  const flakes = clouds(x * 41, y * 41, seed + 3) + (noise(x * 230, y * 230, seed + 8) - 0.5) * 0.08;
  const gone = worn + (flakes - 0.5) * 1.35;
  const bare = step(0.545, 0.57, gone);
  if (bare > 0) steel(dab, x, y, seed, damp);
  const { color: below, rough: belowRough, height } = dab;

  base(dab, RED);
  dab.rough = 0.46 + 0.1 * strokes;
  dab.height = height + 0.00042 + (strokes - 0.5) * 0.00007;
  over(dab, DEEP, step(0.52, 0.3, cloudy) * 0.6);
  const chalky = step(0.46, 0.74, cloudy + (strokes - 0.5) * 0.12);
  over(dab, CHALK, chalky * 0.5);
  dab.rough += chalky * 0.24;
  times(dab, 0.9 + 0.2 * noise(x * 120, y * 120, seed + 5));
  // The coat lifts beside a chip, and the primer shows as a pale line around it.
  times(dab, 1 - 0.3 * step(0.34, 0.45, gone) * step(0.47, 0.45, gone));
  const primer = step(0.452, 0.476, gone);
  over(dab, PRIMER, primer);
  dab.rough += (0.82 - dab.rough) * primer;
  dab.height -= primer * 0.0002;
  if (primer > 0) times(dab, 1 - 0.4 * primer * step(0.35, 0.7, clouds(x * 60, y * 60, seed + 6, 3)));
  rust(dab, x, y, seed + 4, primer * step(0.6, 0.86, clouds(x * 52, y * 52, seed + 7, 3) + damp * 0.6) * 0.8);
  // Rust below the coat stains it all around.
  over(dab, RUST.dark, step(0.36, 0.45, gone) * (1 - primer) * damp * 0.5);

  for (let k = 0; k < 3; k++) dab.color[k] = dab.color[k]! + (below[k]! - dab.color[k]!) * bare;
  dab.rough += (belowRough - dab.rough) * bare;
  dab.height += (height - dab.height) * bare;
  return 1 - Math.max(primer, bare);
}

/** Thin lines that run nearly straight along the first number, more of them the higher the `share`. */
export function scratches(along: number, across: number, seed: number, share: number): number {
  if (share <= 0.02) return 0;
  const skewed = across + along * 0.045 * (noise(across * 30, 3, seed) - 0.5);
  const lines = noise(along * 4.1, skewed * 760, seed + 1) * 0.72 + noise(along * 11, skewed * 1500, seed + 2) * 0.28;
  // They come in bundles, from one corner of something at a time.
  return step(0.87 - 0.42 * share, 0.93 - 0.42 * share, lines) * step(0.46, 0.66, noise(along * 5.3, across * 37, seed + 3) + share * 0.34) * step(0.02, 0.12, share);
}

/** What ran down over the years: narrow streaks below `from`, fading out over a length. */
export const streaks = (x: number, y: number, from: number, long: number, seed: number): number => {
  const down = from - y;
  if (down < 0) return 0;
  const own = noise(x * 95, 5, seed) * 0.65 + noise(x * 260, y * 6, seed + 1) * 0.35;
  return step(0.42, 0.8, own) * step(long * (0.25 + 1.1 * noise(x * 60, 9, seed + 2)), 0, down);
};

/** Dirt that was carried by water or hands and dried. */
export function soiled(dab: Dab, what: typeof MUD, amount: number, rougher = 0.9): void {
  const covers = clamp(amount);
  over(dab, what, covers);
  dab.rough += (rougher - dab.rough) * covers;
}

/** Black marks that rubber soles and wheels leave. */
export const rubbed = (dab: Dab, amount: number) => {
  over(dab, SOOT, clamp(amount) * 0.75);
  dab.rough += (0.7 - dab.rough) * clamp(amount);
};
