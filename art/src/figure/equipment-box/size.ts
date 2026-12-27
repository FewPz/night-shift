import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";

/** Metres, with the lid closed. The case stands on y = 0 and its front looks to -z. Its handle reaches up to 0.95. */
export const SIZE = { width: 0.44, height: 0.6, depth: 0.36, /** Height at which the lid begins. */ split: 0.47 };

/** A rectangle with round corners, seen from above. `wide` is half of its width. */
export interface Outline {
  wide: number;
  front: number;
  back: number;
  corner: number;
  /** Where its middle is from side to side, if that is not the middle of the case. */
  x?: number;
}
/** The walls of the case at its rim, and what is hollow between them. */
export const SHELL: Outline = { wide: 0.182, front: -0.168, back: 0.15, corner: 0.036 };
export const HOLLOW: Outline = { wide: 0.166, front: -0.152, back: 0.134, corner: 0.02 };
/** How far the collars stand out where body and lid meet. */
export const COLLAR = 0.005;
/** The axis of the lid. */
export const HINGE = { y: SIZE.split + 0.001, z: 0.1625, radius: 0.0075 };
/** Height of the foam in the body. */
export const FOAM = 0.45;

/** The wheel on the right. */
export const WHEEL = { x: 0.2, y: 0.061, z: 0.116, radius: 0.061 };
/** The tube on the right. The lid swings back between the two. */
export const TUBE = { x: 0.206, z: 0.128, radius: 0.011, low: 0.138, high: 0.498 };
/** Where the latch on the right turns. */
export const LATCH: Vec3 = [0.128, 0.4, -0.1745];

/** What lies in the foam and can be taken out: the middles of the USB drives, and of the coiled cable. */
export const DRIVES: readonly Vec3[] = [[-0.043, FOAM - 0.0045, 0.0815], [-0.087, FOAM - 0.0045, 0.0815], [-0.131, FOAM - 0.0045, 0.0815]];
export const COIL: Vec3 = [0.074, FOAM - 0.0155, 0.045];
/** The lens of the amber lamp. */
export const AMBER: Vec3 = [-0.034, 0.41, -0.172];
/** The clear pocket in front with its card: where its middle is, and its size. */
export const POCKET = { x: 0.063, y: 0.213, wide: 0.105, high: 0.072 };
