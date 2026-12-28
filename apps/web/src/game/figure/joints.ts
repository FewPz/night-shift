import { type Bone, MathUtils, Skeleton, Vector3 } from "three";
import type { Figure } from "./load";

/** Which joints cloth goes around softly, and what hangs at the other end of the limb that begins there. */
const ENDS = { arm: "elbow", elbow: "hand" } as const;

/** A joint, and where the limb that begins there points at rest. */
interface Joint {
  of: Bone;
  along: Vector3;
}

/**
 * The bones of a figure. Cloth does not follow an arm as sharply as its bones, so some of them go only half of the way with it, such as
 * `elbowHalfR`, or all of it but without turning around it, such as `elbowSwingR`. They move when everything else is in its place.
 */
export class Joints extends Skeleton {
  /** How much of what a joint does to the shape of the cloth can be seen, for every one of the `bends` of the figure. */
  readonly folds: number[];
  private readonly soft: readonly (Joint & { bone: Bone; isHalf: boolean })[];
  private readonly folding: readonly (Joint & { angle: number })[];

  constructor(bones: Bone[], bends: Figure["bends"]) {
    super(bones);
    const named = (name: string) => bones.find((bone) => bone.name === name)!;
    const joint = (name: string, side: string): Joint => ({ of: named(name + side), along: named(ENDS[name as keyof typeof ENDS] + side).position.clone().normalize() });
    this.soft = bones.flatMap((bone) => {
      const [, name, way, side] = /^(arm|elbow)(Half|Swing)([RL])$/.exec(bone.name) ?? [];
      return name ? [{ ...joint(name, side!), bone, isHalf: way === "Half" }] : [];
    });
    this.folding = bends.map(({ joint: name, angle }) => ({ ...joint(name.slice(0, -1), name.slice(-1)), angle }));
    this.folds = bends.map(() => 0);
  }

  /** The renderer calls this right before it draws the figure. */
  override update(): void {
    for (const { bone, of, along, isHalf } of this.soft) {
      to.copy(along).applyQuaternion(of.quaternion);
      if (isHalf) to.add(along).normalize();
      bone.position.copy(of.position);
      bone.quaternion.setFromUnitVectors(along, to);
      bone.updateWorldMatrix(false, false);
    }
    this.folding.forEach(({ of, along, angle }, i) => {
      const bent = Math.acos(MathUtils.clamp(to.copy(along).applyQuaternion(of.quaternion).dot(along), -1, 1));
      this.folds[i] = Math.min(1.1, bent / angle);
    });
    super.update();
  }
}

const to = new Vector3();
