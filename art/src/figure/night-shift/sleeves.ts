// The sleeves of the dust coat. `u` goes around an arm from +x over the back, and `v` from the seam at the
// shoulder down to the end. The right one is whole, and the left one is torn off below the elbow.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, step } from "../../noise";
import { peak } from "../brushes";
import type { Tube } from "../cloth";
import { loft, type Ring } from "../garments";
import { LEFT, RIGHT } from "./body";
import { armhole, cut } from "./coat";
import { drift, rag, type Rags, rags } from "./rags";
import { measured, underSleeves } from "./starved";
import { fall, type WetCloth } from "./wet-cloth";

export type Side = "R" | "L";
const ARM = { R: RIGHT, L: LEFT } as const;
/** Length of the upper arm. */
const UPPER = 0.34;

/** A ring of cloth around an arm: how wide it is towards the outside, the back, the body and the front. */
const ring = (side: Side, at: Vec3, along: Vec3, [outer, back, inner, front]: readonly [number, number, number, number]): Ring => {
  const outwards = side === "R" ? 1 : -1;
  // Square to the arm, to the back and to +x.
  const behind = unit(add([0, 0, 1], along, -along[2]));
  const across = scale(unit(cross(behind, along)), Math.sign(cross(behind, along)[0]));
  return (u) => {
    const [c, s] = [Math.cos(u * 2 * Math.PI), Math.sin(u * 2 * Math.PI)];
    return add(add(at, across, c * (c * outwards > 0 ? outer : inner)), behind, s * (s > 0 ? back : front));
  };
};
const seam = (side: Side): Ring => (u) => {
  const [a, b] = armhole(side, u);
  return cut(a, b);
};
/** The place on the axis of an arm after so many metres, and which way it runs there. */
const onArm = (side: Side, metres: number): { at: Vec3; way: Vec3 } => {
  const { shoulder, upper, elbow, fore } = ARM[side];
  const bent = clamp((metres - UPPER) / 0.08 + 0.5);
  return { at: metres < UPPER ? add(shoulder, upper, metres) : add(elbow, fore, metres - UPPER), way: unit(add(scale(upper, 1 - bent), fore, bent)) };
};
const around = (side: Side, metres: number, r: number, deep = r): Ring => {
  const { at, way } = onArm(side, metres);
  return ring(side, at, way, [r, deep, r, deep]);
};
/** From the seam, which stands upright, the cloth turns down along the arm. */
const shoulderOf = (side: Side): readonly Ring[] => {
  const { shoulder } = ARM[side];
  const out = side === "R" ? 1 : -1;
  const at = (x: number, y: number, z: number): Vec3 => add(shoulder, [out * x, y, z]);
  return [
    ring(side, at(0.018, -0.04, 0.022), unit([out * 0.86, -0.5, 0.08]), [0.084, 0.071, 0.077, 0.066]),
    ring(side, at(0.028, -0.068, 0.016), unit([out * 0.55, -0.83, 0.1]), [0.074, 0.067, 0.064, 0.064]),
  ];
};
const CUT = {
  R: loft([seam("R"), ...shoulderOf("R"), around("R", 0.115, 0.061, 0.066), around("R", 0.2, 0.057, 0.063), around("R", 0.34, 0.054, 0.058), around("R", 0.45, 0.05, 0.053), around("R", 0.585, 0.049, 0.052)]),
  L: loft([seam("L"), ...shoulderOf("L"), around("L", 0.115, 0.061, 0.066), around("L", 0.2, 0.057, 0.063), around("L", 0.34, 0.054, 0.058), around("L", 0.52, 0.053, 0.056)]),
} as const;

const STEPS = 200;
/** How far down the arm every place along the middle of a sleeve is. */
const metres = Object.fromEntries((["R", "L"] as const).map((side) => {
  const { shoulder, upper, elbow, fore } = ARM[side];
  return [side, Array.from({ length: STEPS + 1 }, (_, i) => {
    const v = i / STEPS;
    const at = scale(add(add(CUT[side](0, v), CUT[side](0.5, v)), add(CUT[side](0.25, v), CUT[side](0.75, v))), 0.25);
    const [first, second] = [dot(subtract(at, shoulder), upper), dot(subtract(at, elbow), fore)];
    return first < UPPER ? first : UPPER + Math.max(0, second);
  })];
})) as Record<Side, number[]>;
export const downArm = (side: Side, v: number): number => {
  const at = clamp(v) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(at));
  return metres[side][i]! + (metres[side][i + 1]! - metres[side][i]!) * (at - i);
};

/** Heights are metres above the shoulder here, so all of them are below 0. */
export const ENDS: Record<Side, Rags> = {
  R: rags([
    rag(0.06, -0.545, 0.01, 0.004, [-0.578, -0.576], 0.004), rag(0.31, -0.5, -0.02, 0.007, [-0.574, -0.58], 0.008), rag(0.55, -0.56, 0.01, 0.004, [-0.579, -0.572], 0.003),
    rag(0.83, -0.525, 0.03, 0.006, [-0.571, -0.578], 0.006),
  ], 0.31, -0.585),
  L: rags([
    rag(0.04, -0.36, 0.03, 0.01, [-0.43, -0.4], 0.01), rag(0.17, -0.33, -0.03, 0.007, [-0.5, -0.49], 0.05), rag(0.3, -0.39, 0.02, 0.012, [-0.42, -0.45], 0.012),
    rag(0.49, -0.31, -0.02, 0.009, [-0.4, -0.38], 0.01), rag(0.63, -0.37, 0.04, 0.012, [-0.47, -0.51], 0.04), rag(0.78, -0.34, -0.01, 0.008, [-0.41, -0.39], 0.014),
  ], 0.33, -0.52),
};

const heightOn = (side: Side, v: number) => -downArm(side, v);
/** Where nothing is left of a sleeve, and where it comes apart. */
export const SLEEVES = Object.fromEntries((["R", "L"] as const).map((side) => [side, {
  gone: (u, v) => ENDS[side].left(u, heightOn(side, v)) < -0.004,
  torn: (u0, v0, u1, v1) => ENDS[side].between(u0, heightOn(side, v0), u1, heightOn(side, v1)),
}])) as Record<Side, Pick<WetCloth, "gone" | "torn">>;
export const leftOfSleeve = (side: Side) => (u: number, v: number): number => ENDS[side].left(u, heightOn(side, v));

export const sleeve = (side: Side, levels: WetCloth["levels"]): Tube => fall({
  ...SLEEVES[side],
  cut: CUT[side],
  // Longer than the arm, so that it has slipped down and lies in rings above the elbow and on the wet forearm.
  loose: (u, v) => {
    const at = downArm(side, v);
    const rings = 0.6 + 0.8 * noise(u * 3, at * 14, side === "R" ? 32 : 33);
    return [0.05 + 0.1 * noise(at * 9, u * 2, 34), 0.03 + rings * (0.16 * peak(at, 0.31, 0.09) + (side === "R" ? 0.09 * step(0.36, 0.42, at) * step(0.56, 0.5, at) : 0))];
  },
  held: (_, v) => v < 1e-6,
  rag: () => false,
  ties: [],
  pulled: (u, v) => {
    if (heightOn(side, v) > ENDS[side].highest) return [0, 0, 0];
    const [out, aside] = drift(ENDS[side], u, heightOn(side, v));
    const [c, s] = [Math.cos(u * 2 * Math.PI), Math.sin(u * 2 * Math.PI)];
    return [c * out - s * aside, 0, s * out + c * aside];
  },
  // What is soaked with blood sticks to the arm.
  clings: (_, v) => (side === "R" ? 0.25 + 0.3 * step(0.3, 0.42, downArm(side, v)) : 0.3),
  flesh: measured(underSleeves, side === "R" ? [0.06, 0.66, -0.3] : [-0.36, 0.66, -0.3], side === "R" ? [0.36, 1.5, 0.16] : [-0.06, 1.5, 0.16]),
  stiff: 0.35,
  levels,
  seed: side === "R" ? 21 : 22,
});
