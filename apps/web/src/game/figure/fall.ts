import { type Bone, Euler, MathUtils, Quaternion, Vector3 } from "three";

/** Seconds to fall to the floor, and to get up again with some help. */
const [FALLS, RISES] = [0.55, 1.1];
/** Face down, just over the floor. */
const HIPS = new Vector3(0, 0.13, 0.12);

type Turn = readonly [x: number, y: number, z: number];
/** How every bone is turned, against the one that it hangs on. Bones that are missing here lie straight. */
const POSE: Readonly<Record<string, Turn>> = {
  hips: [-1.5, 0.12, 0.06],
  spine: [-0.06, 0.05, 0],
  chest: [-0.03, 0.08, 0.05],
  neck: [0.12, 0.5, 0],
  head: [0.1, 0.75, 0],
  // One arm lies ahead, where they wanted to go. The other one is still beside them.
  armR: [2.75, 0, 0.4],
  elbowR: [0.45, 0, 0],
  handR: [-0.2, 0, 0],
  armL: [0.05, 0, -0.45],
  elbowL: [0.35, 0, 0],
  legL: [0.02, 0, -0.1],
  legR: [0.1, 0, 0.16],
  kneeR: [-0.35, 0, 0],
  footL: [-1.1, 0, 0.2],
  footR: [-0.9, 0, -0.2],
};

/**
 * Lays somebody on the floor. Like kneeling it changes a body that already stands or walks, so that it can fall from
 * wherever it was. For looks only.
 */
export class Fall {
  /** How far they are down, from 0 to 1. */
  private down = 0;
  private readonly bones: readonly { bone: Bone; lies: Quaternion }[];
  private readonly hips: Bone;
  private readonly chest: Bone;

  constructor(bones: Readonly<Record<string, Bone>>) {
    this.hips = bones["hips"]!;
    this.chest = bones["chest"]!;
    this.bones = Object.values(bones).map((bone) => {
      return { bone, lies: new Quaternion().setFromEuler(new Euler(...(POSE[bone.name] ?? [0, 0, 0]))) };
    });
  }

  /** `breathes` as long as somebody could still help. */
  update(lies: boolean, breathes: boolean, seconds: number, delta: number): void {
    this.down = MathUtils.clamp(this.down + (lies ? delta / FALLS : -delta / RISES), 0, 1);
    if (this.down === 0) return;
    // It drops faster and faster, and gets up slowly.
    const share = lies ? this.down ** 2 : MathUtils.smootherstep(this.down, 0, 1);
    this.hips.position.lerp(HIPS, share);
    for (const { bone, lies: turn } of this.bones) bone.quaternion.slerp(turn, share);
    if (breathes) this.chest.rotateX(Math.sin(seconds * 2.4) * 0.025 * share);
  }
}
