import type { Item } from "@night-shift/shared";
import { type Bone, CubicInterpolant, type Group, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { ThingView } from "../things/thing-view";
import type { BurstKind, Bursts } from "./bursts";
import { Limb, newPlace, placeOf } from "./limb";
import { Ribbons } from "./ribbons";

const { clamp, smootherstep } = MathUtils;

type Point = readonly [x: number, y: number, z: number];

/**
 * The right arm at one moment, as the chest sees it: the wrist from the shoulder, which way the fingers and the thumb point,
 * and on which side the elbow is. The rest of them turns to the left, bows, and puts the head back, in radians.
 */
interface Arm {
  wrist: Point;
  fingers: Point;
  thumb: Point;
  elbow?: Point;
  turn?: number;
  bow?: number;
  nod?: number;
}
type Key = readonly [at: number, arm: Arm];

const DOWN: Point = [0.4, -1, 0.4];
/** The hand hangs beside them again. */
const HANGS: Arm = { wrist: [0.1, -0.5, -0.04], fingers: [0.15, -1, -0.2], thumb: [0, 0.2, -1], elbow: [0.3, 0, 1] };
/** Down to the floor. The chest looks there as well, so that it is ahead of them. */
const LOW: Arm = { wrist: [0.05, 0.05, -0.5], fingers: [-0.1, 0.1, -1], thumb: [-1, 0.2, 0.1], elbow: [1, 0, 0.2], bow: 0.46 };

interface Manner {
  /** Whether it lies on the open hand. Otherwise the hand is closed around it. */
  flat?: true;
  /** Where it is in the hand, from the wrist: along the fingers, towards the thumb, and out of the palm. */
  at: Point;
  /** How it is held before it is used. */
  carried: Arm;
  /** What somebody does to use it, in seconds, after which of them it is not in the hand any more, and until when they are down on the floor. */
  used: readonly Key[];
  gone: number;
  low?: number;
  /** What flies from where it is, after how many seconds, and how much of it. */
  flies?: readonly (readonly [at: number, kind: BurstKind, share: number])[];
}

const UPRIGHT: Arm = { wrist: [0.04, -0.29, -0.27], fingers: [-0.3, 0.08, -1], thumb: [0.08, 1, 0.06] };
const ON_PALM: Arm = { wrist: [0.03, -0.27, -0.25], fingers: [-0.35, 0.12, -1], thumb: [1, 0.05, -0.35] };
/** With a cup at the mouth. */
const DRINKS: Arm = { wrist: [-0.085, 0.075, -0.12], fingers: [-0.45, 0.25, -0.85], thumb: [0.05, 0.86, 0.5], elbow: [0.8, -0.8, 0], nod: 0.16 };
const LAYS: readonly Key[] = [[0.18, { ...LOW, wrist: [0.1, -0.08, -0.45], bow: 0.3 }], [0.36, LOW], [0.46, LOW], [0.9, HANGS]];

export const MANNERS: Readonly<Record<Item, Manner>> = {
  duster: {
    at: [0.078, -0.075, 0.045], carried: UPRIGHT, gone: 0.72, flies: Array.from({ length: 10 }, (_, i) => [0.17 + i * 0.04, "mist", 0.4] as const),
    used: [
      [0.15, { wrist: [-0.06, 0.03, -0.46], fingers: [0.02, 0.04, -1], thumb: [0.12, 1, 0.04], turn: 0.34, bow: 0.05 }],
      [0.56, { wrist: [-0.08, 0.03, -0.47], fingers: [-0.06, 0.04, -1], thumb: [0.12, 1, 0.04], turn: 0.4, bow: 0.05 }],
      [0.95, HANGS],
    ],
  },
  keycaps: {
    flat: true, at: [0.082, -0.002, 0.013], carried: ON_PALM, gone: 0.27, flies: [[0.27, "keys", 1]],
    used: [
      [0.08, { wrist: [0.13, -0.06, -0.08], fingers: [0, 0.6, -0.7], thumb: [0.5, 0.7, 0.5], turn: -0.2 }],
      [0.18, { wrist: [0.15, 0.2, 0.1], fingers: [0, 1, 0.45], thumb: [-1, 0, 0.2], elbow: [1, -0.4, -0.2], turn: -0.5, bow: -0.08 }],
      [0.3, { wrist: [-0.04, 0.16, -0.47], fingers: [0, 0.35, -1], thumb: [-1, 0.1, 0], elbow: [1, -0.5, 0], turn: 0.42, bow: 0.14 }],
      [0.44, { wrist: [-0.24, -0.16, -0.36], fingers: [-0.4, -0.7, -0.7], thumb: [-0.8, 0.6, -0.1], elbow: [1, -0.2, 0], turn: 0.5, bow: 0.18 }],
      [0.95, HANGS],
    ],
  },
  keyboard: {
    flat: true, at: [0.066, 0.17, 0.034], gone: 0.62, flies: [[0.31, "keys", 0.6]],
    carried: { wrist: [0.1, -0.2, -0.22], fingers: [-0.2, 0.35, -1], thumb: [0.28, 1, 0.42] },
    used: [
      [0.16, { wrist: [0.4, 0.04, 0.16], fingers: [0.85, -0.3, 0.45], thumb: [0.35, 1, 0.25], elbow: [0.3, -1, 0.3], turn: -0.62, bow: -0.04 }],
      [0.3, { wrist: [-0.06, 0.05, -0.49], fingers: [-0.1, -0.35, -1], thumb: [0.12, 0.9, -0.5], elbow: [0.9, -0.5, 0], turn: 0.3, bow: 0.16 }],
      [0.42, { wrist: [-0.4, -0.05, -0.27], fingers: [-0.95, -0.2, -0.3], thumb: [-0.35, 1, -0.3], elbow: [0.4, -0.8, -0.4], turn: 0.7, bow: 0.16 }],
      [1, HANGS],
    ],
  },
  mouse: {
    at: [0.078, 0, 0.02], gone: 0.7,
    carried: { wrist: [0.06, -0.2, -0.27], fingers: [-0.3, 0.05, -1], thumb: [0.05, 1, 0.1] },
    used: [
      [0.13, { wrist: [0.2, 0.26, 0.02], fingers: [0.2, 0.9, 0.2], thumb: [-0.5, 0.2, 0.8], elbow: [1, -0.4, 0], turn: -0.45 }],
      [0.33, { wrist: [-0.08, 0.1, -0.44], fingers: [-0.1, 0.05, -1], thumb: [-0.6, 0.8, 0], elbow: [1, -0.5, 0], turn: 0.34, bow: 0.1 }],
      [0.48, { wrist: [-0.34, -0.06, -0.28], fingers: [-0.9, -0.2, -0.4], thumb: [-0.4, 0.9, 0], elbow: [0.5, -0.8, -0.2], turn: 0.55, bow: 0.12 }],
      [1, HANGS],
    ],
  },
  trap: {
    flat: true, at: [0.15, 0, -0.004], gone: 0.36, low: 0.5,
    carried: { wrist: [0.09, -0.44, -0.14], fingers: [-0.05, -1, -0.35], thumb: [0, 0.35, -1], elbow: [0.4, -0.2, 1] },
    used: LAYS,
  },
  firewall: { flat: true, at: [0.1, 0, 0.013], carried: ON_PALM, gone: 0.36, low: 0.5, used: LAYS },
  // Eating takes as long as the server says, see `eats`.
  noodles: { at: [0.082, -0.05, 0.052], carried: UPRIGHT, used: [[0.1, UPRIGHT]], gone: 0 },
  coffee: { at: [0.08, -0.05, 0.047], carried: UPRIGHT, gone: 1.12, used: [[0.26, DRINKS], [0.8, { ...DRINKS, thumb: [0.05, 0.6, 0.8], nod: 0.34 }], [1.05, UPRIGHT], [1.4, HANGS]] },
};

/** Where a mouse is that somebody swings on its cable, as their body sees it from the hand, in metres. It hangs at first. */
const LONG = 0.24;
const SWUNG: readonly (readonly [at: number, ...Point])[] = [
  [0, 0, -LONG, 0], [0.1, 0.28, -0.1, 0.3], [0.2, 0.68, 0.12, 0.3], [0.27, 0.62, 0.06, -0.5], [0.33, 0.02, -0.02, -0.98], [0.42, -0.72, -0.1, -0.42], [0.55, -0.62, -0.32, 0.2], [0.7, -0.2, -0.5, 0.1],
];
/** Seconds to lift a hand with something in it, and to lower it again. */
const [LIFTS, LOWERS] = [0.28, 0.4];

/** Of a hand that hangs: which way its fingers, its thumb and its palm point. */
type Axes = readonly [fingers: Vector3, thumb: Vector3, palm: Vector3];
function axesOf(fingers: Vector3, thumb: Vector3): Axes {
  fingers.normalize();
  thumb.addScaledVector(fingers, -thumb.dot(fingers)).normalize();
  return [fingers, thumb, new Vector3().crossVectors(thumb, fingers)];
}
const turnTo = (x: Vector3, y: Vector3, z: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
const turnOf = ([fingers, thumb, palm]: Axes) => turnTo(fingers, thumb, palm.clone().negate());

/** So many numbers say how the arm is at one moment. */
const SIZE = 13;
const [TURN, ELBOW, BODY] = [3, 7, 10];

/** What somebody uses or eats, which is in their right hand for as long as that takes. It changes a body that already stands or walks. For looks only. */
export class InHand {
  /** What they carry, as the server says. */
  carries: Item | "" = "";
  eats = false;
  private isShown = true;
  /** Of the mouse, which swings at the end of it. It has to be in the scene. */
  readonly cable: Ribbons;
  private readonly views = new Map<Item, ThingView>();
  private readonly motions = new Map<Item, { carried: Float32Array; used: CubicInterpolant }>();
  private used: { item: Item; since: number } | undefined;
  /** What was in it last. The hand goes down slowly. */
  private last: Item = "coffee";
  private there = 0;
  private atMouth = 0;
  /** How the hand is turned while it hangs. */
  private readonly rests: Quaternion;
  private readonly axes: Axes;
  private readonly arms: Record<"L" | "R", Limb>;
  private readonly place = newPlace();
  private readonly now = new Float32Array(SIZE);
  private readonly eating: Float32Array;
  private readonly before = [new Quaternion(), new Quaternion(), new Quaternion()] as const;
  private readonly swung = new CubicInterpolant(new Float32Array(SWUNG.map(([at]) => at)), new Float32Array(SWUNG.flatMap(([, ...at]) => at)), 3, new Float32Array(3));
  /** Where the mouse is in the world. */
  private readonly end = new Vector3();
  private readonly falls = new Vector3();
  private isLoose = true;

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly make: (item: Item) => ThingView,
    private readonly bursts: Bursts | undefined,
  ) {
    const limb = (side: string) => new Limb(bones[`arm${side}`]!, bones[`elbow${side}`]!, bones[`hand${side}`]!);
    this.arms = { L: limb("L"), R: limb("R") };
    this.axes = axesOf(bones["handR"]!.position.clone(), new Vector3(0, 0, -1));
    this.rests = turnOf(this.axes).invert();
    this.eating = this.numbersOf(DRINKS);
    this.cable = new Ribbons(1, {
      uniforms: {}, shines: false, wide: "0.0034",
      paint: /* glsl */ `void main() { gl_FragColor = vec4(vec3(0.3, 0.285, 0.24) * (0.35 + 0.65 * sqrt(max(0.0, 1.0 - vAt.y * vAt.y))), 1.0); }`,
    });
    this.cable.mesh.visible = false;
  }

  /** They use an item. It is still in their hand for a moment, whatever the server says. */
  use(item: Item): void {
    if (item !== "noodles") this.used = { item, since: 0 };
  }

  /** What is in their hand right now. Until then they have it on their back, see `OnBack`. */
  get held(): Item | "" {
    return this.used?.item ?? (this.eats ? this.carries : "");
  }

  /** They are down on the floor to lay something there. */
  get low(): boolean {
    return this.used !== undefined && this.used.since < (MANNERS[this.used.item].low ?? 0);
  }

  /** Whether the person can be seen. */
  set shown(value: boolean) {
    this.isShown = value;
    if (value) return;
    for (const view of this.views.values()) view.group.visible = false;
    this.cable.mesh.visible = false;
  }

  /** Writes where in the world the item is that they hold. Of the mouse it is the end that hits. */
  read(to: Vector3): Vector3 {
    const view = this.views.get(this.last);
    return this.last === "mouse" || !view ? to.copy(this.end) : view.group.getWorldPosition(to);
  }

  /** `free` says whether both hands have nothing else to do. */
  update(free: boolean, group: Group, seconds: number, delta: number): void {
    const { used } = this;
    const before = used?.since ?? 0;
    if (used && ((used.since += delta) > MANNERS[used.item].used.at(-1)![0] || !free)) this.used = undefined;
    const { held } = this;
    if (held) this.last = held;
    const holds = free && held !== "";
    this.there = clamp(this.there + (holds ? delta / LIFTS : -delta / LOWERS), 0, 1);
    this.atMouth = clamp(this.atMouth + (this.eats && holds ? delta / 0.35 : -delta / 0.35), 0, 1);
    for (const view of this.views.values()) view.group.visible = false;
    this.cable.mesh.visible = false;
    if (this.there === 0) {
      this.isLoose = true;
      return;
    }
    this.pose(group, seconds);
    const isGone = this.used !== undefined && this.used.since >= MANNERS[this.used.item].gone;
    if (held && !isGone && this.isShown && this.there > 0.3) this.show(held, group, delta);
    if (!this.used || !this.bursts) return;
    for (const [at, kind, share] of MANNERS[this.used.item].flies ?? []) {
      if (at < before || at >= this.used.since) continue;
      this.read(goal);
      // Out of the top of a can, and a little upwards in any case, because everything falls.
      pole.set(0, 0.08, -1).applyQuaternion(group.quaternion).normalize();
      if (kind === "mist") goal.addScaledVector(pole, 0.12).y += 0.15;
      this.bursts.burst(kind, goal, pole, group.position.y, share);
    }
  }

  /** Puts the arm where it belongs, as far as it has got. */
  private pose(group: Group, seconds: number): void {
    const { bones, now, place, before, last } = this;
    const { carried, used } = this.motionOf(last);
    if (this.used) now.set(used.evaluate(this.used.since) as Float32Array);
    else now.set(carried);
    const eats = smootherstep(this.atMouth, 0, 1);
    if (eats > 0) {
      // They swallow, and lift the cup a little more every time.
      const gulp = Math.sin(seconds * 5.2);
      for (let i = 0; i < SIZE; i++) now[i]! += (this.eating[i]! - now[i]!) * eats;
      now[1]! += gulp * 0.008 * eats;
      now[BODY + 2]! += (0.05 + gulp * 0.05) * eats;
    }
    const share = smootherstep(this.there, 0, 1);
    const [turn, bow, nod] = [now[BODY]! * share, now[BODY + 1]! * share, now[BODY + 2]! * share];
    const lean = (name: string, x: number, y: number) => {
      bones[name]!.rotation.x += x;
      bones[name]!.rotation.y += y;
    };
    lean("spine", -bow * 0.45, turn * 0.4);
    lean("chest", -bow * 0.55, turn * 0.6);
    lean("neck", bow * 0.3 + nod * 0.4, -turn * 0.4);
    lean("head", bow * 0.4 + nod * 0.6, -turn * 0.5);

    placeOf(bones["chest"]!, place);
    const [chestAt, chestTurn] = [chest.copy(place.at), whole.copy(place.turn)];
    for (const side of eats > 0 ? (["R", "L"] as const) : (["R"] as const)) {
      const [arm, elbow, hand] = [bones[`arm${side}`]!, bones[`elbow${side}`]!, bones[`hand${side}`]!];
      const out = side === "R" ? 1 : -1;
      [arm, elbow, hand].forEach((bone, i) => before[i]!.copy(bone.quaternion));
      goal.set(now[0]! * out, now[1]!, now[2]!).add(arm.position).applyQuaternion(chestTurn).add(chestAt);
      pole.set(now[ELBOW]! * out, now[ELBOW + 1]!, now[ELBOW + 2]!).applyQuaternion(chestTurn);
      this.arms[side].reach(goal, pole);
      // The left hand is the mirror image of the right one.
      turned.set(now[TURN]!, now[TURN + 1]! * out, now[TURN + 2]! * out, now[TURN + 3]!).normalize();
      placeOf(elbow, place);
      hand.quaternion.copy(place.turn.invert()).multiply(chestTurn).multiply(turned);
      // More than half of a twist is in the forearm, so that the wrist is not wrung out.
      const along = goal.copy(hand.position).normalize();
      const { x, y, z, w } = hand.quaternion;
      const twist = 2 * Math.atan2(x * along.x + y * along.y + z * along.z, w);
      const taken = 0.6 * Math.atan2(Math.sin(twist), Math.cos(twist));
      elbow.quaternion.multiply(turned.setFromAxisAngle(along, taken));
      hand.quaternion.premultiply(turned.setFromAxisAngle(along, -taken));
      const own = side === "L" ? eats * share : share;
      [arm, elbow, hand].forEach((bone, i) => bone.quaternion.slerpQuaternions(before[i]!, turned.copy(bone.quaternion), own));
    }
    group.updateMatrixWorld(true);
  }

  private show(item: Item, group: Group, delta: number): void {
    const view = this.viewOf(item);
    view.group.visible = true;
    if (item === "mouse") this.swing(view, group, delta);
    view.shine(group.position);
  }

  /** The mouse hangs on its cable, or flies around them. */
  private swing({ group: mouse }: ThingView, group: Group, delta: number): void {
    const { end, falls, cable, bones } = this;
    const hand = grip.copy(this.axes[0]).multiplyScalar(MANNERS.mouse.at[0]).addScaledVector(this.axes[2], MANNERS.mouse.at[2]);
    bones["handR"]!.localToWorld(hand);
    const [from, over, to] = cable.points as [Vector3, Vector3, Vector3];
    if (this.used) {
      const [x, y, z] = this.swung.evaluate(this.used.since) as Float32Array;
      end.set(x!, y!, z!).applyQuaternion(group.quaternion).add(hand);
      falls.set(0, 0, 0);
    } else {
      // A weight on a string: it falls, and the string pulls it back.
      if (this.isLoose || end.distanceTo(hand) > 1.5) end.copy(hand).y -= LONG;
      const step = Math.min(delta, 0.05);
      goal.copy(end);
      falls.multiplyScalar(Math.exp(-2.2 * step)).y -= 9.8 * step;
      end.addScaledVector(falls, step).sub(hand).setLength(LONG).add(hand);
      if (step > 0) falls.subVectors(end, goal).divideScalar(step).clampLength(0, 6);
    }
    this.isLoose = false;
    from.copy(hand);
    over.lerpVectors(hand, end, 0.5);
    to.copy(end);
    cable.mesh.visible = true;
    // Its nose looks to the hand.
    mouse.position.copy(end);
    mouse.lookAt(hand);
  }

  private viewOf(item: Item): ThingView {
    let view = this.views.get(item);
    if (view) return view;
    view = this.make(item);
    this.views.set(item, view);
    if (item === "mouse") this.cable.mesh.add(view.group);
    else {
      const [fingers, thumb, palm] = this.axes;
      const { flat, at } = MANNERS[item];
      const { group } = view;
      group.position.set(0, 0, 0).addScaledVector(fingers, at[0]).addScaledVector(thumb, at[1]).addScaledVector(palm, at[2]);
      // Its front looks along the fingers, and up is where the thumb or the palm is.
      const back = fingers.clone().negate();
      group.quaternion.copy(flat ? turnTo(thumb, palm, back) : turnTo(palm.clone().negate(), thumb, back));
      this.bones["handR"]!.add(group);
    }
    return view;
  }

  private motionOf(item: Item): { carried: Float32Array; used: CubicInterpolant } {
    let motion = this.motions.get(item);
    if (!motion) {
      const { carried, used } = MANNERS[item];
      const keys: readonly Key[] = [[0, carried], ...used];
      const values = keys.map(([, arm]) => this.numbersOf(arm));
      // The same turn can be written in two ways, of which the nearer one has to be taken.
      for (let i = 1; i < values.length; i++) {
        const [a, b] = [values[i - 1]!, values[i]!];
        let same = 0;
        for (let k = TURN; k < ELBOW; k++) same += a[k]! * b[k]!;
        if (same < 0) for (let k = TURN; k < ELBOW; k++) b[k]! *= -1;
      }
      motion = { carried: values[0]!, used: new CubicInterpolant(new Float32Array(keys.map(([at]) => at)), new Float32Array(values.flatMap((one) => [...one])), SIZE, new Float32Array(SIZE)) };
      this.motions.set(item, motion);
    }
    return motion;
  }

  private numbersOf({ wrist, fingers, thumb, elbow = DOWN, turn = 0, bow = 0, nod = 0 }: Arm): Float32Array {
    const hand = turnOf(axesOf(new Vector3(...fingers), new Vector3(...thumb))).multiply(this.rests);
    return new Float32Array([...wrist, hand.x, hand.y, hand.z, hand.w, ...elbow, turn, bow, nod]);
  }
}

const [goal, pole, grip, chest] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [whole, turned] = [new Quaternion(), new Quaternion()];
