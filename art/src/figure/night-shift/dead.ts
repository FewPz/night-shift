// What the skin of the dead looks like: pale and blotched, dark where the blood sank, black at its ends.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, step } from "../../noise";
import { base, color, over, times } from "../brushes";
import type { Dab } from "../sheet";
import type { Distance } from "../solid";

const SALLOW = color("#aea386");
const ASH = color("#8a9494");
const WAX = color("#beb292");
const FLUSH = color("#9a7a72");
const VIOLET = color("#573c4e");
const SUNK = color("#432236");
const BLACK = color("#17100f");
const VEIN = color("#3f4d57");
const DIRT = color("#2b241b");
const CRUST = color("#260d09");
const RAW = color("#5b1a14");
const OLD_BLOOD = color("#280d0a");
const THIN_BLOOD = color("#58291f");

/** A shape with what lies on its skin, and how that is painted. */
export interface Look {
  fine: Distance;
  paint: (at: Vec3, dab: Dab) => void;
}
/** Adds small things to the skin of a shape. Nobody needs them anywhere else. */
export const withRelief = (shape: Distance, height: Distance): Distance => (x, y, z) => {
  const far = shape(x, y, z);
  return Math.abs(far) < 0.003 ? far - height(x, y, z) : far;
};

// These are asked for millions of times, so they do without closures and lists.
const scatter = (i: number, j: number, k: number, seed: number): number => {
  let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return (n ^ (n >>> 16)) >>> 0;
};
/** Smooth noise in space around 0.5, so that nothing runs in stripes around a body. */
export function cloud(x: number, y: number, z: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  const fx = x - i;
  const fy = y - j;
  const fz = z - k;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = scatter(i, j, k, seed) * (1 - u) + scatter(i + 1, j, k, seed) * u;
  const b = scatter(i, j + 1, k, seed) * (1 - u) + scatter(i + 1, j + 1, k, seed) * u;
  const c = scatter(i, j, k + 1, seed) * (1 - u) + scatter(i + 1, j, k + 1, seed) * u;
  const d = scatter(i, j + 1, k + 1, seed) * (1 - u) + scatter(i + 1, j + 1, k + 1, seed) * u;
  const near = a * (1 - v) + b * v;
  return (near + (c * (1 - v) + d * v - near) * fz * fz * (3 - 2 * fz)) / 4294967296;
}
export function clouds(x: number, y: number, z: number, seed: number): number {
  return (cloud(x, y, z, seed) + cloud(x * 2.1, y * 2.1, z * 2.1, seed + 1) * 0.5 + cloud(x * 4.3, y * 4.3, z * 4.3, seed + 2) * 0.25) / 1.75;
}
/** In space that is cut into cells of about one unit: how much further than the middle of its own cell the next one is. */
export function border(x: number, y: number, z: number, seed: number): number {
  const ci = Math.floor(x);
  const cj = Math.floor(y);
  const ck = Math.floor(z);
  let near = 9;
  let next = 9;
  for (let k = ck - 1; k <= ck + 1; k++) {
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (let i = ci - 1; i <= ci + 1; i++) {
        const n = scatter(i, j, k, seed);
        const dx = i + (n & 1023) / 1023 - x;
        const dy = j + ((n >>> 10) & 1023) / 1023 - y;
        const dz = k + ((n >>> 20) & 1023) / 1023 - z;
        const far = dx * dx + dy * dy + dz * dz;
        if (far < near) {
          next = near;
          near = far;
        } else if (far < next) next = far;
      }
    }
  }
  return Math.sqrt(next) - Math.sqrt(near);
}

/** Skin that has lost its water has small dents everywhere. */
export const shrivelled = (x: number, y: number, z: number): number =>
  0.00042 * (cloud(x * 105, y * 105, z * 105, 41) - 0.5) + 0.00016 * (cloud(x * 265, y * 265, z * 265, 43) - 0.5);
/** A line below the skin lifts it a little, without an edge. */
export const lifted = (inside: number, high: number): number => high * step(-0.0019, 0.0009, inside);
/** A line that cuts into the skin. */
export const grooved = (inside: number, deep: number): number => -deep * step(-0.0009, 0.0004, inside);

export interface Body {
  /** How much blood sank to here, from 0 to 1. */
  sunk?: number;
  /** How much it has died off, as fingers and toes do from their ends on. */
  black?: number;
  /** How tightly it is stretched. */
  tight?: number;
  /** How deep a place lies inside of a vein, in metres. */
  vein?: number;
  dirt?: number;
}
/** The colour of the skin without wounds. */
export function flesh(dab: Dab, [x, y, z]: Vec3, { sunk = 0, black = 0, tight = 0, vein = -1, dirt = 0 }: Body): void {
  const broad = clouds(x * 13, y * 13, z * 13, 21);
  const middle = clouds(x * 46, y * 46, z * 46, 25);
  const small = cloud(x * 210, y * 210, z * 210, 29);
  base(dab, SALLOW);
  over(dab, ASH, step(0.36, 0.62, broad) * 0.75);
  over(dab, WAX, tight * (0.35 + 0.4 * step(0.4, 0.6, middle)));
  over(dab, FLUSH, step(0.5, 0.72, clouds(x * 19 + 5, y * 19, z * 19, 33)) * 0.4 * (1 - sunk));
  // Blood stands still in the small vessels, and draws pieces of a net below the skin.
  const bend = 1.1 * (cloud(x * 41, y * 41, z * 41, 35) - 0.5);
  const net = step(0.38, 0, border(x * 34 + bend, y * 34 - bend, z * 34 + bend, 37)) * step(0.44, 0.74, clouds(x * 14 + 3, y * 14, z * 14, 39) + 0.1 * sunk);
  over(dab, VIOLET, net * (0.32 + 0.16 * sunk) * (1 - 0.7 * tight));
  over(dab, SUNK, sunk * (0.5 + 0.5 * step(0.32, 0.66, middle + 0.25 * (broad - 0.5))) * 0.9);
  // Veins lie below the skin, so their edges are soft.
  over(dab, VEIN, step(-0.0022, 0.0008, vein) * (0.58 - 0.25 * black));
  times(dab, 0.84 + 0.22 * middle + 0.12 * small);
  over(dab, SUNK, step(0.02, 0.45, black) * 0.75);
  over(dab, BLACK, step(0.25, 0.95, black + 0.35 * (middle - 0.5)) * 0.94);
  over(dab, DIRT, dirt * step(0.75 - 0.6 * dirt, 0.95 - 0.45 * dirt, clouds(x * 88, y * 88, z * 88, 45) + 0.25 * small));
  // Hollows stay wet, and what is stretched shines.
  dab.rough = 0.56 - 0.12 * tight - 0.2 * step(0.75, 0.35, dab.open) + 0.16 * (small - 0.5) + 0.2 * (middle - 0.5) + 0.15 * dirt;
}

/** A sore that dried: `deep` is how far inside of it a place lies, in metres. */
export function sore(dab: Dab, [x, y, z]: Vec3, deep: number, wide = 0.0032): void {
  const ragged = deep + 0.0016 * (cloud(x * 420, y * 420, z * 420, 51) - 0.5) + 0.0012 * (cloud(x * 900, y * 900, z * 900, 52) - 0.5);
  over(dab, RAW, step(-wide, 0.0002, ragged) * 0.62);
  const crust = step(-0.0004, 0.0005, ragged);
  over(dab, CRUST, crust * 0.92);
  dab.rough += crust * (0.34 + 0.3 * cloud(x * 260, y * 260, z * 260, 53) - dab.rough);
}
/** Blood that dried: thin and brown at its edges, almost black where it is thick. */
export function blood(dab: Dab, [x, y, z]: Vec3, thick: number): void {
  const uneven = thick + 0.34 * (cloud(x * 330, y * 330, z * 330, 55) - 0.5) * step(0, 0.3, thick);
  over(dab, THIN_BLOOD, step(0.08, 0.32, uneven) * 0.72);
  over(dab, OLD_BLOOD, step(0.34, 0.7, uneven) * 0.9);
  // It cracked while it dried, and only shines where it is still thick.
  dab.rough += step(0.12, 0.6, uneven) * (0.42 + 0.26 * cloud(x * 150, y * 150, z * 150, 56) - dab.rough);
}
/** How thick blood lies that ran down: most at the edges of its way, and in between only here and there. */
export function trail(inside: number, [x, y, z]: Vec3): number {
  const deep = inside + 0.0011 * (cloud(x * 230, y * 230, z * 230, 64) - 0.5);
  return step(-0.0004, 0.0003, deep) * (0.26 + 0.42 * step(0.0011, 0.0002, deep) + 0.6 * step(0.42, 0.7, cloud(x * 64, y * 64, z * 64, 66)));
}
/** Drops that flew: how far inside of the nearest one a place lies, in metres. At most one in every cell, and only in some of them. */
export function spatter(x: number, y: number, z: number, cell: number, seed: number, share: number): number {
  const [i, j, k] = [Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)];
  if (scatter(i, j, k, seed) / 4294967296 > share) return -cell;
  const n = scatter(i, j, k, seed + 1);
  const size = cell * (0.06 + 0.2 * ((n >>> 24) / 255) ** 2);
  const [u, v, w] = [n & 255, (n >>> 8) & 255, (n >>> 16) & 255].map((value) => size + (cell - 2 * size) * (value / 255)) as [number, number, number];
  return size - Math.hypot(x - i * cell - u, y - j * cell - v, z - k * cell - w);
}
const NAIL = color("#7b6d56");
const NAIL_BED = color("#3d2326");
/** Horn that went yellow, with ridges along it. The flesh below it is dead, and there is dirt below its end. */
export function nail(dab: Dab, [x, y, z]: Vec3, [along, across]: readonly [number, number]): void {
  const ridge = cloud(across * 3.4 + x * 90, along * 0.7 + y * 90, z * 90, 57);
  base(dab, NAIL);
  over(dab, NAIL_BED, 0.3 + 0.5 * step(0.35, 0.75, ridge) - 0.3 * step(0.55, 0.8, along));
  over(dab, DIRT, 0.85 * Math.max(step(0.22, 0.02, along), step(0.66, 1.02, Math.abs(across)), 0.8 * step(0.8, 1, along + 0.24 * (cloud(x * 900, y * 900, z * 900, 58) - 0.5))));
  times(dab, 0.72 + 0.46 * ridge);
  dab.rough = 0.36 + 0.24 * ridge;
}
/** Darker in the wrinkles. */
export const shaded = (dab: Dab, height: number) => times(dab, clamp(1 + height * 700, 0.5, 1.1));
