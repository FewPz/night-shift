import { Bone, MathUtils, Matrix4, Quaternion, Vector3 } from "three";

/** Where something is and how it is turned, as the figure sees it. */
export interface Place {
  readonly at: Vector3;
  readonly turn: Quaternion;
}
export const newPlace = (): Place => ({ at: new Vector3(), turn: new Quaternion() });

/** Where a bone is in the space of the figure that it belongs to. */
export function placeOf(bone: Bone, out: Place): Place {
  out.at.copy(bone.position);
  out.turn.copy(bone.quaternion);
  for (let above = bone.parent; above instanceof Bone; above = above.parent) {
    out.at.applyQuaternion(above.quaternion).add(above.position);
    out.turn.premultiply(above.quaternion);
  }
  return out;
}

const basis = new Matrix4();
const third = new Vector3();
/** The turn that brings the x axis onto `along` and the y axis onto `hinge`, which stand at right angles. */
const frame = (along: Vector3, hinge: Vector3, out: Quaternion): Quaternion =>
  out.setFromRotationMatrix(basis.makeBasis(along, hinge, third.crossVectors(along, hinge)));

const body = newPlace();
const [way, side, hinge, upper, lower] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const undo = new Quaternion();

/** Thigh and shin, or upper arm and forearm: two bones that bring what hangs on them to a place. */
export class Limb {
  /** Across knee or elbow, at rest. */
  private readonly hinge: Vector3;
  private readonly long: readonly [number, number];
  /** Undo how the two bones lie at rest. */
  private readonly rests: readonly [Quaternion, Quaternion];

  constructor(
    private readonly first: Bone,
    private readonly second: Bone,
    end: Bone,
  ) {
    const [a, b] = [second.position, end.position];
    hinge.crossVectors(a, b).normalize();
    const rest = (bone: Vector3) => frame(way.copy(bone).normalize(), hinge, new Quaternion()).invert();
    this.hinge = hinge.clone();
    this.long = [a.length(), b.length()];
    this.rests = [rest(a), rest(b)];
  }

  /** Bends knee or elbow by an angle, further than at rest. */
  bend(angle: number): void {
    this.second.quaternion.setFromAxisAngle(this.hinge, angle);
  }

  /** Brings the end as near to `to` as it can get, with knee or elbow on the side of `pole`. */
  reach(to: Vector3, pole: Vector3): void {
    const { first, second } = this;
    const [a, b] = this.long;
    if (!(first.parent instanceof Bone)) throw new Error(`${first.name} hangs on nothing`);
    placeOf(first.parent, body);
    undo.copy(body.turn).invert();
    way.copy(to).sub(body.at).applyQuaternion(undo).sub(first.position);
    // Never quite straight, or the joint would snap into place.
    const far = MathUtils.clamp(way.length(), Math.abs(a - b) + 0.02, (a + b) * 0.992);
    way.normalize();
    side.copy(pole).applyQuaternion(undo);
    side.addScaledVector(way, -side.dot(way)).normalize();
    hinge.crossVectors(side, way);

    const along = (a * a + far * far - b * b) / (2 * far);
    upper.copy(way).multiplyScalar(along).addScaledVector(side, Math.sqrt(Math.max(0, a * a - along * along)));
    lower.copy(way).multiplyScalar(far).sub(upper);
    frame(upper.normalize(), hinge, first.quaternion).multiply(this.rests[0]);
    frame(lower.normalize(), hinge, second.quaternion).multiply(this.rests[1]).premultiply(undo.copy(first.quaternion).invert());
  }
}
