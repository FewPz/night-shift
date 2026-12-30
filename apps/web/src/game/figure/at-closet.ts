import { MathUtils, Object3D, Quaternion, Vector3 } from "three";
import { LEAF, THICK } from "../building/leaves";
import { type Hold, newEffort, type Workable } from "./at-work";
import { OUT, type Side } from "./feet";
import { aiming, aimsOf, type Point, type Shape } from "./hand";

const { clamp, lerp, smoothstep } = MathUtils;

/** What hands do at the leaves of a closet: pull them open from in front of it, pull them shut from the inside, or push them open from there. */
type AtLeaves = "opens" | "shuts" | "leaves";

/** Where a hand is on a leaf, see `onLeaf`, and how it is turned, see `aiming`, while the leaf is shut and while it is open. A hand that lies flat on it turns with it. */
interface Touch {
  at: Point;
  shape: Shape;
  closes: number;
  touches?: Point;
  aims: readonly [shut: Point, open?: Point];
}
/** Fingers hook into the slits of the leaves, which begin above this. */
const SLITS = 1.32;
const [SHUTS, PUSHES]: readonly [Touch, Touch] = [
  { at: [LEAF.width - 0.13, SLITS, 0], shape: "hooks", closes: 0.8, aims: [[20, 5, 15], [15, -60, 15]] },
  { at: [0.21, 1.19, -0.012], shape: "flat", closes: 0, aims: [[89, 0, 0]] },
];
const TOUCHED: Readonly<Record<AtLeaves, Readonly<Record<Side, Touch>>>> = {
  opens: {
    // The handle is on the left leaf.
    L: { at: [LEAF.width - 0.042, 1.06, THICK + 0.026], shape: "grips", closes: 0.9, touches: [0.085, 0, 0.03], aims: [[5, 20, 80], [5, -25, 80]] },
    R: { at: [LEAF.width - 0.12, SLITS, THICK], shape: "hooks", closes: 0.8, aims: [[20, 15, 15], [15, -30, 15]] },
  },
  shuts: { L: SHUTS, R: SHUTS },
  leaves: { L: PUSHES, R: PUSHES },
};
/** Where hands are that are not on a leaf: where that is on the right side, as the body sees it, and how they are turned. That is in front of the chest on the way in, and lower on the way out. */
const FREE = { hides: { at: [0.2, 1.13, -0.22], aims: [40, 25, 40] }, leaves: { at: [0.25, 0.92, -0.14], aims: [-55, 5, 80] } } as const;
/** Elbows are close to the body meanwhile, as it sees that on the right side: more behind it than below, because an arm that hangs already points down. */
const HANGS = new Vector3(0.35, -0.5, 0.8);
/** Nobody reaches for a leaf that is behind them: how far in front of them it has to be, and from where on it is too far back, in metres. */
const [AHEAD, BEHIND] = [-0.24, 0.3];
/** When each hand lets go of its leaf, which swings on, until when both are in front of the chest, and from when to when they reach for the leaves again. */
const [LETS_GO, RAISES, REACHES] = [{ L: 0.33, R: 0.36 }, 0.6, [0.6, 0.78]] as const;
/** Where a hand and its elbow are, as the body sees them. */
interface Free {
  readonly at: Vector3;
  readonly elbow: Vector3;
  aims: Point;
}
const newFree = (): Free => ({ at: new Vector3(), elbow: new Vector3(), aims: [0, 0, 0] });
/** Seconds until both hands are there, and until they hang down again. Whoever pushes the leaves open had their hands on them before anybody could see it. */
const TAKES = { hides: { goes: 0.31, returns: 0.34 }, leaves: { goes: 0.01, returns: 0.5 } } as const;
/** Seconds until a hand that is no longer needed there has left its leaf, wherever that goes now. */
const LEAVES = 0.3;
/** How far they bow for it, in radians, and how much weight they put behind it. */
const EFFORT = { opens: { bow: 0.14, back: 0.1 }, shuts: { bow: 0.22, back: 0.3 }, leaves: { bow: 0.05, back: -0.5 } } as const;

/** Both hands of somebody on the leaves of the closet that they get into or out of. The leaves say where the hands are. */
export class AtCloset implements Workable {
  readonly isSlammed = false;
  readonly effort = newEffort();
  /** Where they stand. */
  readonly body = new Object3D();
  private does: "hides" | "leaves" = "hides";
  private share = 0;
  /** How far they have let go of everything, from 0 to 1. */
  private gone = 0;
  /** Where each hand was before that, as the body sees it. */
  private readonly last: Record<Side, Free> = { L: newFree(), R: newFree() };

  constructor(
    /** The middle of the closet on the floor. Its front looks to +z. */
    private readonly front: Object3D,
    /** How far each of the leaves is open, from 0 to 1. */
    private readonly opens: (leaf: 0 | 1) => number,
  ) {}

  get takes(): { readonly goes: number; readonly returns: number } {
    return TAKES[this.does];
  }

  /** They get in or out, and so much of the time for that is over, from 0 to 1. */
  update(does: "hides" | "leaves", share: number): this {
    [this.does, this.share, this.gone] = [does, share, 0];
    const { effort } = this;
    const [first, last] = does === "leaves" ? [EFFORT.leaves, EFFORT.leaves] : [EFFORT.opens, EFFORT.shuts];
    const goes = smoothstep(share, LETS_GO.R, REACHES[1]);
    [effort.bow, effort.back] = [lerp(first.bow, last.bow, goes), lerp(first.back, last.back, goes)];
    return this;
  }

  /** Their hands are not needed there any more, or somebody has torn them away. */
  letGo(delta: number): void {
    this.gone = Math.min(1, this.gone + delta / LEAVES);
  }

  hold(side: Side, out: Hold): void {
    const { does, share, front, body, effort } = this;
    // Whoever looks at the closet sees its front, and everybody else looks out of it.
    front.localToWorld(effort.sees.set(0, 1.15, does === "hides" && share < RAISES ? 0.2 : 1.6));
    const last = this.last[side];
    const opens = does === "hides" && share < RAISES;
    this.touch(does === "leaves" ? "leaves" : opens ? "opens" : "shuts", side, out);
    body.updateMatrixWorld();
    // From here on the body sees all of it.
    if (this.gone > 0) out.at.copy(last.at);
    else body.worldToLocal(out.at);
    const behind = opens || this.gone > 0 ? 0 : smoothstep(out.at.z, AHEAD, BEHIND);
    const free = this.gone > 0 ? smoothstep(this.gone, 0, 1) : Math.max(behind, does === "leaves" ? 0 : opens ? smoothstep(share, LETS_GO[side], RAISES) : 1 - smoothstep(share, ...REACHES));
    const { at: [x, y, z], aims } = FREE[does];
    out.at.lerp(goal.set(x * OUT[side], y, z), free);
    // Only once the hand has got around the edge of the leaf.
    if (this.gone > 0) out.elbow.copy(last.elbow);
    out.elbow.lerp(HANGS, smoothstep(free, 0.35, 1));
    // Each of the angles goes its own way, because the shorter way around for the whole hand can change while the body turns.
    const from = this.gone > 0 ? last.aims : aimsOf(side, out.turn.premultiply(turn.copy(body.quaternion).invert()));
    const now: Point = [lerp(from[0], aims[0], free), lerp(from[1], aims[1], free), lerp(from[2], aims[2], free)];
    if (this.gone === 0) {
      last.at.copy(out.at);
      last.elbow.copy(out.elbow);
      last.aims = now;
    }
    body.localToWorld(out.at);
    aiming(side, ...now, out.turn).premultiply(body.quaternion);
    out.closes = (out.closes as number) * (1 - free);
  }

  private touch(what: AtLeaves, side: Side, out: Hold): void {
    // Whoever is inside has the other leaf on their right.
    const leaf = (OUT[side] > 0) === (what === "opens") ? 1 : 0;
    const open = clamp(this.opens(leaf), 0, 1);
    const { at, shape, closes, touches, aims: [shut, wide = shut] } = TOUCHED[what][side];
    this.front.localToWorld(onLeaf(leaf, open, at, out.at));
    aiming(side, lerp(shut[0], wide[0], open), lerp(shut[1], wide[1], open), lerp(shut[2], wide[2], open), out.turn);
    if (what !== "opens") out.turn.premultiply(AROUND);
    if (what === "leaves") out.turn.premultiply(turn.setFromAxisAngle(UP, turnOf(leaf, open)));
    out.turn.premultiply(this.front.getWorldQuaternion(turn));
    [out.shape, out.closes, out.touches] = [shape, closes, touches];
  }
}

const turnOf = (leaf: 0 | 1, open: number): number => (leaf === 0 ? -1 : 1) * open * LEAF.opens;

/** A place on a leaf that is open from 0 to 1, as the closet sees it. It is given by how far it is from the hinge, how high, and how far in front of the back of the leaf. */
export function onLeaf(leaf: 0 | 1, open: number, [along, high, over]: Point, to: Vector3): Vector3 {
  return to.set(leaf === 0 ? along : -along, high, over).applyAxisAngle(UP, turnOf(leaf, open)).add(hinge.set(...LEAF.hinges[leaf]));
}

const UP = new Vector3(0, 1, 0);
const AROUND = new Quaternion().setFromAxisAngle(UP, Math.PI);
const [turn, goal, hinge] = [new Quaternion(), new Vector3(), new Vector3()];
