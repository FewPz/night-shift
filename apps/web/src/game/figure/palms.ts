import { type Bone, type Group, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { type Hold, newEffort, type Workable } from "./at-work";
import { OUT, type Side } from "./feet";
import { aiming, pointing } from "./hand";

const { clamp } = MathUtils;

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

/**
 * The back of somebody who lies on the floor, as they see it themselves: from between their shoulders to above their hips, how far
 * from its middle a friend beside them has the hands, and its round top, which is so wide and high to each side of a line at this height.
 */
const BACK = { shoulders: -0.33, hips: 0.08, near: 0.06, wide: 0.19, high: 0.12, over: 0.14 } as const;
/** How far in front of somebody on their knees it should be, how far apart their palms are, how much farther away the right one is, and how much the fingers point to each other. */
const [AHEAD, APART, FARTHER, INWARDS] = [0.46, 0.1, 0.03, 0.3];
/** How far they bow and turn for it, and how their weight comes and goes while they press, and how fast. */
const [BOWS, TURNED, WEIGHT, MUCH] = [0.28, -0.12, 0.05, 0.3];
export const SPEED = 5;

/** Both palms of somebody on the back of a friend on the floor. */
export class OnFriend implements Workable {
  readonly isSlammed = false;
  readonly effort = { ...newEffort(), bow: BOWS };
  seconds = 0;
  private lies: { group: Group; head: Bone } | undefined;
  /** Brings a place in the world to where the friend sees it. */
  private readonly undo = new Matrix4();
  /** Where they press, and the way there from where they stand. */
  private readonly on = new Vector3();
  private readonly way = new Vector3();

  constructor(private readonly group: Group) {}

  /** Has to be called while the friend lies there. */
  kneelAt(friend: { group: Group; head: Bone }): void {
    const { group, on, way, effort } = this;
    this.lies = friend;
    friend.group.updateWorldMatrix(true, false);
    this.undo.copy(friend.group.matrixWorld).invert();
    // As the friend sees them. They take their own side of the back, and if they stand too close a place further up or down.
    const { x, z } = on.copy(group.position).applyMatrix4(this.undo);
    const near = clamp(x, -BACK.near, BACK.near);
    const back = Math.sqrt(Math.max(0, AHEAD ** 2 - (x - near) ** 2));
    const places = [z - back, z + back].map((at) => clamp(at, BACK.shoulders, BACK.hips));
    const off = (at: number) => Math.abs(Math.hypot(x - near, z - at) - AHEAD);
    friend.group.localToWorld(on.set(near, 0, off(places[0]!) <= off(places[1]!) ? places[0]! : places[1]!));
    group.worldToLocal(way.copy(on)).y = 0;
    const far = way.length();
    way.divideScalar(Math.max(far, 0.01));
    effort.steps.copy(way).multiplyScalar(far - AHEAD);
    effort.turn = clamp(Math.atan2(way.x, -way.z), -0.8, 0.8) * 0.6 + TURNED;
    way.transformDirection(group.matrixWorld);
  }

  hold(side: Side, { at, turn }: Hold): void {
    const { effort, way, on, lies } = this;
    if (!lies) return;
    effort.back = WEIGHT - MUCH * Math.sin(this.seconds * SPEED);
    lies.head.getWorldPosition(effort.sees);
    // The palm lies flat on that side of the back.
    right.crossVectors(way, UP);
    at.copy(on).addScaledVector(right, APART * OUT[side]).addScaledVector(way, FARTHER * OUT[side]).applyMatrix4(this.undo);
    at.x = clamp(at.x, -0.6 * BACK.wide, 0.6 * BACK.wide);
    at.y = BACK.over + BACK.high * Math.sqrt(1 - (at.x / BACK.wide) ** 2);
    // Half as steep as the back is there, because no wrist bends that far.
    normal.set(at.x / BACK.wide ** 2 / 2, (at.y - BACK.over) / BACK.high ** 2, 0).transformDirection(lies.group.matrixWorld);
    lies.group.localToWorld(at);
    fingers.copy(way).addScaledVector(right, -INWARDS * OUT[side]);
    fingers.addScaledVector(normal, -fingers.dot(normal));
    pointing(fingers, right.crossVectors(normal, fingers).multiplyScalar(OUT[side]), turn);
  }

  outside(at: Vector3): number {
    const { x, y, z } = spot.copy(at).applyMatrix4(this.undo);
    // Beyond its ends there is something as well: the neck, and the legs.
    const [wide, high] = [x / BACK.wide, (y - BACK.over) / BACK.high];
    const share = Math.hypot(wide, high);
    return z < BACK.shoulders - 0.3 || share < 0.01 ? 1 : Math.hypot(x, y - BACK.over) * (1 - 1 / share);
  }
}

const whole = new Quaternion();
const UP = new Vector3(0, 1, 0);
const [right, normal, fingers, spot] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
