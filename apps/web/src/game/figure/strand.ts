import { type Bone, Quaternion, Vector3 } from "three";
import type { Ground } from "./footing";
import { newPlace, placeOf } from "./limb";

/** Longest step that is taken at once, in seconds. */
const STEP = 1 / 90;
const GRAVITY = 9.8;
/** How often the links pull each other into place in every step, for every joint. */
const PULLS = 2;
/** How fast the floor stops what slides over it, in metres a second for every second. */
const RUB = 12;
/** Nothing that hangs flies on faster than this, in metres a second, or it would crack like a whip. */
const FASTEST = 6;
/** Steps in which it comes to rest before anybody sees it. */
const RESTS = 60;

export interface Nature {
  /** From the last bone to the free end, in the pose in which it was made. */
  tail: Vector3;
  /** How strongly the first link goes back to its own shape. Those below it are always freer. */
  stiff: number;
  /** How fast it comes to rest on the body that carries it, and how much the air holds it back. */
  calm: number;
  air: number;
  /** The bone that moves what it lies on, a point of that surface where it was made, the way out of it, and the last joint that feels it. */
  on?: { bone: Bone; at: Vector3; out: Vector3; to: number };
  /** How thick it is, when it can reach the floor. */
  thick?: number;
  /** It is too heavy to fly up faster than this by itself, in metres a second. */
  rises?: number;
}

/** Where two links meet. All of it but `made` is on the floor that the figure walks over. */
interface Joint {
  /** In the space of the figure, in the pose in which it was made. */
  readonly made: Vector3;
  readonly at: Vector3;
  readonly last: Vector3;
  readonly speed: Vector3;
  /** Where it would be if nothing could bend, now and in the frame before, and how fast that moves. */
  readonly stiff: Vector3;
  readonly before: Vector3;
  readonly carried: Vector3;
  /** To the joint above it. */
  readonly long: number;
  /** The heading of the link above it, if that was made to lie on the floor or to come down to it. */
  readonly lay: number | undefined;
  /** How low it can get. Where such a link begins it cannot get lower than it was made, because the cable sags below the link. */
  readonly low: number;
  /** Whether the surface pushed it in this step. */
  lies: boolean;
}

const UP = new Vector3(0, 1, 0);
const base = newPlace();
const [line, way] = [new Vector3(), new Vector3()];
const [above, level, bend] = [new Quaternion(), new Quaternion(), new Quaternion()];

/** Something heavy that hangs from a bone in one or more links, such as wet hair, a cable or a card. */
export class Strand {
  private readonly joints: readonly Joint[];
  /** The surface that it lies on: a point of it as its bone sees it, and where it is now and was in the frame before. */
  private readonly rests = new Vector3();
  private readonly bed = new Vector3();
  private readonly bedBefore = new Vector3();
  private readonly out = new Vector3();
  private hangs = false;

  constructor(
    /** One below the other. */
    private readonly bones: readonly [Bone, ...Bone[]],
    private readonly nature: Nature,
  ) {
    const made = bones.map((bone) => placeOf(bone, base).at.clone());
    made.push(made.at(-1)!.clone().add(nature.tail));
    const links = made.map((at, i) => at.clone().sub(made[i - 1] ?? at));
    const lays = links.map(({ x, y, z }) => (nature.thick && Math.hypot(x, z) > 1.3 * Math.abs(y) ? Math.atan2(x, z) : undefined));
    const lowest = (i: number) => ((lays[i] ?? lays[i + 1]) === undefined ? (nature.thick ?? Number.NEGATIVE_INFINITY) : made[i]!.y);
    this.joints = made.map((at, i) => ({
      made: at, at: new Vector3(), last: new Vector3(), speed: new Vector3(), stiff: new Vector3(), before: new Vector3(), carried: new Vector3(),
      long: links[i]!.length(), lay: lays[i], low: lowest(i), lies: false,
    }));
    if (nature.on) this.rests.subVectors(nature.on.at, placeOf(nature.on.bone, base).at);
  }

  /** Lets it follow the bone that it hangs on. */
  update(ground: Ground, delta: number): void {
    this.carry(ground, delta);
    if (!this.hangs) this.rest();
    const time = Math.min(delta, 0.1);
    const steps = Math.ceil(time / STEP);
    for (let k = 1; k <= steps; k++) this.swing(k / steps, time / steps);
    this.pose(ground);
  }

  private carry(ground: Ground, delta: number): void {
    const { joints, bones, bed, bedBefore, nature: { on } } = this;
    const [first] = bones;
    placeOf(first.parent as Bone, base);
    for (const { made, stiff, before, carried } of joints) {
      before.copy(stiff);
      ground.toFloor(stiff.copy(made).sub(joints[0]!.made).add(first.position).applyQuaternion(base.turn).add(base.at));
      if (delta > 0) carried.subVectors(stiff, before).divideScalar(delta);
    }
    if (on) {
      placeOf(on.bone, base);
      bedBefore.copy(bed);
      ground.toFloor(bed.copy(this.rests).applyQuaternion(base.turn).add(base.at));
      this.out.copy(on.out).applyQuaternion(base.turn).applyAxisAngle(UP, ground.heading);
    }
  }

  /** Where it was made it can stick in the floor, which would throw it off. */
  private rest(): void {
    const { joints } = this;
    for (const { at, stiff, before, carried } of joints) {
      at.copy(before.copy(stiff));
      carried.set(0, 0, 0);
    }
    this.bedBefore.copy(this.bed);
    for (let step = 0; step < RESTS; step++) {
      this.swing(1, STEP);
      for (const { speed } of joints) speed.set(0, 0, 0);
    }
    this.hangs = true;
  }

  private swing(share: number, time: number): void {
    const { joints, bed, bedBefore, out, nature: { stiff, calm, air, on, rises } } = this;
    for (const [i, joint] of joints.entries()) {
      const { at, speed } = joint;
      joint.last.copy(at);
      joint.lies = false;
      line.lerpVectors(joint.before, joint.stiff, share);
      if (i === 0) {
        at.copy(line);
        continue;
      }
      speed.addScaledVector(line.sub(at), stiff * 0.3 ** (i - 1) * time);
      speed.y -= GRAVITY * time;
      speed.lerp(way.copy(joint.carried).multiplyScalar(calm / (calm + air)), 1 - Math.exp(-(calm + air) * time));
      at.addScaledVector(speed, time);
    }
    for (let pull = 0; pull < PULLS * joints.length; pull++) {
      for (let i = 1; i < joints.length; i++) {
        const [{ at: from }, joint] = [joints[i - 1]!, joints[i]!];
        const { at, long } = joint;
        line.subVectors(at, from);
        line.multiplyScalar(1 - long / Math.max(line.length(), 1e-6));
        if (i > 1) from.addScaledVector(line, 0.5);
        at.addScaledVector(line, i > 1 ? -0.5 : -1);
        if (on && i <= on.to) {
          const sunk = way.lerpVectors(bedBefore, bed, share).sub(at).dot(out);
          if (sunk > 0) at.addScaledVector(out, sunk);
          joint.lies ||= sunk > 0;
        }
        at.y = Math.max(at.y, joint.low);
      }
    }
    // Bones cannot be stretched, so in the end every link is as long as it was made.
    for (let i = 1; i < joints.length; i++) {
      const [{ at: from }, { at, last, speed, carried, long, low, lies }] = [joints[i - 1]!, joints[i]!];
      line.subVectors(at, from).setLength(long);
      if (from.y + line.y < low) {
        line.y = low - from.y;
        const flat = Math.sqrt(Math.max(0, long * long - line.y * line.y)) / Math.max(Math.hypot(line.x, line.z), 1e-6);
        line.set(line.x * flat, line.y, line.z * flat);
      }
      at.addVectors(from, line);
      speed.subVectors(at, last).divideScalar(time).clampLength(0, FASTEST);
      if (rises) speed.y = Math.min(speed.y, rises);
      // What it lies on carries it, but does not throw it off.
      if (lies) speed.addScaledVector(out, -Math.max(0, way.subVectors(speed, carried).dot(out)));
      if (at.y < low + 0.006) {
        const slides = Math.max(0, 1 - (RUB * time) / Math.max(Math.hypot(speed.x, speed.z), 1e-6));
        speed.set(speed.x * slides, Math.min(speed.y, 0), speed.z * slides);
      }
    }
  }

  /** Turns the bones the way the links lie. */
  private pose(ground: Ground): void {
    const { joints, bones } = this;
    placeOf(bones[0].parent as Bone, base);
    above.copy(base.turn);
    bones.forEach((bone, i) => {
      const [from, to] = [joints[i]!, joints[i + 1]!];
      way.subVectors(to.at, from.at).normalize().applyAxisAngle(UP, -ground.heading);
      // What lies on the floor turns there, but does not roll over, because the cable has loops beside the bone.
      const start = to.lay === undefined ? above : level.setFromAxisAngle(UP, Math.atan2(way.x, way.z) - to.lay);
      line.subVectors(to.made, from.made).normalize().applyQuaternion(start);
      bend.setFromUnitVectors(line, way).multiply(start);
      bone.quaternion.copy(above.invert()).multiply(bend);
      above.copy(bend);
    });
  }
}
