// The clothes of the students, as a tailor would cut them: a shirt body, a sleeve, a trouser leg
// and a skirt. The other sleeve and leg are mirror images.
import { add, scale, subtract, unit, cross, type Vec2, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { ARM, both, ELBOW, LEG, onArm, pusher, SLEEVE_ARM, TORSO } from "./body";
import type { Bending, Cloth, Tube } from "./cloth";
import { step } from "../noise";

export type Ring = (u: number) => Vec3;

/** Goes around a closed curve in even steps. Quarters stay where they are, so that rings fit together. */
function evenly(curve: (turn: number) => Vec3): Ring {
  const fine = 48;
  const quarters = [0, 1, 2, 3].map((quarter) => {
    const points = Array.from({ length: fine + 1 }, (_, i) => curve((quarter + i / fine) / 4));
    const lengths = [0];
    for (let i = 1; i <= fine; i++) lengths.push(lengths[i - 1]! + Math.hypot(...subtract(points[i]!, points[i - 1]!)));
    return { points, lengths };
  });
  return (u) => {
    const turn = (u - Math.floor(u)) * 4;
    const { points, lengths } = quarters[Math.floor(turn)]!;
    const wanted = (turn % 1) * lengths[fine]!;
    let i = 1;
    while (i < fine && lengths[i]! < wanted) i++;
    const [a, b] = [lengths[i - 1]!, lengths[i]!];
    const t = b > a ? (wanted - a) / (b - a) : 0;
    return add(scale(points[i - 1]!, 1 - t), points[i]!, t);
  };
}

/** A smooth skin over rings, with `v` in even steps along it. */
export function loft(rings: readonly Ring[]): (u: number, v: number) => Vec3 {
  const places = [0];
  for (let i = 1; i < rings.length; i++) {
    let sum = 0;
    for (let k = 0; k < 16; k++) sum += Math.hypot(...subtract(rings[i]!(k / 16), rings[i - 1]!(k / 16))) / 16;
    places.push(places[i - 1]! + sum);
  }
  const last = rings.length - 1;
  return (u, v) => {
    const at = Math.min(1, Math.max(0, v)) * places[last]!;
    let i = 0;
    while (i < last - 1 && places[i + 1]! < at) i++;
    const [s0, s1] = [places[i]!, places[i + 1]!];
    const h = s1 - s0;
    const t = (at - s0) / h;
    const [p0, p1] = [rings[i]!(u), rings[i + 1]!(u)];
    const slope = (k: number): Vec3 => {
      const [a, b] = [Math.max(0, k - 1), Math.min(last, k + 1)];
      return scale(subtract(rings[b]!(u), rings[a]!(u)), 1 / (places[b]! - places[a]!));
    };
    const [m0, m1] = [slope(i), slope(i + 1)];
    const [t2, t3] = [t * t, t * t * t];
    return [0, 1, 2].map((k) =>
      (2 * t3 - 3 * t2 + 1) * p0[k]! + (t3 - 2 * t2 + t) * h * m0[k]! + (3 * t2 - 2 * t3) * p1[k]! + (t3 - t2) * h * m1[k]!,
    ) as unknown as Vec3;
  };
}

const power = (value: number, n: number) => Math.sign(value) * Math.abs(value) ** (2 / n);

interface Section {
  /** Heights at the sides, in front and behind. */
  y: readonly [side: number, front: number, back: number];
  /** Half the width, and how far it reaches to the front and back. */
  w: number;
  front: number;
  back: number;
  /** 2 is an ellipse, and more is boxier. */
  n?: number;
}
/** Around the body from the right side over the back, so that the front is at 0.75. */
export const aroundBody = ({ y: [side, front, back], w, front: f, back: b, n = 2.3 }: Section): Ring => evenly((turn) => {
  const [c, s] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
  return [w * power(c, n), side + ((s > 0 ? back : front) - side) * s * s, (s > 0 ? b : f) * power(s, n)];
});

const flat = (y: number) => [y, y, y] as const;

/** From where it is tucked into the trousers up to the collar. */
const shirtCut = loft([
  aroundBody({ y: flat(0.975), w: 0.141, front: 0.092, back: 0.094, n: 2.1 }),
  aroundBody({ y: flat(1.012), w: 0.143, front: 0.094, back: 0.096, n: 2.1 }),
  aroundBody({ y: flat(1.035), w: 0.15, front: 0.101, back: 0.103 }),
  aroundBody({ y: flat(1.052), w: 0.162, front: 0.112, back: 0.112 }),
  aroundBody({ y: flat(1.11), w: 0.162, front: 0.117, back: 0.112 }),
  aroundBody({ y: flat(1.19), w: 0.169, front: 0.123, back: 0.118 }),
  aroundBody({ y: flat(1.265), w: 0.181, front: 0.127, back: 0.126 }),
  aroundBody({ y: [1.33, 1.325, 1.33], w: 0.186, front: 0.117, back: 0.126, n: 2.4 }),
  aroundBody({ y: [1.388, 1.375, 1.39], w: 0.183, front: 0.099, back: 0.115, n: 2.5 }),
  aroundBody({ y: [1.424, 1.405, 1.428], w: 0.16, front: 0.08, back: 0.1, n: 2.4 }),
  aroundBody({ y: [1.447, 1.423, 1.455], w: 0.113, front: 0.066, back: 0.09, n: 2.2 }),
  aroundBody({ y: [1.462, 1.43, 1.473], w: 0.064, front: 0.055, back: 0.08, n: 2 }),
]);

/** The waistband with its belt, which the shirt hangs over. What is further inside is tucked in. */
const overBelt = (body: Cloth["touch"]): Cloth["touch"] => (at, i) => {
  const touched = body(at, i);
  const k = i * 3;
  if (at[k + 1]! > 1.031 || at[k + 1]! < 0.96) return touched;
  const far = Math.hypot(at[k]! / 0.1655, at[k + 2]! / (at[k + 2]! < 0 ? 0.1155 : 0.1185));
  if (far >= 1 || far < 0.9) return touched;
  at[k] = at[k]! / far;
  at[k + 2] = at[k + 2]! / far;
  return true;
};

export const shirt: Cloth = {
  cut: shirtCut,
  // Wide around the waist and a little too long, so that it hangs over the belt. The strip with
  // the buttons is thick and stays smooth, and under the arms there is always too much of it.
  loose: (u, v) => {
    const buttons = 1 - 0.8 * Math.exp(-(((u - 0.75) / 0.045) ** 2));
    const armpit = Math.exp(-((Math.min(u, 1 - u, Math.abs(u - 0.5)) / 0.09) ** 2) - ((v - 0.66) / 0.1) ** 2);
    const inFront = u > 0.5;
    const around = inFront ? (v < 0.4 ? 0.028 : v < 0.6 ? 0.012 : 0.002) : v < 0.55 ? 0.03 : v < 0.7 ? 0.016 : 0;
    return [around * buttons, ((v < 0.25 ? 0.026 : v < 0.55 ? 0.018 : v < 0.7 ? 0.01 : 0) + armpit * 0.06) * buttons];
  },
  // The shoulders are made of two layers and lie flat. They reach further down on the back.
  held: (u, v) => v < 0.05 || v > 0.8 + 0.12 * Math.max(0, Math.sin((u - 0.5) * 2 * Math.PI)),
  touch: overBelt(pusher(TORSO, 0.004)),
  stiff: 0.5,
  levels: [[72, 40, 1100], [144, 80, 420], [208, 116, 200]],
  seed: 11,
};

/** Around a limb from its outer side over the front, so that the inner side is at 0.5. */
export const aroundLimb = (at: Vec3, outwards: Vec3, along: Vec3, radii: readonly [outer: number, front: number, inner: number, back: number]): Ring => {
  const ahead = unit(cross(outwards, along));
  const [outer, front, inner, back] = radii;
  // `ahead` has to look to the front of the body, which is -z.
  const sign = ahead[2] < 0 ? 1 : -1;
  return evenly((turn) => {
    const [c, s] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
    return add(add(at, outwards, c * (c > 0 ? outer : inner)), ahead, s * (s > 0 ? front : back) * sign);
  });
};

/** Square to a limb, away from the body. */
export const away = (along: Vec3): Vec3 => unit(subtract([1, 0, 0], scale(along, along[0])));
const across = (metres: number, r: number, deep = r): Ring => {
  const way = metres < 0.285 - 0.02 ? ARM.upper : metres > 0.285 + 0.02 ? ARM.fore : unit(add(ARM.upper, ARM.fore));
  return aroundLimb(onArm(metres), away(way), way, [r, deep, r, deep]);
};

/** Where the cuff of a long sleeve begins, in metres from the shoulder. */
export const CUFF = 0.478;

const sleeveCut = loft([
  // The seam at the shoulder stands upright, and the arm hangs down from it.
  aroundLimb([0.134, 1.32, 0.012], unit([-0.12, 0.99, 0]), [1, 0, 0], [0.084, 0.062, 0.08, 0.068]),
  aroundLimb([0.176, 1.314, 0.011], unit([0.3, 0.95, 0]), unit([0.95, -0.3, 0]), [0.093, 0.075, 0.082, 0.08]),
  aroundLimb([0.196, 1.283, 0.008], unit([0.75, 0.66, 0]), unit([0.66, -0.75, 0]), [0.081, 0.071, 0.07, 0.074]),
  across(0.13, 0.066, 0.068),
  across(0.2, 0.061, 0.064),
  across(0.285, 0.057, 0.06),
  across(0.36, 0.051, 0.054),
  across(0.43, 0.046, 0.049),
  across(0.466, 0.0405, 0.043),
  across(CUFF, 0.0345, 0.0365),
  across(CUFF + 0.022, 0.0335, 0.0355),
]);

export const sleeve: Cloth = {
  cut: sleeveCut,
  // A sleeve is longer than the arm, so that it does not slip up when the arm bends. The inside of
  // the elbow has been bent all day.
  loose: (u, v) => [0.01, (v < 0.25 ? 0.01 : v < 0.45 ? 0.02 : v < 0.72 ? 0.014 : 0) + 0.065 * Math.exp(-(((v - 0.56) / 0.08) ** 2) - ((u - 0.3) / 0.16) ** 2)],
  held: (_, v) => v < 0.004 || v > 0.955,
  touch: pusher(SLEEVE_ARM, 0.003),
  stiff: 0.45,
  levels: [[40, 64, 1100], [80, 128, 420], [120, 192, 170]],
  seed: 23,
};

/** The same sleeve after the elbow has bent. Its folds are no finer than the triangles that have to show them. */
export const bentSleeve: Cloth = { ...sleeve, levels: [[56, 124, 1000]] };
export const bendElbow = (from: Tube): Bending => ({
  from,
  body: (share) => {
    const turn = ELBOW.turn(share * ELBOW.most);
    return { touch: pusher(SLEEVE_ARM.map((cone, i) => (i < 3 ? cone : { ...cone, a: turn(cone.a), b: turn(cone.b) })), 0.003), hold: (at) => (at[1] < ELBOW.at[1] ? turn(at) : at) };
  },
});

/** One half of the trousers: above the crotch it ends at the middle of the body. */
export const aroundLeg = (y: number, x: number, outer: number, inner: number, front: number, back: number, z = 0): Ring => evenly((turn) => {
  const [c, s] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
  return [Math.max(0, x + c * (c > 0 ? outer : inner)), y, z - s * (s > 0 ? front : back)];
});

const legCut = loft([
  aroundLeg(1.028, 0, 0.151, 0.1, 0.101, 0.103),
  aroundLeg(0.985, 0.01, 0.149, 0.1, 0.106, 0.113),
  aroundLeg(0.93, 0.03, 0.143, 0.11, 0.11, 0.127),
  aroundLeg(0.88, 0.05, 0.127, 0.11, 0.109, 0.13),
  aroundLeg(0.835, 0.075, 0.103, 0.092, 0.105, 0.123),
  aroundLeg(0.795, 0.088, 0.088, 0.086, 0.101, 0.112),
  aroundLeg(0.75, 0.09, 0.084, 0.083, 0.097, 0.102),
  aroundLeg(0.68, 0.092, 0.079, 0.077, 0.091, 0.093),
  aroundLeg(0.58, 0.094, 0.072, 0.07, 0.082, 0.081),
  aroundLeg(0.48, 0.096, 0.066, 0.064, 0.074, 0.069),
  aroundLeg(0.36, 0.098, 0.06, 0.06, 0.063, 0.071, 0.004),
  aroundLeg(0.22, 0.1, 0.056, 0.056, 0.06, 0.066, 0.004),
  aroundLeg(0.1, 0.101, 0.055, 0.055, 0.067, 0.062, 0.002),
  // Longer behind than in front, where the shoe holds it up.
  evenly((turn) => {
    const [c, s] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
    return [0.101 + c * 0.055, 0.06 + (s > 0 ? 0.018 * s : 0.012 * s), 0.002 - s * (s > 0 ? 0.071 : 0.061)];
  }),
]);

export const leg: Cloth = {
  cut: legCut,
  // It fits around the hips. Below them it is too long by a little, which piles up on the shoes and behind the knees.
  loose: (u, v) => [0.002 + 0.01 * step(0.4, 0.7, v), (v < 0.75 ? 0.006 : 0.02) + 0.05 * Math.exp(-(((v - 0.55) / 0.06) ** 2) - ((u - 0.75) / 0.17) ** 2)],
  // Belt and hips carry it, or all of it would hang on the seam in the middle, in folds like a curtain.
  held: (u, v) => (v < 0.012 || legCut(u, v)[0] < 1e-4 ? 1 : 0.006 * step(0.75, 0.2, v)),
  touch: pusher(LEG, 0.003, 0.012),
  stiff: 0.55,
  levels: [[48, 96, 1000], [96, 192, 340], [144, 288, 110]],
  seed: 37,
};

/** Without its pleats. */
const skirtShape = loft([
  aroundBody({ y: flat(1.028), w: 0.151, front: 0.101, back: 0.103, n: 2 }),
  aroundBody({ y: flat(0.985), w: 0.159, front: 0.107, back: 0.114, n: 2 }),
  aroundBody({ y: flat(0.93), w: 0.173, front: 0.113, back: 0.13, n: 2.1 }),
  aroundBody({ y: flat(0.88), w: 0.18, front: 0.119, back: 0.138, n: 2.1 }),
  aroundBody({ y: flat(0.8), w: 0.187, front: 0.13, back: 0.146, n: 2.1 }),
  aroundBody({ y: flat(0.65), w: 0.2, front: 0.15, back: 0.161, n: 2.1 }),
  aroundBody({ y: flat(0.5), w: 0.213, front: 0.17, back: 0.177, n: 2.1 }),
  aroundBody({ y: flat(0.37), w: 0.225, front: 0.187, back: 0.193, n: 2.1 }),
]);
export const PLEATS = 20;
/** They are sewn flat down to here. */
export const SEWN_DOWN = 0.9;

export const skirt: Cloth = {
  // Every pleat comes out slowly, and goes back at once below the next one.
  cut: (u, v) => {
    const at = skirtShape(u, v);
    const phase = (u * PLEATS) % 1;
    const out = (phase < 0.75 ? phase / 0.75 : (1 - phase) / 0.25) - 0.5;
    const facing = unit(cross(subtract(skirtShape(u + 0.01, v), skirtShape(u - 0.01, v)), subtract(skirtShape(u, Math.min(1, v + 0.01)), skirtShape(u, Math.max(0, v - 0.01)))));
    return add(at, facing, out * (0.002 + 0.013 * step(SEWN_DOWN, 0.45, at[1])));
  },
  loose: () => [0.004, 0.004],
  held: (u, v) => skirtShape(u, v)[1] > 0.99,
  touch: pusher(both(LEG), 0.008),
  stiff: 0.4,
  levels: [[80, 60, 700], [160, 120, 260]],
  seed: 53,
};

export type { Vec2 };
