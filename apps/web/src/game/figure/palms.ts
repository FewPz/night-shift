import { type Group, Quaternion, Vector3 } from "three";
import { type Hold, newEffort, type Workable } from "./at-work";
import { OUT, type Side } from "./feet";
import { aiming } from "./hand";

/** Where the palms are on a door, seen from whoever pushes it, how they are turned there, see `aiming`, how much weight is behind them, and how much of it comes and goes how fast. Their fingers are straight. */
export const DOOR = { at: [0.19, 1.24, -0.6], aims: [72, 12, 0], closes: 0.2, weight: -0.6, bows: 0.16, pushes: [0.35, 4.2] } as const;

/** Both palms of somebody on a door in front of them. */
export class OnDoor implements Workable {
  readonly isSlammed = false;
  readonly effort = { ...newEffort(), bow: DOOR.bows };
  /** Moves a place in the world onto the door. */
  onto: ((at: Vector3) => void) | undefined;
  seconds = 0;

  constructor(private readonly group: Group) {}

  hold(side: Side, out: Hold): void {
    const { at, turn } = out;
    const { at: [aside, y, z], aims: [pitch, yaw, roll], closes, weight, pushes: [much, speed] } = DOOR;
    this.effort.back = weight - much * Math.sin(this.seconds * speed);
    this.group.localToWorld(this.effort.sees.set(0, y, z));
    this.group.localToWorld(at.set(aside * OUT[side], y, z));
    this.onto?.(at);
    aiming(side, pitch, yaw, roll, turn).premultiply(this.group.getWorldQuaternion(whole));
    out.closes = closes;
  }
}

const whole = new Quaternion();
