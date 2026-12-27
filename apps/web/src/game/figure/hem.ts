import { type Bone, MathUtils, type Vector3 } from "three";
import { Sway } from "../scene/sway";

/** How thick a leg is with the gown on it, and how far the gown reaches below its bone. */
const LEG = 0.07;
const LONG = [0.56, 0.72] as const;

/** The front or the back of the gown below the hips. It hangs down by its own weight, until a leg pushes it out. */
export class Hem {
  private readonly sway = new Sway(80, 8, -1.2, 1.2);
  private out = 0;
  private aside = 0;
  private share = 0;

  constructor(
    private readonly bone: Bone,
    /** 1 for the back, and -1 for the front. */
    private readonly way: 1 | -1,
    /** How far it stands off by itself, in radians. */
    private readonly slack: number,
  ) {}

  /** Lies on a point of a leg, as the hips see it. `home` is how far to the right that point belongs. */
  lieOn({ x, y, z }: Vector3, home: number): void {
    const { position } = this.bone;
    const [below, far] = [Math.max(position.y - y, 0.05), (z - position.z) * this.way];
    const covers = 1 - MathUtils.smoothstep(Math.hypot(below, far), ...LONG);
    const out = (Math.atan2(far + LEG, below) - this.slack) * covers;
    if (out <= 0) return;
    this.out = Math.max(this.out, out);
    // Both legs pull it to their side, and more so the one that pushes more.
    const share = out * out;
    this.share += share;
    this.aside += share * covers * Math.atan2(x - home, below);
  }

  /** Swings down as far as the legs let it. `pitch` and `roll` are how the hips are turned. */
  hang(pitch: number, roll: number, delta: number): void {
    const { bone, way, out } = this;
    const swings = Math.max(out, this.sway.update(Math.max(out, pitch * way), delta));
    bone.rotation.set(-swings * way, 0, this.aside / (this.share + 0.002) - roll);
    this.out = this.aside = this.share = 0;
  }
}
