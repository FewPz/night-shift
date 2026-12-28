import { type Bone, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { OUT, type Side } from "./feet";
import { Limb, newPlace, placeOf } from "./limb";

export type Point = readonly [x: number, y: number, z: number];
/** How far the three joints of a finger are bent, in radians, where 0 is straight on. */
type Bends = readonly [knuckle: number, middle: number, end: number];
/** What the thumb does beyond hanging loosely, in radians: away from the fingers, out of the palm, across it, and how far its two other joints are bent. */
type Thumb = readonly [aside: number, out: number, across: number, middle: number, end: number];
/** Index, middle, ring and little finger. Those that are missing do the same as the last one. */
type Fingers = readonly [Bends, ...Bends[]];
/** A hand before it takes hold of something, and as far closed as it goes. */
interface Grip {
  open: Fingers;
  shut: Fingers;
  thumb: readonly [open: Thumb, shut: Thumb];
}
const GRIPS = {
  /** Lies flat on something, and pushes. */
  flat: { open: [[-0.1, 0, 0]], shut: [[0.35, 0.3, 0.2]], thumb: [[0.35, -0.35, 0, -0.1, -0.1], [0.3, 0.2, 0.2, 0.1, 0.1]] },
  /** Over an edge or around a corner: the fingers lie on one side of it, and the thumb is on the other one. */
  clamps: { open: [[-0.1, 0.05, 0.05]], shut: [[0.9, 0.9, 0.5]], thumb: [[0.1, 1.5, 0.2, 0, -0.1], [0.1, -0.2, 0.2, 0, -0.1]] },
  /** The fingers go under an edge, with the thumb on top. */
  hooks: { open: [[0.4, 0.6, 0.4]], shut: [[0.8, 1, 0.65]], thumb: [[0.1, 0, 0.2, 0, 0], [-0.35, 0.5, 0.35, 0.15, 0.25]] },
  /** Around something thick, such as a cup. */
  grips: { open: [[0.1, 0.3, 0.2]], shut: [[1.35, 1.6, 1.1]], thumb: [[0.1, 1.5, 0.3, 0.1, 0.1], [0.1, 0.2, 0.3, 0.4, 0.5]] },
  /** Around a can, with the thumb on top of it. */
  sprays: { open: [[0.1, 0.3, 0.2]], shut: [[1.35, 1.6, 1.1]], thumb: [[0.85, 0.2, 0.5, -0.1, 0.2], [0.65, 0, 0.6, -0.1, 0.8]] },
  /** At the edge of something as thick as a box, with the fingers flat below it and the thumb on top. */
  holds: { open: [[-0.1, 0.05, 0.05]], shut: [[0.9, 0.9, 0.5]], thumb: [[0.8, 1, 1.2, 0, 0], [0.8, 0.75, 1.2, 0.8, 0.7]] },
  /** Something small between the thumb and two fingers. */
  pinches: { open: [[0.5, 0.45, 0.2], [0.55, 0.5, 0.25], [0.95, 1, 0.5], [1.05, 1.1, 0.5]], shut: [[1.2, 1, 0.6], [1.2, 1.05, 0.6], [1.2, 1.3, 0.7], [1.25, 1.35, 0.7]], thumb: [[0.05, 0, 0.3, 0, 0], [-0.3, 0.6, 0.4, 0.25, 0.3]] },
  /** Something flat between the thumb and the side of the index finger, like a key, so that it points where the fingers do. */
  plugs: { open: [[0.5, 1, 0.45], [0.7, 1.1, 0.5]], shut: [[0.75, 1.35, 0.6], [0.95, 1.4, 0.7]], thumb: [[0.4, 0, 0.45, 0, 0], [0.24, -0.2, 0.61, -0.18, 0.15]] },
  /** Curved over keys. */
  types: { open: [[0.3, 0.5, 0.3]], shut: [[0.55, 0.7, 0.4]], thumb: [[0.1, 0.1, 0.3, 0, 0], [0.1, 0.25, 0.45, 0.1, 0.2]] },
  /** Spread, to reach for something, or because it hurts. */
  open: { open: [[0.05, 0.22, 0.15], [0.12, 0.26, 0.18], [0.16, 0.3, 0.2]], shut: [[0.05, 0.22, 0.15], [0.12, 0.26, 0.18], [0.16, 0.3, 0.2]], thumb: [[0.4, 0, 0, -0.1, -0.1], [0.4, 0, 0, -0.1, -0.1]] },
} satisfies Record<string, Grip>;
export type Shape = keyof typeof GRIPS;
/** Where a hand of each shape touches, see `Hand.spot`. */
export const TOUCHES: Readonly<Record<Shape, Point>> = {
  flat: [0.085, 0, 0.014], clamps: [0.085, 0, 0.016], hooks: [0.139, 0.008, 0.069], grips: [0.085, 0, 0.052], sprays: [0.085, 0, 0.044], holds: [0.085, 0, 0.014], pinches: [0.105, 0.02, 0.06], plugs: [0.105, 0.04, 0.025], types: [0.15, 0.004, 0.066], open: [0.085, 0, 0.014],
};

const FINGERS = ["index", "middle", "ring", "little"] as const;
/** Half as thick as the three parts of a finger, and of the thumb, in metres. */
const [THICK, THUMB_THICK] = [[0.0085, 0.008, 0.0072], [0.0118, 0.0102, 0.0085]] as const;
/** The end of a finger is so much shorter than the part before it, and hangs so much straighter. */
const [SHORTER, STRAIGHTER] = [0.78, 0.75];
/** From the last joint of the right thumb to its tip: along the fingers, towards the thumb, and out of the palm. */
const THUMB_TIP: Point = [0.022, -0.002, 0.0075];
/** How fast fingers move, in shares a second. */
const FOLLOWS = 16;
/** So much of a twist is in the forearm, so that the wrist is not wrung out. */
const TWIST = 0.6;
/** From this share of its way on an arm is turned around itself like the hand at its end wants it. */
const ROLLED = 0.3;
/** Steps in which it is tried how far a finger can close, how often one of them is halved, and how far all of them close that touch nothing. */
const [STEPS, HALVES, MISSES] = [10, 4, 0.4];
/** A finger that is not so many metres inside of something only touches it, and does not go through it to the other side. */
const SLIGHT = 0.004;

/** Metres from a place to the outside of a thing, and less than 0 inside of it. The hand sees the place. */
export type Outside = (at: Vector3) => number;

const [basis, third] = [new Matrix4(), new Vector3()];
const turnTo = (x: Vector3, y: Vector3, out: Quaternion): Quaternion => out.setFromRotationMatrix(basis.makeBasis(x, y, third.crossVectors(x, y)));

/** How a hand is turned whose fingers and thumb point there. Such a turn brings the x axis to its fingers, and the y axis to its thumb. */
export function pointing(fingers: Vector3, thumb: Vector3, out: Quaternion): Quaternion {
  fore.copy(fingers).normalize();
  return turnTo(fore, up.copy(thumb).addScaledVector(fore, -fore.dot(thumb)).normalize(), out);
}
/**
 * The same in degrees, for somebody who looks to -z: how far the fingers point up and inwards, and how far the palm is turned: 0 is
 * down, 90 is inwards with the thumb on top, and 180 is up.
 */
export function aiming(side: Side, pitch: number, yaw: number, roll: number, out: Quaternion): Quaternion {
  const [p, y, r] = [pitch * MathUtils.DEG2RAD, yaw * MathUtils.DEG2RAD, roll * MathUtils.DEG2RAD];
  const inwards = -OUT[side];
  fore.set(inwards * Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  up.set(inwards * Math.cos(y), 0, Math.sin(y)).multiplyScalar(Math.cos(r));
  up.addScaledVector(third.set(-inwards * Math.sin(y) * Math.sin(p), Math.cos(p), Math.cos(y) * Math.sin(p)), Math.sin(r));
  return turnTo(fore, up, out);
}

/** The three numbers with which `aiming` turns a hand like that. The last one is between -90 and 270, as far as an arm can be turned. */
export function aimsOf(side: Side, turn: Quaternion): Point {
  const inwards = -OUT[side];
  fore.set(1, 0, 0).applyQuaternion(turn);
  up.set(0, 1, 0).applyQuaternion(turn);
  const [p, y] = [Math.asin(MathUtils.clamp(fore.y, -1, 1)), Math.atan2(inwards * fore.x, -fore.z)];
  const level = inwards * Math.cos(y) * up.x + Math.sin(y) * up.z;
  const raised = -inwards * Math.sin(y) * Math.sin(p) * up.x + Math.cos(p) * up.y + Math.cos(y) * Math.sin(p) * up.z;
  const roll = Math.atan2(raised, level) * MathUtils.RAD2DEG;
  return [p * MathUtils.RAD2DEG, y * MathUtils.RAD2DEG, roll < -90 ? roll + 360 : roll];
}

/** The part of its way on which something has room, if `room` says how far it is from everything else there. It ends where that is touched, or at 1. */
type Free = readonly [from: number, to: number];
function touching(room: (share: number) => number): Free {
  let [free, widest, most] = [-1, 0, Number.NEGATIVE_INFINITY];
  for (let i = 0; i <= STEPS; i++) {
    const far = room(i / STEPS);
    if (far > most) [widest, most] = [i, far];
    if (far >= 0 && free < 0) free = i;
    if (far < 0 && free >= 0) return [free / STEPS, edge(room, i - 1, i)];
  }
  if (free < 0) return [widest / STEPS, widest / STEPS];
  if (free === 0) return [0, 1];
  if (free > STEPS / 2 && room(0) > -SLIGHT) return [0, 0];
  // It may start behind a wall, or have to come from below an edge.
  const from = edge(room, free, free - 1);
  return [from, from];
}
/** Where it still has room, between a step where it has some and the one beside it where it has none. */
function edge(room: (share: number) => number, free: number, blocked: number): number {
  let [before, behind] = [free / STEPS, blocked / STEPS];
  for (let k = 0; k < HALVES; k++) {
    const middle = (before + behind) / 2;
    if (room(middle) >= 0) before = middle;
    else behind = middle;
  }
  return before;
}

/** A finger or the thumb: three bones that follow each other. */
class Digit {
  private readonly now: number[];
  private readonly wanted: number[];
  private readonly turns = [new Quaternion(), new Quaternion(), new Quaternion()] as const;
  /** From each joint to the next one, and to the tip. */
  private readonly parts: readonly Vector3[];

  constructor(
    private readonly bones: readonly [Bone, Bone, Bone],
    tip: Vector3,
    private readonly thick: readonly number[],
    /** What each of its numbers turns, around what, and how much it is when the finger hangs. */
    private readonly joints: readonly (readonly [bone: 0 | 1 | 2, axis: Vector3, rests: number])[],
  ) {
    this.parts = [bones[1].position, bones[2].position, tip];
    this.now = joints.map(([, , rests]) => rests);
    this.wanted = [...this.now];
  }

  rest(): void {
    this.joints.forEach(([, , rests], i) => (this.wanted[i] = rests));
  }

  bend(open: readonly number[], shut: readonly number[], share: number): void {
    open.forEach((from, i) => (this.wanted[i] = from + (shut[i]! - from) * share));
  }

  /** Between which shares of the way from `open` to `shut` it is outside of something. */
  touches(open: readonly number[], shut: readonly number[], outside: Outside): Free {
    return touching((share) => {
      this.bend(open, shut, share);
      return this.room(outside);
    });
  }

  /** How far the nearest part of it is from a thing. */
  private room(outside: Outside): number {
    this.turn(this.wanted);
    joint.copy(this.bones[0].position);
    turned.identity();
    let least = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 3; i++) {
      way.copy(this.parts[i]!).applyQuaternion(turned.multiply(this.turns[i]!));
      for (const share of [0.5, 1]) least = Math.min(least, outside(spot.copy(joint).addScaledVector(way, share)) - this.thick[i]!);
      joint.add(way);
    }
    return least;
  }

  private turn(bends: readonly number[]): void {
    for (const turn of this.turns) turn.identity();
    this.joints.forEach(([bone, axis, rests], i) => this.turns[bone].multiply(one.setFromAxisAngle(axis, bends[i]! - rests)));
  }

  update(share: number): void {
    this.wanted.forEach((bend, i) => (this.now[i]! += (bend - this.now[i]!) * share));
    this.turn(this.now);
    this.bones.forEach((bone, i) => bone.quaternion.copy(this.turns[i]!));
  }
}

/** An arm and the hand at its end. It changes a body that already stands or walks. For looks only. */
export class Hand {
  /** Which way the fingers, the thumb and the palm of the hand point that hangs. */
  private readonly fingers: Vector3;
  private readonly thumb: Vector3;
  private readonly palm: Vector3;
  private readonly bones: readonly [arm: Bone, elbow: Bone, hand: Bone];
  private readonly arm: Limb;
  /** Undoes how the hand is turned while it hangs. */
  private readonly rests: Quaternion;
  private readonly digits: readonly Digit[];
  private isAsked = false;
  private readonly before = [new Quaternion(), new Quaternion(), new Quaternion()] as const;
  private readonly place = newPlace();

  constructor(named: Readonly<Record<string, Bone>>, side: Side) {
    const bone = (name: string) => named[`${name}${side}`]!;
    this.bones = [bone("arm"), bone("elbow"), bone("hand")];
    this.arm = new Limb(...this.bones);
    const fingers = (this.fingers = this.bones[2].position.clone().normalize());
    const thumb = (this.thumb = new Vector3(0, 0, -1));
    thumb.addScaledVector(fingers, -thumb.dot(fingers)).normalize();
    const palm = (this.palm = new Vector3().crossVectors(thumb, fingers).multiplyScalar(OUT[side]));
    this.rests = turnTo(fingers, thumb, new Quaternion()).invert();

    const chain = (name: string) => [bone(`${name}1`), bone(`${name}2`), bone(`${name}3`)] as const;
    const curl = new Vector3().crossVectors(fingers, palm);
    const bentAt = (part: Vector3) => Math.atan2(part.dot(palm), part.dot(fingers));
    // Its soft side looks to the fingers as well as to the palm.
    const tip = this.spot(THUMB_TIP, new Vector3());
    const bends = new Vector3().crossVectors(tip, palm.clone().multiplyScalar(0.75).addScaledVector(thumb, -0.66)).normalize();
    this.digits = [
      new Digit(chain("thumb"), tip, THUMB_THICK, [[0, new Vector3().crossVectors(fingers, thumb), 0], [0, curl, 0], [0, new Vector3().crossVectors(thumb, palm), 0], [1, bends, 0], [2, bends, 0]]),
      ...FINGERS.map((name) => {
        const bones = chain(name);
        const [first, second] = [bentAt(bones[1].position), bentAt(bones[2].position)];
        const last = (second - first) * STRAIGHTER;
        return new Digit(bones, bones[2].position.clone().multiplyScalar(SHORTER).applyAxisAngle(curl, last), THICK, [[0, curl, first], [1, curl, second - first], [2, curl, last]]);
      }),
    ];
  }

  /** What turns this hand there from how it hangs, see `pointing`. */
  turnOf(aims: Quaternion, out: Quaternion): Quaternion {
    return out.copy(aims).multiply(this.rests);
  }

  /** A place in the hand, in metres from the wrist: along the fingers, towards the thumb, and out of the palm. */
  spot([along, aside, over]: Point, out: Vector3): Vector3 {
    return out.set(0, 0, 0).addScaledVector(this.fingers, along).addScaledVector(this.thumb, aside).addScaledVector(this.palm, over);
  }

  /**
   * Brings the wrist somewhere and turns the hand, both as the figure sees it, with the elbow on the side of `pole`. With a `share`
   * below 1 the wrist is only so far on a straight way there from where the body has it, because that is how people reach for things.
   */
  reach(wrist: Vector3, turn: Quaternion, pole: Vector3, share = 1): void {
    const { bones, before, place } = this;
    const [arm, elbow, hand] = bones;
    bones.forEach((bone, i) => before[i]!.copy(bone.quaternion));
    spot.copy(placeOf(hand, place).at);
    // Where the elbow is now, seen from the middle between shoulder and hand.
    joint.copy(spot).add(placeOf(arm, place).at).multiplyScalar(-0.5).add(placeOf(elbow, place).at).normalize();

    // How the hand is turned on the forearm in the end. In between it is on its way there, because the other way around can become the shorter one.
    this.arm.reach(wrist, pole);
    placeOf(elbow, place);
    turned.copy(place.turn.invert()).multiply(turn);
    const along = fore.copy(hand.position).normalize();
    const twist = 2 * Math.atan2(turned.x * along.x + turned.y * along.y + turned.z * along.z, turned.w);
    const taken = TWIST * Math.atan2(Math.sin(twist), Math.cos(twist));
    turned.premultiply(one.setFromAxisAngle(along, -taken));

    if (share < 1) this.arm.reach(spot.lerp(wrist, share), joint.lerp(way.copy(pole).normalize(), share));
    elbow.quaternion.multiply(one.setFromAxisAngle(along, taken * share));
    hand.quaternion.copy(before[2]).slerp(turned, share);
    // The body does not turn its arms like that while it walks, so that this has to come little by little.
    const own = MathUtils.smoothstep(share, 0, ROLLED);
    if (own === 1) return;
    rolled.identity();
    for (const i of [0, 1] as const) {
      const { quaternion } = bones[i];
      quaternion.premultiply(rolled);
      joint.copy(bones[i + 1]!.position).normalize();
      way.copy(joint).applyQuaternion(before[i]);
      // It points there all the same, turned as before.
      one.setFromUnitVectors(way, joint.applyQuaternion(quaternion)).multiply(before[i]);
      rolled.copy(quaternion);
      quaternion.copy(one.slerp(quaternion, own));
      rolled.premultiply(one.invert());
    }
  }

  /** Bends the fingers in this frame. If something is there, they close until they touch it. `closes` can also say it of the thumb and each of the fingers. */
  grasp(shape: Shape, closes: number | readonly number[] = 1, outside?: Outside): void {
    this.isAsked = true;
    const free = outside && this.touches(shape, outside);
    this.digits.forEach((digit, i) => {
      const [from, to] = free?.[i] ?? [0, 1];
      digit.bend(...this.wayOf(shape, i), Math.max(from, to * (typeof closes === "number" ? closes : closes[i]!)));
    });
  }

  /** From where to where the thumb and each of the fingers can close without going into something. */
  touches(shape: Shape, outside: Outside): Free[] {
    const all = this.digits.map((digit, i) => digit.touches(...this.wayOf(shape, i), outside));
    // A finger that misses it stays with the others.
    const touch = all.slice(1).filter(([, to]) => to < 1);
    const others = touch.length > 0 ? touch.reduce((sum, [, to]) => sum + to, 0) / touch.length : MISSES;
    return all.map(([from, to], i) => [from, i > 0 && to === 1 ? others : to]);
  }

  private wayOf(shape: Shape, digit: number): readonly [open: readonly number[], shut: readonly number[]] {
    const { open, shut, thumb }: Grip = GRIPS[shape];
    return digit === 0 ? thumb : [open[Math.min(digit, open.length) - 1]!, shut[Math.min(digit, shut.length) - 1]!];
  }

  /** Moves the fingers. If nobody has asked them for anything, they hang loosely again. */
  update(delta: number): void {
    if (!this.isAsked) for (const digit of this.digits) digit.rest();
    this.isAsked = false;
    const share = 1 - Math.exp(-FOLLOWS * delta);
    for (const digit of this.digits) digit.update(share);
  }
}
export type Hands = Readonly<Record<Side, Hand>>;

const [joint, way, spot, fore, up] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [turned, one, rolled] = [new Quaternion(), new Quaternion(), new Quaternion()];
