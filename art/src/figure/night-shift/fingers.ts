// Fingers and toes of the ghost, with their nails.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Distance } from "../solid";
import { between, bunch, type Bunch, chain, stick } from "./flesh";

export interface Finger {
  /** From the knuckle to the middle of the tip, and how thick it is there. */
  joints: readonly Vec3[];
  thick: readonly number[];
  /** How much thinner it is between the joints. */
  waist: number;
  /** Out of its back at the nail. */
  back: Vec3;
  /** Half the width of the nail, and how far it stands out beyond the tip. Broken ones end in steps. */
  nail: { half: number; beyond: number; seed: number };
}
/** Across the end of a finger. */
const sideOf = ({ joints, back }: Finger) => unit(cross(subtract(joints.at(-1)!, joints.at(-2)!), back));
/** Only skin and bone: every joint is thicker than what lies between, and wider than it is high. */
export function fingerOf(finger: Finger): Bunch {
  const { joints, thick, waist } = finger;
  const side = sideOf(finger);
  const bones = joints.slice(1).flatMap((b, i) => {
    const [a, ra, rb] = [joints[i]!, thick[i]!, thick[i + 1]!];
    const last = i === joints.length - 2;
    return [[between(a, b, 0.5), ((ra + rb) / 2) * (last ? 0.5 + waist / 2 : waist)], [b, rb * (last ? 1 : 0.94)]] as const;
  });
  const knobs = joints.slice(1).map((joint, i) => {
    const across = thick[i + 1]! * (i === joints.length - 2 ? 0.1 : 0.22);
    return stick(add(joint, side, -across), thick[i + 1]! * 0.93, add(joint, side, across), thick[i + 1]! * 0.93);
  });
  return bunch([chain([joints[0]!, thick[0]!], ...bones), ...knobs], 0.003);
}
/** Metres that are left from a place to the end of its finger, or 1 on the rest of the hand. */
export const leftOf = (fingers: readonly Finger[]): Distance => (x, y, z) => {
  let [nearest, left] = [0.005, 1];
  for (const { joints, thick } of fingers) {
    let beyond = 0;
    for (let i = joints.length - 1; i > 0; i--) {
      const [a, b] = [joints[i]!, joints[i - 1]!];
      const [lx, ly, lz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
      const long = Math.sqrt(lx * lx + ly * ly + lz * lz);
      const t = Math.min(1, Math.max(0, (px * lx + py * ly + pz * lz) / (long * long)));
      const far = Math.sqrt((px - lx * t) ** 2 + (py - ly * t) ** 2 + (pz - lz * t) ** 2) - thick[i]! - (thick[i - 1]! - thick[i]!) * t;
      if (far < nearest) [nearest, left] = [far, beyond + t * long];
      beyond += long;
    }
  }
  return left;
};
/** The joints between the first and the last one: along their bones, and out of the back of the finger. */
function bendsOf(finger: Finger): { joint: Vec3; bone: Vec3; out: Vec3; r: number }[] {
  const { joints, thick, back } = finger;
  const side = sideOf(finger);
  const last = unit(subtract(joints.at(-1)!, joints.at(-2)!));
  const sign = Math.sign(dot(cross(side, last), back));
  return joints.slice(1, -1).map((joint, i) => {
    const bone = unit(add(unit(subtract(joint, joints[i]!)), unit(subtract(joints[i + 2]!, joint))));
    return { joint, bone, out: scale(cross(side, bone), sign), r: thick[i + 1]! };
  });
}
/** Where bones press against the skin from inside, at the back of the hand and of every joint, from 0 to 1. */
export function bonyAt(fingers: readonly Finger[]): Distance {
  const places = fingers.flatMap((finger) => [{ joint: finger.joints[0]!, out: [0, 0, -1] as Vec3, r: finger.thick[0]! }, ...bendsOf(finger)]);
  return (x, y, z) => {
    let most = 0;
    for (let i = 0; i < places.length; i++) {
      const { joint, out, r } = places[i]!;
      const px = x - joint[0];
      const py = y - joint[1];
      const pz = z - joint[2];
      const near = (1.9 - Math.sqrt(px * px + py * py + pz * pz) / r) / 0.75;
      if (near <= 0) continue;
      const above = (px * out[0] + py * out[1] + pz * out[2]) / r;
      most = Math.max(most, Math.min(1, near) * Math.min(1, Math.max(0, above * 1.7 - 0.4)));
    }
    return most;
  };
}
/** Skin that has more room than it needs above every joint when a finger is stretched, and folds inside where it is bent: how high the skin lies there. */
export function creasesOf(finger: Finger): Distance {
  const { seed } = finger.nail;
  const side = sideOf(finger);
  const bends = bendsOf(finger);
  return (x, y, z) => {
    let height = 0;
    for (let i = 0; i < bends.length; i++) {
      const { joint, bone, out, r } = bends[i]!;
      const px = x - joint[0];
      const py = y - joint[1];
      const pz = z - joint[2];
      if (px * px + py * py + pz * pz > 0.0004) continue;
      const along = px * bone[0] + py * bone[1] + pz * bone[2];
      const above = (px * out[0] + py * out[1] + pz * out[2]) / r;
      const aside = px * side[0] + py * side[1] + pz * side[2];
      const wave = along + 0.0006 * Math.sin(aside * 420 + seed) + 0.0003 * Math.sin(aside * 1150 + seed * 3);
      // None of them reaches all the way across.
      const broken = 0.5 + 0.5 * Math.sin(aside * 640 + along * 1300 + seed * 5);
      const folds = Math.max(0, Math.cos((wave * 2 * Math.PI) / 0.0031)) ** 3 * Math.exp(-((along / 0.0058) ** 2)) * (0.3 + 0.7 * broken);
      height -= 0.00034 * folds * Math.min(1, Math.max(0, above * 1.6 - 0.35));
      height -= 0.0004 * Math.exp(-(((wave - 0.0004) / 0.0011) ** 2)) * Math.min(1, Math.max(0, -above * 1.6 - 0.2));
    }
    return height;
  };
}
/** The end of a finger as its nail sees it: how far beyond the tip, how far aside and how high above the bone a place is. */
function frameOf({ joints, thick, back, nail }: Finger) {
  const tip = joints.at(-1)!;
  const along = unit(subtract(tip, joints.at(-2)!));
  const up = unit(add(back, along, -dot(back, along)));
  const side = unit(cross(along, up));
  return { tip, along, side, up, end: thick.at(-1)! * 0.75 + nail.beyond };
}
/** A plate that is bent around the end of the finger. */
export function nailOf(finger: Finger): Distance {
  const { joints, thick, waist, nail: { half, seed } } = finger;
  const { tip, along, side, up, end } = frameOf(finger);
  const r = thick.at(-1)!;
  // The flesh below it changes its thickness up to the middle of the bone.
  const slope = (((r + thick.at(-2)!) / 2) * (0.5 + waist / 2) - r) / (Math.hypot(...subtract(tip, joints.at(-2)!)) / 2);
  return (px, py, pz) => {
    const x = px - tip[0];
    const y = py - tip[1];
    const z = pz - tip[2];
    const far = Math.sqrt(x * x + y * y + z * z);
    if (far > 0.024) return far - 0.018;
    const l = x * along[0] + y * along[1] + z * along[2];
    const w = x * side[0] + y * side[1] + z * side[2];
    // It bends down towards its end.
    const height = x * up[0] + y * up[1] + z * up[2] + 14 * Math.max(0, l) ** 2;
    const broken = end + 0.0007 * Math.sin(w * 2300 + seed) + (w * Math.sin(seed * 7) > 0.0009 ? -0.0017 : 0);
    // Most of it is sunk into the flesh.
    const plate = Math.abs(Math.sqrt(w * w * 0.81 + height * height) - r - slope * Math.max(0, -l) + 0.0002) - 0.0007;
    return Math.max(plate, Math.abs(w) - half * (1 - 14 * Math.max(0, l)), l - broken, -l - half * 1.9 + 45 * w * w, 0.0012 - height);
  };
}
/** For the painter: how far along the nearest nail a place is, from its root to its end, and how far across it, from -1 to 1. */
export function onNail(fingers: readonly Finger[]): (x: number, y: number, z: number) => readonly [along: number, across: number] {
  const nails = fingers.map((finger) => ({ ...frameOf(finger), half: finger.nail.half }));
  return (x, y, z) => {
    const { tip, along, side, end, half } = nails.reduce((best, one) => (Math.hypot(x - one.tip[0], y - one.tip[1], z - one.tip[2]) < Math.hypot(x - best.tip[0], y - best.tip[1], z - best.tip[2]) ? one : best));
    const from: Vec3 = [x - tip[0], y - tip[1], z - tip[2]];
    return [(dot(from, along) + half * 1.9) / (end + half * 1.9), dot(from, side) / half];
  };
}
