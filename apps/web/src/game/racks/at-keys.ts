import { type Part, PLUG_MS, type RackNeed } from "@night-shift/shared";
import { MathUtils, type Object3D, Quaternion, Vector3 } from "three";
import { RACK } from "../building/furniture/rack";
import { type Hold, newEffort, type Workable } from "../figure/at-work";
import { OUT, type Side, SIDES } from "../figure/feet";
import { aiming, type Point, type Shape, TOUCHES } from "../figure/hand";
import { cue } from "../sound/cues";

const { smootherstep, smoothstep } = MathUtils;

/** Which hand plugs a part in, how far behind its socket it holds that, in metres, and how far the body turns so that the other hand gets to the cabinet. */
const PLUGS = { usb: { side: "L", grip: 0.034, turn: -0.34 }, lan: { side: "R", grip: 0.018, turn: 0.14 } } as const;
/** Seconds after which a part is in that hand, after which it is in front of its socket, and in which it is put away again. */
const [SHOWN, BROUGHT, HIDES] = [[0.3, 0.45], [0.35, 0.9], 0.15] as const;
/** Where it comes from, seen from its socket. They hold it so many metres in front of that before they push it in, and do that during this share of the whole time. */
const [POCKET, HELD] = [[0, -0.26, 0.17], 0.14] as const;
export const PUSHES = [0.5, 0.86] as const;

/** What a hand does: where on the rack, how it is turned there, see `aiming`, and its shape. All of it is said for the right hand. */
interface Way {
  at: Point;
  aims: Point;
  shape: Shape;
}
const [ASIDE, TAPS] = [0.085, 0.02];
const TYPES: Way = { at: [ASIDE, RACK.keys[1], RACK.keys[2] + TAPS], aims: [-18, 10, 0], shape: "types" };
const PLUGGED: Way = { at: [0, 0, 0], aims: [5, 30, 90], shape: "plugs" };
/** The other hand is on the edge of the cabinet in the meantime. */
const STEADIES: Way = { at: [0.4, 1.22, 0.27], aims: [10, 0, 90], shape: "clamps" };
const AROUND_EDGE = [0.43, 0.1, 0.1, 0.1, 0.1];
/** Hands get from one of these to another in so many seconds, in a bow to the front that is so many metres deep. Those that come from walking are so far off at first. */
const [GOES, BOW, COMES] = [0.5, 0.1, [0.06, 0, 0.05]] as const;

/** How far a finger is closed over the keys, when it is lifted, and when it strikes one, and how many seconds after its turn has come it is done with the last two. */
const [RESTS, LIFTS, STRIKES, LIFTED, STRUCK] = [0.55, 0.1, 1.35, 0.05, 0.13];
/** How far a hand goes to the side and over the keys now and then, and how much it helps a finger, in metres. */
const [WANDERS, HELPS] = [[0.02, 0.012], 0.008] as const;
/** What they look at while they type. */
const SCREEN: Point = [0, 1.12, 0.3];
/** How far they bow while they plug something in, and lean into it. How fast they do that, and how fast a hand wanders, in shares a second. */
const [BOWS, WEIGHT, FOLLOWS] = [0.27, 0.45, 7];

interface Arm {
  readonly at: Vector3;
  readonly aims: Vector3;
  readonly touches: Vector3;
  /** How far all of that was off when they began with what they do now. */
  readonly off: readonly [Vector3, Vector3, Vector3];
  shape: Shape;
  closes: number | readonly number[];
  /** Seconds since the thumb and each of the fingers have struck a key. */
  readonly struck: number[];
  readonly wanders: Vector3;
  readonly wandersTo: Vector3;
}
const newArm = (): Arm => ({
  at: new Vector3(), aims: new Vector3(), touches: new Vector3(), off: [new Vector3(), new Vector3(), new Vector3()],
  shape: "types", closes: RESTS, struck: Array.from({ length: 5 }, () => 1), wanders: new Vector3(), wandersTo: new Vector3(),
});

/** What somebody has their hands on who stands at the keys of a rack: those, or the part that they plug in. */
export class AtKeys implements Workable {
  readonly effort = newEffort();
  /** The part that they plug in, or did a moment ago. It is so far from where it goes, in metres, and grows in their hand from 0 to 1. */
  readonly part = { kind: undefined as Part | undefined, off: new Vector3(), size: 0 };
  private readonly arms: Readonly<Record<Side, Arm>> = { L: newArm(), R: newArm() };
  private task: Part | "types" | undefined;
  /** For how many seconds they have done that, and how deep the bow is that their hands made for it. */
  private since = 0;
  private bow = 0;
  private readonly looks = new Vector3(...SCREEN);
  private next: Side = "L";
  /** Seconds until the next key. */
  private pause = 0;

  constructor(
    /** The front of the rack, which looks to +z. */
    private readonly front: Object3D,
    private readonly rack: Pick<Workable, "isSlammed">,
  ) {}

  get isSlammed(): boolean {
    return this.rack.isSlammed;
  }

  /** How far a part is in, from 0 to 1. The server says when it is. */
  get plugShare(): number {
    const { task } = this;
    return task && task !== "types" ? Math.min(1, (this.since * 1000) / PLUG_MS[task]) : 0;
  }

  /** They strike a key, now with one hand and then with the other one. */
  tap(): void {
    const { struck, wandersTo } = this.arms[this.next];
    struck[Math.random() < 0.12 ? 0 : 1 + Math.floor(Math.random() * 4)] = 0;
    if (Math.random() < 0.3) wandersTo.set(MathUtils.randFloatSpread(2) * WANDERS[0], 0, MathUtils.randFloatSpread(2) * WANDERS[1]);
    this.next = this.next === "L" ? "R" : "L";
    cue("key", this.front.getWorldPosition(spot));
  }

  hold(side: Side, out: Hold): void {
    const { at, aims, touches, shape, closes } = this.arms[side];
    this.front.localToWorld(out.at.copy(at));
    aiming(side, aims.x, aims.y, aims.z, out.turn).premultiply(this.front.getWorldQuaternion(whole));
    [out.touches, out.shape, out.closes] = [touches.toArray(), shape, closes];
    this.front.localToWorld(this.effort.sees.copy(this.looks));
  }

  /** `works` says whether somebody is there. */
  update(works: boolean, needs: RackNeed, delta: number): void {
    const { part, effort, looks, task: before } = this;
    const task = !works ? undefined : needs === "usb" || needs === "lan" ? needs : "types";
    this.since = task === before ? this.since + delta : 0;
    if (task !== before) [this.task, this.bow] = [task, before ? BOW : 0];
    const plugs = task === "types" ? undefined : task;
    if (plugs) [part.kind, part.size] = [plugs, smoothstep(this.since, ...SHOWN)];
    else part.size = Math.max(0, part.size - delta / HIDES);
    // Hands that let go do so from where they are.
    if (!task) return;

    this.type(needs === "repair", delta);
    const left = 1 - smootherstep(this.since, 0, GOES);
    for (const side of SIDES) this.move(side, plugs, before, left, delta);

    const share = 1 - Math.exp(-FOLLOWS * delta);
    const push = plugs ? smoothstep(this.plugShare, ...PUSHES) : 0;
    looks.lerp(way.set(...(plugs ? RACK.sockets[plugs] : SCREEN)), share);
    effort.back += (-WEIGHT * push - effort.back) * share;
    effort.bow += ((plugs ? BOWS : 0) - effort.bow) * share;
    effort.turn += ((plugs ? PLUGS[plugs].turn : 0) - effort.turn) * share;
  }

  private move(side: Side, plugs: Part | undefined, before: Part | "types" | undefined, left: number, delta: number): void {
    const { part } = this;
    const arm = this.arms[side];
    const { at, aims, touches, struck, wanders, off } = arm;
    const does = !plugs ? TYPES : PLUGS[plugs].side === side ? PLUGGED : STEADIES;
    const now = [at, aims, touches];
    if (this.since === 0) now.forEach((one, i) => off[i]!.copy(one));

    at.set(does.at[0] * OUT[side], does.at[1], does.at[2]);
    aims.set(...does.aims);
    touches.set(...TOUCHES[does.shape]);
    arm.shape = does.shape;
    if (!plugs) {
      at.add(wanders.lerp(arm.wandersTo, 1 - Math.exp(-FOLLOWS * delta)));
      at.y += HELPS * Math.max(...struck.map((since) => Math.sin(Math.PI * Math.min(1, since / STRUCK))));
      arm.closes = struck.map((since) => (since < LIFTED ? LIFTS : since < STRUCK ? STRIKES : RESTS));
    } else if (does === PLUGGED) {
      at.set(...POCKET).multiplyScalar(1 - smootherstep(this.since, ...BROUGHT)).add(held(plugs));
      at.z += HELD * (1 - smootherstep(this.plugShare, ...PUSHES));
      arm.closes = part.size;
    } else arm.closes = AROUND_EDGE;

    if (this.since === 0) {
      if (before) now.forEach((one, i) => off[i]!.sub(one));
      else [off[0].set(COMES[0] * OUT[side], COMES[1], COMES[2]), off[1].set(0, 0, 0), off[2].set(0, 0, 0)];
    }
    now.forEach((one, i) => one.addScaledVector(off[i]!, left));
    at.z += this.bow * 4 * left * (1 - left);
    if (plugs && does === PLUGGED) part.off.copy(at).sub(held(plugs));
  }

  /** Whoever repairs it types all the time, a few keys at once. What they type at a command comes on top of that. */
  private type(works: boolean, delta: number): void {
    for (const side of SIDES) this.arms[side].struck.forEach((since, i, all) => (all[i] = since + delta));
    if (!works) return;
    this.pause -= delta;
    if (this.pause > 0) return;
    this.tap();
    this.pause = Math.random() < 0.12 ? 0.5 + Math.random() * 0.8 : 0.09 + Math.random() * 0.16;
  }
}

/** Where a hand holds a part that is in its socket. */
function held(part: Part): Vector3 {
  const [x, y, z] = RACK.sockets[part];
  return spot.set(x, y, z + PLUGS[part].grip);
}

const whole = new Quaternion();
const [way, spot] = [new Vector3(), new Vector3()];
