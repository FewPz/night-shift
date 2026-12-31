import { CatmullRomCurve3, Euler, Quaternion, Vector3 } from "three";
import type { Way } from "./kill";
import type { Place } from "./limb";
import { BLADE, FINGERS, turnOf } from "./wipe";

// The three ways in which the ghost strikes, and the three in which it kills. Only where its hands are and how its body goes with them.

type Point = readonly [x: number, y: number, z: number];
type Five<T> = readonly [T, T, T, T, T];
/** When the weapon is up, and when it is down. */
type Both = readonly [raised: number, fallen: number];

export interface Strike {
  /** The way of the wrist and of the elbow. The first and the last point are where the arm hangs. */
  readonly hand: CatmullRomCurve3;
  readonly elbow: CatmullRomCurve3;
  /** How far the wrist is bent and the forearm turned, at the same moments. */
  readonly wrist: Five<readonly [bent: number, turned: number]>;
  /** How far the body bends back, leans to the left, and turns to the left. */
  readonly pitch: Both;
  readonly roll: Both;
  readonly twist: Both;
  /** How far the left arm reaches ahead while the weapon is up. */
  readonly reaches: number;
}

const pathThrough = (points: Five<Point>) => new CatmullRomCurve3([new Vector3(), ...points.map((at) => new Vector3(...at)), new Vector3()]);
/**
 * Where the wrist goes during a strike, as the chest sees it from the right shoulder: two points on the way up, two on the way
 * down, and one on the way back. For the elbow it is on which side of the arm it is.
 */
export const STRIKES: Readonly<Record<Way, Strike>> = {
  // Out to the side, up over the shoulder, in front, and down across the body.
  0: {
    hand: pathThrough([[0.5, -0.16, 0.14], [0.24, 0.42, 0.06], [0.02, 0.16, -0.6], [-0.34, -0.44, -0.34], [0.24, -0.52, 0.04]]),
    elbow: pathThrough([[0.1, -0.6, 1], [1, 0.1, -0.2], [1, -0.4, 0.1], [0.9, 0.5, -0.2], [0.5, -0.2, 1]]),
    wrist: [[-0.1, 0], [-0.3, 0.7], [0.1, 0.85], [-0.3, 1.6], [0, 0.6]],
    pitch: [0.24, -0.72], roll: [0.12, -0.14], twist: [-0.5, 0.55], reaches: 0.75,
  },
  // Up to the left shoulder, and back out to the right with the back of the hand ahead.
  1: {
    hand: pathThrough([[-0.02, -0.4, -0.36], [-0.42, 0.06, -0.3], [-0.02, -0.02, -0.6], [0.44, -0.26, -0.3], [0.32, -0.54, -0.02]]),
    elbow: pathThrough([[1, -0.4, 0.3], [0.6, 0.3, -1], [1, -0.5, -0.2], [0.3, -1, 0.6], [0.5, -0.3, 1]]),
    wrist: [[0, -0.3], [-0.2, -1], [0, -1.1], [0.2, -1.2], [0, -0.3]],
    pitch: [0.04, -0.42], roll: [-0.12, 0.12], twist: [0.62, -0.5], reaches: 0,
  },
  // Up over the head, and straight down in front.
  2: {
    hand: pathThrough([[0.24, -0.2, -0.46], [-0.02, 0.5, -0.04], [-0.12, 0.2, -0.56], [-0.16, -0.36, -0.46], [0.16, -0.54, -0.08]]),
    elbow: pathThrough([[0.8, -0.8, 0.5], [1, 0.1, -0.7], [1, -0.5, 0], [0.8, -0.5, 0.5], [0.5, -0.2, 1]]),
    wrist: [[0, 0.3], [-0.3, 0.7], [0, 0.7], [0.2, 0.7], [0, 0.3]],
    pitch: [0.34, -0.78], roll: [0.03, -0.02], twist: [-0.16, 0.02], reaches: 0.55,
  },
};

export interface Grasp {
  /** The point of the blade, seen from their throat, and how it is turned: before the ghost kills them, drawn back, and in their belly. */
  readonly pointed: Place;
  readonly drawn: Place;
  readonly sunk: Place;
  /** On which side the right elbow is meanwhile. */
  readonly elbow: Vector3;
  /** How far the body bends back and turns to the left when the blade goes in. When it is drawn back, it is the other way round. */
  readonly pitch: number;
  readonly twist: number;
}

const vector = (at: Point) => new Vector3(...at);
/** A blade that is turned up and to the left by so many radians. */
const turned = (at: Point, up: number, left: number): Place => ({ at: vector(at), turn: new Quaternion().setFromEuler(new Euler(up, left, 0, "YXZ")) });
/** A blade that runs along one way, with its edge to another one. */
const along = (at: Point, way: Point, edge: Point): Place => ({ at: vector(at), turn: turnOf(BLADE, way, edge) });

/** The left wrist at the throat of whom it holds, seen from there, how that hand is turned, and on which side the elbow is: in front of them, and over them when they lie on the floor. */
interface Grip extends Place {
  readonly elbow: Vector3;
}
export const SEIZED: Grip = { at: vector([-0.055, -0.03, 0.085]), turn: new Quaternion().setFromEuler(new Euler(1.3, -0.3, 0)), elbow: vector([-0.7, -0.7, 0.3]) };
export const PRESSED: Grip = { at: vector([0, 0.13, 0.07]), turn: turnOf(FINGERS, [-0.15, -0.35, -0.93], [0, -0.93, 0.35]), elbow: vector([-0.8, 0.2, 0.4]) };
const POINTED = turned([0.05, -0.12, 0.2], 0.75, 0.3);
export const GRASPS: Readonly<Record<Way, Grasp>> = {
  // Three stabs into the belly of whom it holds upright.
  0: {
    pointed: POINTED, drawn: turned([0.1, -0.34, 0.42], 0.62, 0.32), sunk: turned([0, -0.36, -0.06], 0.8, 0.2),
    elbow: vector([0.6, -0.15, 1]), pitch: -0.1, twist: 0.32,
  },
  // Lifted off the floor with one arm. The blade comes from far below.
  1: {
    pointed: POINTED, drawn: turned([0.3, -0.72, 0.52], 0.5, 0.2), sunk: turned([0, -0.36, -0.06], 0.95, 0.15),
    elbow: vector([0.5, -0.1, 1]), pitch: 0.07, twist: 0.4,
  },
  // Pressed onto the floor. They lie across in front of it, with their head to its left, and the blade comes from above.
  2: {
    pointed: POINTED, drawn: along([0.4, 0.56, 0.06], [-0.12, -0.74, -0.66], [0, -0.66, 0.74]), sunk: along([0.36, -0.05, 0], [0, -0.84, -0.54], [0, -0.54, 0.84]),
    elbow: vector([1, 0.1, 0.5]), pitch: -0.14, twist: 0.1,
  },
};
