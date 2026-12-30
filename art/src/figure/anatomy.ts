// Hand and shoe of a student, as shapes, and what the heads of both have in common.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { ARM, JOINTS } from "./body";
import { blend, type Distance, egg, limb } from "./solid";
import { step } from "../noise";

/** Between the eyes and the ears. Everything about the head is measured from here. */
export const FACE: Vec3 = [0, 1.6, -0.002];
export const EYE: Vec3 = [0.0315, -0.001, -0.0718];
export const EYEBALL = 0.0122;

/** Of the right hand: down along the fingers, towards the thumb, and to the palm. */
export const HAND = (() => {
  const down = ARM.fore;
  const thumb = unit(subtract([0, 0, -1], scale(down, -down[2])));
  const palm = unit(cross(thumb, down));
  return { down, thumb, palm: palm[0] < 0 ? palm : scale(palm, -1) };
})();
export const inHand = (along: number, thumb: number, palm: number): Vec3 => add(add(add(JOINTS.wrist, HAND.down, along), HAND.thumb, thumb), HAND.palm, palm);

export interface FingerBone { a: Vec3; b: Vec3; ra: number; rb: number }
const chain = (points: readonly (readonly [Vec3, number])[]): FingerBone[] => points.slice(1).map(([b, rb], i) => ({ a: points[i]![0], ra: points[i]![1], b, rb }));

/** A finger that hangs loosely, from its knuckle on. */
function finger(knuckle: readonly [along: number, thumb: number], lengths: readonly number[], radius: number, curl: number): FingerBone[] {
  const points: [Vec3, number][] = [[inHand(knuckle[0], knuckle[1], 0.001), radius * 1.12]];
  let [along, palm, angle] = [knuckle[0], 0.001, curl * 0.5];
  lengths.forEach((length, i) => {
    angle += curl * [0.35, 1, 0.75][i]!;
    along += Math.cos(angle) * length;
    palm += Math.sin(angle) * length;
    points.push([inHand(along, knuckle[1] * (1 - 0.05 * (i + 1)), palm), radius * [1, 0.93, 0.82][i]!]);
  });
  return chain(points);
}
/** The bones of the thumb, and of the fingers from the index finger to the little one. */
export const DIGITS = [
  chain([[inHand(0.018, 0.021, 0.007), 0.0135], [inHand(0.051, 0.0415, 0.017), 0.0112], [inHand(0.082, 0.0475, 0.0265), 0.0095], [inHand(0.104, 0.0455, 0.034), 0.0078]]),
  finger([0.092, 0.0275], [0.041, 0.024, 0.019], 0.0083, 0.46),
  finger([0.096, 0.0092], [0.045, 0.028, 0.021], 0.0085, 0.54),
  finger([0.09, -0.0088], [0.042, 0.026, 0.02], 0.0081, 0.6),
  finger([0.08, -0.0258], [0.033, 0.019, 0.017], 0.0071, 0.66),
];
const [THUMB, ...FINGERS] = DIGITS as [FingerBone[], ...FingerBone[][]];
const PALM = FINGERS.map(([first], i): FingerBone => ({ a: inHand(0.004, [0.0155, 0.006, -0.006, -0.0145][i]!, 0), b: first!.a, ra: 0.0145, rb: 0.0112 }));

/** Which way the bones of every digit go, after the way of what is before them. */
const WAYS = DIGITS.map((bones, digit) => {
  const ways = bones.map(({ a, b }) => unit(subtract(b, a)));
  return [digit === 0 ? ways[0]! : HAND.down, ...ways];
});
/** Which way every joint of the digits looks: halfway between the bones that meet there. */
const BENDS = WAYS.map((ways) => ways.slice(1).map((way, i) => unit(add(way, ways[i]!))));
/** How many metres a place is beyond each of the three joints of a digit. */
export const beyondJoints = (at: Vec3, digit: number): number[] => DIGITS[digit]!.map(({ a }, i) => dot(subtract(at, a), BENDS[digit]![i]!));
/** How far a place is from the skin of every digit. Fingers go on in the palm. */
export const nearDigits = ([x, y, z]: Vec3): number[] => DIGITS.map((bones, i) => Math.min(nearest(x, y, z, bones), i > 0 ? near(x, y, z, PALM[i - 1]!) : 9));
/** How far a place is from the ball of the thumb. */
export const nearBall = ([x, y, z]: Vec3): number => near(x, y, z, THUMB[0]!);

/** The balls of the thumb and of the little finger. */
const PADS: FingerBone[] = [
  { a: inHand(0.02, 0.017, 0.008), b: inHand(0.055, 0.03, 0.0095), ra: 0.014, rb: 0.0115 },
  { a: inHand(0.025, -0.016, 0.008), b: inHand(0.06, -0.021, 0.0075), ra: 0.012, rb: 0.0105 },
];
const FOREARM: FingerBone = { a: inHand(-0.05, 0, 0), b: inHand(0.012, 0, 0), ra: 0.0275, rb: 0.0235 };
const near = (x: number, y: number, z: number, bone: FingerBone) => limb(x, y, z, bone.a, bone.b, bone.ra, bone.rb);
/** A digit, a little thicker at its joints. */
const nearest = (x: number, y: number, z: number, bones: readonly FingerBone[]) => {
  let least = 9;
  for (let i = 0; i < bones.length; i++) least = blend(least, near(x, y, z, bones[i]!), 0.003);
  return least;
};

const palmAndThumb: Distance = (x, y, z) => {
  let palm = 9;
  for (let i = 0; i < PALM.length; i++) palm = blend(palm, near(x, y, z, PALM[i]!), 0.014);
  for (let i = 0; i < PADS.length; i++) palm = blend(palm, near(x, y, z, PADS[i]!), 0.012);
  const arm = near(x, y, z, FOREARM);
  // Wrists are wider than thick.
  const q = dot(subtract([x, y, z], JOINTS.wrist), HAND.thumb);
  const r = dot(subtract([x, y, z], JOINTS.wrist), HAND.palm);
  const wrist = arm + 0.0045 * (r * r - q * q) / (r * r + q * q + 1e-6);
  return blend(blend(palm, wrist, 0.02), nearest(x, y, z, THUMB), 0.01);
};
/** The hand with its thumb and only one more digit. Beside each other fingers are too close to be told apart. */
export const withDigit = (digit: number): Distance => (x, y, z) => {
  const palm = palmAndThumb(x, y, z);
  return digit > 0 ? blend(palm, nearest(x, y, z, DIGITS[digit]!), 0.0055) : palm;
};
export const hand: Distance = (x, y, z) => {
  const palm = palmAndThumb(x, y, z);
  // There is some skin between two fingers, but not any further than where they begin.
  const web = 0.0001 + 0.004 * step(0.112, 0.1, dot(subtract([x, y, z], JOINTS.wrist), HAND.down));
  let all = 9;
  for (let i = 0; i < FINGERS.length; i++) all = blend(all, blend(palm, nearest(x, y, z, FINGERS[i]!), 0.0055), web);
  return all;
};

/** The thumb is turned to the side. */
const THUMB_BACK = unit(add(scale(HAND.palm, -0.75), HAND.thumb, 0.66));
/** Where the back of a digit looks at a place where it goes that way. Some fingers are curled so far that they point to the palm there. */
export const backOf = (digit: number, way: Vec3): Vec3 => unit(digit === 0 ? add(THUMB_BACK, way, -dot(THUMB_BACK, way)) : cross(way, HAND.thumb));
/** The same at a place that is so many metres `beyond` its joints. */
export const backAt = (digit: number, beyond: readonly number[]): Vec3 => backOf(digit, WAYS[digit]!.reduce((before, way, i) => {
  const turned = step(-0.007, 0.007, beyond[i - 1]!);
  return add(scale(before, 1 - turned), way, turned);
}));
/** 1 on the nail of a digit, and 0 beside it. */
export function nail(at: Vec3, facing: Vec3, digit: number): number {
  const way = WAYS[digit]!.at(-1)!;
  const up = backOf(digit, way);
  const from = subtract(at, DIGITS[digit]!.at(-1)!.b);
  const [along, high] = [dot(from, way), dot(from, up)];
  const across = Math.sqrt(Math.max(0, dot(from, from) - along * along - high * high));
  if (high < 0) return 0;
  const edge = Math.max(across / 0.0056, Math.abs(along + 0.0005) / 0.0068);
  return Math.min(1, Math.max(0, (1.06 - edge) / 0.12)) * Math.min(1, Math.max(0, dot(facing, up) * 3 - 0.6));
}

/** The height below which a sleeve is close to its cuff. */
export const CUFF_EDGE = 0.92;

/** Half the width of the sole and how far its middle lies to the outside, along the foot from heel to toe. */
export const SHOE = { heel: 0.064, toe: -0.222, turn: 0.1 };
export function sole(t: number): [half: number, middle: number] {
  const s = Math.min(1, Math.max(0, t));
  const half = 0.0325 + 0.0145 * Math.exp(-(((s - 0.68) / 0.2) ** 2)) - 0.0035 * Math.exp(-(((s - 0.38) / 0.12) ** 2));
  return [half, 0.0045 * Math.exp(-(((s - 0.7) / 0.25) ** 2)) - 0.003 * s * s];
}
/** From the world into the shoe: across it, up, and from heel to toe in metres. */
export const inShoe = (x: number, y: number, z: number): Vec3 => {
  const [px, pz] = [x - 0.101, z - 0.02];
  const [c, s] = [Math.cos(SHOE.turn), Math.sin(SHOE.turn)];
  return [px * c + pz * s, y, pz * c - px * s + 0.02];
};

/** A plain leather shoe with laces. */
export const shoe: Distance = (wx, wy, wz) => {
  const [x, y, z] = inShoe(wx, wy, wz);
  const long = SHOE.heel - SHOE.toe;
  const t = (SHOE.heel - z) / long;
  const [half, shift] = sole(t);
  const c = x - shift;
  // The outline: round at the heel and at the toe.
  const outline = (grow: number) => {
    const w = half + grow;
    const [from, to] = [SHOE.heel - half * 0.98, SHOE.toe + 0.043];
    const out = z > from ? (z - from) / 0.98 : z < to ? (to - z) / (0.043 / half) : 0;
    return Math.hypot(c, Math.max(0, out)) - w;
  };
  let upper = egg(c, y, z, [0, 0.022, -0.158], [0.0455, 0.0365, 0.064]);
  upper = blend(upper, limb(c, y, z, [0, 0.0405, -0.112], [0, 0.058, -0.045], 0.0385, 0.0405), 0.03);
  upper = blend(upper, egg(c, y, z, [0, 0.042, 0.021], [0.0345, 0.05, 0.0425]), 0.03);
  upper = blend(upper, limb(c, y, z, [0, 0.072, 0.012], [0, 0.112, 0.02], 0.0365, 0.0385), 0.02);
  // Down to the sole everywhere.
  upper = blend(upper, Math.max(outline(-0.003), y - 0.026), 0.02);
  upper = Math.max(upper, outline(-0.0015), 0.01 - y);
  // Tongue, facings and laces.
  if (z < 0 && z > -0.125 && y > 0.05) {
    const over = (z + 0.115) / 0.075;
    const crest = 0.0795 + 0.021 * over;
    upper = blend(upper, Math.max(Math.abs(c) - 0.019, Math.abs(y - crest + 0.0035 + c * c * 9) - 0.0022, Math.abs(z + 0.07) - 0.042), 0.002);
    for (let i = 0; i < 4; i++) {
      const lz = -0.1 + i * 0.0185;
      const ly = 0.0805 + 0.021 * ((lz + 0.115) / 0.075);
      upper = Math.min(upper, limb(c, y, z, [-0.019, ly - 0.0035, lz], [0, ly + 0.0008, lz + (i % 2 ? 0.003 : -0.003)], 0.0017, 0.0019));
      upper = Math.min(upper, limb(c, y, z, [0, ly + 0.0008, lz + (i % 2 ? 0.003 : -0.003)], [0.019, ly - 0.0035, lz], 0.0019, 0.0017));
    }
  }
  // Above its rim there is only the sock, which nobody sees.
  upper = Math.max(upper, y - 0.1);
  const layer = Math.max(outline(0.0022), y - 0.0125, 0.0015 - y + Math.max(0, (SHOE.toe + 0.06 - z) * 0.12));
  const heel = Math.max(outline(0.0012), y - 0.013, -y, -z - 0.012);
  const arch = Math.max(layer, -(Math.min(y, 9) - (z < -0.012 && z > -0.08 ? 0.0065 : 0.0015)));
  return Math.min(upper, blend(arch, heel, 0.002));
};
