import { type Bone, type Group, MathUtils, Quaternion, Vector3 } from "three";
import { Sway } from "../scene/sway";
import { Limb, newPlace, placeOf } from "./limb";

const SIDES = ["L", "R"] as const;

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
  lean: Record<"spine" | "chest" | "neck" | "head" | "tie", number>;
  /** Hips and legs, if they do not stand like everybody else. */
  low?: { hips: Vector3; lean: number; legs: Record<"L" | "R", Leg> };
  /** From where a hand holds something to its wrist, how the hand is turned, and which way the elbow points, all on the right side. */
  wrist: Vector3;
  hand: readonly [x: number, y: number];
  elbow: Vector3;
}

/** On the right knee, with the left foot flat on the floor. */
export const KNEELING: Posture = {
  goes: 0.5,
  returns: 0.6,
  lean: { spine: -0.32, chest: -0.36, neck: 0.12, head: 0.14, tie: 0.92 },
  low: {
    hips: new Vector3(0, 0.46, 0.05),
    lean: -0.26,
    legs: {
      L: { ankle: new Vector3(-0.115, 0.09, -0.19), knee: new Vector3(-0.22, 0.3, -1), foot: new Quaternion() },
      R: { ankle: new Vector3(0.12, 0.125, 0.29), knee: new Vector3(0.12, -0.45, -1), foot: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -2.1) },
    },
  },
  wrist: new Vector3(0.015, 0.075, 0.075),
  hand: [0.35, -0.5],
  elbow: new Vector3(0.75, -0.35, 0.45),
};
/** Upright, a little bent over the keys. */
export const STANDING: Posture = {
  goes: 0.45,
  returns: 0.35,
  lean: { spine: -0.12, chest: -0.2, neck: -0.12, head: -0.16, tie: 0.3 },
  wrist: new Vector3(0.05, 0.042, 0.09),
  hand: [0.22, 1.5],
  elbow: new Vector3(0.35, -0.9, 0.3),
};

/** What somebody can have both hands on: a box, a friend on the floor, or a server rack. */
export interface Workable {
  /** How often they have pulled at it until now. */
  readonly pulls: number;
  /** It has just slipped out of their hands. */
  readonly isSlammed: boolean;
  /** Where each hand belongs, in the world. */
  grip(hand: "L" | "R", out: Vector3): Vector3;
  /** How much further than usual a hand is turned there, in radians, see `Posture`. */
  turns?(hand: "L" | "R"): readonly [x: number, y: number];
}

/**
 * Puts both hands of somebody on what they work on. It changes a body that already stands or walks, so that it can get
 * there and back from wherever it was. For looks only.
 */
export class AtWork {
  /** How far they are there, from 0 to 1. */
  private there = 0;
  /** What they worked on last. The hands leave it slowly. */
  private thing: Workable | undefined;
  private pulls = 0;
  /** A jerk that goes through the body with every pull. */
  private readonly jerk = new Sway(260, 17, -0.6, 1);
  /** Looks over the left shoulder, or the right one. */
  private readonly glance = new Sway(120, 17, -1.2, 1.2);
  private looksBack = 0;
  private readonly before: Quaternion[];
  private readonly after = new Quaternion();
  private readonly moved: readonly Bone[];
  private readonly legs: Record<"L" | "R", Limb>;
  private readonly arms: Record<"L" | "R", Limb>;
  private readonly place = newPlace();
  private readonly goal = new Vector3();
  private readonly pole = new Vector3();
  private readonly hips = new Vector3();

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly posture: Posture,
  ) {
    const bone = (name: string) => bones[name]!;
    const limb = (...names: [string, string, string]) => new Limb(...(names.map(bone) as [Bone, Bone, Bone]));
    this.legs = { L: limb("legL", "kneeL", "footL"), R: limb("legR", "kneeR", "footR") };
    this.arms = { L: limb("armL", "elbowL", "handL"), R: limb("armR", "elbowR", "handR") };
    this.moved = Object.values(bones);
    this.before = this.moved.map(() => new Quaternion());
  }

  /** `thing` is what they work on, if they do. `group` is where they are. */
  update(thing: Workable | undefined, group: Group, seconds: number, delta: number): void {
    if (thing && thing !== this.thing) [this.thing, this.pulls] = [thing, thing.pulls];
    const { goes, returns, low } = this.posture;
    this.there = MathUtils.clamp(this.there + (thing ? delta / goes : -delta / returns), 0, 1);
    if (this.there === 0 || !this.thing) return;
    const { bones, thing: held } = this;
    this.moved.forEach((bone, i) => this.before[i]!.copy(bone.quaternion));
    this.hips.copy(bones["hips"]!.position);

    if (low) {
      bones["hips"]!.position.copy(low.hips);
      bones["hips"]!.rotation.set(low.lean, 0.1, 0);
    }
    this.bend(held, seconds, delta);
    if (low) for (const side of SIDES) this.fold(side, low.legs[side]);
    for (const side of SIDES) this.hold(side, held, group);

    const share = MathUtils.smootherstep(this.there, 0, 1);
    if (low) bones["hips"]!.position.lerpVectors(this.hips, low.hips, share);
    this.moved.forEach((bone, i) => bone.quaternion.slerpQuaternions(this.before[i]!, this.after.copy(bone.quaternion), share));
  }

  private bend(thing: Workable, seconds: number, delta: number): void {
    const { bones, posture: { lean } } = this;
    if (thing.pulls > this.pulls) this.jerk.value = 1;
    this.pulls = thing.pulls;
    // It has slipped: who heard that?
    if (thing.isSlammed) this.looksBack = 1.1;
    this.looksBack -= delta;
    // Now and then they look anyway.
    const uneasy = Math.sin(seconds * 0.9) + Math.sin(seconds * 1.37 + 2) > 1.55;
    const side = Math.sin(seconds * 0.31) > 0 ? 1 : -1;
    const glance = this.glance.update(this.looksBack > 0 || uneasy ? side : 0, delta);
    const jerk = this.jerk.update(0, delta);
    const breath = Math.sin(seconds * 3.1) * 0.012;

    bones["spine"]!.rotation.set(lean.spine + breath + jerk * 0.03, -0.06, 0);
    bones["chest"]!.rotation.set(lean.chest + breath + jerk * 0.07, glance * 0.16 - 0.04, 0);
    bones["neck"]!.rotation.set(lean.neck + Math.abs(glance) * 0.2, glance * 0.5, 0);
    bones["head"]!.rotation.set(lean.head + Math.abs(glance) * 0.25 - jerk * 0.05, glance * 0.62, 0);
    // It hangs straight down from the collar.
    bones["tie"]!.rotation.set(lean.tie - jerk * 0.2, 0, 0);
  }

  private fold(side: "L" | "R", { ankle, knee, foot }: Leg): void {
    const { bones, place } = this;
    this.legs[side].reach(ankle, knee);
    placeOf(bones[`knee${side}`]!, place);
    bones[`foot${side}`]!.quaternion.copy(place.turn.invert()).multiply(foot);
  }

  private hold(side: "L" | "R", thing: Workable, group: Group): void {
    const { bones, goal, pole, posture: { wrist, elbow, hand } } = this;
    const out = side === "R" ? 1 : -1;
    group.worldToLocal(thing.grip(side, goal));
    goal.add(pole.set(wrist.x * out, wrist.y, wrist.z));
    this.arms[side].reach(goal, pole.set(elbow.x * out, elbow.y, elbow.z));
    const [x, y] = thing.turns?.(side) ?? [0, 0];
    bones[`hand${side}`]!.rotation.set(hand[0] + x, (hand[1] + y) * out, 0);
  }
}
