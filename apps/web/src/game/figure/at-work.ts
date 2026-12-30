import { type Bone, Euler, type Group, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { Sway } from "../scene/sway";
import type { ThingKind } from "../things/thing-view";
import { OUT, type Side, SIDES } from "./feet";
import { aiming, type Hand, type Hands, type Outside, type Point, type Shape, TOUCHES } from "./hand";
import { Limb, newPlace, placeOf } from "./limb";

const { clamp, smootherstep, smoothstep } = MathUtils;

interface Leg {
  ankle: Vector3;
  /** Which way it points. */
  knee: Vector3;
  foot: Quaternion;
}
/** How somebody holds themselves while they work. Turns are in radians, and they lean forward when they are below 0. */
interface Posture {
  /** Seconds to get there, and back again. */
  goes: number;
  returns: number;
  lean: Record<"spine" | "chest", number>;
  /** How high the hips are, how far they lean, and the legs, if they do not stand like everybody else. */
  low?: { hips: number; lean: number; legs: Record<Side, Leg> };
}

/** On the right knee, with the left foot flat on the floor, and that knee so far outside that both arms can get past it. */
export const KNEELING: Posture = {
  goes: 0.5,
  returns: 0.6,
  lean: { spine: -0.32, chest: -0.36 },
  low: {
    hips: 0.4,
    lean: -0.26,
    legs: {
      L: { ankle: new Vector3(-0.27, 0.09, -0.24), knee: new Vector3(-0.75, 0.3, -1), foot: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5) },
      R: { ankle: new Vector3(0.12, 0.125, 0.193), knee: new Vector3(0.12, -0.45, -1), foot: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -2.1) },
    },
  },
};
/** Where the right knee is on the floor, how high and how far in front, and how far the hips are from it, as seen from the side. They go up and down around it. */
const [KNEE, THIGH] = [{ y: 0.065, z: -0.2 }, 0.422];
/** How much further down eyes look than a face does, in radians. */
const EYES = 0.42;
/** Upright, a little bent over the keys. */
export const STANDING: Posture = { goes: 0.45, returns: 0.45, lean: { spine: -0.12, chest: -0.2 } };

/** What a hand does on a thing: where that is, and how the hand is turned there, both in the world, see `pointing`. */
export interface Hold {
  readonly at: Vector3;
  readonly turn: Quaternion;
  /** Which way the elbow points, and from where the hand comes and where it goes, in metres, both as the body sees it on the right side. */
  readonly elbow: Vector3;
  readonly from: Vector3;
  /** Which spot of the hand is at that place, see `Hand.spot`, if it is not the usual one of this shape. */
  touches: Point | undefined;
  shape: Shape;
  /** How far the hand is closed around it, from 0 to 1, or how far the thumb and each of the fingers are. */
  closes: number | readonly number[];
}
export const newHold = (): Hold => ({ at: new Vector3(), turn: new Quaternion(), elbow: new Vector3(), from: new Vector3(), touches: undefined, shape: "flat", closes: 1 });
/** How the rest of the body helps the arms. */
export interface Effort {
  /** How far their weight is behind them, or in front of them when it is below 0, up to 1. */
  back: number;
  /** How far they bow and turn to their right, in radians, more than usual. */
  bow: number;
  turn: number;
  /** How far they go to get down on their knees, as their group sees it. */
  readonly steps: Vector3;
  /** What they look at, in the world. */
  readonly sees: Vector3;
}
export const newEffort = (): Effort => ({ back: 0, bow: 0, turn: 0, steps: new Vector3(), sees: new Vector3() });

/** What somebody can have both hands on: a box, a friend on the floor, a door, or a server rack. */
export interface Workable {
  /** It has just slipped out of their hands. */
  readonly isSlammed: boolean;
  readonly effort: Effort;
  /** Says what a hand does now. */
  hold(side: Side, out: Hold): void;
  /** Metres from a place in the world to the outside of the thing, so that fingers can close around it. */
  outside?(at: Vector3): number;
  /** Seconds to get there and back again, if it is not the usual time. */
  readonly takes?: { readonly goes: number; readonly returns: number };
  /** What the right hand has just taken out of it. */
  readonly finds?: ThingKind | undefined;
}

/** Elbows point to the side and down. Hands come to a thing from above and from their side of it. */
export const [ELBOW, FROM]: readonly [Point, Point] = [[0.75, -0.35, 0.45], [0, 0.05, 0.06]];
/** How far a hand is away from its way to a thing, as a share of where it comes from. It is there last. */
export const bow = (share: number) => 3 * share * share * (1 - share);
/** Seconds after a slip in which hands jerk back, and hurt, and are fine again. */
const PAIN = [0.23, 0.85, 1.4] as const;
/** Where a hand is that hurts, as the chest sees it on the right side, and how far they bend over it, in radians. */
const HURTS = { wrist: [0.085, -0.02, -0.29], aims: [30, 30, 40], elbow: [0.5, -1, 0.3], bends: { spine: 0.12, chest: 0.16, neck: 0.2, head: 0.24 } } as const;
/** How far somebody looks to the side, down and up at most, and how far neck and head turn for that, in radians. */
const [ASIDE, DOWN, UP, TURNS] = [1.15, 1.1, 0.4, 1.35];

/**
 * Puts both hands of somebody on what they work on. It changes a body that already stands or walks, so that it can get
 * there and back from wherever it was. For looks only.
 */
export class AtWork {
  /** How far they are there, from 0 to 1. */
  private there = 0;
  /** What they worked on last. The hands leave it slowly. */
  private thing: Workable | undefined;
  /** Seconds since it slipped out of their hands. */
  private slipped = Number.POSITIVE_INFINITY;
  /** Looks over the left shoulder, or the right one. */
  private readonly glance = new Sway(120, 17, -1.2, 1.2);
  private readonly before: Quaternion[];
  private readonly moved: readonly Bone[];
  private readonly legs: Record<Side, Limb>;
  private readonly now = newHold();

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly hands: Hands,
    private readonly posture: Posture,
  ) {
    const limb = (side: Side) => new Limb(bones[`leg${side}`]!, bones[`knee${side}`]!, bones[`foot${side}`]!);
    this.legs = { L: limb("L"), R: limb("R") };
    this.moved = ["hips", "spine", "chest", "neck", "head", "tie", "legL", "kneeL", "footL", "legR", "kneeR", "footR"].map((name) => bones[name]!);
    this.before = this.moved.map(() => new Quaternion());
  }

  /** `thing` is what they work on, if they do. `group` is where they are. */
  update(thing: Workable | undefined, group: Group, seconds: number, delta: number): void {
    if (thing) this.thing = thing;
    const { low } = this.posture;
    const { goes, returns } = this.thing?.takes ?? this.posture;
    this.there = clamp(this.there + (thing ? delta / goes : -delta / returns), 0, 1);
    const { bones, there, thing: held } = this;
    if (held?.isSlammed && there > 0.2) this.slipped = 0;
    this.slipped += delta;
    const pain = smoothstep(this.slipped, 0, PAIN[0]) * (1 - smoothstep(this.slipped, PAIN[1], PAIN[2]));
    if (!held || (there === 0 && pain === 0)) return;

    if (there > 0) {
      const { hips } = bones as Record<"hips", Bone>;
      this.moved.forEach((bone, i) => this.before[i]!.copy(bone.quaternion));
      from.copy(hips.position);
      this.bend(held.effort, group, seconds, delta);
      if (low) for (const side of SIDES) this.fold(side, low.legs[side], held.effort);
      const share = smootherstep(there, 0, 1);
      if (low) hips.position.lerpVectors(from, hips.position, share);
      this.moved.forEach((bone, i) => bone.quaternion.slerpQuaternions(this.before[i]!, turn.copy(bone.quaternion), share));
      // The body goes first.
      for (const side of SIDES) this.hold(side, held, group, smoothstep(there, 0.05, 1));
    }
    if (pain === 0) return;
    for (const [name, by] of Object.entries(HURTS.bends)) bones[name]!.rotateX(-by * pain);
    for (const side of SIDES) this.shake(side, pain);
  }

  private bend({ back, bow, turn: aside, steps, sees }: Effort, group: Group, seconds: number, delta: number): void {
    const { bones, posture: { lean, low } } = this;
    const { hips, spine, chest, neck, head, tie } = bones as Record<"hips" | "spine" | "chest" | "neck" | "head" | "tie", Bone>;
    const breath = Math.sin(seconds * 3.1) * 0.012;
    if (low) {
      const high = low.hips - back * 0.055;
      hips.position.set(0, high, KNEE.z + Math.sqrt(THIGH ** 2 - (high - KNEE.y) ** 2)).add(steps);
      hips.rotation.set(low.lean + back * 0.2 - bow * 0.25, 0.1, 0);
    }
    spine.rotation.set(lean.spine + breath + back * 0.14 - bow * 0.35, -0.06 - aside * 0.4, 0);
    chest.rotation.set(lean.chest + breath + back * 0.1 - bow * 0.4, -0.04 - aside * 0.6, 0);
    // It hangs straight down from the collar.
    tie.rotation.set(-0.98 * (hips.rotation.x + spine.rotation.x + chest.rotation.x), 0, 0);

    // It has slipped: who heard that? Now and then they look anyway.
    const uneasy = Math.sin(seconds * 0.9) + Math.sin(seconds * 1.37 + 2) > 1.55;
    const side = Math.sin(seconds * 0.31) > 0 ? 1 : -1;
    const glance = this.glance.update((this.slipped > 0.35 && this.slipped < 1.1) || uneasy ? side : 0, delta);
    neck.quaternion.identity();
    placeOf(head, eyes).at.addScaledVector(way.set(0, 0.09, -0.06).applyQuaternion(eyes.turn), 1);
    group.worldToLocal(way.copy(sees)).sub(eyes.at);
    const looks = 1 - Math.min(1, Math.abs(glance));
    const yaw = clamp(Math.atan2(-way.x, -way.z), -ASIDE, ASIDE) * looks + glance * 1.1;
    const pitch = clamp(Math.atan2(way.y, Math.hypot(way.x, way.z)) + EYES, -DOWN, UP) * looks;
    // The neck takes half of what is between the chest and that.
    turn.setFromEuler(angles.set(pitch, yaw, 0)).premultiply(placeOf(chest, place).turn.invert());
    const share = Math.min(1, TURNS / Math.max(0.01, turn.angleTo(whole.identity())));
    neck.quaternion.slerp(turn, 0.45 * share);
    head.quaternion.identity().slerp(turn, 0.55 * share);
  }

  private fold(side: Side, { ankle, knee, foot }: Leg, { steps }: Effort): void {
    this.legs[side].reach(way.copy(ankle).add(steps), knee);
    placeOf(this.bones[`knee${side}`]!, place);
    this.bones[`foot${side}`]!.quaternion.copy(place.turn.invert()).multiply(foot);
  }

  /** The thing says where a hand is, and never the other way round. */
  private hold(side: Side, thing: Workable, group: Group, share: number): void {
    const { now } = this;
    const hand = this.hands[side];
    [now.touches, now.closes] = [undefined, 1];
    now.elbow.set(...ELBOW);
    now.from.set(...FROM);
    thing.hold(side, now);
    group.worldToLocal(now.at);
    hand.turnOf(now.turn.premultiply(turn.copy(group.quaternion).invert()), whole);
    now.at.sub(hand.spot(now.touches ?? TOUCHES[now.shape], way).applyQuaternion(whole));
    now.elbow.x *= OUT[side];
    now.from.x *= OUT[side];
    hand.reach(way.copy(now.at).addScaledVector(now.from, bow(share)), whole, now.elbow, smoothstep(share, 0, 1));
    if (share < 0.25) return;
    hand.grasp(now.shape, now.closes, thing.outside && this.outside(thing as Required<Workable>, group, now.at, whole));
  }

  /** What a hand feels that is there. */
  private outside(thing: Required<Workable>, { matrixWorld }: Group, wrist: Vector3, turn: Quaternion): Outside {
    const toWorld = matrix.compose(wrist, turn, ONE).premultiply(matrixWorld);
    return (at) => thing.outside(way.copy(at).applyMatrix4(toWorld));
  }

  /** Both hands jerk back from the lid, and are shaken. */
  private shake(side: Side, pain: number): void {
    const hand: Hand = this.hands[side];
    const { slipped } = this;
    const out = OUT[side];
    const swings = Math.sin(slipped * (side === "R" ? 27 : 24)) * Math.exp(-2 * slipped);
    placeOf(this.bones["chest"]!, place);
    const inBody = ([x, y, z]: Point, to: Vector3) => to.set(x * out, y, z).applyQuaternion(place.turn);
    const [pitch, yaw, roll] = HURTS.aims;
    hand.turnOf(aiming(side, pitch + swings * 28, yaw, roll, turn).premultiply(place.turn), whole);
    inBody(HURTS.wrist, from).add(place.at).y += swings * 0.018;
    hand.reach(from, whole, inBody(HURTS.elbow, way), pain);
    hand.grasp("open");
  }
}

const [place, eyes] = [newPlace(), newPlace()];
const [from, way, ONE] = [new Vector3(), new Vector3(), new Vector3(1, 1, 1)];
const [turn, whole] = [new Quaternion(), new Quaternion()];
const [matrix, angles] = [new Matrix4(), new Euler(0, 0, 0, "YXZ")];
