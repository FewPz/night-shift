import type { BoxKind } from "@night-shift/shared/map";
import type { Side } from "../figure/feet";
import type { Point, Shape } from "../figure/hand";
import type { Cue } from "../sound/cues";

// What somebody does who opens a box, second by second. Numbers are metres and degrees as the closed box sees them, which looks
// to -z. Whoever kneels in front of it looks at it, so that their right hand is on its side of -x.

/** Rows of numbers, of which the first one says when. In between they go softly from one row to the next. */
export type Rows = readonly (readonly number[])[];

/** How a hand holds something. */
export interface Grab {
  /** The bone that it goes along with, and whether it is also turned by that. */
  on: string;
  turns?: true;
  /** How far on the side of this hand, how high, and how far behind the middle of the box. */
  at: Point;
  /** Where the fingers point: up and inwards, and how far the palm is turned up, from 0 over 90, with the thumb on top, to 180. The first number is how far the lid is open. */
  hand: Rows;
  shape: Shape;
  closes?: number;
  /** Which spot of the hand is there, which way the elbow points, and from where the hand comes, see `Hold`, if it is not as usual. */
  touches?: Point;
  elbow?: Point;
  from?: Point;
}
/** Somebody takes a hand to another place from one moment to another, and it stays there. */
export type Way = readonly [leaves: number, arrives: number, to: Grab];

export interface Course {
  hands: Readonly<Record<Side, readonly Way[]>>;
  /** How far their weight is back, how far they bow, and turn to the right, see `Effort`. The pulls come on top of that. */
  body: Rows;
  /** When they pull at the lid, how hard, and how long they hold on. */
  pulls: readonly (readonly [at: number, strength: number, long: number])[];
  /** How far the lid stays up by itself, and how much further a pull gets it. */
  gives: Rows;
  lifts: Rows;
  /** When the right hand has closed around what is in it. */
  finds: number;
  /** What holds the lid: how far it is moved by hand, and when it flies open, if it does. */
  fastenings: Readonly<Record<string, { moves: Rows; snaps?: number; turn: number }>>;
  /** What is heard besides that, how loud, and at which bone. */
  cues: readonly (readonly [at: number, what: Cue, strength: number, bone: string])[];
}

/** Nothing is in the way there. */
const STRAIGHT: Point = [0, 0, 0];
/** The fingertips are below the edge of the lid, and the thumb is in front of it. `pitch` is how the hand points while the lid is shut. */
const under = (out: number, y: number, z: number, pitch: number, yaw = 6): Grab => ({
  on: "lid", at: [out, y, z], shape: "hooks", elbow: [0.45, -0.85, 0.4], from: [0, -0.03, 0.08], hand: [[0, pitch, yaw, 180], [20, pitch + 20, yaw, 180]],
});
/** The fingers are in the lid, with the thumb outside. So they push it up by its edge, which lies in the hand, until it falls back by itself. */
const lifts = (out: number, y: number, z: number, along: number): Grab => ({
  on: "lid", at: [out, y, z], shape: "clamps", touches: [along, 0.01, 0.022], elbow: [0.6, -0.75, 0.3], from: [0, -0.05, 0.06],
  hand: [[8, -14, 4, 180], [22, 6, 4, 180], [38, 18, 4, 180], [58, 10, 4, 180], [75, 0, 4, 180], [100, -14, 4, 180]],
});
/** The hand lies over the front edge of what stands open. */
const rim = (out: number, y: number, z: number): Grab => ({ on: "base", at: [out, y, z], hand: [[0, -8, 14, 0]], shape: "clamps", touches: [0.088, 0, 0.018], from: [0, 0.12, 0.02] });
/** Fingers that go through what lies in the box. */
const digs = (out: number, y: number, z: number, yaw: number, closes: number): Grab => ({ on: "base", at: [out, y, z], hand: [[0, -52, yaw, 45]], shape: "pinches", closes, from: [0, 0.05, 0] });
/** The hand comes out of it, and holds upright in front of them what it has found. */
const brings = (y: number, z: number): Grab => ({ on: "base", at: [0.11, y, z], hand: [[0, 10, 32, 85]], shape: "pinches", closes: 0.9, from: STRAIGHT });

/** Where the tip of the thumb is when a hand goes around a corner. */
const THUMB: Point = [0.057, 0.045, 0.087];
/** The padlock in the right hand, which keeps its shape around it for a moment when it falls. */
const LOCK: Grab = { on: "inHand", turns: true, at: [0.0015, 0.2085, -0.2312], hand: [[0, -25, 30, 55]], shape: "pinches" };
/** The left hand leans on the lid, with the thumb on the hasp. */
const LEANS: Grab = { on: "lid", at: [0.004, 0.336, -0.236], hand: [[0, -3, 34, 0]], shape: "clamps", touches: THUMB };
const FLICKS: Grab = { on: "hasp", at: [0.004, 0.238, -0.238], hand: [[0, -20, 35, 120]], shape: "pinches" };

/** The hand is around the corner of the case, and its thumb is on the lip of a latch, or has pulled that so far out. */
const corner = (y: number, z: number): Grab => ({ on: "base", at: [0.128, y, z], hand: [[0, -4, -12, 90]], shape: "clamps", touches: THUMB, elbow: [0.6, -0.75, 0.3], from: [0.05, 0, 0.09] });
const [ON_LATCH, PRESSES, BESIDE] = [corner(0.5135, -0.181), corner(0.509, -0.2), corner(0.535, -0.176)];
/** The fingertips are in the crack in front, or at the corner of the lid. */
const crack = (out: number): Grab => ({ ...under(out, 0.4647, -0.1803, -36, 18), elbow: [0.1, -1, 0.3] });
const SIDE: Grab = { ...under(0.1815, 0.4647, -0.1645, -36, 45), elbow: [1, 0.1, 0.1], from: [0.06, -0.03, 0.06] };
/** On the way to the top of the lid and back, a hand goes around its edge. */
const ABOVE: Grab = { on: "base", at: [0.13, 0.66, -0.25], hand: [[0, 14, 18, 40]], shape: "open", from: STRAIGHT };
/** One hand is shaken, because it hurts. */
const shaken = (pitch: number, y: number): Grab => ({ on: "base", at: [0.2, y, -0.36], hand: [[0, pitch, 25, 35]], shape: "open", from: STRAIGHT });
const [UP, DOWN] = [shaken(8, 0.595), shaken(-26, 0.58)];

export const COURSES: Readonly<Record<BoxKind, Course>> = {
  general: {
    hands: {
      R: [
        [0, 0.5, LOCK], [1.95, 2.42, under(0.2, 0.2975, -0.2215, -58)], [3.42, 3.6, under(0.2, 0.297, -0.21, -58)], [4.36, 4.7, lifts(0.2, 0.3045, -0.2222, 0.085)],
        [5.02, 5.38, digs(0.07, 0.205, -0.06, 14, 0.2)], [5.4, 5.52, digs(0.16, 0.225, -0.03, -4, 0.6)], [5.54, 5.64, digs(0.1, 0.2, 0, 12, 0.9)],
        [5.67, 6.02, brings(0.5, -0.32)],
      ],
      L: [
        [0, 0.5, LEANS], [1.46, 1.7, FLICKS], [1.95, 2.44, under(0.2, 0.2975, -0.2215, -58)], [3.46, 3.66, under(0.2, 0.297, -0.21, -58)], [4.4, 4.76, lifts(0.2, 0.3045, -0.2222, 0.085)],
        [5.14, 5.6, rim(0.17, 0.3165, -0.214)],
      ],
    },
    body: [
      [0, 0, 0, 0], [0.5, 0, 0.12, 0.05], [1.4, 0.1, 0.14, 0.06], [1.47, 0.3, 0.1, 0.1], [1.95, 0, 0.2, 0.3], [2.45, 0, 0, 0],
      [4.36, 0.1, 0.04, 0], [4.7, -0.3, 0, 0], [4.9, -0.8, 0, 0], [5.1, -1, 0.05, 0], [5.2, -0.9, 0.12, 0], [5.4, -0.7, 0.3, -0.1], [5.64, -0.7, 0.34, -0.12], [6.02, -0.2, 0.05, 0],
    ],
    pulls: [[2.56, 0.5, 0.12], [3.14, 0.75, 0.16], [3.8, 1, 0.2]],
    gives: [[2.5, 0], [2.8, 1.2], [3.1, 1.4], [3.5, 3.5], [3.7, 3.8], [4.1, 7.5], [4.35, 8], [4.72, 36], [5, 61]],
    lifts: [[2.5, 4], [4, 6]],
    finds: 5.6,
    fastenings: { hasp: { turn: 155, moves: [[1.7, 0], [1.78, 30], [1.94, 155]] } },
    cues: [[1.45, "padlock", 1, "padlock"], [4.42, "strain", 0.8, "lid"], [5.4, "rummage", 1, "base"]],
  },
  equipment: {
    hands: {
      R: [
        [0, 0.5, ON_LATCH], [0.6, 0.97, PRESSES], [1.04, 1.4, BESIDE], [2.35, 2.8, crack(0.1)], [5, 5.25, SIDE],
        [7.55, 7.95, UP], [7.95, 8.09, DOWN], [8.09, 8.23, UP], [8.23, 8.37, DOWN], [8.45, 9, crack(0.075)], [11.05, 11.3, crack(0.1)], [13.36, 13.62, lifts(0.085, 0.4722, -0.163, 0.125)],
        [14.02, 14.4, { on: "base", at: [0.087, 0.462, 0.07], hand: [[0, -58, 10, 25]], shape: "pinches" }], [14.55, 14.95, brings(0.62, -0.25)],
      ],
      L: [
        [0, 0.5, ON_LATCH], [1.15, 1.45, PRESSES], [1.5, 1.6, ON_LATCH], [1.78, 2.17, PRESSES], [2.3, 2.75, crack(0.1)], [5.1, 5.35, crack(0.075)],
        [7.58, 7.84, ABOVE], [7.84, 8.08, { on: "lid", at: [0.09, 0.605, -0.08], hand: [[0, -6, 25, 0]], shape: "flat" }], [8.5, 8.74, ABOVE], [8.74, 9.08, SIDE], [11.15, 11.4, crack(0.1)], [13.4, 13.68, lifts(0.085, 0.4722, -0.163, 0.125)],
        [14.12, 14.6, rim(0.09, 0.473, -0.165)],
      ],
    },
    body: [
      [0, 0, 0, 0], [0.5, 0.1, 0, 0], [0.97, 0, 0.05, 0.1], [1.05, 0.12, 0, 0.05], [1.45, 0, 0.05, -0.1], [1.55, 0.15, 0, -0.08], [2.17, 0, 0.06, -0.12], [2.28, 0.15, 0, -0.05], [2.8, 0, 0, 0],
      [5, 0, 0, 0], [5.3, 0.05, 0.02, 0.1], [7.4, 0.05, 0, 0.08], [7.95, 0.4, -0.16, 0.05], [8.5, 0.35, -0.14, 0], [9.05, 0, 0.05, -0.05], [11, 0, 0.05, -0.05], [11.4, 0, 0.02, 0],
      [12.95, 0, 0.05, 0], [13.25, 0.9, 0, 0], [13.6, 0.3, 0, 0], [13.9, 0, 0, 0], [14.1, -0.35, 0, 0], [14.4, -0.45, 0.1, 0.05], [14.55, -0.4, 0.1, 0.05], [14.95, 0, 0, 0],
    ],
    pulls: [
      [3, 0.5, 0.1], [3.5, 0.6, 0.12], [4.05, 1, 0.42], [5.5, 0.7, 0.12], [6, 0.9, 0.16], [6.45, 0.5, 0.06], [6.75, 0.5, 0.06], [7.05, 0.8, 0.14],
      [9.4, 0.7, 0.14], [10.05, 0.9, 0.5], [11.55, 0.7, 0.1], [12, 0.9, 0.14], [12.5, 1.1, 0.18],
    ],
    gives: [[2.9, 0], [4.05, 0.2], [4.6, 0.5], [7.2, 0.9], [10.2, 1.2], [10.7, 1.9], [12.4, 2.3], [12.8, 3], [13.2, 3.4], [13.32, 9], [14, 46]],
    lifts: [[3, 0.6], [4.5, 1.6], [7, 2], [10.5, 3], [12.5, 4]],
    finds: 14.48,
    fastenings: {
      latchL: { turn: -126, moves: [[0.6, 0], [0.97, -12]], snaps: 1 },
      latchR: { turn: -126, moves: [[1.15, 0], [1.45, -11], [1.5, 0], [1.78, 0], [2.17, -12]], snaps: 2.2 },
    },
    cues: [[1, "latch", 1, "latchL"], [1.48, "latch", 0.3, "latchR"], [2.2, "latch", 1, "latchR"], [13.25, "strain", 1, "lid"], [14.4, "rummage", 0.6, "base"]],
  },
};

/** From one corner to the other, how round its upright edges are, and how thick its walls are if there is only air between them. */
export type Block = readonly [from: Point, to: Point, round?: number, thick?: number];
/** What fingers feel of the bones of each box. */
export const BLOCKS: Readonly<Record<BoxKind, Readonly<Record<string, readonly Block[]>>>> = {
  general: {
    // Its rolled rim, its walls and its top.
    lid: [[[-0.442, 0.3045, -0.2262], [0.442, 0.3165, 0.2262], 0.0095, 0.008], [[-0.439, 0.3165, -0.2215], [0.439, 0.41, 0.2215], 0.0095, 0.003], [[-0.439, 0.4035, -0.2215], [0.439, 0.41, 0.2215], 0.0095]],
    // Its walls, the rib in front, and what lies in it.
    base: [[[-0.434, 0, -0.2168], [0.434, 0.313, 0.2168], 0.008, 0.006], [[-0.34, 0.22, -0.2205], [0.34, 0.256, -0.2105]], [[-0.42, 0, -0.2], [0.42, 0.17, 0.2]]],
    hasp: [[[-0.0165, 0.2275, -0.2275], [0.0165, 0.334, -0.2245]]],
    padlock: [[[-0.022, 0.19, -0.241], [0.019, 0.227, -0.2215]]],
  },
  equipment: {
    // Its collar and its walls, what is glued into it, and its top.
    lid: [
      [[-0.187, 0.4722, -0.173], [0.187, 0.5, 0.155], 0.041, 0.021], [[-0.179, 0.5, -0.1645], [0.179, 0.58, 0.146], 0.034, 0.02],
      [[-0.166, 0.532, -0.152], [0.166, 0.58, 0.134], 0.02], [[-0.17, 0.57, -0.156], [0.17, 0.592, 0.138], 0.03],
    ],
    // Its collar and its walls, and the foam between them.
    base: [[[-0.187, 0.44, -0.173], [0.187, 0.47, 0.155], 0.041, 0.021], [[-0.181, 0.027, -0.167], [0.181, 0.44, 0.149], 0.035, 0.02], [[-0.166, 0.39, -0.152], [0.166, 0.45, 0.134], 0.02]],
    // With their lips.
    latchL: [[[-0.1445, 0.396, -0.1795], [-0.1115, 0.5, -0.1735]], [[-0.1435, 0.4985, -0.183], [-0.1125, 0.5055, -0.1765]]],
    latchR: [[[0.1115, 0.396, -0.1795], [0.1445, 0.5, -0.1735]], [[0.1125, 0.4985, -0.183], [0.1435, 0.5055, -0.1765]]],
  },
};

/** How the padlock is moved until it is let go: how far to the left, up and back, and how far it is turned around y, x and z. */
export const LOCK_WAY: Rows = [
  [0.5, 0, 0, 0, 0, 0, 0], [0.62, 0, 0.002, -0.003, 6, 7, 14], [0.76, 0, 0.001, -0.004, -5, 10, -16], [0.9, 0, 0.003, -0.006, 12, 14, 10], [1.02, 0, 0.001, -0.004, 2, 8, -8],
  [1.16, 0, 0.003, -0.008, 16, 17, 12], [1.26, 0, 0.002, -0.006, 8, 13, -4], [1.4, 0, 0.004, -0.012, 24, 20, 8], [1.47, -0.004, -0.008, -0.03, 26, 24, 4],
  [1.6, -0.05, 0, -0.1, 16, 12, 0], [1.8, -0.22, -0.03, -0.17, -4, 8, -10], [1.95, -0.33, -0.07, -0.17, -14, 6, -20],
];
/** When it is taken, when it comes off the box, and when it is let go. */
export const [LOCK_TAKEN, LOCK_OFF, LOCK_LET_GO] = [0.5, 1.45, 1.95] as const;
/** Where it lies on the floor in the end, and how fast it turns over in the air, in shares a second. */
export const LOCK_LIES: Point = [-0.33, 0.0095, -0.4];
export const LOCK_FALLS = 9;
