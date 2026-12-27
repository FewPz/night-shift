import { RUN_SPEED } from "@night-shift/shared/movement";
import type { Vector3 } from "three";

/** How somebody moves, as their own body sees it: in metres and radians a second. `side` is to their right, `turn` to their left. */
export interface Motion {
  speed: number;
  forward: number;
  side: number;
  turn: number;
}

export const newMotion = (): Motion => ({ speed: 0, forward: 0, side: 0, turn: 0 });

/** Works out how somebody moved since the last picture, smoothed against jitter of the network. */
export function measureMotion(motion: Motion, to: { x: number; z: number; yaw: number }, from: Vector3, fromYaw: number, delta: number): void {
  const blend = 1 - Math.exp(-14 * delta);
  let x = (to.x - from.x) / delta;
  let z = (to.z - from.z) / delta;
  // A correction or a respawn can look like an absurd speed for one picture.
  const excess = Math.hypot(x, z) / (RUN_SPEED * 1.2);
  if (excess > 1) {
    x /= excess;
    z /= excess;
  }
  const sin = Math.sin(to.yaw);
  const cos = Math.cos(to.yaw);
  const turned = to.yaw - fromYaw;
  const turn = (turned - Math.PI * 2 * Math.round(turned / (Math.PI * 2))) / delta;
  motion.forward += (-x * sin - z * cos - motion.forward) * blend;
  motion.side += (x * cos - z * sin - motion.side) * blend;
  motion.turn += (Math.max(-12, Math.min(12, turn)) - motion.turn) * blend;
  motion.speed = Math.hypot(motion.forward, motion.side);
}
