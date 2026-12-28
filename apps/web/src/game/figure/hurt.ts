import { type Bone, type Group, MathUtils, Quaternion, Vector3 } from "three";
import { Limb, newPlace, placeOf } from "./limb";

const { smoothstep } = MathUtils;
const SIDES = ["L", "R"] as const;
const UP = new Vector3(0, 1, 0);
const NOWHERE = new Vector3();

/** Seconds for which a blow throws them, and from when to when they double over it. */
const [THROWS, BENDS, STRAIGHTENS] = [0.09, 0.07, 0.5];
/** Both arms are held across the belly: where the wrists are, seen from the chest, and which way the elbows point on the right side. */
const HOLDS = { L: new Vector3(-0.03, -0.18, -0.165), R: new Vector3(0.03, -0.08, -0.175) } as const;
const ELBOW = new Vector3(0.6, -0.55, 0.5);

/**
 * What a blow does to somebody: it throws them away from it, and they double over. As long as they are hurt they stay bent,
 * hold their belly with both arms and spare a leg. It changes a body that already stands or walks. For looks only.
 */
export class Hurt {
  /** How much of their health is gone, from 0 to 1. */
  lost = 0;
  /** How badly they are hurt, as it can be seen. */
  level = 0;
  /** What the hips do: how far they lean forward, and where they are, in metres. The legs have to follow. */
  tilt = 0;
  readonly shift = new Vector3();
  private since = Number.POSITIVE_INFINITY;
  private hard = 0;
  /** Which way they are thrown, as their body sees it, and how far they are on it. */
  private readonly push = new Vector3();
  private readonly thrown = new Vector3();
  private bent = 0;
  private readonly arms: Record<"L" | "R", Limb>;
  private readonly body = newPlace();
  private readonly goal = new Vector3();
  private readonly pole = new Vector3();
  private readonly before = [new Quaternion(), new Quaternion()] as const;

  constructor(private readonly bones: Readonly<Record<string, Bone>>) {
    const limb = (side: string) => new Limb(bones[`arm${side}`]!, bones[`elbow${side}`]!, bones[`hand${side}`]!);
    this.arms = { L: limb("L"), R: limb("R") };
  }

  /** Something hits somebody who is at `group`. It comes from a place in the world, and pulls them there when it is less hard than 0. */
  hit(from: Vector3, group: Group, hard: number): void {
    this.push.subVectors(group.position, from).setY(0).applyAxisAngle(UP, -group.rotation.y);
    this.push.setLength(hard);
    this.hard = Math.abs(hard);
    this.since = 0;
  }

  update(seconds: number, delta: number, crouches = false): void {
    const { bones, thrown, shift } = this;
    const follow = (rate: number) => 1 - Math.exp(-rate * delta);
    const [flies, bends] = [this.since < THROWS, this.since >= BENDS && this.since < STRAIGHTENS];
    thrown.lerp(flies ? this.push : NOWHERE, follow(flies ? 35 : 8));
    this.bent += ((bends ? this.hard : 0) - this.bent) * follow(bends ? 10 : 4);
    // The first blow counts the most. Whoever crouches is bent already.
    this.level += ((this.lost > 0 ? 0.6 + 0.5 * this.lost : 0) * (crouches ? 0.6 : 1) - this.level) * follow(6);
    this.since += delta;
    const { bent, level } = this;
    const jolt = thrown.length();
    this.tilt = -0.1 * bent - 0.22 * level;
    shift.set(thrown.x * 0.09, -0.1 * bent - 0.05 * jolt - 0.03 * level, thrown.z * 0.11 + 0.05 * bent + 0.045 * level);
    if (jolt + bent + level < 0.001) return;

    // Whoever is hit from behind is thrown with the chest ahead, and the head comes last.
    const ahead = -thrown.z;
    const breath = Math.sin(seconds * 4.4) * 0.028 * level;
    const turn = (name: string, x: number, y: number, z: number) => {
      const { rotation } = bones[name]!;
      rotation.set(rotation.x + x, rotation.y + y, rotation.z + z);
    };
    const [spine, chest] = [-0.16 * bent - 0.24 * level, -0.2 * bent - 0.27 * level + breath];
    // They lean over to one side, because somebody who is seen from behind does not look bent otherwise.
    turn("spine", 0.2 * ahead + spine, 0, -0.2 * thrown.x + 0.1 * level);
    turn("chest", 0.34 * ahead + chest, 0.3 * thrown.x - 0.16 * level, -0.3 * thrown.x + 0.13 * level);
    turn("neck", 0.2 * ahead - 0.12 * bent + 0.05 * level, 0, 0.12 * thrown.x + 0.04 * level);
    turn("head", 0.42 * ahead - 0.3 * bent + 0.08 * level, 0.1 * level, 0.2 * thrown.x + 0.06 * level);
    // It hangs straight down from the collar.
    turn("tie", -(this.tilt + spine + chest) * 0.8, 0, 0);
    const share = Math.max(smoothstep(level, 0, 0.5) * (1 - Math.min(1, jolt)), bent);
    for (const side of SIDES) {
      const out = side === "R" ? 1 : -1;
      turn(`arm${side}`, -0.5 * jolt, 0, out * 0.75 * jolt);
      turn(`elbow${side}`, 0.7 * jolt, 0, 0);
      this.press(side, share);
    }
  }

  /** Puts an arm across the belly, as far as `share` says. */
  private press(side: "L" | "R", share: number): void {
    const { bones, body, goal, pole, before } = this;
    const [arm, elbow, hand] = [bones[`arm${side}`]!, bones[`elbow${side}`]!, bones[`hand${side}`]!];
    const out = side === "R" ? 1 : -1;
    before[0].copy(arm.quaternion);
    before[1].copy(elbow.quaternion);
    placeOf(bones["chest"]!, body);
    goal.copy(HOLDS[side]).applyQuaternion(body.turn).add(body.at);
    this.arms[side].reach(goal, pole.set(ELBOW.x * out, ELBOW.y, ELBOW.z).applyQuaternion(body.turn));
    arm.quaternion.slerp(before[0], 1 - share);
    elbow.quaternion.slerp(before[1], 1 - share);
    // The hand lies flat on the belly.
    hand.rotation.set(0.1 * share, 0, -0.95 * out * share);
  }
}
