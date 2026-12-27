// The steel of the trunk: how far a place is from the outside of its body and of its lid. Whatever was
// pressed into the sheets, bent or knocked in is in here, so that triangles, light and wear agree about it.
import { unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, step } from "../../noise";
import { peak } from "../brushes";
import type { Distance } from "../solid";

/** Half of the width and depth, and heights, without what was pressed out of the sheets. */
export const BODY = { x: 0.432, z: 0.214, top: 0.313, corner: 0.008 };
export const LID = { x: 0.439, z: 0.221, rim: 0.3105, bottom: 0.3045, top: 0.4065, corner: 0.0095 };
/** Heights of the two ribs, half of their width and of their flat crest, and how far they stand out. */
export const RIB = { low: 0.07, high: 0.238, half: 0.0185, crest: 0.008, out: 0.0072, /** Where they end on the long sides, beside the hasp, and at the ends. */ long: 0.34, hasp: 0.092, short: 0.138 };
/** How far the caps reach along the edges that meet in a corner, and where their rivets sit. */
const CAP = { reach: 0.06, rivet: 0.0225, head: 0.0046 };
/** The deepest place of the large dent in the front, where the corner of something heavy tipped over against it. */
export const DENT = { x: -0.262, y: 0.15, deep: 0.03 };
/** Steel folds into flat pieces: which way each of them rises, in turns, and how far it reaches. */
const FOLDS = [[0.04, 0.138], [0.27, 0.088], [0.43, 0.112], [0.6, 0.125], [0.82, 0.082]] as const;
/** Where somebody put a crowbar below the lid. */
export const PRIED = { x: -0.093, wide: 0.044 };

/** Distance from the outline of a block with round corners, seen from above. */
export function outline(x: number, z: number, wide: number, deep: number, corner: number): number {
  const a = Math.abs(x) - wide + corner;
  const b = Math.abs(z) - deep + corner;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)) - corner;
}
/** Joins a wall with a floor or a roof in a round edge. */
function folded(wall: number, end: number, round: number): number {
  const a = wall + round;
  const b = end + round;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)) - round;
}
const swell = (far: number) => (far >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * far));
/** Rises at the edge of a rib and is flat on its crest. */
const ridge = (far: number) => step(RIB.half, RIB.crest, far);
const dome = (far: number) => (far >= 1 ? 0 : Math.sqrt(1 - far * far));

export type SideName = "front" | "back" | "right" | "left";
/** The side that a place on the walls belongs to. */
export const sideOf = (x: number, z: number, { x: wide, z: deep }: { x: number; z: number }): SideName =>
  Math.abs(x) - wide > Math.abs(z) - deep ? (x > 0 ? "right" : "left") : z < 0 ? "front" : "back";

/** How far a rib stands out at a place on a side, from 0 to 1. */
export function rib(side: SideName, along: number, y: number): number {
  const to = (height: number, from: number, until: number) => Math.hypot(Math.max(from - along, 0, along - until), y - height);
  if (side === "right" || side === "left") return ridge(to(RIB.low, -RIB.short, RIB.short));
  const low = to(RIB.low, -RIB.long, RIB.long);
  // The upper one makes room for the hasp.
  const high = side === "front" ? Math.min(to(RIB.high, -RIB.long, -RIB.hasp), to(RIB.high, RIB.hasp, RIB.long)) : to(RIB.high, -RIB.long, RIB.long);
  return ridge(Math.min(low, high));
}

/** Caps that were riveted over the corners. The numbers are the distances from the corner along the three edges. */
export function cap(a: number, b: number, c: number): { on: number; rivet: number } {
  const far = (Math.abs(a) ** 1.5 + Math.abs(b) ** 1.5 + Math.abs(c) ** 1.5) ** (1 / 1.5);
  if (far > CAP.reach + 0.001) return { on: 0, rivet: 0 };
  const head = (p: number, q: number, out: number) => (out < 0.009 ? Math.hypot(p - CAP.rivet, q - CAP.rivet) : 1);
  return { on: step(CAP.reach + 0.0007, CAP.reach - 0.0007, far), rivet: dome(Math.min(head(a, b, c), head(b, c, a), head(a, c, b)) / CAP.head) };
}
const capped = (a: number, b: number, c: number) => {
  const { on, rivet } = cap(a, b, c);
  return on * 0.0016 + rivet * 0.0019;
};

/** Place in the large dent: from 0 where it is deepest to 1 at its rim, and how close it is to a fold, from 0 to 1. */
export function inDent(x: number, y: number): { far: number; fold: number } {
  const [a, b] = [x - DENT.x, y - DENT.y];
  let [first, second] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const [turn, reach] of FOLDS) {
    const far = (a * Math.cos(turn * 2 * Math.PI) + b * Math.sin(turn * 2 * Math.PI)) / reach;
    if (far > first) [first, second] = [far, first];
    else if (far > second) second = far;
  }
  // Where two flat pieces are equally far they meet in a fold.
  return { far: first, fold: step(0.075, 0, first - second) * step(1.05, 0.8, first) };
}
/** The pieces are flat, bend softly at the rim, and the sheet rose a little all around. */
function dent(far: number): number {
  if (far > 1.5) return 0;
  const inside = far < 0.88 ? 1 - far : far < 1.12 ? (1.12 - far) ** 2 / 0.48 : 0;
  return 0.0024 * peak(far, 1.2, 0.14) - DENT.deep * inside;
}

/** Small knocks from being moved around: place on the side, how wide, and how deep. */
type Knock = readonly [along: number, y: number, wide: number, deep: number];
const KNOCKS: Record<SideName, readonly Knock[]> = {
  front: [[0.31, 0.03, 0.02, 0.004], [0.06, 0.118, 0.012, 0.0018], [-0.405, 0.27, 0.018, 0.0035], [0.395, 0.17, 0.026, 0.004]],
  back: [[0.2, 0.16, 0.05, 0.005], [-0.3, 0.05, 0.03, 0.004]],
  right: [[-0.1, 0.12, 0.034, 0.005], [0.15, 0.2, 0.018, 0.003]],
  left: [[0.09, 0.15, 0.05, 0.007], [-0.16, 0.045, 0.022, 0.004]],
};
const knocked = (list: readonly Knock[], along: number, y: number) =>
  list.reduce((sum, [a, b, wide, deep]) => sum - deep * peak(Math.hypot(along - a, y - b), 0, wide), 0);

/** Thin sheets are never quite flat. */
const wavy = (along: number, y: number, seed: number) => (noise(along * 6.5, y * 8 + seed * 7, seed) - 0.5) * 0.0032;

/** The closed body, up to its top. */
export const body: Distance = (x, y, z) => {
  const plain = folded(outline(x, z, BODY.x, BODY.z, BODY.corner), -y, BODY.corner);
  if (plain > 0.05) return plain;
  const side = sideOf(x, z, BODY);
  const along = side === "front" || side === "back" ? x : z;
  let out = knocked(KNOCKS[side], along, y) + capped(BODY.x - Math.abs(x), y, BODY.z - Math.abs(z));
  // At the corners and the rim the sheet is stiff.
  out += wavy(along, y, side.length) * step(0, 0.05, (side === "front" || side === "back" ? BODY.x : BODY.z) - Math.abs(along)) * step(BODY.top, 0.24, y);
  const { far } = side === "front" ? inDent(x, y) : { far: 2 };
  // It flattened the end of the rib as well.
  out += RIB.out * rib(side, along, y) * step(0.45, 1.05, far) + dent(far);
  return Math.max(plain - out, y - BODY.top);
};

/** From -1 to 1 across the lid: where the frame that was pressed into its top runs. */
export function frame(x: number, z: number): number {
  return Math.abs(outline(x, z, LID.x - 0.05, LID.z - 0.05, 0.035)) / 0.014;
}
/** People sat on it, more often on its right half. */
const roof = (x: number, z: number) => {
  const [a, b] = [x / LID.x, z / LID.z];
  const inside = Math.max(0, 1 - a * a) * Math.max(0, 1 - b * b);
  return LID.top + 0.0065 * inside - 0.0145 * peak(x, -0.13, 0.17) * peak(z, -0.03, 0.12) * inside;
};
/** What was pressed and knocked into the top of the lid, in metres. */
const pressed = (x: number, z: number) => 0.0055 * swell(frame(x, z)) - 0.0055 * peak(Math.hypot(x - 0.27, z + 0.16), 0, 0.022)
  + (noise(x * 5, z * 7, 41) - 0.5) * 0.004 * step(0, 0.06, LID.z - Math.abs(z)) * step(0, 0.06, LID.x - Math.abs(x));
/** How the sheet of the lid runs seen from below, where nobody riveted anything onto it. */
export function under(x: number, z: number): Vec3 {
  const height = (a: number, b: number) => roof(a, b) + pressed(a, b);
  const [right, back] = [(height(x + 0.0004, z) - height(x - 0.0004, z)) / 0.0008, (height(x, z + 0.0004) - height(x, z - 0.0004)) / 0.0008];
  return unit([right, -1, back]);
}
/** The rim beside the hasp was bent up and out by the crowbar. */
const pried = (x: number, y: number, z: number) => (z < 0 ? peak(x, PRIED.x, PRIED.wide) * step(0.372, LID.rim, y) : 0);

/** How much higher a place of the lid is than it was when the lid was new. Since then it does not close on that side any more. */
const risen = (x: number, y: number, z: number) => pried(x, y, z) * 0.0105 + 0.0045 * step(0.2, -0.22, z) * step(0.3, -0.44, x);
/** Where something that was at a height of the new lid is now. */
export function raised(x: number, y: number, z: number): number {
  let now = y;
  for (let turn = 0; turn < 6; turn++) now = y + risen(x, now, z);
  return now;
}

/** The closed lid, from its rolled rim upwards. */
export const lid: Distance = (wx, wy, wz) => {
  const y = wy - risen(wx, wy, wz);
  const z = wz + pried(wx, wy, wz) * 0.0075;
  const x = wx;
  const plain = folded(outline(x, z, LID.x, LID.z, LID.corner), y - roof(x, z), LID.corner);
  if (plain > 0.05) return plain;
  const roll = 0.0052 * dome(Math.abs(y - LID.rim) / 0.006);
  let out = roll + capped(LID.x - Math.abs(x), LID.top - y, LID.z - Math.abs(z));
  if (y > LID.top - 0.012) out += pressed(x, z);
  else {
    out -= 0.004 * peak(Math.hypot(x - 0.25, (y - 0.37) * 1.4, z + LID.z), 0, 0.03) + 0.005 * peak(Math.hypot(x - LID.x, y - 0.36, z + 0.02), 0, 0.035);
  }
  return Math.max(plain - out, LID.bottom - y);
};

/** Everything of the closed trunk, and the floor below it, for how much light a place gets. */
export const closed: Distance = (x, y, z) => Math.min(body(x, y, z), lid(x, y, z), y + 0.001);
