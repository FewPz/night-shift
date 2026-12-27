// The bones of the ghost, and which of them its parts follow.
import { add, dot, subtract, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { type Follow, type Hold, skeleton } from "../bones";
import { step } from "../../noise";
import { FACING, GRIP, JOINTS, LEFT, RIGHT, SKULL } from "./body";

const other = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
/** Bones one below the other: `name1`, `name2` and so on. */
const chain = (name: string, parent: string, points: readonly Vec3[]): [string, string, Vec3][] =>
  points.map((at, i) => [`${name}${i + 1}`, i === 0 ? parent : `${name}${i}`, at]);

export const BONES = skeleton([
  ["hips", "", JOINTS.hips], ["spine", "hips", JOINTS.spine], ["chest", "spine", JOINTS.chest], ["neck", "chest", JOINTS.neck], ["head", "neck", JOINTS.head],
  ["armR", "chest", RIGHT.shoulder], ["elbowR", "armR", RIGHT.elbow], ["handR", "elbowR", RIGHT.wrist],
  // The weapon turns around the middle of the fist.
  ["weapon", "handR", GRIP.middle],
  ["armL", "chest", LEFT.shoulder], ["elbowL", "armL", LEFT.elbow], ["handL", "elbowL", LEFT.wrist],
  ["legR", "hips", JOINTS.hip], ["kneeR", "legR", JOINTS.knee], ["footR", "kneeR", JOINTS.ankle],
  ["legL", "hips", other(JOINTS.hip)], ["kneeL", "legL", other(JOINTS.knee)], ["footL", "kneeL", other(JOINTS.ankle)],
  // Fingers of the open hand, which close all together.
  ["fingersL", "handL", add(LEFT.wrist, LEFT.fore, 0.095)],
  // The gown below the hips, in front and behind.
  ["hemFront", "hips", [0, 0.9, -0.05]], ["hemBack", "hips", [0, 0.9, 0.15]],
  // The card on the lanyard, and the plug that dangles from the wrist with the weapon.
  ["card", "chest", [0.02, 1.27, -0.11]],
  ["plug", "elbowR", add(RIGHT.wrist, [0.02, 0.05, 0.01])],
  // Hair in four parts: at the back, at both sides and in front of the screen.
  ...chain("hairBack", "head", [add(SKULL, [0, 0.03, 0.08]), add(SKULL, [0, -0.13, 0.125])]),
  ...chain("hairRight", "head", [add(SKULL, [0.08, 0.02, -0.01]), add(SKULL, [0.1, -0.15, -0.02])]),
  ...chain("hairLeft", "head", [add(SKULL, [-0.08, 0.02, -0.01]), add(SKULL, [-0.1, -0.15, -0.02])]),
  ...chain("hairFront", "head", [add(add(SKULL, FACING, 0.07), [0, 0.08, 0]), add(add(SKULL, FACING, 0.1), [0, -0.08, 0])]),
  // Two bundles of cables that hang from the back and trail behind on the floor.
  ...chain("trailRight", "hips", [[0.1, 1.04, 0.16], [0.13, 0.62, 0.23], [0.15, 0.16, 0.33], [0.2, 0.012, 0.6], [0.14, 0.012, 0.92]]),
  ...chain("trailLeft", "hips", [[-0.11, 1.01, 0.16], [-0.14, 0.58, 0.24], [-0.17, 0.13, 0.35], [-0.2, 0.012, 0.64], [-0.3, 0.012, 1.02]]),
]);

/** Along the back: hips, spine and chest. */
export const back: Follow = ([, y]) => {
  const chest = step(1.15, 1.32, y);
  const above = Math.max(chest, step(1.04, 1.16, y));
  return [["hips", 1 - above], ["spine", above - chest], ["chest", chest]];
};
/** Down an arm, from the chest to the forearm. */
export const armOf = (side: "R" | "L"): Follow => (at) => {
  const { shoulder, upper, elbow, fore } = side === "R" ? RIGHT : LEFT;
  const own = step(-0.03, 0.08, dot(subtract(at, shoulder), upper));
  const bent = step(-0.045, 0.045, dot(subtract(at, elbow), add(upper, fore)) / 2);
  return [["chest", 1 - own], [`arm${side}`, own * (1 - bent)], [`elbow${side}`, own * bent]] satisfies Hold;
};
