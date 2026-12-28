import { SCREEN_RISES_MS } from "@night-shift/shared";
import { type Bone, Euler, MathUtils, Quaternion, Vector3 } from "three";
import { Limb, newPlace, placeOf } from "./limb";

const { clamp, lerp, smootherstep } = MathUtils;
const SIDES = ["L", "R"] as const;

/** Seconds in which it is gone, and in which it is back. The server decides when it comes. */
const [GOES, COMES] = [0.9, SCREEN_RISES_MS / 1000];
/** How deep it is under the floor before it comes up, with both arms over its head. */
const DEEP = 2.6;
/** Which part of the way down it only bends, and when it begins to fall. */
const [BENDS, FALLS] = [0.5, 0.4];

type Turn = readonly [x: number, y: number, z: number];
/** Bent down to the floor, and stretched out on the way through it. Whatever is missing keeps the turn that it has. */
const BENT: Readonly<Record<string, Turn>> = {
  hips: [-1.15, 0, 0], spine: [-0.45, 0, 0], chest: [-0.4, 0, 0], neck: [-0.2, 0, 0], head: [-0.25, 0, 0],
  armL: [2.1, 0, -0.05], elbowL: [0.1, 0, 0], handL: [0.2, 0, 0], armR: [2.2, 0, 0.1], elbowR: [0.05, 0, 0], handR: [-0.95, 0, 0],
};
const FALLEN: Readonly<Record<string, Turn>> = {
  hips: [-2.95, 0, 0], spine: [-0.08, 0, 0], chest: [-0.05, 0, 0], neck: [-0.1, 0, 0], head: [-0.2, 0, 0],
  armL: [2.85, 0, -0.1], armR: [2.95, 0, 0.1],
  legL: [-0.1, 0, 0], kneeL: [-0.25, 0, 0], footL: [-0.9, 0, 0], legR: [-0.3, 0, 0], kneeR: [-0.65, 0, 0], footR: [-0.9, 0, 0],
  hemFront: [0, 0, 0], hemBack: [0, 0, 0],
};
/** The hips in both of them. It goes in head first, a little ahead of where it stood. */
const [LOW, UNDER] = [new Vector3(0, 0.6, 0.1), new Vector3(0, -1.6, -0.42)];
const KNEES = { L: new Vector3(-0.15, 0.3, -1), R: new Vector3(0.1, 0.3, -1) } as const;

const read = (pose: Readonly<Record<string, Turn>>) =>
  Object.entries(pose).map(([name, turn]) => [name, new Quaternion().setFromEuler(new Euler(...turn))] as const);
const [bent, fallen] = [read(BENT), read(FALLEN)];
const arms = bent.filter(([name]) => /^(arm|elbow|hand)/.test(name));

/**
 * Takes the ghost through the floor as if that were water: down head first, and up again with its hands ahead.
 * Like the fall of a survivor it changes a body that already stands. For looks only.
 */
export class Dive {
  /** How far it is on its way under the floor, from 0 to 1. */
  under = 0;
  private readonly legs: Record<"L" | "R", Limb>;
  private readonly feet = { L: newPlace(), R: newPlace() };
  private readonly place = newPlace();

  constructor(private readonly bones: Readonly<Record<string, Bone>>) {
    const limb = (side: string) => new Limb(bones[`leg${side}`]!, bones[`knee${side}`]!, bones[`foot${side}`]!);
    this.legs = { L: limb("L"), R: limb("R") };
  }

  update(dives: boolean, delta: number): void {
    this.under = clamp(this.under + (dives ? delta / GOES : -delta / COMES), 0, 1);
    if (this.under === 0) return;
    if (dives) this.goDown(this.under);
    else this.comeUp(this.under);
  }

  private goDown(way: number): void {
    const { bones, feet, legs, place } = this;
    const { position } = bones["hips"]!;
    for (const side of SIDES) placeOf(bones[`foot${side}`]!, feet[side]);
    const bends = smootherstep(way, 0, BENDS);
    this.turn(bent, bends);
    position.lerp(LOW, bends);
    // The feet stay on the floor until it falls.
    for (const side of SIDES) {
      legs[side].reach(feet[side].at, KNEES[side]);
      bones[`foot${side}`]!.quaternion.copy(placeOf(bones[`knee${side}`]!, place).turn.invert()).multiply(feet[side].turn);
    }
    const falls = clamp((way - FALLS) / (1 - FALLS), 0, 1);
    this.turn(fallen, smootherstep(falls, 0, 0.6));
    position.x = lerp(position.x, UNDER.x, falls);
    position.z = lerp(position.z, UNDER.z, smootherstep(falls, 0, 0.55));
    // It pushes itself off the floor first.
    position.y = lerp(position.y, UNDER.y, falls ** 1.8) + 0.28 * Math.sin(Math.PI * Math.min(1, falls * 1.7));
  }

  private comeUp(way: number): void {
    const { bones } = this;
    bones["hips"]!.position.y -= DEEP * smootherstep(way, 0, 1);
    this.turn(arms, smootherstep(way, 0, 0.5));
    // It does not look up before it is there.
    bones["neck"]!.rotation.x -= 0.4 * way;
    bones["head"]!.rotation.x -= 0.5 * way;
  }

  private turn(pose: readonly (readonly [string, Quaternion])[], share: number): void {
    for (const [name, turn] of pose) this.bones[name]!.quaternion.slerp(turn, share);
  }
}
