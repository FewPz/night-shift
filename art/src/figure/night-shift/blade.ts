// The arm of an office paper guillotine that was torn off at its hinge: what it looks like as a shape. It is described
// in its own directions, in metres from the middle of the fist: along it to the tip, down to the cutting edge, and
// sideways to the body.
import { add, cross, dot, scale, subtract, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, step } from "../../noise";
import { peak } from "../brushes";
import { blend, carve, type Distance } from "../solid";
import { GRIP } from "./body";

/** It was wound in a little askew: the edge looks away from the legs, or from the front the whole blade would only be a line. */
const ASKEW = 0.52;
const EDGE = add(scale(GRIP.edge, Math.cos(ASKEW)), cross(GRIP.edge, GRIP.axis), Math.sin(ASKEW));
const SIDE = cross(GRIP.axis, EDGE);
/** Which way everything on the blade runs when it hangs in the hand: so far aslant to the tip on its way down to the edge. */
export const DOWNHILL = Math.atan2(-GRIP.axis[1], -EDGE[1]);
/** From the world to the weapon, and back again. */
export function onWeapon(at: Vec3): Vec3 {
  const from = subtract(at, GRIP.middle);
  return [dot(from, GRIP.axis), dot(from, EDGE), dot(from, SIDE)];
}
export const turned = ([along, down, aside]: Vec3): Vec3 => add(add(scale(GRIP.axis, along), EDGE, down), SIDE, aside);
export const held = (at: Vec3): Vec3 => add(GRIP.middle, turned(at));

/** Where the arm leaves the grip, where it ends, and the middle of its hinge. */
const ARM = { from: 0.052, to: 0.53, hinge: 0.5445 };
const partOf = (along: number) => clamp((along - 0.07) / 0.47);
/** The arm bows towards the cut, and was bent sideways when it was torn off. */
export const bow = (along: number) => 0.0105 * Math.sin(Math.PI * partOf(along)) - 0.003 * partOf(along);
export const lean = (along: number) => -0.011 * partOf(along) ** 3;

/** Half of its height and of its thickness. */
const HIGH = 0.0125;
const THICK = 0.0062;
const thickAt = (along: number) => THICK - 0.001 * partOf(along);
/** Its middle line lies a little above the way it bows, and its outer side so far from the middle of the fist. */
export const middleAt = (along: number) => bow(along) - 0.0015;
export const outsideAt = (along: number) => lean(along) - 0.002 - thickAt(along);

/** Bolts that hold the blade. The third one is missing. */
export const BOLTS = [{ along: 0.118, gone: false }, { along: 0.226, gone: false }, { along: 0.334, gone: true }, { along: 0.442, gone: false }] as const;

/** A block with round edges, from the distances of its three pairs of sides. */
function block(a: number, b: number, c: number, round: number): number {
  const [p, q, r] = [a + round, b + round, c + round];
  return Math.sqrt(Math.max(p, 0) ** 2 + Math.max(q, 0) ** 2 + Math.max(r, 0) ** 2) + Math.min(0, Math.max(p, q, r)) - round;
}

/** The cast arm with what is left of its hinge. */
export const arm: Distance = (along, down, aside) => {
  const e = down - middleAt(along);
  const s = aside - lean(along) + 0.002;
  const high = HIGH - 0.003 * partOf(along);
  const thick = thickAt(along);
  const ends = Math.max(ARM.from + 0.0235 - along, along - ARM.to);
  let d = block(ends, Math.abs(e) - high, Math.abs(s) - thick, 0.0028);
  // Cast hollow on its outer side to save iron, but not where the bolts go through.
  let hollow = block(Math.max(0.088 - along, along - 0.505), Math.abs(e) - high + 0.0046, Math.abs(s + thick) - 0.0026, 0.0016);
  for (const { along: at } of BOLTS) hollow = Math.max(hollow, 0.0088 - Math.sqrt((along - at) ** 2 + e * e));
  d = carve(d, hollow, 0.0022);
  // It runs out into the round bar that the grip is wound around.
  d = blend(d, Math.max(Math.sqrt(down * down + aside * aside) - 0.0092, ARM.from - along, along - 0.078), 0.012);
  // The eye of the hinge. Half of it broke away, and the rest was bent open like a hook.
  const [ha, he] = [along - ARM.hinge, e + 0.0045];
  const round = Math.sqrt(ha * ha + he * he);
  if (round < 0.04) {
    const angle = Math.atan2(he, ha);
    const spread = 0.0045 * step(-1.6, 0.35, angle) * step(1.9, 0.6, angle);
    let eye = block(Math.abs(round - 0.0132 - spread) - 0.0058, Math.abs(s) - 0.0078, -1, 0.0016);
    // Cast iron breaks rough.
    const gone = Math.max(0.42 - angle, angle - 2.35) * round + (noise(aside * 700 + 9, round * 700, 201) - 0.5) * 0.0028;
    eye = carve(eye, gone, 0.0006);
    d = blend(d, eye, 0.004);
  }
  return d;
};
export const ARM_BOX = { low: [0.045, -0.032, -0.03] as Vec3, high: [0.575, 0.036, 0.012] as Vec3 };

/** Places where something broke out of its edge. */
const NICKS = [
  { along: 0.128, wide: 0.0035, deep: 0.0016 }, { along: 0.171, wide: 0.0025, deep: 0.0011 }, { along: 0.2045, wide: 0.0055, deep: 0.0034 }, { along: 0.263, wide: 0.003, deep: 0.0014 },
  { along: 0.3015, wide: 0.004, deep: 0.0024 }, { along: 0.389, wide: 0.0105, deep: 0.0062 }, { along: 0.4305, wide: 0.003, deep: 0.0019 }, { along: 0.481, wide: 0.0045, deep: 0.0026 },
] as const;
export const BLADE = { from: 0.079, back: -0.008, thick: 0.003, bevel: 0.0105 };

/** How far down the edge is without its nicks: a heel behind which nobody cuts, then a long belly. */
const belly = (along: number) => bow(along) + 0.0475 + 0.0085 * Math.sin(Math.PI * clamp((along - 0.1) / 0.5)) - 0.021 * step(0.106, BLADE.from, along);
/** Pieces that broke out are steeper on one side. */
const nick = (along: number) => NICKS.reduce((sum, { along: at, wide, deep }) => {
  const x = (along - at) / wide;
  return sum + (Math.abs(x) >= 1 ? 0 : deep * (x < 0 ? 1 + x : (1 - x) ** 1.7));
}, 0);
export const edgeAt = (along: number) => belly(along) - nick(along);
export const backAt = (along: number) => bow(along) + BLADE.back;
/** The end broke off aslant, so that the edge reaches further than the back. */
export const endAt = (share: number) => 0.4985 + 0.0675 * share ** 1.15 + 0.0016 * Math.sin(share * 17);

/** Where to cut across the blade: evenly, and at both ends and the deepest place of every nick. */
export const STATIONS: readonly number[] = (() => {
  const even = Array.from({ length: 15 }, (_, i) => 0.0965 + i * 0.0285);
  const broken = NICKS.flatMap(({ along, wide }) => [along - wide, along, along + wide * 0.45, along + wide]);
  const free = even.filter((at) => NICKS.every(({ along, wide }) => Math.abs(at - along) > wide + 0.004));
  return [BLADE.from, 0.0855, ...free, ...broken].sort((a, b) => a - b);
})();

/** Half of the thickness of the blade at a place, from its back to its edge. It was ground on its outer side only. */
export const thicknessAt = (along: number, down: number) => BLADE.thick * (0.1 + 0.9 * clamp((belly(along) - down) / BLADE.bevel));
/** The flat side of the blade that lies against the arm, sideways from the middle. */
export const flatAt = (along: number) => lean(along) + 0.0042 - 0.001 * partOf(along) + BLADE.thick;
/** How close a place is to a nick, from 0 to 1. Bare steel shines there. */
export const nearNick = (along: number, down: number) => NICKS.reduce((most, { along: at, wide, deep }) => Math.max(most, peak(along, at, wide * 0.9) * step(0.004 + deep, deep * 0.4, belly(along) - down)), 0);
