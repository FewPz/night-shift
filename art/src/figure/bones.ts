// The bones inside the figure, and which of them every place of the clothes follows.
import { add, dot, subtract, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import type { Bone } from "../../../apps/web/src/game/figure/format";
import { beyondJoints, DIGITS, HAND, nearBall, nearDigits } from "./anatomy";
import { ARM, JOINTS, mirror } from "./body";
import { clamp, step } from "../noise";

const DIGIT_NAMES = ["thumb", "index", "middle", "ring", "little"] as const;
/** Three bones for every finger, of which the first one hangs on the hand: `index1R`, `index2R` and so on. */
const fingersOf = (side: "R" | "L") => DIGIT_NAMES.flatMap((name, digit) => DIGITS[digit]!.map(({ a }, i): [string, string, Vec3] =>
  [`${name}${i + 1}${side}`, i === 0 ? `hand${side}` : `${name}${i}${side}`, side === "R" ? a : mirror(a)]));
/** Cloth does not follow an arm as sharply as its bones. The game lets these go half of the way with it, or all of it but without turning around it. */
const sleeveOf = (side: "R" | "L"): [string, string, Vec3][] => ([["armHalf", "chest", JOINTS.shoulder], ["armSwing", "chest", JOINTS.shoulder], ["elbowHalf", "arm", JOINTS.elbow], ["elbowSwing", "arm", JOINTS.elbow]] as const)
  .map(([name, parent, at]) => [name + side, parent === "arm" ? parent + side : parent, side === "R" ? at : mirror(at)]);
const HANGING: [name: string, parent: string, at: Vec3][] = [
  ["hips", "", JOINTS.hips], ["spine", "hips", JOINTS.spine], ["chest", "spine", JOINTS.chest], ["neck", "chest", JOINTS.neck], ["head", "neck", JOINTS.head],
  ["armR", "chest", JOINTS.shoulder], ["elbowR", "armR", JOINTS.elbow], ["handR", "elbowR", JOINTS.wrist],
  ["legR", "hips", JOINTS.hip], ["kneeR", "legR", JOINTS.knee], ["footR", "kneeR", JOINTS.ankle],
  ["armL", "chest", mirror(JOINTS.shoulder)], ["elbowL", "armL", mirror(JOINTS.elbow)], ["handL", "elbowL", mirror(JOINTS.wrist)],
  ["legL", "hips", mirror(JOINTS.hip)], ["kneeL", "legL", mirror(JOINTS.knee)], ["footL", "kneeL", mirror(JOINTS.ankle)],
  ["tie", "chest", [0.003, 1.408, -0.09]],
  ...fingersOf("R"), ...fingersOf("L"), ...sleeveOf("R"), ...sleeveOf("L"),
];
/** Puts a list of bones in order: every bone comes after the one that it hangs on. */
export function skeleton(hanging: readonly (readonly [name: string, parent: string, at: Vec3])[]): Bone[] {
  const numbers = new Map(hanging.map(([name], i) => [name, i]));
  return hanging.map(([name, parent, at]) => ({ name, parent: numbers.get(parent) ?? -1, at }));
}
/** The bones of everybody, and behind them those that only the second student has. */
export const studentBones = (more: typeof HANGING): Bone[] => skeleton([...HANGING, ...more]).map((bone, i) => (i < HANGING.length ? bone : { ...bone, look: "skirt" }));
export type BoneName = "hips" | "spine" | "chest" | "neck" | "head" | "armR" | "elbowR" | "handR" | "legR" | "kneeR" | "footR" | "armL" | "legL" | "tie";

/** Up to four bones and how much a place follows each of them. */
export type Hold = readonly (readonly [bone: string, share: number])[];
export type Follow = (at: Vec3) => Hold;

export const only = (bone: string): Follow => () => [[bone, 1]];

/** What shirt and sleeve follow, which meet at a `seam` around the right arm. */
export function sewnAt(seam: readonly Vec3[]): { trunk: Follow; arm: Follow } {
  const toSeam = (at: Vec3) => Math.min(...seam.map((place) => Math.hypot(...subtract(at, place))));
  // Below the arm the seam is far away from the joint, and would swing out too far.
  const along = (y: number) => 0.7 + 0.25 * step(1.24, 1.37, y);
  return {
    trunk: ([x, y, z]) => {
      const chest = step(1.08, 1.24, y);
      const above = Math.max(chest, step(0.98, 1.09, y));
      const pulled = along(y) * step(0.16 - 0.08 * step(1.22, 1.32, y), 0, toSeam([Math.abs(x), y, z]));
      return [["hips", (1 - above) * (1 - pulled)], ["spine", (above - chest) * (1 - pulled)], ["chest", chest * (1 - pulled)], [x < 0 ? "armHalfL" : "armHalfR", pulled]];
    },
    arm: (at) => {
      const free = step(0, 0.11, toSeam(at));
      const turned = step(0.04, 0.2, dot(subtract(at, JOINTS.shoulder), ARM.upper));
      const beyond = dot(subtract(at, JOINTS.elbow), add(ARM.upper, ARM.fore)) / 2;
      const [half, bent] = [step(-0.09, 0.02, beyond), step(-0.02, 0.09, beyond)];
      const twisted = clamp((dot(subtract(at, JOINTS.elbow), ARM.fore) - 0.02) / 0.17);
      return [
        ["chest", (1 - free) * (1 - along(at[1]))], ["armHalfR", (1 - free) * along(at[1])], ["armSwingR", free * (1 - turned)],
        ["armR", free * turned * (1 - half)], ["elbowHalfR", half - bent], ["elbowSwingR", bent * (1 - twisted)], ["elbowR", bent * twisted],
      ];
    },
  };
}

/** The hand, from the forearm to the tips of the fingers. Beside each other these are too close to tell whose skin it is, unless `digit` says so. */
export const fingers = (at: Vec3, digit?: number): Hold => {
  const own = step(-0.03, 0.012, dot(subtract(at, JOINTS.wrist), HAND.down));
  const hold: [bone: string, share: number][] = [["elbowR", 1 - own]];
  let left = own;
  const beyond = DIGITS.map((_, digit) => beyondJoints(at, digit));
  /** Lets a digit pull with so much of its strength at its first joint, and with all of it at the others. */
  const follow = (one: number, first: number, others: number) => {
    const second = Math.min(first, others * step(-0.007, 0.007, beyond[one]![1]!));
    const third = Math.min(second, others * step(-0.006, 0.006, beyond[one]![2]!));
    const name = DIGIT_NAMES[one]!;
    hold.push([`${name}1R`, first - second], [`${name}2R`, second - third], [`${name}3R`, third]);
    left -= first;
  };
  const [toThumb, ...near] = nearDigits(at).map((far, one) => (digit === undefined ? far : one === digit ? 0 : 1));
  // The ball of the thumb goes along with it, and the skin beside that a little.
  const thumb = own * step(0.005, 0.001, toThumb!);
  const ball = own * step(0.024, 0.002, nearBall(at)) * step(-0.008, 0.02, beyond[0]![0]!);
  follow(0, Math.max(ball, thumb * step(-0.007, 0.007, beyond[0]![1]!)), thumb);
  // Skin between two knuckles belongs to both, and further out every finger has only its own.
  const least = Math.min(...near);
  const reach = 0.0008 + 0.011 * step(0.016, 0.008, beyond[near.indexOf(least) + 1]![0]!);
  const pulls = near.map((far) => Math.max(0, 1 - (far - least) / reach) ** 2);
  const all = pulls.reduce((sum, pull) => sum + pull);
  pulls.forEach((pull, i) => follow(i + 1, Math.min(left, (pull / all) * step(-0.012, 0.012, beyond[i + 1]![0]!)), pull / all));
  return [["handR", left], ...hold];
};

export const leg: Follow = ([x, y, z]) => {
  // What somebody sits on stays behind when the leg goes forwards.
  const behind = step(-0.03, 0.08, z);
  // The seam in the middle stays with the hips, down to where the legs part, so that it never opens.
  const seam = step(0.055, 0, x) * step(0.755, 0.835, y);
  const own = step(0.97 - 0.02 * behind, 0.85 - 0.1 * behind, y) * (1 - seam);
  const bent = step(0.56, 0.42, y);
  return [["hips", 1 - own], ["legR", own * (1 - bent)], ["kneeR", own * bent]];
};

export const neck: Follow = ([, y, z]) => {
  // Bends below the jaw, which runs down from the ears to the chin. Mouth and chin have to turn with the eyes, or the face is twisted.
  const head = step(1.475, 1.54, y + Math.max(-0.85 * z, 0.25 * z));
  const low = step(1.45, 1.41, y);
  return [["chest", low], ["neck", (1 - low) * (1 - head)], ["head", (1 - low) * head]];
};
