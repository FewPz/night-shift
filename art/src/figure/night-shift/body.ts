// The body of the ghost "Night Shift" (เวรดึก): where its joints are and how thick it is there. It stands on y = 0,
// looks to -z and is bent forward for good, so nothing here is a mirror image of the other side except the legs.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Cone } from "../body";

/** Along the bent back, from the hips to where the skull sits on the neck. */
const hips: Vec3 = [0, 0.995, 0.05];
const spine: Vec3 = [0, 1.125, 0.078];
const chest: Vec3 = [0, 1.28, 0.075];
const neck: Vec3 = [0, 1.458, -0.045];
const head: Vec3 = [0, 1.508, -0.145];

/** An arm that is far too long. `upper` and `fore` are the ways of its two halves. */
interface Arm {
  shoulder: Vec3;
  upper: Vec3;
  elbow: Vec3;
  fore: Vec3;
  wrist: Vec3;
}
const UPPER = 0.34;
const FORE = 0.33;
const arm = (shoulder: Vec3, upper: Vec3, fore: Vec3): Arm => {
  const elbow = add(shoulder, unit(upper), UPPER);
  return { shoulder, upper: unit(upper), elbow, fore: unit(fore), wrist: add(elbow, unit(fore), FORE) };
};
/** Holds the weapon low beside the body. */
export const RIGHT = arm([0.172, 1.392, -0.045], [0.21, -0.97, 0.1], [0.05, -0.965, -0.26]);
/** Hangs down and reaches for something. */
export const LEFT = arm([-0.17, 1.375, -0.07], [-0.18, -0.978, 0.02], [-0.03, -0.93, -0.36]);

export const JOINTS = {
  hips, spine, chest, neck, head,
  /** Of the right leg, and mirrored for the left one. */
  hip: [0.088, 0.975, 0.05] as Vec3,
  knee: [0.105, 0.535, -0.04] as Vec3,
  ankle: [0.11, 0.09, 0.045] as Vec3,
  toes: [0.12, 0.018, -0.1] as Vec3,
};

/** The head: the middle of the skull, and which way it looks. The face is gone. */
export const SKULL: Vec3 = [0, 1.572, -0.212];
export const FACING: Vec3 = unit([0, -0.16, -0.987]);
/** The broken panel that sits in place of the face: its middle, and for somebody who looks at it the ways to the right and down. */
export const SCREEN = (() => {
  // Nobody put it there with a spirit level.
  const roll = 0.07;
  const level = unit(cross(FACING, [0, 1, 0]));
  const upright = unit(cross(FACING, level));
  const right = unit(add(scale(level, -Math.cos(roll)), upright, Math.sin(roll)));
  const down = unit(add(scale(upright, Math.cos(roll)), level, Math.sin(roll)));
  // Sunk into the head, which is a little narrower.
  return { middle: add(SKULL, FACING, 0.076), right, down, wide: 0.17, high: 0.205, thick: 0.006 };
})();

/** How a hand lies in space: down along the back of the hand, towards the thumb, and out of the palm. */
export interface Hand {
  wrist: Vec3;
  down: Vec3;
  thumb: Vec3;
  palm: Vec3;
}
const hand = ({ fore, wrist }: Arm, inside: 1 | -1, tilt: number): Hand => {
  const ahead = unit(subtract([0, 0, -1], scale(fore, -fore[2])));
  // Tilting the hand towards the little finger brings the thumb down.
  const down = unit(add(scale(fore, Math.cos(tilt)), ahead, -Math.sin(tilt)));
  const thumb = unit(add(scale(ahead, Math.cos(tilt)), fore, Math.sin(tilt)));
  const side = unit(cross(thumb, down));
  return { wrist, down, thumb, palm: Math.sign(side[0]) === inside ? side : scale(side, -1) };
};
/** A fist around the grip of the weapon, with the palm to the body. */
export const FIST = hand(RIGHT, -1, 0.42);
/** Open, with bent fingers. */
export const CLAW = hand(LEFT, 1, -0.06);

/** The grip of the weapon: `hands.ts` closes the fist around it, and `blade.ts` and `weapon.ts` build the weapon along it. */
export const GRIP = (() => {
  // It lies across the palm, a little further out at the side of the thumb.
  const axis = unit(add(scale(FIST.thumb, 0.92), FIST.down, 0.39));
  const middle = add(add(FIST.wrist, FIST.down, 0.086), FIST.palm, 0.03);
  return {
    middle,
    /** Towards the blade, which leaves the fist beside the thumb. */
    axis,
    /** Which way the cutting edge looks: away from the wrist, to the floor. */
    edge: unit(add(FIST.down, axis, -dot(FIST.down, axis))),
    radius: 0.0175,
    /** Where the grip ends behind the little finger and where the blade begins, in metres from the middle. */
    from: -0.062,
    to: 0.07,
  };
})();

const cone = (a: Vec3, b: Vec3, ra: number, rb: number): Cone => ({ a, b, ra, rb });
const both = (cones: readonly Cone[]): Cone[] => cones.flatMap(({ a, b, ra, rb }) => [cone(a, b, ra, rb), cone([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], ra, rb)]);

/** Starved: ribs and hip bones stand out, and the shoulders have fallen forward. */
export const TORSO: readonly Cone[] = [
  ...both([
    cone([0.066, 1.025, 0.05], [0.074, 0.945, 0.05], 0.078, 0.08),
    cone([0.05, 1.155, 0.07], [0.055, 1.03, 0.055], 0.068, 0.074),
    cone([0.07, 1.33, 0.025], [0.056, 1.16, 0.06], 0.076, 0.069),
    cone([0.06, 1.335, 0.075], [0.055, 1.21, 0.092], 0.066, 0.062),
    cone([0.05, 1.415, 0.01], [0.07, 1.33, 0.05], 0.062, 0.07),
  ]),
  // Over the shoulders, and the neck that carries the head in front of the body.
  cone([0.03, 1.448, -0.02], RIGHT.shoulder, 0.044, 0.042),
  cone([-0.03, 1.444, -0.022], LEFT.shoulder, 0.044, 0.042),
  cone([0, 1.44, -0.012], [0, 1.52, -0.145], 0.05, 0.044),
];
const limbs = ({ shoulder, elbow, wrist }: Arm): Cone[] => [
  cone(shoulder, elbow, 0.042, 0.03),
  cone(elbow, wrist, 0.031, 0.021),
];
export const ARMS: readonly Cone[] = [...limbs(RIGHT), ...limbs(LEFT)];
export const LEGS: readonly Cone[] = both([
  cone(JOINTS.hip, JOINTS.knee, 0.075, 0.043),
  cone(JOINTS.knee, JOINTS.ankle, 0.043, 0.027),
  cone(add(JOINTS.ankle, [0, -0.035, 0.012]), JOINTS.toes, 0.034, 0.022),
]);
export const BODY: readonly Cone[] = [...TORSO, ...ARMS, ...LEGS];
