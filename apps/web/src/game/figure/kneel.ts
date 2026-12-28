import { type Bone, type Group, MathUtils, Quaternion, Vector3 } from "three";
import { Sway } from "../scene/sway";
import { Limb, newPlace, placeOf } from "./limb";

const SIDES = ["L", "R"] as const;
/** Seconds to get down on the knee, and up again. */
const [DOWN, UP] = [0.5, 0.6];

/** The body on its right knee. Turns are in radians, and it leans forward when they are below 0. */
const HIPS = new Vector3(0, 0.46, 0.05);
const LEAN = { hips: -0.26, spine: -0.32, chest: -0.36, neck: 0.12, head: 0.14 } as const;
/** Where the ankles are, which way the knees point, and how the feet are turned: the left one is flat on the floor. */
const LEGS = {
  L: { ankle: new Vector3(-0.115, 0.09, -0.19), knee: new Vector3(-0.22, 0.3, -1), foot: new Quaternion() },
  R: { ankle: new Vector3(0.12, 0.125, 0.29), knee: new Vector3(0.12, -0.45, -1), foot: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -2.1) },
} as const;
/** From where a hand holds something to its wrist, and which way the elbows point on the right side. */
const WRIST = new Vector3(0.015, 0.075, 0.075);
const ELBOW = new Vector3(0.75, -0.35, 0.45);

/** What somebody can kneel at: a box, or a friend on the floor. */
export interface Kneelable {
  /** How often they have pulled at it until now. */
  readonly pulls: number;
  /** It has just slipped out of their hands. */
  readonly isSlammed: boolean;
  /** Where each hand belongs, in the world. */
  grip(hand: "L" | "R", out: Vector3): Vector3;
}

/**
 * Puts somebody on one knee in front of a box, with both hands on its lid. It changes a body that already stands or
 * walks, so that it can get down and up from wherever it was. For looks only.
 */
export class Kneel {
  /** How far they are down, from 0 to 1. */
  private down = 0;
  /** What they knelt at last. The hands leave it slowly. */
  private box: Kneelable | undefined;
  private pulls = 0;
  /** A jerk that goes through the body with every pull at the lid. */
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

  constructor(private readonly bones: Readonly<Record<string, Bone>>) {
    const bone = (name: string) => bones[name]!;
    const limb = (...names: [string, string, string]) => new Limb(...(names.map(bone) as [Bone, Bone, Bone]));
    this.legs = { L: limb("legL", "kneeL", "footL"), R: limb("legR", "kneeR", "footR") };
    this.arms = { L: limb("armL", "elbowL", "handL"), R: limb("armR", "elbowR", "handR") };
    this.moved = Object.values(bones);
    this.before = this.moved.map(() => new Quaternion());
  }

  /** `box` is what they kneel at, if they do. `group` is where they are. */
  update(box: Kneelable | undefined, group: Group, seconds: number, delta: number): void {
    if (box && box !== this.box) [this.box, this.pulls] = [box, box.pulls];
    this.down = MathUtils.clamp(this.down + (box ? delta / DOWN : -delta / UP), 0, 1);
    if (this.down === 0 || !this.box) return;
    const { bones, box: held } = this;
    this.moved.forEach((bone, i) => this.before[i]!.copy(bone.quaternion));
    this.hips.copy(bones["hips"]!.position);

    this.bend(held, seconds, delta);
    for (const side of SIDES) this.fold(side);
    for (const side of SIDES) this.hold(side, held, group);

    const share = MathUtils.smootherstep(this.down, 0, 1);
    bones["hips"]!.position.lerpVectors(this.hips, HIPS, share);
    this.moved.forEach((bone, i) => bone.quaternion.slerpQuaternions(this.before[i]!, this.after.copy(bone.quaternion), share));
  }

  private bend(box: Kneelable, seconds: number, delta: number): void {
    const { bones } = this;
    if (box.pulls > this.pulls) this.jerk.value = 1;
    this.pulls = box.pulls;
    // The lid has slipped: who heard that?
    if (box.isSlammed) this.looksBack = 1.1;
    this.looksBack -= delta;
    // Now and then they look anyway.
    const uneasy = Math.sin(seconds * 0.9) + Math.sin(seconds * 1.37 + 2) > 1.55;
    const side = Math.sin(seconds * 0.31) > 0 ? 1 : -1;
    const glance = this.glance.update(this.looksBack > 0 || uneasy ? side : 0, delta);
    const jerk = this.jerk.update(0, delta);
    const breath = Math.sin(seconds * 3.1) * 0.012;

    bones["hips"]!.position.copy(HIPS);
    bones["hips"]!.rotation.set(LEAN.hips, 0.1, 0);
    bones["spine"]!.rotation.set(LEAN.spine + breath + jerk * 0.03, -0.06, 0);
    bones["chest"]!.rotation.set(LEAN.chest + breath + jerk * 0.07, glance * 0.16 - 0.04, 0);
    bones["neck"]!.rotation.set(LEAN.neck + Math.abs(glance) * 0.2, glance * 0.5, 0);
    bones["head"]!.rotation.set(LEAN.head + Math.abs(glance) * 0.25 - jerk * 0.05, glance * 0.62, 0);
    // It hangs straight down from the collar.
    bones["tie"]!.rotation.set(0.92 - jerk * 0.2, 0, 0);
  }

  private fold(side: "L" | "R"): void {
    const { bones, place } = this;
    const { ankle, knee, foot } = LEGS[side];
    this.legs[side].reach(ankle, knee);
    placeOf(bones[`knee${side}`]!, place);
    bones[`foot${side}`]!.quaternion.copy(place.turn.invert()).multiply(foot);
  }

  private hold(side: "L" | "R", box: Kneelable, group: Group): void {
    const { bones, goal, pole } = this;
    const out = side === "R" ? 1 : -1;
    group.worldToLocal(box.grip(side, goal));
    goal.add(pole.set(WRIST.x * out, WRIST.y, WRIST.z));
    this.arms[side].reach(goal, pole.set(ELBOW.x * out, ELBOW.y, ELBOW.z));
    bones[`hand${side}`]!.rotation.set(0.35, -0.5 * out, 0);
  }
}
