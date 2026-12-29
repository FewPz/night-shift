import type { Item } from "@night-shift/shared";
import { type Bone, CubicInterpolant, type Group, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { cue } from "../sound/cues";
import type { ThingKind, ThingView } from "../things/thing-view";
import type { BurstKind, Bursts } from "./bursts";
import type { Side } from "./feet";
import { type Hands, type Outside, type Point, pointing, type Shape, TOUCHES } from "./hand";
import { newPlace, placeOf } from "./limb";
import { DRINKS, FLIES, HEARD, Meal } from "./meal";
import { Ribbons } from "./ribbons";

const { clamp, smoothstep } = MathUtils;

/** How a hand holds something: which place of it is where in the hand, and which way its front and its top look there, see `Hand.spot`. */
interface Held {
  side?: Side;
  of: Point;
  at: Point;
  front: Point;
  up: Point;
  shape: Shape;
  /** How far the hand is closed, or what it closes around, which sees the place in question. */
  closes: number | Outside;
  /** How large it is in the hand, if not as large as it is. */
  size?: number;
}
/** Metres to the outside of something with straight sides, which goes so far to all sides of its middle. */
const block = (long: number, high: number, deep: number, middle = 0): Outside => ({ x, y, z }) => {
  const [a, b, c] = [Math.abs(x) - long, Math.abs(y - middle) - high, Math.abs(z) - deep];
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0);
};
/** The same of a cup that gets wider towards the top. */
const cup = (low: number, wider: number): Outside => ({ x, y, z }) => Math.hypot(x, z) - low - wider * y;
/** A can with a nozzle on top. */
const can: Outside = ({ x, y, z }) => {
  const far = Math.hypot(x, z);
  return Math.min(Math.max(far - 0.0325, y - 0.168), Math.max(far - 0.0115, y - 0.2));
};

const HELD: Readonly<Record<Item, Held>> = {
  duster: { of: [0, 0.138, 0], at: [0.08, 0, 0.044], front: [1, 0, 0], up: [0, 1, 0], shape: "sprays", closes: can },
  keycaps: { of: [0, 0, 0], at: [0.088, 0, 0.02], front: [1, 0, 0], up: [0, 0, 1], shape: "types", closes: 0.5, size: 0.72 },
  keyboard: { of: [-0.185, 0, 0], at: [0.085, 0, 0.034], front: [0, -1, 0], up: [0, 0, 1], shape: "holds", closes: block(0.222, 0.02, 0.086) },
  // The end of its cable. The mouse itself is far from the hand.
  mouse: { of: [0, 0, 0], at: [0.076, -0.036, 0.03], front: [1, 0, 0], up: [0, 1, 0], shape: "grips", closes: 1 },
  trap: { of: [0, 0.011, 0.074], at: [0.089, 0, 0.032], front: [1, 0, 0], up: [0, 0, 1], shape: "grips", closes: 0.78 },
  firewall: { of: [0.063, 0.025, 0], at: [0.085, 0, 0.035], front: [0, 1, 0], up: [0, 0, 1], shape: "holds", closes: block(0.1, 0.021, 0.064, 0.025) },
  // Both cups are upright in front of the mouth, where the left hand holds one and the right hand the other one, see `Meal`.
  noodles: { side: "L", of: [0, 0.055, 0], at: [0.085, 0, 0.063], front: [-0.493, 0.087, 0.866], up: [0.174, 0.985, 0], shape: "grips", closes: cup(0.0335, 0.137) },
  coffee: { of: [0, 0.06, 0], at: [0.085, 0, 0.055], front: [-0.071, -0.195, 0.978], up: [0.335, 0.919, 0.208], shape: "grips", closes: cup(0.03, 0.097) },
};

/** How the right hand comes out of a box with something, if it does not hold that in the same way as somebody who uses it. */
const FOUND: Readonly<Partial<Record<ThingKind, Held>>> = {
  usb: { of: [0, 0, 0], at: TOUCHES.plugs, front: [-1, 0, 0], up: [0, 1, 0], shape: "plugs", closes: 1 },
  lan: { ...HELD.trap, of: [0, 0.013, 0.06] },
  keyboard: { ...HELD.keyboard, of: [0, 0, -0.05], front: [0, 1, 0], up: [0, 0, -1] },
  mouse: { of: [0, 0, 0], at: [0.09, 0.005, 0.034], front: [0.25, 1, 0], up: [0, 0, -1], shape: "grips", closes: block(0.031, 0.018, 0.055) },
  keycaps: { of: [0, 0.012, 0], at: [0.092, 0.01, 0.032], front: [0, 1, 0], up: [0, 0, 1], shape: "grips", closes: 0.58, size: 0.6 },
  noodles: { ...HELD.noodles, side: "R" },
};
/** Seconds until a hand has closed around such a thing, in which that is there, for which it stays in the hand of somebody who gets up, and in which it is gone then. */
const [CLOSES, COMES, STAYS, GOES] = [0.5, 0.12, 0.45, 0.2];

/**
 * The right arm at one moment, as the chest sees it: the wrist from the shoulder, which way the fingers and the thumb point,
 * and on which side the elbow is. The rest of them turns to the left, and bows, in radians.
 */
interface Arm {
  wrist: Point;
  fingers: Point;
  thumb: Point;
  elbow?: Point;
  turn?: number;
  bow?: number;
}
type Key = readonly [at: number, arm: Arm];

const DOWN: Point = [0.4, -1, 0.4];
/** The hand hangs beside them again. */
const HANGS: Arm = { wrist: [0.1, -0.5, -0.04], fingers: [0.15, -1, -0.2], thumb: [0, 0.2, -1], elbow: [0.3, 0, 1] };
/** Down to the floor. The chest looks there as well, so that it is ahead of them. */
const LOW: Arm = { wrist: [0.05, 0.08, -0.5], fingers: [-0.1, 0.5, -0.85], thumb: [-1, 0.1, 0.1], elbow: [1, 0, 0.2], bow: 0.85 };
/** The same with something that they hold by its side. */
const SERVES: Arm = { ...LOW, wrist: [0.14, 0.04, -0.51], fingers: [-0.75, 0.1, -0.66], thumb: [0.05, 1, 0.1], bow: 1 };

/** What somebody does to use an item: where the arm is when, after how many seconds it has left the hand, and until when they are down on the floor. */
interface Use {
  arms: readonly [Key, ...Key[]];
  gone: number;
  low?: number;
  /** What flies from where it is, after how many seconds, and how much of it. */
  flies?: readonly (readonly [at: number, kind: BurstKind, share: number])[];
}
const UPRIGHT: Arm = { wrist: [0.04, -0.29, -0.27], fingers: [-0.3, 0.08, -1], thumb: [0.08, 1, 0.06] };

const USES: Readonly<Record<Exclude<Item, keyof typeof HEARD>, Use>> = {
  duster: {
    gone: 0.72, flies: Array.from({ length: 10 }, (_, i) => [0.17 + i * 0.04, "mist", 0.4] as const),
    arms: [
      [0, UPRIGHT],
      [0.15, { wrist: [-0.06, 0.03, -0.46], fingers: [0.02, 0.04, -1], thumb: [0.12, 1, 0.04], turn: 0.34, bow: 0.05 }],
      [0.56, { wrist: [-0.08, 0.03, -0.47], fingers: [-0.06, 0.04, -1], thumb: [0.12, 1, 0.04], turn: 0.4, bow: 0.05 }],
      [0.95, HANGS],
    ],
  },
  keycaps: {
    gone: 0.27, flies: [[0.27, "keys", 1]],
    arms: [
      [0, { wrist: [0.03, -0.27, -0.25], fingers: [-0.35, 0.12, -1], thumb: [1, 0.05, -0.35] }],
      [0.08, { wrist: [0.13, -0.06, -0.08], fingers: [0, 0.6, -0.7], thumb: [0.5, 0.7, 0.5], turn: -0.2 }],
      [0.18, { wrist: [0.15, 0.2, 0.1], fingers: [0, 1, 0.45], thumb: [-1, 0, 0.2], elbow: [1, -0.4, -0.2], turn: -0.5, bow: -0.08 }],
      [0.3, { wrist: [-0.04, 0.16, -0.47], fingers: [0, 0.35, -1], thumb: [-1, 0.1, 0], elbow: [1, -0.5, 0], turn: 0.42, bow: 0.14 }],
      [0.44, { wrist: [-0.24, -0.16, -0.36], fingers: [-0.4, -0.7, -0.7], thumb: [-0.8, 0.6, -0.1], elbow: [1, -0.2, 0], turn: 0.5, bow: 0.18 }],
      [0.95, HANGS],
    ],
  },
  keyboard: {
    gone: 0.62, flies: [[0.31, "keys", 0.6]],
    arms: [
      [0, { wrist: [0.1, -0.2, -0.22], fingers: [0.1, 0.5, -1], thumb: [-0.6, 0.8, 0.35] }],
      [0.16, { wrist: [0.17, 0.19, 0.08], fingers: [0.3, 0.9, 0.55], thumb: [-1, 0.3, 0.05], elbow: [1, -0.4, -0.2], turn: -0.5, bow: -0.08 }],
      [0.3, { wrist: [-0.02, 0.09, -0.46], fingers: [-0.05, -0.05, -1], thumb: [-1, 0.35, 0], elbow: [1, -0.5, 0], turn: 0.36, bow: 0.16 }],
      [0.42, { wrist: [-0.2, -0.16, -0.38], fingers: [-0.45, -0.65, -0.65], thumb: [-0.8, 0.6, -0.05], elbow: [1, -0.3, 0], turn: 0.5, bow: 0.2 }],
      [1, HANGS],
    ],
  },
  mouse: {
    gone: 0.7,
    arms: [
      [0, { wrist: [0.06, -0.2, -0.27], fingers: [-0.3, 0.05, -1], thumb: [0.05, 1, 0.1] }],
      [0.13, { wrist: [0.2, 0.26, 0.02], fingers: [0.2, 0.9, 0.2], thumb: [-0.5, 0.2, 0.8], elbow: [1, -0.4, 0], turn: -0.45 }],
      [0.33, { wrist: [-0.08, 0.1, -0.44], fingers: [-0.1, 0.05, -1], thumb: [-0.6, 0.8, 0], elbow: [1, -0.5, 0], turn: 0.34, bow: 0.1 }],
      [0.48, { wrist: [-0.34, -0.06, -0.28], fingers: [-0.9, -0.2, -0.4], thumb: [-0.4, 0.9, 0], elbow: [0.5, -0.8, -0.2], turn: 0.55, bow: 0.12 }],
      [1, HANGS],
    ],
  },
  trap: {
    gone: 0.36, low: 0.5,
    arms: [
      [0, { wrist: [0.09, -0.44, -0.14], fingers: [-0.05, -1, -0.35], thumb: [0, 0.35, -1], elbow: [0.4, -0.2, 1] }],
      [0.18, { ...LOW, wrist: [0.1, -0.08, -0.45], bow: 0.55 }], [0.36, LOW], [0.46, LOW], [0.9, HANGS],
    ],
  },
  firewall: {
    gone: 0.36, low: 0.5,
    arms: [
      [0, { wrist: [0.12, -0.3, -0.24], fingers: [-1, 0.05, -0.5], thumb: [0.4, 0, -1] }],
      [0.18, { ...SERVES, wrist: [0.17, -0.1, -0.42], bow: 0.55 }], [0.36, SERVES], [0.46, { ...SERVES, wrist: [0.23, 0.04, -0.47] }], [0.9, HANGS],
    ],
  },
};
/** Seconds until they have used it up. Somebody who eats does so for as long as the server says. */
const longOf = (item: Item) => (item === "noodles" ? Infinity : item === "coffee" ? DRINKS : USES[item].arms.at(-1)![0]);

/** Where a mouse is that somebody swings on its cable, as their body sees it from the hand, in metres. It hangs at first. */
const LONG = 0.24;
const SWUNG: readonly (readonly [at: number, ...Point])[] = [
  [0, 0, -LONG, 0], [0.1, 0.28, -0.1, 0.3], [0.2, 0.68, 0.12, 0.3], [0.27, 0.62, 0.06, -0.5], [0.33, 0.02, -0.02, -0.98], [0.42, -0.72, -0.1, -0.42], [0.55, -0.62, -0.32, 0.2], [0.7, -0.2, -0.5, 0.1],
];
/** Seconds to lift a hand with something in it, or to strike with it, and to lower it again. */
const [LIFTS, STRIKES, LOWERS] = [0.46, 0.2, 0.52];
/** Where on an item something comes out, and which way it goes, as the body sees it. Whatever is not here flies ahead from its middle. */
const OUTLETS: Partial<Record<BurstKind, { at: Point; way?: Point; of?: "fork" }>> = {
  mist: { at: [0, 0.1885, -0.134] }, steam: { at: [0, 0.098, 0], way: [0, 1, 0] }, drops: { at: [0, 0, -0.092], way: [0, -1, 0], of: "fork" }, vapour: { at: [0, 0.13, 0], way: [0, -1, 0] },
};

/** How high the soup is in its cup, in metres. */
const SOUP = 0.0865;

/** So many numbers say how the arm is at one moment: where the wrist is, how the hand is turned, where the elbow is, and what the body does. */
const SIZE = 12;
const [TURN, ELBOW] = [3, 7];

/** What somebody uses or eats, which is in their hand for as long as that takes. It changes a body that already stands or walks. For looks only. */
export class InHand {
  /** What they carry, as the server says. */
  carries: Item | "" = "";
  eats = false;
  private isShown = true;
  /** Of the mouse, which swings at the end of it. It has to be in the scene. */
  readonly cable: Ribbons;
  private readonly views = new Map<Held, ThingView>();
  /** How far each finger closes around each of them. */
  private readonly closes = new Map<Held, number | readonly number[]>();
  private readonly motions = new Map<Item, CubicInterpolant>();
  private used: { item: Item; since: number } | undefined;
  /** When they began to eat. */
  private began = 0;
  /** What they used last, and for how long. The hand goes down slowly. */
  private last: { readonly item: Item; readonly since: number } = { item: "coffee", since: 0 };
  private there = 0;
  /** What they take out of a box, for how many seconds they have had it, and since when nobody says so any more. */
  private found: { readonly kind: ThingKind; since: number; left: number } | undefined;
  private readonly meal: Meal;
  private readonly place = newPlace();
  private readonly swung = new CubicInterpolant(new Float32Array(SWUNG.map(([at]) => at)), new Float32Array(SWUNG.flatMap(([, ...at]) => at)), 3, new Float32Array(3));
  /** Where the mouse is in the world. */
  private readonly end = new Vector3();
  private readonly falls = new Vector3();
  private isLoose = true;

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly hands: Hands,
    private readonly make: (kind: ThingKind) => ThingView,
    private readonly bursts: Bursts | undefined,
  ) {
    this.meal = new Meal(bones, hands);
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
  get held(): ThingKind | "" {
    return this.found?.kind ?? (this.used || this.there > 0.3 ? this.last.item : "");
  }

  /** They are down on the floor to lay something there. */
  get low(): boolean {
    const { used } = this;
    return used !== undefined && !(used.item in HEARD) && used.since < (USES[used.item as keyof typeof USES].low ?? 0);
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
    const view = this.views.get(HELD[this.last.item]);
    return this.last.item === "mouse" || !view ? to.copy(this.end) : view.group.getWorldPosition(to);
  }

  /** `free` says whether both hands have nothing else to do. */
  update(free: boolean, group: Group, seconds: number, delta: number): void {
    const eats = this.eats && this.carries === "noodles";
    if (eats && free && this.used?.item !== "noodles") [this.used, this.began] = [{ item: "noodles", since: 0 }, seconds];
    const { used } = this;
    const before = used?.since ?? 0;
    if (used) {
      // The server says for how long somebody eats, also while the picture stands still.
      used.since = used.item === "noodles" ? seconds - this.began : used.since + delta;
      this.last = used;
      if (!free || used.since > longOf(used.item) || (used.item === "noodles" && !eats)) this.used = undefined;
    }
    this.there = clamp(this.there + (this.used ? delta / (this.last.item in HEARD ? LIFTS : STRIKES) : -delta / LOWERS), 0, 1);
    for (const view of this.views.values()) view.group.visible = false;
    this.cable.mesh.visible = false;
    if (this.there === 0) {
      this.isLoose = true;
      return;
    }
    const { item, since } = this.last;
    const held = HELD[item];
    const [view, share] = [this.viewOf(item, held), smoothstep(this.there, 0, 1)];
    if (item === "noodles") this.meal.eat(view, since, share);
    else if (item === "coffee") this.meal.drink(view, since, share);
    else this.pose(item, since, share);
    group.updateMatrixWorld(true);

    const { side = "R", shape, size = 1 } = held;
    const large = size * this.grown(item, since);
    if (large > 0) this.hands[side].grasp(shape, this.closes.get(held));
    else if (this.used) this.hands[side].grasp("open");
    if (large > 0 && this.isShown) {
      view.group.visible = true;
      view.group.scale.setScalar(large);
      if (item === "mouse") this.swing(view, group, delta);
      if (item === "noodles") this.meal.serve(view, since, large, delta);
      view.shine(group.position);
    }
    if (this.used) this.tell(item, before, since, view, group);
  }

  /** Puts what they find into their right hand, which has to be in its place already. It stays there for a moment when they get up. */
  find(kind: ThingKind | undefined, group: Group, delta: number): void {
    if (kind && this.found?.kind !== kind) this.found = { kind, since: -CLOSES, left: 0 };
    const { found } = this;
    if (!found) return;
    // Whoever gets up has it, however few pictures there were until then.
    found.since = (kind ? found.since : Math.max(found.since, 0)) + delta;
    found.left = kind ? 0 : found.left + delta;
    if (this.used || found.left > STAYS + GOES) return void (this.found = undefined);
    if (found.since < 0) return;
    const held = FOUND[found.kind] ?? HELD[found.kind as Item];
    const { group: thing } = this.viewOf(found.kind, held);
    this.hands.R.grasp(held.shape, this.closes.get(held));
    thing.visible = this.isShown;
    thing.scale.setScalar(Math.max(0.001, (held.size ?? 1) * smoothstep(found.since, 0, COMES) * (1 - smoothstep(found.left, STAYS, STAYS + GOES))));
    this.views.get(held)!.shine(group.position);
  }

  /** Lets everybody hear and see what has just happened. */
  private tell(item: Item, before: number, since: number, view: ThingView, group: Group): void {
    const comes = (at: number) => before <= at && at < since;
    const isMeal = item === "noodles" || item === "coffee";
    if (isMeal) for (const [at, what, strength] of HEARD[item]) if (comes(at)) cue(what, group.localToWorld(goal.copy(this.meal.lips)), strength);
    for (const [at, kind, share] of (isMeal ? FLIES[item] : USES[item].flies) ?? []) {
      if (!comes(at) || !this.bursts) continue;
      const outlet = OUTLETS[kind];
      // A little upwards in any case, because everything falls.
      pole.set(...(outlet?.way ?? [0, 0.08, -1])).applyQuaternion(group.quaternion).normalize();
      if (outlet) (outlet.of ? view.fork! : view.group).localToWorld(goal.set(...outlet.at));
      else this.read(goal);
      // Drops fall back into the soup.
      this.bursts.burst(kind, goal, pole, kind === "drops" ? view.group.localToWorld(grip.set(0, SOUP, 0)).y : group.position.y, share);
    }
  }

  /** It comes out of nowhere, and goes there again, but that takes a moment. */
  private grown(item: Item, since: number): number {
    const comes = smoothstep(since, 0.02, 0.18);
    if (item === "noodles" || item === "coffee") return this.used ? comes : comes * smoothstep(this.there, 0.15, 0.6);
    const { gone } = USES[item];
    return this.used ? comes * (1 - smoothstep(since, gone, gone + 0.05)) : 0;
  }

  /** Puts the arm where it belongs, as far as it has got. */
  private pose(item: keyof typeof USES, since: number, share: number): void {
    const { bones, place } = this;
    const [x, y, z, qx, qy, qz, qw, ex, ey, ez, turn, bow] = this.motionOf(item).evaluate(since) as Float32Array as unknown as number[];
    const lean = (name: string, down: number, aside: number) => {
      bones[name]!.rotation.x -= down * bow! * share;
      bones[name]!.rotation.y += aside * turn! * share;
    };
    lean("spine", 0.45, 0.4);
    lean("chest", 0.55, 0.6);
    lean("neck", -0.3, -0.4);
    lean("head", -0.4, -0.5);
    // The other arm hangs straight down all the same.
    bones["armL"]!.quaternion.premultiply(whole.setFromAxisAngle(pole.set(1, 0, 0), bow! * share));
    placeOf(bones["chest"]!, place);
    goal.set(x!, y!, z!).add(bones["armR"]!.position).applyQuaternion(place.turn).add(place.at);
    pole.set(ex!, ey!, ez!).applyQuaternion(place.turn);
    this.hands.R.reach(goal, whole.set(qx!, qy!, qz!, qw!).normalize().premultiply(place.turn), pole, share);
  }

  /** The mouse hangs on its cable, or flies around them. */
  private swing({ group: mouse }: ThingView, group: Group, delta: number): void {
    const { end, falls, cable } = this;
    const hand = this.bones["handR"]!.localToWorld(this.hands.R.spot(HELD.mouse.at, grip));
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

  private viewOf(kind: ThingKind, held: Held): ThingView {
    let view = this.views.get(held);
    if (view) return view;
    view = this.make(kind);
    this.views.set(held, view);
    const { group } = view;
    const { side = "R", of, at, front, up, shape, closes, size = 1 } = held;
    const hand = this.hands[side];
    if (held === HELD.mouse) this.cable.mesh.add(group);
    else {
      const [ahead, above] = [hand.spot(front, new Vector3()).normalize(), hand.spot(up, new Vector3()).normalize()];
      const right = new Vector3().crossVectors(ahead, above).normalize();
      group.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(right, ahead), ahead.negate()));
      group.position.set(...of).multiplyScalar(-size).applyQuaternion(group.quaternion).add(hand.spot(at, goal));
      this.bones[`hand${side}`]!.add(group);
    }
    const undo = group.quaternion.clone().invert();
    this.closes.set(held, typeof closes === "number" ? closes : hand.touches(shape, (spot) => closes(goal.copy(spot).sub(group.position).applyQuaternion(undo))).map(([, to]) => to));
    return view;
  }

  private motionOf(item: keyof typeof USES): CubicInterpolant {
    let motion = this.motions.get(item);
    if (!motion) {
      const { arms } = USES[item];
      const values = arms.map(([, arm]) => this.numbersOf(arm));
      // The same turn can be written in two ways, of which the nearer one has to be taken.
      for (let i = 1; i < values.length; i++) {
        const [a, b] = [values[i - 1]!, values[i]!];
        let same = 0;
        for (let k = TURN; k < ELBOW; k++) same += a[k]! * b[k]!;
        if (same < 0) for (let k = TURN; k < ELBOW; k++) b[k]! *= -1;
      }
      motion = new CubicInterpolant(new Float32Array(arms.map(([at]) => at)), new Float32Array(values.flat()), SIZE, new Float32Array(SIZE));
      this.motions.set(item, motion);
    }
    return motion;
  }

  private numbersOf({ wrist, fingers, thumb, elbow = DOWN, turn = 0, bow = 0 }: Arm): number[] {
    const { x, y, z, w } = this.hands.R.turnOf(pointing(new Vector3(...fingers), new Vector3(...thumb), new Quaternion()), whole);
    return [...wrist, x, y, z, w, ...elbow, turn, bow];
  }
}

const [goal, pole, grip] = [new Vector3(), new Vector3(), new Vector3()];
const whole = new Quaternion();
