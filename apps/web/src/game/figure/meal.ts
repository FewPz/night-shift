import { type Bone, MathUtils, Matrix4, type Object3D, Quaternion, Vector3 } from "three";
import type { Cue } from "../sound/cues";
import type { ThingView } from "../things/thing-view";
import type { BurstKind } from "./bursts";
import { OUT, type Side } from "./feet";
import { aiming, type Hands, type Point } from "./hand";
import { newPlace, placeOf } from "./limb";

const { clamp, lerp, smootherstep, smoothstep } = MathUtils;

/** The lips, as the head sees them. */
const LIPS: Point = [0, -0.001, -0.099];

/** Seconds until the lid is open, until the fork is in the hand, for one bite, and how many bites there are. */
const [OPENS, TAKES, BITE, BITES] = [0.46, 0.58, 0.7, 3];
/** Afterwards they look up again. */
const DONE = TAKES + BITES * BITE;
/** What happens during a bite, as shares of it: the noodles are around the fork, it is at the lips, and they are eaten. */
const [TURNED, RAISED, EATEN] = [0.34, 0.62, 0.82];
/** Where the bottom of the cup is, as the lips see it before anybody bows to it, and where in it the fork ends: while it leans there, and while it turns. */
const CUP: Point = [0, -0.235, -0.165];
const [LEANS, STIRS]: [Point, Point] = [[-0.008, 0.045, -0.012], [-0.012, 0.056, -0.01]];
/** How the left hand is turned with the cup, and the right one that takes the fork, stirs with it, and holds it to the mouth, see `aiming`. */
const HOLDS: Point = [10, 60, 90];
const [TAKING, STIRRING, EATING]: [Point, Point, Point] = [[10, 70, -5], [10, 70, 22], [40, 80, 80]];
/** The fork in the hand, see `Hand.spot`: where fingers hold it, which way it points, where its hollow side looks, and how long it is from there on. */
const FORK = { at: [0.112, 0.022, 0.062], way: [0.568, -0.26, 0.781], up: [0.607, 0.773, -0.184], long: 0.1 } as const;
/** How far fingers turn it, in radians, and how far it goes around in the soup, in metres. */
const [TWIRLS, CIRCLES] = [2.4, 0.009];

/** Seconds after which somebody drinks, how long one sip is, and when the straw is at the lips and leaves them again. */
const [SIPS, SIP, COMES, LEAVES] = [[0.52, 0.82, 1.12], 0.24, 0.5, 1.38];
/** Where the straw ends, as the cup sees it, and how the hand is turned with that. */
const STRAW: Point = [-0.013, 0.205, -0.016];
const DRINKING: Point = [20, 90, 90];
/** Where it ends on its way to the lips, as those see it. */
const WAITS: Point = [0.02, -0.13, -0.1];
/** Seconds that somebody drinks. */
export const DRINKS = 1.7;

/** What can be heard of it, and when. */
export const HEARD: Readonly<Record<"noodles" | "coffee", readonly (readonly [at: number, what: Cue, strength: number])[]>> = {
  noodles: Array.from({ length: BITES }, (_, i) => TAKES + i * BITE).flatMap((from) => [[from + RAISED * BITE, "slurp", 1], [from + 1.1 * BITE, "swallow", 0.7]] as const),
  coffee: SIPS.flatMap((at) => [[at, "sip", 0.9], [at + SIP, "swallow", 0.6]] as const),
};

/** What rises or sinks from it, once in so many seconds. */
const every = (seconds: number, from: number, to: number, kind: BurstKind) => Array.from({ length: Math.ceil((to - from) / seconds) }, (_, i) => [from + i * seconds, kind, 1] as const);
/** The same for what can be seen, and how much of it there is. The noodles drip while they are over the cup. */
export const FLIES: Readonly<Record<"noodles" | "coffee", readonly (readonly [at: number, kind: BurstKind, share: number])[]>> = {
  noodles: [
    ...every(0.08, OPENS - 0.12, DONE + 1, "steam"),
    ...Array.from({ length: BITES }, (_, i) => [0.42, 0.46, 0.5].map((share) => [TAKES + (i + share) * BITE, "drops", 1] as const)).flat(),
  ],
  // It sinks past the hand before the cup does.
  coffee: every(0.05, COMES - 0.1, LEAVES - 0.1, "vapour"),
};

/** How far somebody has got with the bite that they are at, from 0 to 1. */
const biteAt = (since: number) => clamp((since - TAKES) / BITE, 0, BITES) % 1;

/** What somebody does who eats noodles, or drinks coffee. It changes a body that already stands or walks. For looks only. */
export class Meal {
  /** Where the lips are right now, as the figure sees them. */
  readonly lips = new Vector3();
  /** The fork in the right hand, and where it ends there. */
  private readonly held: { at: Vector3; turn: Quaternion; end: Vector3 };
  /** How far each finger closes around it. */
  private readonly pinch: readonly number[];
  /** Where it leans in the cup. */
  private home: { cup: Object3D; at: Vector3; turn: Quaternion } | undefined;

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly hands: Hands,
  ) {
    const [at, ahead, up] = [FORK.at, FORK.way, FORK.up].map((point) => hands.R.spot(point, new Vector3())) as [Vector3, Vector3, Vector3];
    const right = new Vector3().crossVectors(ahead.normalize(), up).normalize();
    const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(right, ahead), ahead.clone().negate()));
    this.pinch = hands.R.touches("pinches", (spot) => way.copy(spot).sub(at).addScaledVector(ahead, clamp(-way.dot(ahead), -0.03, 0.04)).length() - 0.003).map(([, to]) => to);
    this.held = { at, turn, end: ahead.clone().multiplyScalar(FORK.long).add(at) };
  }

  /** Eats out of the cup in the left hand, for so many seconds until now. `share` is how far the body has got there. */
  eat({ group: cup }: ThingView, since: number, share: number): void {
    const { lips } = this;
    const now = biteAt(since);
    const near = smootherstep(now, TURNED, RAISED) - smootherstep(now, EATEN, 1);
    this.face(share);
    this.bow(0.08 * share, 0);
    place.set(...CUP).add(lips);
    const done = smoothstep(since, DONE, DONE + 0.3);
    this.bow(0.12 * near * share, (0.12 * near - 0.28 + 0.3 * done) * share);
    place.y += 0.012 * near - 0.035 * done;
    this.bring("L", cup.position, place, HOLDS, [0.9, -0.5, 0], share);

    const stirs = smoothstep(since, TAKES, TAKES + 0.12);
    const wide = CIRCLES * stirs * Math.sin(Math.PI * smoothstep(now, 0, TURNED));
    goal.set(...LEANS).lerp(way.set(...STIRS), stirs).add(place);
    // Up out of the cup first, or it would go through the rim.
    const over = smoothstep(near, 0.25, 1);
    goal.set(lerp(goal.x + wide * Math.cos(24 * now), lips.x, over), lerp(goal.y, lips.y, near), lerp(goal.z + wide * Math.sin(24 * now), lips.z + 0.008, over));
    // The hand comes to it from the side, and from above the rim.
    goal.addScaledVector(way.set(0.05, 0.05, 0.02), 1 - smoothstep(since, 0.34, TAKES - 0.02));
    const aims = TAKING.map((from, i) => lerp(lerp(from, STIRRING[i]!, stirs), EATING[i]!, near)) as unknown as Point;
    this.bring("R", this.held.end, goal, aims, [0.75, -0.6, 0.3], Math.min(share, smoothstep(since, 0, TAKES - 0.04)));
    const closes = smoothstep(since, TAKES - 0.14, TAKES);
    this.hands.R.grasp("pinches", this.pinch.map((end) => end * closes));
  }

  /** Moves the lid, the fork and what is on it. The hands have to be where they belong, and `size` is how large the cup is. */
  serve(view: ThingView, since: number, size: number, delta: number): void {
    const [fork, hand, now] = [view.fork!, this.bones["handR"]!, biteAt(since)];
    const home = (this.home ??= { cup: fork.parent!, at: fork.position.clone(), turn: fork.quaternion.clone() });
    view.open(smootherstep(since, OPENS - 0.24, OPENS));
    if (since < TAKES) {
      home.cup.add(fork);
      fork.position.copy(home.at);
      fork.quaternion.copy(home.turn);
      fork.scale.setScalar(1);
    } else {
      if (fork.parent !== hand) hand.attach(fork);
      // Fingers turn it, and back again before the next bite.
      turn.copy(this.held.turn).multiply(one.setFromAxisAngle(ALONG, TWIRLS * (smoothstep(now, 0, TURNED) - smoothstep(now, EATEN, 1))));
      const share = since > TAKES + 0.2 ? 1 : 1 - Math.exp(-18 * delta);
      fork.position.lerp(this.held.at, share);
      fork.quaternion.slerp(turn, share);
      fork.scale.setScalar(size);
    }
    view.bite(smoothstep(now, 0.1, TURNED + 0.08) * (1 - smoothstep(now, RAISED, EATEN)));
  }

  /** Drinks out of the cup in the right hand. */
  drink({ group: cup }: ThingView, since: number, share: number): void {
    const { lips } = this;
    const near = smootherstep(since, 0.08, COMES) - smootherstep(since, LEAVES, DRINKS);
    const sips = SIPS.reduce((sum, at) => sum + smoothstep(since, at, at + 0.08) - smoothstep(since, at + SIP - 0.06, at + SIP + 0.04), 0);
    this.face(share);
    this.bow(0.05 * share, 0);
    goal.set(...WAITS).add(lips);
    this.bow(0.05 * near * share, (-0.17 * near - 0.035 * sips) * share);
    goal.lerp(way.copy(lips).add(place.set(0, 0, 0.004)), near);
    end.set(...STRAW).applyQuaternion(cup.quaternion).add(cup.position);
    this.bring("R", end, goal, DRINKING, [0.9, -0.5, 0], share);
  }

  /** They look ahead, and not to where the camera looks. */
  private face(share: number): void {
    for (const name of ["neck", "head"]) this.bones[name]!.quaternion.slerp(one.identity(), 0.85 * share);
  }

  /** Bows, and puts the head back, in radians. */
  private bow(much: number, back: number): void {
    const { spine, chest, neck, head } = this.bones as Record<"spine" | "chest" | "neck" | "head", Bone>;
    spine.rotation.x -= 0.45 * much;
    chest.rotation.x -= 0.55 * much;
    neck.rotation.x += 0.4 * back;
    head.rotation.x += 0.6 * back;
    placeOf(head, face);
    this.lips.set(...LIPS).applyQuaternion(face.turn).add(face.at);
  }

  /** The hand goes to where one of its spots is at a place. */
  private bring(side: Side, spot: Vector3, to: Vector3, [pitch, yaw, roll]: Point, [x, y, z]: Point, share: number): void {
    const hand = this.hands[side];
    hand.turnOf(aiming(side, pitch, yaw, roll, one), turn);
    hand.reach(wrist.copy(spot).applyQuaternion(turn).negate().add(to), turn, way.set(x * OUT[side], y, z), share);
  }
}

const face = newPlace();
const [place, goal, way, wrist, end, ALONG] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(0, 0, 1)];
const [turn, one] = [new Quaternion(), new Quaternion()];
