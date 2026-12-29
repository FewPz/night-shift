import { type Bone, MathUtils, Quaternion, Vector3 } from "three";
import { Sway } from "../scene/sway";
import { cue } from "../sound/cues";
import { OUT, type Side, SIDES } from "./feet";
import { type Hands, type Point, pointing } from "./hand";
import { Limb, newPlace, placeOf } from "./limb";

const { clamp, lerp } = MathUtils;

/** What an arm does, as the chest sees it on the right side. On the left side it is the same in a mirror. */
interface Arm {
  /** From the shoulder, in metres. */
  wrist: Point;
  /** Which way fingers and thumb point, and on which side the elbow is. */
  fingers: Point;
  thumb: Point;
  elbow: Point;
  /** How far the hand is closed. Without it, it hangs loosely. */
  shut?: number;
}
type Bent = "hips" | "spine" | "chest" | "neck" | "head";
interface Pose {
  R: Arm;
  L: Arm;
  /** On top of how everybody stands, in radians: down when it is below 0, to the left, and over to the left. */
  bends: Readonly<Record<Bent, Point>>;
  /** Where the hips are, compared with somebody who just stands, in metres. */
  hips: Point;
  /** The foot that is somewhere else: how far to its side and to the back, and how far it is turned outwards. */
  foot: readonly [side: Side, aside: number, back: number, turned: number];
}
/** How they wait, and how they are ready. */
type Pair = readonly [waits: Pose, ready: Pose];

/** One pair for every place in the line-up, from the one in front on. */
const PAIRS: readonly Pair[] = [
  [
    // One hand around the other arm.
    {
      R: { wrist: [-0.293, -0.212, -0.197], fingers: [-0.98, 0.12, -0.14], thumb: [0.04, 0.89, 0.46], elbow: [0.6, -0.7, 0.3], shut: 0.45 },
      L: { wrist: [0.043, -0.454, -0.23], fingers: [-0.07, -0.77, -0.64], thumb: [-0.64, 0.52, -0.56], elbow: [0.4, -0.3, 1] },
      bends: { hips: [0, 0, 0], spine: [-0.03, 0.05, 0], chest: [-0.05, 0.08, 0], neck: [0.02, 0, 0], head: [-0.06, 0, 0] },
      hips: [0.02, 0, 0], foot: ["L", 0, 0, 0],
    },
    // One fist at the chest and the other one low, with a foot ahead.
    {
      R: { wrist: [-0.1, -0.1, -0.29], fingers: [-0.55, 0.8, -0.2], thumb: [-0.7, -0.45, 0.4], elbow: [0.8, -0.7, 0.3], shut: 1 },
      L: { wrist: [0.12, -0.33, -0.2], fingers: [-0.25, -0.15, -1], thumb: [-0.5, 0.8, 0], elbow: [0.8, -0.3, 0.8], shut: 1 },
      bends: { hips: [-0.06, 0.12, 0], spine: [-0.1, -0.12, 0], chest: [-0.12, -0.2, 0], neck: [0.1, 0.1, 0], head: [0.1, 0.12, 0] },
      hips: [-0.03, -0.055, -0.06], foot: ["L", 0.05, -0.24, 0.1],
    },
  ],
  [
    // Both arms around themselves.
    {
      R: { wrist: [-0.255, -0.14, -0.2], fingers: [-0.9, 0.25, 0.35], thumb: [0.15, 0.9, 0.1], elbow: [0.6, -0.8, 0.2], shut: 0.6 },
      L: { wrist: [-0.225, -0.225, -0.235], fingers: [-0.9, 0.1, 0.4], thumb: [0.1, 0.9, 0.1], elbow: [0.6, -0.8, 0.2], shut: 0.6 },
      bends: { hips: [0, 0, 0], spine: [-0.07, 0, 0], chest: [-0.12, 0, 0], neck: [0.02, 0, 0], head: [-0.04, 0, 0] },
      hips: [-0.02, 0, 0], foot: ["R", 0, 0, 0],
    },
    // Both fists at the waist, about to run.
    {
      R: { wrist: [0.07, -0.29, -0.16], fingers: [-0.15, 0.1, -1], thumb: [-0.3, 0.95, 0.1], elbow: [0.5, -0.1, 1], shut: 1 },
      L: { wrist: [0.05, -0.24, -0.24], fingers: [-0.15, 0.25, -1], thumb: [-0.3, 0.95, 0.2], elbow: [0.5, -0.2, 1], shut: 1 },
      bends: { hips: [-0.1, 0, 0], spine: [-0.12, 0.05, 0], chest: [-0.12, 0.1, 0], neck: [0.14, 0, 0], head: [0.14, 0, 0] },
      hips: [0, -0.07, -0.05], foot: ["R", 0.04, 0.26, 0.25],
    },
  ],
  [
    // A hand at the mouth, and the other arm under that elbow.
    {
      R: { wrist: [-0.115, 0.035, -0.2], fingers: [-0.35, 0.9, 0.2], thumb: [-0.55, 0.1, 0.8], elbow: [0.35, -1, -0.1], shut: 0.8 },
      L: { wrist: [-0.22, -0.265, -0.22], fingers: [-0.95, 0.1, 0.3], thumb: [0.1, 0.9, 0.1], elbow: [0.6, -0.8, 0.3], shut: 0.55 },
      bends: { hips: [0, 0, 0], spine: [-0.03, 0, -0.03], chest: [-0.07, 0, -0.04], neck: [-0.02, 0, 0.04], head: [-0.06, 0, 0.04] },
      hips: [0.03, 0, 0], foot: ["R", 0, 0, 0],
    },
    // Both hands clasped before the chest.
    {
      R: { wrist: [-0.115, -0.13, -0.27], fingers: [-0.75, 0.6, -0.25], thumb: [-0.35, 0.3, 0.9], elbow: [0.7, -0.8, 0.1], shut: 0.75 },
      L: { wrist: [-0.115, -0.15, -0.29], fingers: [-0.75, 0.6, -0.15], thumb: [-0.35, 0.3, 0.9], elbow: [0.7, -0.8, 0.1], shut: 0.6 },
      bends: { hips: [-0.03, 0, 0], spine: [-0.08, 0, 0], chest: [-0.1, 0, 0], neck: [0.06, 0, 0], head: [0.08, 0, 0] },
      hips: [0, -0.03, 0], foot: ["L", 0.02, 0.14, 0.15],
    },
  ],
  [
    // Hands that hold each other low in front.
    {
      R: { wrist: [-0.13, -0.4, -0.2], fingers: [-0.55, -0.75, -0.2], thumb: [-0.4, 0.2, -0.9], elbow: [0.8, -0.2, 0.5], shut: 0.55 },
      L: { wrist: [-0.13, -0.385, -0.225], fingers: [-0.6, -0.7, -0.1], thumb: [-0.4, 0.2, -0.9], elbow: [0.8, -0.2, 0.5], shut: 0.55 },
      bends: { hips: [0, 0, 0], spine: [-0.04, 0, 0], chest: [-0.07, 0, 0], neck: [-0.02, 0, 0], head: [-0.07, 0, 0] },
      hips: [-0.02, 0, 0], foot: ["R", 0, 0, 0],
    },
    // An arm before the face, and the other one back to keep the balance.
    {
      R: { wrist: [-0.14, 0.03, -0.32], fingers: [-0.8, 0.55, -0.1], thumb: [-0.35, -0.5, 0.75], elbow: [0.9, -0.4, -0.1], shut: 0.8 },
      L: { wrist: [0.22, -0.36, -0.02], fingers: [0.25, -0.9, -0.35], thumb: [-0.4, 0.2, -0.9], elbow: [0.6, 0, 1], shut: 0.35 },
      bends: { hips: [-0.04, -0.15, 0], spine: [-0.08, 0.05, 0], chest: [-0.08, 0.12, 0], neck: [0.05, 0, 0], head: [0.08, 0, 0] },
      hips: [0.02, -0.06, 0.04], foot: ["R", 0.05, -0.2, 0.05],
    },
  ],
  [
    // A hand at the collar.
    {
      R: { wrist: [-0.12, -0.075, -0.2], fingers: [-0.6, 0.78, 0.1], thumb: [-0.55, -0.3, 0.75], elbow: [0.6, -0.9, 0.1], shut: 0.9 },
      L: { wrist: [0.1, -0.49, -0.08], fingers: [0.05, -1, -0.2], thumb: [-0.3, 0.1, -1], elbow: [0.4, -0.1, 1] },
      bends: { hips: [0, 0, 0], spine: [-0.02, -0.04, 0], chest: [-0.04, -0.06, 0], neck: [0.02, 0, 0], head: [-0.04, 0, 0] },
      hips: [0.025, 0, 0], foot: ["L", 0, 0, 0],
    },
    // Both fists up.
    {
      R: { wrist: [-0.06, 0.03, -0.25], fingers: [-0.34, 0.83, -0.4], thumb: [-0.4, 0.3, 0.85], elbow: [0.45, -1, 0.1], shut: 1 },
      L: { wrist: [-0.05, 0.05, -0.33], fingers: [-0.3, 0.83, -0.46], thumb: [-0.4, 0.3, 0.85], elbow: [0.45, -1, 0.1], shut: 1 },
      bends: { hips: [-0.06, -0.2, 0], spine: [-0.1, -0.05, 0], chest: [-0.1, -0.1, 0], neck: [0.08, 0.1, 0], head: [0.08, 0.15, 0] },
      hips: [0, -0.06, 0], foot: ["L", 0.04, -0.22, 0.05],
    },
  ],
];

/** How somebody is in the line-up before a match. */
export interface Line {
  /** Their place in it, from 0 on, which says how they stand there. */
  place: number;
  ready: boolean;
}

/** How much of their glances around is left when they wait, and when they are ready. */
const GLANCES = [0.6, 0.15] as const;
/** How high a foot is lifted for a step to its other place, in metres. */
const LIFTED = 0.07;

/** How somebody stands in front of the others before a match. It changes a body that already stands. For looks only. */
export class Stance {
  /** From waiting at 0 to ready at 1. */
  private readonly share = new Sway(75, 13, -0.1, 1.1);
  private place = -1;
  private stepped = true;
  private readonly legs: Record<Side, Limb>;
  private readonly soles = { L: newPlace(), R: newPlace() };

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly hands: Hands,
  ) {
    const limb = (side: Side) => new Limb(bones[`leg${side}`]!, bones[`knee${side}`]!, bones[`foot${side}`]!);
    this.legs = { L: limb("L"), R: limb("R") };
  }

  update({ place, ready }: Line, at: Vector3, seconds: number, delta: number): void {
    const { bones, share, soles } = this;
    // Whoever has just come is there already.
    if (place !== this.place) share.value = Number(ready);
    this.place = place;
    const t = share.update(Number(ready), delta);
    const [waits, goes] = PAIRS[place % PAIRS.length]!;
    const mix = (a: Point, b: Point, out: Vector3, side = 1) => out.set(lerp(a[0], b[0], t) * side, lerp(a[1], b[1], t), lerp(a[2], b[2], t));

    for (const side of SIDES) placeOf(bones[`foot${side}`]!, soles[side]);
    for (const name of ["neck", "head"] as const) bones[name]!.rotation.y *= lerp(...GLANCES, clamp(t, 0, 1));
    for (const name of Object.keys(waits.bends) as Bent[]) {
      const { x, y, z } = mix(waits.bends[name], goes.bends[name], way);
      const { rotation } = bones[name]!;
      rotation.set(rotation.x + x, rotation.y + y, rotation.z + z);
    }
    // Whoever is ready breathes faster.
    bones["chest"]!.rotation.x += Math.sin(seconds * 3.6 + place * 2) * 0.018 * t;
    bones["hips"]!.position.add(mix(waits.hips, goes.hips, way));

    for (const side of SIDES) this.stand(side, waits, goes, t);
    const steps = Math.abs(t - Number(ready)) > 0.5;
    if (this.stepped && !steps) cue("step", at, 0.35);
    this.stepped = steps;

    placeOf(bones["chest"]!, chest);
    for (const side of SIDES) {
      const [from, to, out] = [waits[side], goes[side], OUT[side]];
      const hand = this.hands[side];
      const turnOf = ({ fingers, thumb }: Arm, into: Quaternion) =>
        hand.turnOf(pointing(way.set(fingers[0] * out, fingers[1], fingers[2]), pole.set(thumb[0] * out, thumb[1], thumb[2]), into), into);
      turnOf(from, turn).slerp(turnOf(to, whole), clamp(t, 0, 1)).premultiply(chest.turn);
      mix(from.wrist, to.wrist, way, out).add(bones[`arm${side}`]!.position).applyQuaternion(chest.turn).add(chest.at);
      hand.reach(way, turn, mix(from.elbow, to.elbow, pole, out).applyQuaternion(chest.turn));
      const { shut } = t > 0.5 ? to : from;
      if (shut !== undefined) hand.grasp("grips", shut);
    }
  }

  /** Puts a foot where it was before the hips moved, or on its way to its other place. */
  private stand(side: Side, waits: Pose, goes: Pose, t: number): void {
    const { bones, soles, legs } = this;
    const [leg, knee, foot, hips] = [bones[`leg${side}`]!, bones[`knee${side}`]!, bones[`foot${side}`]!, bones["hips"]!];
    const { at, turn: sole } = soles[side];
    const placed = ({ foot: [which, aside, back, turned] }: Pose) => (which === side ? [aside, back, turned] : [0, 0, 0]) as [number, number, number];
    const [a, b] = [placed(waits), placed(goes)];
    const [aside, back, turned] = a.map((from, i) => lerp(from, b[i]!, t)) as [number, number, number];
    const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
    way.set(at.x + aside * OUT[side], at.y + LIFTED * Math.min(1, far / 0.2) * 4 * Math.max(0, t * (1 - t)), at.z + back);
    sole.premultiply(whole.setFromAxisAngle(UP, -turned * OUT[side]));
    // Knees look where the toes do.
    legs[side].reach(way, pole.set(OUT[side] * 0.08, 0, -1).applyQuaternion(sole));
    foot.quaternion.copy(hips.quaternion).multiply(leg.quaternion).multiply(knee.quaternion).invert().multiply(sole);
  }
}

const UP = new Vector3(0, 1, 0);
const chest = newPlace();
const [way, pole] = [new Vector3(), new Vector3()];
const [turn, whole] = [new Quaternion(), new Quaternion()];
