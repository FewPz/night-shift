// Brushes for what happens to a case that is dragged through a building for years. Lengths are in metres.
import { clamp, noise, rough, step } from "../../noise";
import { base, color, over, times } from "../brushes";
import type { Dab } from "../sheet";

const ZINC = color("#b4b6b6");
const TARNISH = color("#54544f");
const RUST = color("#4d2a17");
const RUST_WATER = color("#7a5236");

/** Something that scraped along once: where it began, its way in degrees (0 goes right, 90 goes down), and how long and wide it is. */
export interface Scrape {
  at: readonly [x: number, y: number];
  way: number;
  long: number;
  wide: number;
  strength: number;
}

/** What a thing leaves behind that scrapes along, by how far along and beside its way a place is. */
type Mark = (along: number, across: number, long: number, wide: number, seed: number) => number;
/** Scratches that run side by side, because one hard thing made all of them. */
export const bundle: Mark = (along, across, long, wide, seed) => {
  if (along < 0 || along > long || Math.abs(across) > wide) return 0;
  const t = along / long;
  const lines = 0.65 * noise(across * 900, along * 7, seed) + 0.35 * noise(across * 330, along * 16, seed + 1);
  return step(0.46 + 0.22 * t, 0.64 + 0.22 * t, lines) * step(1, 0.5, Math.abs(across) / wide) * step(0, 0.06, t);
};
/** Rubber that stayed on it: a streaky spot with ragged ends. */
export const smear: Mark = (along, across, long, wide, seed) => {
  const inside = 1 - Math.hypot((2 * along) / long - 1, across / wide);
  return inside < 0 ? 0 : step(0.12, 0.8, inside + 0.8 * (noise(across * 420, along * 20, seed) - 0.5) + 0.5 * (noise(across * 1100, along * 60, seed + 1) - 0.5));
};
export function scraped(x: number, y: number, scrapes: readonly Scrape[], mark: Mark, seed: number): number {
  let most = 0;
  for (const [i, { at, way, long, wide, strength }] of scrapes.entries()) {
    const [dx, dy] = [x - at[0], y - at[1]];
    if (Math.abs(dx) + Math.abs(dy) > long * 1.5 + wide) continue;
    const [c, s] = [Math.cos((way * Math.PI) / 180), Math.sin((way * Math.PI) / 180)];
    most = Math.max(most, strength * mark(dx * c + dy * s, dy * c - dx * s, long, wide, seed + i * 7));
  }
  return most;
}

/** Single scratches of all lengths, at most one in a cell and only in some of the cells. They run around `way` degrees. */
export function scratches(x: number, y: number, cell: number, seed: number, share: number, way: number, spread: number): number {
  let most = 0;
  const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
  for (let j = cy - 1; j <= cy + 1; j++) {
    for (let i = cx - 1; i <= cx + 1; i++) {
      if (noise(i, j, seed) > share) continue;
      const angle = ((way + (noise(i, j, seed + 1) - 0.5) * 2 * spread) * Math.PI) / 180;
      const half = cell * (0.12 + 0.6 * noise(i, j, seed + 2) ** 2);
      const [dx, dy] = [x - (i + noise(i, j, seed + 3)) * cell, y - (j + noise(i, j, seed + 4)) * cell];
      const [along, bent] = [dx * Math.cos(angle) + dy * Math.sin(angle), (noise(i, j, seed + 5) - 0.5) * 0.45];
      const across = dy * Math.cos(angle) - dx * Math.sin(angle) - (bent * along * along) / cell;
      const deep = 0.35 + 0.65 * noise(i, j, seed + 6);
      const wide = (0.00035 + 0.0006 * deep) * (1 - (along / half) ** 2);
      if (wide > 0) most = Math.max(most, deep * (1 - step(wide * 0.5, wide, Math.abs(across))));
    }
  }
  return most;
}

/** Dirty water that ran down from a ledge: narrow streaks of all lengths. `down` is how far below the ledge a place is. */
export function drips(x: number, down: number, seed: number, reach: number): number {
  if (down < 0) return 0;
  const wander = x + 0.0025 * (noise(down * 28, x * 14, seed + 3) - 0.5);
  const long = reach * noise(wander * 41, 5, seed) ** 2.2;
  const column = step(0.52, 0.86, noise(wander * 160, 2, seed + 1)) * step(0.35, 0.6, noise(wander * 19, 8, seed + 2));
  return column * clamp(1 - down / (long + 0.004)) * step(0, 0.002, down);
}

/** Where a layer is chipped or worn away, given how much a place has had to suffer: patches with a hard edge that grow with it. */
export const chipped = (x: number, y: number, suffered: number, seed: number): number => {
  const level = suffered - rough(x * 95, y * 95, seed, 4) * 0.75 - rough(x * 14, y * 14, seed + 1, 3) * 0.45;
  return step(-0.03, 0.05, level);
};

/** A film of dust or dirt: a little thicker here than there, and made of grains. */
export const film = (x: number, y: number, seed: number): number =>
  step(0.26, 0.82, rough(x * 19, y * 19, seed, 5)) * (0.55 + 0.45 * noise(x * 720, y * 720, seed + 1));

/** Zinc or chrome that has grown old: clouds of tarnish, and pits of rust with a brown stain around them. `bitten` goes from 0, for hardly any, to 1. */
export function oldMetal(dab: Dab, x: number, y: number, seed: number, bitten: number): void {
  base(dab, ZINC);
  const cloudy = rough(x * 34, y * 34, seed, 5);
  over(dab, TARNISH, 0.6 * step(0.4, 0.85, cloudy));
  times(dab, 0.86 + 0.28 * noise(x * 640, y * 640, seed + 1));
  dab.rough = 0.26 + 0.36 * cloudy;
  const pits = 0.2 + 0.3 * bitten * (0.4 + 1.2 * rough(x * 13, y * 13, seed + 3, 3)) - rough(x * 210, y * 210, seed + 2, 4);
  over(dab, RUST_WATER, 0.5 * step(-0.1, 0, pits));
  over(dab, RUST, 0.9 * step(-0.02, 0.05, pits));
  dab.rough += (0.88 - dab.rough) * step(-0.08, 0.02, pits);
  dab.height -= 0.0002 * step(-0.02, 0.06, pits);
}
