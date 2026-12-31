import { ATTACK } from "@night-shift/shared";
import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { Place } from "./limb";

const { clamp, lerp, smootherstep, smoothstep } = MathUtils;

/**
 * Seconds from the blow on: until when the blade stays where it hit, is in front of the chest, has the left hand at its root and
 * then at its tip, is shaken off, and hangs down again. The server lets the ghost strike again a little later.
 */
export const WIPE = { stuck: 0.18, across: 0.62, grips: 0.85, stripped: 1.45, turns: 1.6, flicked: 1.74, over: ATTACK.wipes / 1000 - 0.1 } as const;
/** Seconds that it needs to give up when something keeps it from going on. */
const GIVES_UP = 0.3;

/** The end of the blade, as seen from the middle of the fist: its point, and what is lowest when the hand hangs down. */
export const TIPS = [new Vector3(0.034, -0.291, -0.487), new Vector3(0.022, -0.338, -0.454)] as const;
/** Which way the blade runs to its tip and which way its edge looks, and where the fingers of the left hand point and its palm looks, as long as the arms hang. */
export const BLADE = [TIPS[0], new Vector3(-0.012, -0.047, 0.033)] as const;
export const FINGERS = [new Vector3(-0.003, -0.088, -0.035), new Vector3(1, 0, 0)] as const;
/** From the left wrist to the middle of what it closes around. */
const GRASP = new Vector3(0.028, -0.095, -0.03);

type Point = readonly [x: number, y: number, z: number];
const basis = new Matrix4();
/** Turns whatever looks along `from` and `out` until it looks along two other ways. */
const across = new Vector3();
const above = new Vector3();
const ahead = new Vector3();
function lookAlong(along: Vector3, out: Vector3): Quaternion {
  ahead.copy(along).normalize();
  across.crossVectors(ahead, out).normalize();
  above.crossVectors(across, ahead);
  return new Quaternion().setFromRotationMatrix(basis.makeBasis(ahead, above, across));
}
/** How a hand has to be turned so that what it holds runs along one way and looks another one. `hangs` says the same of an arm that hangs. */
export const turnOf = (hangs: readonly [Vector3, Vector3], along: Point, out: Point) =>
  lookAlong(new Vector3(...along), new Vector3(...out)).multiply(lookAlong(...hangs).invert());

/** Where the middle of the fist is, as the chest sees it, and how the hand with the blade is turned: across the chest, drawn back to shake it, and shaken off. */
const [ACROSS, RAISED, FLICKED] = ([
  [[0.21, -0.22, -0.4], [-0.93, 0.27, -0.24], [0, -0.75, -0.65]],
  [[0.27, -0.2, -0.42], [-0.62, 0.55, -0.55], [0, -0.75, -0.65]],
  [[0.36, -0.42, -0.34], [0.42, -0.42, -0.8], [0, -1, 0]],
] as const).map(([at, along, edge]) => ({ at: new Vector3(...at), turn: turnOf(BLADE, along, edge), along: new Vector3(...along).normalize() })) as [Pose, Pose, Pose];
interface Pose extends Place {
  along: Vector3;
}
/** How the left hand is turned at the blade: fingers over it, palm to the body. */
const OVER = turnOf(FINGERS, [0.5, -0.82, 0.2], [0.1, 0.25, 1]);
/** How many metres from the fist the left hand takes hold of the blade, and where it leaves it. */
const [ROOT, TIP] = [0.13, 0.56];
/** How far it is from the blade before it takes hold of it. */
const COMES = new Vector3(-0.1, 0.1, -0.08);
/** How much further up both hands are at a run, when the knees come up and the body bends over, and how far the blade is carried around the body on its way there. */
const HIGHER = new Vector3(0, 0.12, -0.05);
const AROUND = 0.16;
/** On which side of the arms the elbows are meanwhile, as the chest sees it. */
export const ELBOWS = { L: new Vector3(-1, 0.15, 0.1), R: new Vector3(0.8, -0.55, 0.35) } as const;

/**
 * The ghost draws its blade through its left hand after a blow that has hit, and shakes off what is left on it.
 * This only knows where the hands are at which moment. For looks only.
 */
export class Wipe {
  /** Seconds since the blow. */
  private since = WIPE.over;
  private was = false;
  private strength = 0;
  /** Where the fist and the left wrist are, as the chest sees them. */
  readonly fist: Place = { at: new Vector3(), turn: new Quaternion() };
  readonly left: Place = { at: new Vector3(), turn: OVER.clone() };
  private readonly along = new Vector3();

  /** Whether a moment came with the last update. */
  private last = 0;
  comes(moment: number): boolean {
    return this.was && this.last <= moment && this.since > moment;
  }

  /** How much of it is seen: of the arm with the blade, of the left arm, and how far that hand is closed, from 0 to 1. */
  get shares(): { right: number; left: number; closes: number } {
    const { since, strength } = this;
    const right = smootherstep(since, WIPE.stuck, WIPE.across) * (1 - smootherstep(since, WIPE.flicked + 0.06, WIPE.over));
    const left = smootherstep(since, WIPE.stuck + 0.12, WIPE.grips) * (1 - smootherstep(since, WIPE.stripped + 0.04, WIPE.over - 0.15));
    const closes = smoothstep(since, WIPE.grips - 0.16, WIPE.grips) * (1 - smoothstep(since, WIPE.stripped, WIPE.stripped + 0.15));
    const eased = smoothstep(strength, 0, 1);
    return { right: right * eased, left: left * eased, closes: closes * eased };
  }

  /** `fast` is how much it runs, from 0 to 1. */
  update(wipes: boolean, fast: number, delta: number): void {
    if (wipes && !this.was) [this.since, this.strength] = [0, 1];
    this.was = wipes;
    this.last = this.since;
    // What is broken off stays where it is and fades. Whoever is told so at the end has nothing left to give up.
    if (wipes) this.since = Math.min(this.since + delta, WIPE.over);
    else this.strength = Math.max(0, this.strength - delta / GIVES_UP);

    const { since, fist, left, along } = this;
    const raises = smootherstep(since, WIPE.stripped, WIPE.turns);
    const flicks = clamp((since - WIPE.turns) / (WIPE.flicked - WIPE.turns), 0, 1) ** 1.5;
    fist.at.lerpVectors(ACROSS.at, RAISED.at, raises).lerp(FLICKED.at, flicks);
    fist.turn.slerpQuaternions(ACROSS.turn, RAISED.turn, raises).slerp(FLICKED.turn, flicks);
    const strips = smootherstep(since, WIPE.grips, WIPE.stripped);
    fist.at.addScaledVector(HIGHER, fast).z -= AROUND * Math.sin(clamp((since - WIPE.stuck) / (WIPE.across - WIPE.stuck), 0, 1) * Math.PI);
    // The fist gives way a little while the other hand pulls.
    fist.at.x += 0.03 * Math.sin(strips * Math.PI);
    along.copy(ACROSS.along).multiplyScalar(lerp(ROOT, TIP, strips)).add(ACROSS.at);
    along.x += 0.03 * Math.sin(strips * Math.PI);
    const away = 1 - smoothstep(since, WIPE.grips - 0.25, WIPE.grips) + smoothstep(since, WIPE.stripped, WIPE.stripped + 0.2);
    left.at.copy(GRASP).applyQuaternion(OVER).negate().add(along).addScaledVector(COMES, away).addScaledVector(HIGHER, fast);
  }
}
