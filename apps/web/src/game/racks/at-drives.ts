import { MathUtils, type Object3D, Quaternion, Vector3 } from "three";
import { type Hold, newEffort, type Workable } from "../figure/at-work";
import { OUT, type Side } from "../figure/feet";
import { aiming, TOUCHES } from "../figure/hand";
import { cue } from "../sound/cues";

/** Where the drives are that a hand gets to, in metres from the middle of the rack and above the floor, and where their front is. */
const [ASIDE, HEIGHTS, FACE] = [[0.075, 0.16], [0.47, 0.63], 0.2575] as const;
/** That hand is turned like this. The tip of its middle finger touches the drives. */
const PRESSES = { aims: [-4, -40, 60], touches: [0.182, 0.008, 0.049], closes: [0.9, 0.8, 1.05, 1, 0.9] } as const;
/** From one drive to the next it goes so far back, for so many seconds. Two of them are at least so far from each other. */
const [BACK, HOPS, APART] = [0.045, 0.3, 0.05];
/** The other hand holds on to the tray of the keys above them, from the side. */
const STEADIES = { at: [0.216, 0.982, 0.41], aims: [5, 90, 180], touches: TOUCHES.holds, closes: [1, 0.12, 0.12, 0.12, 0.12] } as const;
/** How much they lean into it. */
const WEIGHT = 0.35;

/** What somebody has their hands on who kneels beside the keys of a rack: the drives of the servers under them, which they press in. `side` is -1 to the left of the keys. */
export class AtDrives implements Workable {
  readonly effort = newEffort();
  private readonly at = new Vector3();
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  /** Seconds since the hand left the last drive, and until it leaves this one. */
  private since = HOPS;
  private pause = 0;

  constructor(
    /** The front of the rack, which looks to +z. */
    private readonly front: Object3D,
    private readonly side: -1 | 1,
    private readonly rack: Pick<Workable, "isSlammed">,
  ) {
    this.choose();
    this.from.copy(this.to);
  }

  get isSlammed(): boolean {
    return this.rack.isSlammed;
  }

  /** They take another drive. */
  tap(): void {
    this.from.copy(this.at);
    this.since = 0;
    this.choose();
    // It rattles first, and snaps in when the hand is there.
    cue("drive", this.front.getWorldPosition(heard));
  }

  hold(side: Side, out: Hold): void {
    const steadies = OUT[side] === this.side;
    const { aims: [pitch, yaw, roll], touches, closes } = steadies ? STEADIES : PRESSES;
    const [x, y, z] = STEADIES.at;
    this.front.localToWorld(steadies ? out.at.set(x * this.side, y, z) : out.at.copy(this.at));
    aiming(side, pitch, yaw, roll, out.turn).premultiply(this.front.getWorldQuaternion(whole));
    [out.shape, out.touches, out.closes] = [steadies ? "holds" : "flat", touches, closes];
    if (!steadies) this.effort.sees.copy(out.at);
  }

  /** `works` says whether somebody is there. */
  update(works: boolean, delta: number): void {
    if (!works) return;
    this.pause -= delta;
    if (this.pause <= 0) {
      this.tap();
      this.pause = 0.5 + Math.random() * 1.1;
    }
    this.since += delta;
    const share = Math.min(1, this.since / HOPS);
    this.at.lerpVectors(this.from, this.to, MathUtils.smootherstep(share, 0, 1)).z += BACK * Math.sin(Math.PI * share);
    this.effort.back = -WEIGHT * MathUtils.pingpong(MathUtils.clamp((this.since - 0.7 * HOPS) / HOPS, 0, 2), 1);
  }

  private choose(): void {
    const { side, to, from } = this;
    do to.set(side * MathUtils.lerp(...ASIDE, Math.random()), MathUtils.lerp(...HEIGHTS, Math.random()), FACE);
    while (to.distanceTo(from) < APART);
  }
}

const whole = new Quaternion();
const heard = new Vector3();
