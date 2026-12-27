// What cotton goes through when somebody dies in it, lies between the racks for a long time, and is put to
// work again. `x` runs around the cloth and `y` upwards on it, in metres.
import { clamp, noise, rough, step } from "../../noise";
import { base, type Color, color, creased, line, seam, times } from "../brushes";
import type { Dab } from "../sheet";

const COTTON = color("#e6e9e3");
export const THREAD = color("#d8d8cd");
export const GREASE = color("#121213");
export const SOOT = color("#0d0c0b");

/** How much of red, green and blue is left of the light behind one layer of something. */
export const GRIME: Color = [0.8, 0.825, 0.795];
export const SWEAT: Color = [0.925, 0.88, 0.75];
export const RUST: Color = [0.7, 0.58, 0.48];
export const INK: Color = [0.28, 0.36, 0.66];
const WATER: Color = [0.715, 0.7, 0.67];
const MOULD: Color = [0.55, 0.6, 0.54];
const OLD_BLOOD: Color = [0.5, 0.37, 0.315];
const FRESH_BLOOD: Color = [0.45, 0.11, 0.1];

/** Cotton soaks things up: it stays cloth, and only gets darker with every layer. */
export function stain(dab: Dab, kind: Color, layers: number): void {
  if (layers > 0) times(dab, kind[0] ** layers, kind[1] ** layers, kind[2] ** layers);
}
const toRough = (dab: Dab, value: number, amount: number) => {
  dab.rough += (value - dab.rough) * clamp(amount);
};

/** Old cotton that was washed a hundred times, and then never again. */
export function cotton(dab: Dab, x: number, y: number, seed: number): void {
  base(dab, COTTON);
  dab.rough = 0.93;
  stain(dab, GRIME, 0.1 + 2 * rough(x * 5, y * 5, seed) ** 2 + 0.5 * step(0.55, 0.85, noise(x * 75, y * 3.2, seed + 7)));
  creased(dab, x, y, seed + 2, 0.7);
}

/** How far the water crept up beside this thread, in metres. It goes further in some of them than in others. */
function crept(x: number, seed: number): number {
  const warped = x + 0.03 * noise(x * 13, 5, seed + 1);
  const fingers = Math.max(0, noise(warped * 21, 2, seed + 2) - 0.55);
  return 0.12 * (noise(x * 2.3, 1, seed) - 0.5) + 0.04 * (noise(warped * 7.7, 1, seed + 3) - 0.5) + 0.055 * fingers + 0.006 * noise(x * 140, 3, seed + 4);
}
/** Water that climbed up from below the floor, again and again. It left a line wherever it stopped. */
export function climbed(dab: Dab, x: number, y: number, seed: number): void {
  if (y > 1) return;
  for (const [n, [height, strength]] of ([[0.895, 0.7], [0.82, 1.6]] as const).entries()) {
    const above = y - height - crept(x + n * 3.7, seed);
    stain(dab, WATER, strength * (1.5 * line(above, 0.0036) + 0.8 * step(0.006, -0.002, above) * step(-0.06, 0, above)));
  }
  const above = y - 0.82 - crept(x + 3.7, seed);
  const wet = step(0.003, -0.012, above);
  if (wet <= 0) return;
  const mud = above + 0.09 * (rough(x * 9, y * 7, seed + 5) - 0.5);
  stain(dab, WATER, wet * (0.8 + 1.8 * step(0, -0.08, mud) + 2.6 * step(-0.05, -0.2, mud) + 3.4 * step(-0.14, -0.4, mud) + 1.5 * step(0, -0.05, mud) * step(0.4, 0.75, rough(x * 30, y * 5, seed + 6))));
  toRough(dab, 0.36 + 0.4 * rough(x * 13, y * 13, seed + 7), wet);
}

/** Mould grows in heaps wherever it stays damp. */
export function mould(dab: Dab, x: number, y: number, seed: number, amount: number): void {
  if (amount <= 0) return;
  const heap = clamp((rough(x * 6, y * 6, seed, 5) - 0.72 + 0.27 * amount) / 0.2);
  if (heap <= 0) return;
  const specks = step(0.8 - 0.42 * heap, 0.94 - 0.42 * heap, noise(x * 210, y * 210, seed + 1));
  const dust = step(0.72 - 0.3 * heap, 0.9 - 0.3 * heap, noise(x * 480, y * 480, seed + 2));
  stain(dab, MOULD, heap * (0.5 + 1.5 * specks + 0.9 * dust));
}

/** Blood that has run down and dried. `amount` is 1 in the middle of it, and below 0.3 nothing is left. */
export function dried(dab: Dab, x: number, y: number, seed: number, amount: number): void {
  if (amount < -0.3) return;
  const edge = amount + 0.6 * (rough(x * 16, y * 7, seed, 5) - 0.5) + 0.2 * (noise(x * 90, y * 6, seed + 4) - 0.5);
  if (edge < 0.18) return;
  // Around it the water in it went on alone.
  stain(dab, SWEAT, 0.9 * step(0.18, 0.3, edge) * step(0.42, 0.34, edge));
  const there = step(0.3, 0.35, edge);
  stain(dab, OLD_BLOOD, there * (1.1 + 1.1 * step(0.35, 0.75, edge) + 1.3 * step(0.38, 0.75, edge) * step(0.35, 0.65, rough(x * 24, y * 13, seed + 6))) + 0.8 * line(edge - 0.34, 0.035));
  toRough(dab, 0.66, there);
}

/** Drops that were flung from a place. They fly away from it in a few sprays, and the heavy ones run down. */
export function flung(dab: Dab, x: number, y: number, from: readonly [number, number], seed: number, amount: number): void {
  if (amount <= 0) return;
  const far = Math.hypot(x - from[0], y - from[1]);
  const way = [(x - from[0]) / far, (y - from[1]) / far] as const;
  const spray = amount * step(0.42, 0.72, noise(Math.atan2(way[1], way[0]) * 5.5, far * 1.2, seed));
  const mist = amount * step(0.5, 0.78, rough(x * 13, y * 13, seed + 40));
  const on = Math.max(
    streaks(x, y, way, 0.034, seed, 0.5 * spray), streaks(x, y, way, 0.016, seed + 10, 0.3 * spray), streaks(x, y, way, 0.011, seed + 20, 0.16 * mist),
    // Some were heavy enough to run.
    streaks(x, y, [0.02, -1], 0.024, seed + 30, 0.22 * spray, 5),
  );
  if (on <= 0) return;
  stain(dab, FRESH_BLOOD, 2.2 * on);
  toRough(dab, 0.32, on);
  dab.height += 0.0003 * on;
}
/** What a soaked sleeve leaves where it brushes along other cloth. */
export function brushed(dab: Dab, along: number, across: number, [long, wide]: readonly [number, number], seed: number): void {
  const side = across / wide + 1.1 * (noise(along * 9, 1, seed + 2) - 0.5);
  if (Math.abs(side) > 1) return;
  // Every strand of it begins and ends somewhere else.
  const t = along / long + 0.8 * (rough(across * 55, 1, seed + 3) - 0.5);
  const on = step(0.36, 0.62, rough(across * 75, along * 7, seed) + 0.12 * (0.5 - t)) * step(1, 0.4, Math.abs(side)) * step(0, 0.3, t) * step(1, 0.55, t);
  stain(dab, OLD_BLOOD, 1.7 * on);
  stain(dab, FRESH_BLOOD, 0.2 * on);
  toRough(dab, 0.6, on);
}
/** Drops with a tail behind them, at most one in a cell and only in some of the cells. `way` is where they flew to. */
function streaks(x: number, y: number, way: readonly [number, number], cell: number, seed: number, share: number, long = 1.6): number {
  if (share <= 0) return 0;
  let on = 0;
  const reach = Math.ceil(0.3 * long);
  const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
  for (let j = cy - reach; j <= cy + reach; j++) {
    for (let i = cx - 1; i <= cx + 1; i++) {
      if (noise(i, j, seed) > share) continue;
      const r = cell * (0.06 + 0.19 * noise(i, j, seed + 1) ** 2.5);
      const [dx, dy] = [x - (i + noise(i, j, seed + 2)) * cell, y - (j + noise(i, j, seed + 3)) * cell];
      // How far ahead of its middle, and how far beside its way.
      const [ahead, aside] = [dx * way[0] + dy * way[1], dx * way[1] - dy * way[0]];
      const tail = clamp(-ahead / (r * 4 * long));
      on = Math.max(on, step(1, 0.75, ahead > 0 ? Math.hypot(ahead, aside) / r : tail < 1 ? Math.abs(aside) / (r * (1 - 0.8 * tail ** 0.5)) : 2));
    }
  }
  return on;
}

/** Blood that crept up from the hand again and again: brown where it is old, and still wet at the end. `deep` is metres from its edge. */
export function soaked(dab: Dab, x: number, y: number, seed: number, deep: number): void {
  const edge = deep + 0.13 * (rough(x * 12, y * 5, seed, 5) - 0.5) + 0.012 * (noise(x * 120, y * 8, seed + 1) - 0.5);
  stain(dab, SWEAT, 1.1 * step(-0.045, -0.003, edge) * step(0.012, 0, edge));
  const on = step(-0.003, 0.003, edge);
  if (on <= 0) return;
  // Every time it dried it left an edge.
  const edges = line(edge - 0.003, 0.005) + 0.7 * line(edge - 0.038, 0.005) + 0.5 * line(edge - 0.085, 0.006);
  stain(dab, OLD_BLOOD, on * (1.1 + 0.8 * edges + 0.9 * step(0, 0.09, edge) + 1.3 * step(0.35, 0.65, rough(x * 14, y * 9, seed + 2))));
  const fresh = step(0.07, 0.19, edge + 0.1 * (rough(x * 12, y * 6, seed + 3) - 0.5));
  stain(dab, FRESH_BLOOD, fresh * (0.45 + 0.6 * step(0.35, 0.7, rough(x * 16, y * 9, seed + 4))));
  toRough(dab, 0.68 - 0.26 * fresh * step(0.3, 0.6, rough(x * 18, y * 11, seed + 5)), on);
}

/** Threads stand out where cloth was torn. `left` is metres to the edge. */
export function frayed(dab: Dab, x: number, y: number, left: number): void {
  const loose = step(0.007, 0.001, left);
  if (loose <= 0) return;
  dab.height += 0.0009 * loose * noise(x * 700, y * 30, 71);
  times(dab, 1 - 0.4 * loose * noise(x * 900, y * 45, 72));
}

/** Sewn with the same cotton, which has soaked up the same things. */
export const stitched = (dab: Dab, across: number, along: number): void => seam(dab, across, along, dab.color.map((value) => value * 1.4) as [number, number, number]);
