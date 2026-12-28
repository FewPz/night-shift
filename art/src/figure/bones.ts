// The bones inside the figure, and which of them every place of the clothes follows.
import { add, dot, subtract, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import type { Bone } from "../../../apps/web/src/game/figure/format";
import { beyondJoints, DIGITS, HAND, nearBall, nearDigits } from "./anatomy";
import { ARM, JOINTS, mirror } from "./body";
import { step } from "../noise";

const DIGIT_NAMES = ["thumb", "index", "middle", "ring", "little"] as const;
/** Three bones for every finger, of which the first one hangs on the hand: `index1R`, `index2R` and so on. */
const fingersOf = (side: "R" | "L") => DIGIT_NAMES.flatMap((name, digit) => DIGITS[digit]!.map(({ a }, i): [string, string, Vec3] =>
  [`${name}${i + 1}${side}`, i === 0 ? `hand${side}` : `${name}${i}${side}`, side === "R" ? a : mirror(a)]));
const HANGING: [name: string, parent: string, at: Vec3][] = [
  ["hips", "", JOINTS.hips], ["spine", "hips", JOINTS.spine], ["chest", "spine", JOINTS.chest], ["neck", "chest", JOINTS.neck], ["head", "neck", JOINTS.head],
  ["armR", "chest", JOINTS.shoulder], ["elbowR", "armR", JOINTS.elbow], ["handR", "elbowR", JOINTS.wrist],
  ["legR", "hips", JOINTS.hip], ["kneeR", "legR", JOINTS.knee], ["footR", "kneeR", JOINTS.ankle],
  ["armL", "chest", mirror(JOINTS.shoulder)], ["elbowL", "armL", mirror(JOINTS.elbow)], ["handL", "elbowL", mirror(JOINTS.wrist)],
  ["legL", "hips", mirror(JOINTS.hip)], ["kneeL", "legL", mirror(JOINTS.knee)], ["footL", "kneeL", mirror(JOINTS.ankle)],
  ["tie", "chest", [0.003, 1.408, -0.09]],
  ...fingersOf("R"), ...fingersOf("L"),
];
/** Puts a list of bones in order: every bone comes after the one that it hangs on. */
export function skeleton(hanging: readonly (readonly [name: string, parent: string, at: Vec3])[]): Bone[] {
  const numbers = new Map(hanging.map(([name], i) => [name, i]));
  return hanging.map(([name, parent, at]) => ({ name, parent: numbers.get(parent) ?? -1, at }));
}
export const BONES: Bone[] = skeleton(HANGING);
export type BoneName = "hips" | "spine" | "chest" | "neck" | "head" | "armR" | "elbowR" | "handR" | "legR" | "kneeR" | "footR" | "armL" | "legL" | "tie";

/** Up to four bones and how much a place follows each of them. */
export type Hold = readonly (readonly [bone: string, share: number])[];
export type Follow = (at: Vec3) => Hold;

export const only = (bone: string): Follow => () => [[bone, 1]];

/** How much the shoulder of the shirt goes along when the arm is raised. */
const shoulderShare = ([x, y]: Vec3) => 0.5 * step(0.125, 0.2, x) * step(1.27, 1.37, y);

export const trunk: Follow = (at) => {
  const [x, y] = at;
  const chest = step(1.08, 1.24, y);
  const above = Math.max(chest, step(0.98, 1.09, y));
  const arm = shoulderShare([Math.abs(x), y, at[2]]);
  return [["hips", 1 - above], ["spine", above - chest], ["chest", chest - arm], [x < 0 ? "armL" : "armR", arm]];
};

export const arm: Follow = (at) => {
  const down = dot(subtract(at, JOINTS.shoulder), ARM.upper);
  const own = Math.max(shoulderShare(at), step(-0.03, 0.08, down));
  const bent = step(-0.045, 0.045, dot(subtract(at, JOINTS.elbow), add(ARM.upper, ARM.fore)) / 2);
  return [["chest", 1 - own], ["armR", own * (1 - bent)], ["elbowR", own * bent]];
};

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

export const leg: Follow = ([x, y]) => {
  const swing = step(0.99, 0.835, y);
  // In the middle both legs pull equally, so that the seam between them stays closed.
  const mine = 0.5 + 0.5 * step(0, 0.05, x);
  const bent = step(0.56, 0.42, y);
  return bent > 0 ? [["legR", mine * (1 - bent)], ["kneeR", mine * bent], ["legL", 1 - mine]] : [["hips", 1 - swing], ["legR", swing * mine], ["legL", swing * (1 - mine)]];
};

export const neck: Follow = ([, y, z]) => {
  // Bends below the jaw, which runs down from the ears to the chin. Mouth and chin have to turn with the eyes, or the face is twisted.
  const head = step(1.475, 1.54, y + Math.max(-0.85 * z, 0.25 * z));
  const low = step(1.45, 1.41, y);
  return [["chest", low], ["neck", (1 - low) * (1 - head)], ["head", (1 - low) * head]];
};
