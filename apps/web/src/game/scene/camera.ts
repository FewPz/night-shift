import type { Role } from "@night-shift/shared";

/** Where the camera is, seen from the feet of whoever it follows: behind them, so high, and beside them, in metres. */
export interface CameraPlace {
  back: number;
  up: number;
  aside: number;
}

/**
 * During a match it looks over a shoulder of the player, so near that survivors are seen from the knees up, and the ghost
 * from its thighs. `down` is how far it looks down past the ghost, in radians, and `follows` how fast it comes along, in shares a second.
 */
export const CAMERA: Readonly<Record<Role, CameraPlace & { down: number; follows: number }>> = {
  survivor: { back: 1.75, up: 1.45, aside: 0.6, down: 0, follows: 24 },
  ghost: { back: 1.35, up: 1.65, aside: 0.5, down: 0.087, follows: 20 },
};
/** How much it sees from top to bottom, in degrees. On a wide screen it sees 90 of them from side to side. */
export const FOV = 58.7;

/** The same for somebody who works on something in front of them, and where their torch is then: beside their head, where the camera is, and pointed at that. */
export interface WorkCamera extends CameraPlace {
  /** From where the camera looks on: so far around their side, and so far down, in radians. */
  around: number;
  down: number;
  /** The torch gets there over their head. Then it looks at a place so far ahead of them, and so much lower than itself. */
  torch: { aside: number; height: number; ahead: number; over: number; to: number; lower: number };
}
export const KNEELS: WorkCamera = { back: 1.65, up: 1.12, aside: 0.55, around: 0.72, down: -0.32, torch: { aside: 0.42, height: 1.15, ahead: 0.1, over: 0.4, to: 0.72, lower: 0.8 } };
export const STANDS: WorkCamera = { back: 1.4, up: 1.58, aside: 0.45, around: 0.66, down: -0.18, torch: { aside: 0.5, height: 1.72, ahead: -0.1, over: 0.2, to: 0.7, lower: 0.5 } };

/**
 * Inside of a closet it is close behind the slits of one of its leaves, so high, so far in front of the middle and beside it, in
 * metres. Whoever looks out there can turn so far to both sides, down and up, in radians.
 */
export const PEEKS = { up: 1.47, ahead: 0.12, aside: 0.21, view: { wide: 0.6, down: 0.5, up: 0.2 } } as const;

/** How much lower it is behind somebody who crouches, and who lies on the floor or falls there, and how far it follows the ghost under it. */
export const CAMERA_LOW = { crouched: 0.35, down: 0.8, under: 1.2 };
