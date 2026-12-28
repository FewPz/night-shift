// The body that the clothes hang on: where its joints are, and how thick it is there. It stands
// on y = 0 and looks to -z, with its arms a little away from it.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";

/** A joint of the right side. The left one is its mirror image. */
const shoulder: Vec3 = [0.172, 1.372, 0.012];
const upperArm = unit([0.276, -0.958, -0.05]);
const elbow = add(shoulder, upperArm, 0.285);
const forearm = unit([0.215, -0.955, -0.2]);
const wrist = add(elbow, forearm, 0.255);
export const JOINTS = {
  hips: [0, 0.93, 0] as Vec3,
  spine: [0, 1.06, 0.01] as Vec3,
  chest: [0, 1.22, 0.012] as Vec3,
  neck: [0, 1.455, 0.018] as Vec3,
  head: [0, 1.535, 0.004] as Vec3,
  shoulder,
  elbow,
  wrist,
  hip: [0.084, 0.915, 0] as Vec3,
  knee: [0.095, 0.488, -0.008] as Vec3,
  ankle: [0.101, 0.088, 0.02] as Vec3,
  toes: [0.106, 0.03, -0.09] as Vec3,
};
export const ARM = { upper: upperArm, fore: forearm };

const hinge = unit(cross(upperArm, forearm));
/** Turns a direction around the elbow, as somebody bends it. */
export const bent = (v: Vec3, angle: number): Vec3 => add(add(scale(v, Math.cos(angle)), cross(hinge, v), Math.sin(angle)), hinge, dot(hinge, v) * (1 - Math.cos(angle)));
export const ELBOW = {
  at: elbow,
  /** How far the arm is bent when its sleeve has all of its folds, in radians. */
  most: 1.9,
  turn: (angle: number) => (at: Vec3): Vec3 => add(elbow, bent(subtract(at, elbow), angle)),
};

/** Something round with a thickness at both of its ends. */
export interface Cone {
  a: Vec3;
  b: Vec3;
  ra: number;
  rb: number;
}
const cone = (a: Vec3, b: Vec3, ra: number, rb: number): Cone => ({ a, b, ra, rb });
const flip = ({ a, b, ra, rb }: Cone): Cone => ({ a: [-a[0], a[1], a[2]], b: [-b[0], b[1], b[2]], ra, rb });
export const both = (cones: readonly Cone[]): Cone[] => cones.flatMap((one) => [one, flip(one)]);

export const TORSO: readonly Cone[] = [
  ...both([
    // From the neck over the shoulder.
    cone([0.028, 1.44, 0.02], [0.155, 1.382, 0.014], 0.045, 0.042),
    // Shoulder blade, chest and the side below the arm.
    cone([0.07, 1.33, 0.05], [0.075, 1.22, 0.045], 0.062, 0.06),
    cone([0.072, 1.31, -0.025], [0.07, 1.235, -0.035], 0.068, 0.07),
    cone([0.098, 1.3, 0.01], [0.082, 1.15, 0.006], 0.062, 0.06),
    cone([0.066, 1.15, 0.006], [0.062, 1.05, 0.002], 0.074, 0.072),
    cone([0.062, 1.05, 0.002], [0.07, 0.95, 0.006], 0.074, 0.08),
  ]),
  cone([0, 1.16, -0.018], [0, 1.02, -0.016], 0.078, 0.082),
  cone([0, 1.2, 0.02], [0, 1.02, 0.012], 0.075, 0.08),
  cone([0, 1.44, 0.022], [0, 1.56, 0.0], 0.054, 0.052),
];

/** The right arm in its sleeve, without the hand. */
export const SLEEVE_ARM: readonly Cone[] = [
  cone(add(shoulder, [-0.006, -0.004, 0]), add(shoulder, upperArm, 0.09), 0.051, 0.045),
  cone(add(shoulder, upperArm, 0.09), add(shoulder, upperArm, 0.2), 0.045, 0.041),
  cone(add(shoulder, upperArm, 0.2), elbow, 0.041, 0.036),
  cone(elbow, add(elbow, forearm, 0.07), 0.037, 0.04),
  cone(add(elbow, forearm, 0.07), add(elbow, forearm, 0.17), 0.04, 0.032),
  cone(add(elbow, forearm, 0.17), wrist, 0.032, 0.026),
];

const { knee, ankle } = JOINTS;
/** The right leg, with its half of the hips and the top of the shoe. */
export const LEG: readonly Cone[] = [
  cone([0.066, 1.0, 0.004], [0.076, 0.9, 0.006], 0.082, 0.087),
  cone([0.072, 0.9, 0.045], [0.076, 0.84, 0.042], 0.077, 0.072),
  cone([0.076, 0.9, 0.004], [0.088, 0.7, 0], 0.084, 0.07),
  cone([0.088, 0.7, 0], add(knee, [0, 0.03, 0]), 0.07, 0.053),
  cone(add(knee, [0, 0.03, 0]), add(knee, [0, -0.05, 0.006]), 0.053, 0.049),
  cone([0.097, 0.42, 0.016], [0.1, 0.3, 0.02], 0.05, 0.047),
  cone([0.1, 0.3, 0.02], ankle, 0.047, 0.036),
  cone(add(ankle, [0, -0.015, 0]), [0.105, 0.045, -0.085], 0.042, 0.036),
  cone(add(ankle, [0, -0.02, 0.012]), [0.101, 0.03, 0.04], 0.04, 0.034),
];

/** Pushes points out of a body, to stay a little away from its skin. */
export function pusher(cones: readonly Cone[], away: number, floor = Number.NEGATIVE_INFINITY): (at: Float32Array, i: number) => boolean {
  // Start, line, one over its square, thickness at its start and how that changes.
  const parts = Float64Array.from(cones.flatMap(({ a, b, ra, rb }) => {
    const line = subtract(b, a);
    return [...a, ...line, 1 / dot(line, line), ra + away, rb - ra];
  }));
  return (at, i) => {
    let touched = false;
    const k = i * 3;
    let px = at[k]!;
    let py = at[k + 1]!;
    let pz = at[k + 2]!;
    for (let n = 0; n < parts.length; n += 9) {
      const x = px - parts[n]!;
      const y = py - parts[n + 1]!;
      const z = pz - parts[n + 2]!;
      const lx = parts[n + 3]!;
      const ly = parts[n + 4]!;
      const lz = parts[n + 5]!;
      const t = Math.min(1, Math.max(0, (x * lx + y * ly + z * lz) * parts[n + 6]!));
      const dx = x - lx * t;
      const dy = y - ly * t;
      const dz = z - lz * t;
      const r = parts[n + 7]! + parts[n + 8]! * t;
      const far = dx * dx + dy * dy + dz * dz;
      if (far >= r * r || far < 1e-10) continue;
      const out = r / Math.sqrt(far) - 1;
      px += dx * out;
      py += dy * out;
      pz += dz * out;
      touched = true;
    }
    if (py < floor) {
      py = floor;
      touched = true;
    }
    if (touched) {
      at[k] = px;
      at[k + 1] = py;
      at[k + 2] = pz;
    }
    return touched;
  };
}

/** The point on the axis of a limb after so many metres. */
export const onArm = (metres: number): Vec3 => (metres < 0.285 ? add(shoulder, upperArm, metres) : add(elbow, forearm, metres - 0.285));
export const mirror = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
export const middle = (a: Vec3, b: Vec3, t = 0.5): Vec3 => add(scale(a, 1 - t), b, t);
