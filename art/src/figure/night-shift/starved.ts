// What the wet gown clings to: the body, with the bones that stand out on somebody who starved.
import { add, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { step } from "../../noise";
import type { Cone } from "../body";
import { blend, type Distance, limb } from "../solid";
import { ARMS, CLAW, FIST, LEGS, TORSO } from "./body";

const cone = (a: Vec3, b: Vec3, ra: number, rb: number): Cone => ({ a, b, ra, rb });
const both = (cones: readonly Cone[]): Cone[] => cones.flatMap((one) => [one, cone([-one.a[0], one.a[1], one.a[2]], [-one.b[0], one.b[1], one.b[2]], one.ra, one.rb)]);

/** Belly and back between the two halves of the body. */
const MIDDLE: readonly Cone[] = [
  cone([0, 1.41, 0.02], [0, 1.31, 0.066], 0.052, 0.07),
  cone([0, 1.31, 0.066], [0, 1.16, 0.075], 0.07, 0.056),
  cone([0, 1.16, 0.075], [0, 0.96, 0.05], 0.056, 0.074),
];
/** The shoulder blades have come away from the ribs like wings, and the edges of the hips stand out. */
const BONES: readonly Cone[] = [
  ...both([
    cone([0.06, 1.392, 0.103], [0.076, 1.268, 0.15], 0.01, 0.0125),
    cone([0.076, 1.268, 0.15], [0.15, 1.375, 0.02], 0.0125, 0.012),
    cone([0.057, 1.372, 0.116], [0.166, 1.41, -0.02], 0.0095, 0.011),
    cone([0.112, 1.046, -0.014], [0.139, 1.078, 0.04], 0.013, 0.012),
    cone([0.139, 1.078, 0.04], [0.095, 1.082, 0.112], 0.012, 0.01),
    cone([0.014, 1.41, -0.066], [0.15, 1.428, -0.05], 0.0095, 0.0105),
  ]),
  // The breastbone.
  cone([0, 1.4, -0.052], [0, 1.27, -0.028], 0.013, 0.012),
];
/** The knobs of the spine, from the neck to the waist. Each of them is a little off the line. */
const SPINE: readonly Vec3[] = [
  [0.001, 1.484, 0.012], [-0.001, 1.462, 0.04], [0.002, 1.436, 0.066], [0, 1.407, 0.091], [-0.002, 1.377, 0.111], [0.001, 1.346, 0.127], [0.002, 1.315, 0.137],
  [-0.001, 1.283, 0.141], [0.001, 1.251, 0.14], [0.002, 1.219, 0.137], [-0.001, 1.187, 0.133], [0, 1.155, 0.13], [0.001, 1.09, 0.127],
];

const nearest = (cones: readonly Cone[], x: number, y: number, z: number, soft: number, from = 1): number => {
  let far = from;
  for (const { a, b, ra, rb } of cones) far = blend(far, limb(x, y, z, a, b, ra, rb), soft);
  return far;
};
/** Ribs run down from the spine to the front. */
function ribs(x: number, y: number, z: number): number {
  const here = step(1.16, 1.2, y) * step(1.43, 1.39, y) * step(0.01, 0.03, Math.abs(x));
  return here === 0 ? 0 : 0.0048 * here * (0.5 + 0.5 * Math.cos(((y - 0.55 * z) / 0.031) * 2 * Math.PI)) ** 1.6;
}
const torso: Distance = (x, y, z) => {
  const flesh = nearest(MIDDLE, x, y, z, 0.03, nearest(TORSO, x, y, z, 0.012));
  if (flesh > 0.06) return flesh;
  let far = nearest(BONES, x, y, z, 0.012, flesh) - ribs(x, y, z);
  for (const at of SPINE) far = blend(far, Math.hypot(x - at[0], y - at[1], z - at[2]) - 0.0115, 0.01);
  return far;
};
const HANDS: readonly Cone[] = [cone(FIST.wrist, add(FIST.wrist, FIST.down, 0.15), 0.042, 0.046), cone(CLAW.wrist, add(CLAW.wrist, CLAW.down, 0.12), 0.036, 0.036)];

/** For the coat, which hangs between the arms and leaves some room for their sleeves. */
export const underCoat: Distance = (x, y, z) => {
  const legs = nearest(LEGS, x, y, z, 0.01);
  return Math.min(blend(torso(x, y, z), legs, 0.02), nearest([...ARMS, ...HANDS], x, y, z, 0.01) - 0.01);
};
/** For the sleeves, which hang beside the coat. */
export const underSleeves: Distance = (x, y, z) => Math.min(nearest(ARMS, x, y, z, 0.012), torso(x, y, z) - 0.012);

const SHOULDERS: readonly Cone[] = [...TORSO.slice(-3, -1), ...ARMS.filter((_, i) => i % 2 === 0)];
/** Moves a place out of the shoulders until there is a gap. */
export function besideShoulders(at: Vec3, gap: number): Vec3 {
  let place = at;
  for (let turn = 0; turn < 4; turn++) {
    const far = (moved: Vec3) => nearest(SHOULDERS, ...moved, 0.02);
    const missing = gap - far(place);
    if (missing <= 0) break;
    const here = far(place);
    place = add(place, unit([0, 1, 2].map((k) => far(place.map((value, n) => value + (n === k ? 0.001 : 0)) as unknown as Vec3) - here) as unknown as Vec3), missing);
  }
  return place;
}

/** The distances to a shape in a box of space, ready to be read. */
export interface Field {
  /** Distance to the surface, and the way out of it. */
  far: number;
  x: number;
  y: number;
  z: number;
  /** Looks at a place, and leaves what it finds in the numbers above. */
  look(x: number, y: number, z: number): void;
}

const CELL = 0.005;
export function measured(shape: Distance, low: Vec3, high: Vec3): Field {
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((high[k]! - low[k]!) / CELL) + 1) as [number, number, number];
  const values = new Float32Array(nx * ny * nz);
  const block = 6;
  const reach = block * CELL * 1.15;
  for (let bz = 0; bz < nz; bz += block) {
    for (let by = 0; by < ny; by += block) {
      for (let bx = 0; bx < nx; bx += block) {
        const place = (n: number, k: number) => low[k]! + n * CELL;
        const middle = shape(place(bx + block / 2, 0), place(by + block / 2, 1), place(bz + block / 2, 2));
        for (let k = bz; k < Math.min(nz, bz + block); k++) {
          for (let j = by; j < Math.min(ny, by + block); j++) {
            for (let i = bx; i < Math.min(nx, bx + block); i++) values[(k * ny + j) * nx + i] = Math.abs(middle) > reach ? middle : shape(place(i, 0), place(j, 1), place(k, 2));
          }
        }
      }
    }
  }
  const field: Field = {
    far: 1, x: 0, y: 0, z: 0,
    look: (px, py, pz) => {
      // Plain numbers only: this runs millions of times.
      const gx = Math.min(nx - 1.001, Math.max(0, (px - low[0]) / CELL));
      const gy = Math.min(ny - 1.001, Math.max(0, (py - low[1]) / CELL));
      const gz = Math.min(nz - 1.001, Math.max(0, (pz - low[2]) / CELL));
      const i = Math.floor(gx);
      const j = Math.floor(gy);
      const k = Math.floor(gz);
      const fx = gx - i;
      const fy = gy - j;
      const fz = gz - k;
      const at = (k * ny + j) * nx + i;
      const up = at + nx * ny;
      const a = values[at]!;
      const c = values[at + nx]!;
      const e = values[up]!;
      const g = values[up + nx]!;
      // Between eight places, and how that changes to every side.
      const ab = values[at + 1]! - a;
      const cd = values[at + nx + 1]! - c;
      const ef = values[up + 1]! - e;
      const gh = values[up + nx + 1]! - g;
      const low0 = a + ab * fx;
      const low1 = c + cd * fx;
      const top0 = e + ef * fx;
      const top1 = g + gh * fx;
      const near = low0 + (low1 - low0) * fy;
      const away = top0 + (top1 - top0) * fy;
      const sx = (ab * (1 - fy) + cd * fy) * (1 - fz) + (ef * (1 - fy) + gh * fy) * fz;
      const sy = (low1 - low0) * (1 - fz) + (top1 - top0) * fz;
      const sz = away - near;
      const long = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
      field.far = near + (away - near) * fz;
      field.x = sx / long;
      field.y = sy / long;
      field.z = sz / long;
    },
  };
  return field;
}
