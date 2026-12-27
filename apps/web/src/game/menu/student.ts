import type { Object3D } from "three";
import type { Vec3 } from "../building/mesh";
import type { Actor } from "../figure/cast";
import { Sway } from "../scene/sway";
import { lastFail } from "./cues";

/** Nobody walks on the launch page. */
export const STILL = { speed: 0, forward: 0, side: 0, turn: 0 };

/** Faces the dark corridor, in degrees, where 180 is south. */
const TURNED = 128;
/** How the student stands, in radians: a little bent, on top of what everybody does who stands, ... */
const BENT: Readonly<Record<string, Vec3>> = { spine: [-0.03, 0.05, 0], chest: [-0.05, 0.08, 0], neck: [0.06, 0, 0], head: [0.1, 0, 0] };
/** ... and with one hand around the other arm. */
const ARMS: Readonly<Record<string, Vec3>> = {
  armR: [1.991, 1.468, -1.707], elbowR: [1.309, 0, 0], handR: [0, 0.15, 0], armL: [0.294, -0.714, 0.019], elbowL: [0.05, 0, 0], handL: [0.1, 0, 0],
};
/** How much of a look neck and head do. */
const LOOKING = { neck: 0.4, head: 0.6 } as const;
/** To the camera, and into the corridor. */
const [TO_US, AWAY] = [0.72, -0.85];
/** Seconds after the lamp has failed in which the student looks for what is there. */
const LOOKS_AWAY = [0.45, 2.7] as const;

/** A student who would rather not be here: hardly moves, watches us, and turns around when the lamp has failed. */
export class Student {
  private readonly bent: readonly (readonly [bone: Object3D, by: Vec3])[];
  private readonly arms: readonly (readonly [bone: Object3D, to: Vec3])[];
  private readonly looking: readonly (readonly [bone: Object3D, share: number])[];
  private readonly gaze = new Sway(38, 10.5, AWAY, TO_US);

  constructor(private readonly actor: Actor, at: Vec3) {
    const { group } = actor;
    group.position.set(...at);
    group.rotation.y = (TURNED * Math.PI) / 180;
    const bones = <T>(values: Readonly<Record<string, T>>) => Object.entries(values).map(([name, value]) => [group.getObjectByName(name)!, value] as const);
    this.bent = bones(BENT);
    this.arms = bones(ARMS);
    this.looking = bones(LOOKING);
    this.gaze.value = TO_US;
  }

  get group() {
    return this.actor.group;
  }

  update(seconds: number, delta: number): void {
    this.actor.update(STILL, seconds, delta);
    for (const [{ rotation }, [x, y, z]] of this.bent) rotation.set(rotation.x + x, rotation.y + y, rotation.z + z);
    for (const [{ rotation }, to] of this.arms) rotation.set(...to);
    const { since } = lastFail(seconds);
    const gaze = this.gaze.update(since > LOOKS_AWAY[0] && since < LOOKS_AWAY[1] ? AWAY : TO_US, delta);
    // Looks around less than somebody who waits for a lift.
    for (const [{ rotation }, share] of this.looking) rotation.y = rotation.y * 0.2 + gaze * share;
  }
}
