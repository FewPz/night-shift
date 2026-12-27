// How the dust coat is cut, where it is torn, and how it falls. Around it `u` goes from the right side over the
// back (0.25) and the left side (0.5) to the buttons in front (0.75), and `v` goes from the collar to the hem.
import { add, subtract, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, step } from "../../noise";
import { peak } from "../brushes";
import type { Tube } from "../cloth";
import { aroundBody, loft, type Ring } from "../garments";
import { drift, rag, rags, turnFrom } from "./rags";
import { besideShoulders, measured, underCoat } from "./starved";
import { fall, type WetCloth } from "./wet-cloth";

const ring = (z: number, section: Parameters<typeof aroundBody>[0]): Ring => {
  const around = aroundBody(section);
  return (u) => add(around(u), [0, 0, z]);
};
const level = (y: number) => [y, y, y] as const;
/** Heights at which cables are wound tightly around the waist. */
export const TIES = [1.24, 1.12] as const;

/** The longest rags reach down to here. */
const LOWEST = 0.18;

const whole = loft([
  ring(-0.045, { y: [1.474, 1.398, 1.489], w: 0.07, front: 0.07, back: 0.062, n: 2 }),
  ring(-0.04, { y: [1.464, 1.374, 1.483], w: 0.102, front: 0.072, back: 0.09, n: 2.1 }),
  ring(-0.038, { y: [1.452, 1.35, 1.462], w: 0.146, front: 0.068, back: 0.122, n: 2.1 }),
  ring(-0.035, { y: [1.43, 1.325, 1.427], w: 0.187, front: 0.062, back: 0.156, n: 2.2 }),
  ring(-0.025, { y: [1.378, 1.3, 1.378], w: 0.198, front: 0.062, back: 0.178, n: 2.3 }),
  ring(-0.01, { y: [1.322, 1.28, 1.328], w: 0.183, front: 0.062, back: 0.182, n: 2.3 }),
  ring(0.01, { y: [1.27, 1.262, 1.282], w: 0.157, front: 0.064, back: 0.166, n: 2.3 }),
  ring(0.055, { y: level(TIES[0]), w: 0.14, front: 0.09, back: 0.102, n: 2.2 }),
  ring(0.055, { y: level(1.21), w: 0.15, front: 0.105, back: 0.114, n: 2.2 }),
  ring(0.055, { y: level(1.155), w: 0.146, front: 0.096, back: 0.105, n: 2.2 }),
  ring(0.06, { y: level(TIES[1]), w: 0.124, front: 0.07, back: 0.082, n: 2.2 }),
  ring(0.055, { y: level(1.09), w: 0.141, front: 0.086, back: 0.096, n: 2.2 }),
  ring(0.055, { y: level(1.03), w: 0.163, front: 0.105, back: 0.11, n: 2.2 }),
  ring(0.05, { y: level(0.95), w: 0.173, front: 0.118, back: 0.114, n: 2.2 }),
  ring(0.045, { y: level(0.85), w: 0.179, front: 0.13, back: 0.116, n: 2.2 }),
  ring(0.035, { y: level(0.7), w: 0.183, front: 0.145, back: 0.133, n: 2.2 }),
  ring(0.03, { y: level(0.5), w: 0.189, front: 0.151, back: 0.153, n: 2.2 }),
  ring(0.03, { y: level(LOWEST), w: 0.2, front: 0.158, back: 0.188, n: 2.2 }),
]);
const STEPS = 400;
const heights = Array.from({ length: STEPS + 1 }, (_, i) => whole(0, i / STEPS)[1]);
/** The height of a place before it fell, at the side of the body. */
export const heightAt = (v: number): number => {
  const at = clamp(v) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(at));
  return heights[i]! + (heights[i + 1]! - heights[i]!) * (at - i);
};
/** Where a height is along the cloth. */
export const down = (y: number): number => {
  const i = Math.max(1, heights.findIndex((height) => height <= y));
  return (i - 1 + (heights[i - 1]! - y) / (heights[i - 1]! - heights[i]!)) / STEPS;
};

/** Metres around the coat below the arms, as it was sewn, and around the shape that it is cut to here. */
const GIRTH = 1.16;
const girths = Array.from({ length: 101 }, (_, i) => {
  let sum = 0;
  for (let k = 0; k < 48; k++) sum += Math.hypot(...subtract(whole((k + 1) / 48, i / 100), whole(k / 48, i / 100)));
  return sum;
});
const girthAt = (v: number): number => girths[Math.round(clamp(v) * 100)]!;

export const FRONT = 0.75;
/** The three upper buttons are gone, and the front is open from the collar down to here. */
export const OPEN = down(1.262);

/** The shape of the coat before it falls. The collar hangs open. */
export const cut = (u: number, v: number): Vec3 => {
  const [x, y, z] = whole(u, v);
  const side = turnFrom(FRONT, u);
  const gape = 0.056 * step(OPEN, 0, v) * step(0.17, 0, Math.abs(side));
  // The left shoulder has dropped, and hangs further in front.
  const fallen = step(0.02, -0.17, x) * step(1.2, 1.32, y);
  return besideShoulders([x + (side >= 0 ? 1.1 : -0.95) * gape, y - 0.016 * fallen, z - 0.022 * fallen], 0.011);
};

/** Where the sleeves are sewn in. */
const ARMHOLE = { top: down(1.432), bottom: down(1.268), wide: 0.083 };
/** Around an armhole, from +x over the back, as a place on the coat. */
export const armhole = (side: "R" | "L", turn: number): Vec2 => {
  const [c, s] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
  const [middle, tall] = [(ARMHOLE.top + ARMHOLE.bottom) / 2, (ARMHOLE.bottom - ARMHOLE.top) / 2];
  return side === "R" ? [(ARMHOLE.wide * s + 1) % 1, middle - tall * c] : [0.5 - ARMHOLE.wide * s, middle + tall * c];
};
/** How high a place is beside the armhole next to it: 1 at its top, and -1 at the armpit. */
const beside = (v: number) => ((ARMHOLE.top + ARMHOLE.bottom) / 2 - v) / ((ARMHOLE.bottom - ARMHOLE.top) / 2);
/** 1 on the seam of a sleeve, less inside of it, and more on the coat. */
export const beyondArmhole = (u: number, v: number): number => Math.hypot(Math.min(u, 1 - u, Math.abs(u - 0.5)) / ARMHOLE.wide, beside(v));

/** How much the cloth beside a seam goes along with an arm. More so above the shoulder than in the armpit. */
export const dragged = (high: number): number => 0.36 + 0.1 * high;
/** The same for any place on the coat. */
export const draggedCoat = (u: number, v: number): number => {
  const beyond = Math.max(1, beyondArmhole(u, v));
  return dragged(clamp(beside(v) / beyond, -1, 1)) * step(2.3, 1, beyond);
};

/** Every tear of the skirt, with the strip that follows it. The hem is high on the right, where the weapon hangs, and low on the left and behind. */
export const SKIRT = rags([
  rag(0.012, 0.7, 0.01, 0.02, [0.55, 0.47], 0.01),
  rag(0.052, 0.62, -0.006, 0.01, [0.41, 0.4], 0.05),
  rag(0.08, 0.6, 0.004, 0.026, [0.45, 0.5], 0.012),
  rag(0.142, 0.76, 0.008, 0.02, [0.31, 0.26], 0.06),
  rag(0.172, 0.63, -0.01, 0.012, [0.4, 0.37], 0.015),
  rag(0.25, 0.8, 0, 0.006, [0.36, 0.4], 0.012, true),
  rag(0.306, 0.62, 0.012, 0.022, [0.25, 0.2], 0.03),
  rag(0.332, 0.66, -0.004, 0.03, [0.44, 0.35], 0.02),
  rag(0.41, 0.72, -0.012, 0.01, [0.4, 0.44], 0.03),
  rag(0.44, 0.57, 0.004, 0.02, [0.34, 0.37], 0.014),
  rag(0.522, 0.69, 0.014, 0.02, [0.21, 0.25], 0.03),
  rag(0.548, 0.6, -0.004, 0.024, [0.39, 0.36], 0.012),
  rag(0.632, 0.74, 0.01, 0.018, [0.29, 0.26], 0.04),
  rag(0.66, 0.58, -0.006, 0.018, [0.44, 0.41], 0.016),
  rag(FRONT, 0.83, 0, 0.012, [0.48, 0.52], 0.014, true),
  rag(0.803, 0.67, 0.006, 0.02, [0.43, 0.45], 0.05),
  rag(0.834, 0.61, -0.008, 0.014, [0.54, 0.5], 0.012),
  rag(0.912, 0.71, 0.01, 0.024, [0.47, 0.5], 0.05),
  rag(0.942, 0.63, 0, 0.012, [0.57, 0.55], 0.014),
], 1.2, LOWEST);

/** Moths and splinters: around, height, and half of how wide and high they are in metres. */
const HOLES = [
  [0.085, 0.83, 0.012, 0.022], [0.098, 0.775, 0.006, 0.008], [0.2, 0.71, 0.009, 0.018], [0.375, 0.79, 0.015, 0.011], [0.392, 0.752, 0.005, 0.009],
  [0.47, 0.67, 0.01, 0.024], [0.575, 0.66, 0.007, 0.012], [0.69, 0.68, 0.014, 0.02], [0.7, 0.625, 0.005, 0.007], [0.87, 0.75, 0.011, 0.017], [0.885, 0.7, 0.005, 0.006],
] as const;
const besideHoles = (u: number, y: number): number => Math.min(...HOLES.map(([at, height, wide, high], i) => {
  const [dx, dy] = [(turnFrom(at, u) * 1.2) / wide, (y - height) / high];
  const ragged = 0.72 + 0.56 * noise(Math.atan2(dy, dx) * 1.9 + 9, i, 35);
  return (Math.hypot(dx, dy) - ragged) * Math.min(wide, high);
}));

/** Where nothing is left of the coat, and where it comes apart. */
export const COAT: Pick<WetCloth, "gone" | "torn"> = {
  gone: (u, v) => SKIRT.left(u, heightAt(v)) < -0.004,
  torn: (u0, v0, u1, v1) => {
    const side = turnFrom(FRONT, u0);
    if (Math.max(v0, v1) < OPEN && Math.abs(side) < 0.2 && side >= 0 !== turnFrom(FRONT, u1) >= 0) return true;
    return SKIRT.between(u0, heightAt(v0), u1, heightAt(v1));
  },
};
/** Metres to the nearest edge of the coat, also of the holes for the sleeves. Below them a little of it goes on. */
export const leftOfCoat = (u: number, v: number): number => {
  const y = heightAt(v);
  return Math.min(SKIRT.left(u, y), y < 0.9 ? besideHoles(u, y) : 1, (beyondArmhole(u, v) - 1) * ARMHOLE.wide + 0.004);
};

export const coat = (levels: WetCloth["levels"]): Tube => fall({
  ...COAT,
  cut,
  loose: (u, v) => {
    const y = heightAt(v);
    const tied = Math.max(...TIES.map((height) => peak(y, height, 0.012)));
    // It was cut for a stout man, and the cables gather what is too much. It never gathers evenly.
    const bunches = 0.55 + 0.9 * noise(u * 9, y * 3, 31);
    const spare = GIRTH / girthAt(v) - 1;
    return [step(0.1, ARMHOLE.bottom, v) * Math.max(0.04, spare * bunches * (1 - 0.6 * tied)), (1 - tied) * (y > TIES[0] ? 0.05 * step(ARMHOLE.top, ARMHOLE.bottom, v) : y > TIES[1] ? 0.2 : 0.012)];
  },
  held: (u, v) => v < 1e-6 || beyondArmhole(u, v) < 1.05,
  rag: (_, v) => heightAt(v) < 0.72,
  ties: TIES.map((height) => ({ v: down(height), height })),
  pulled: (u, v) => {
    const y = heightAt(v);
    if (y > SKIRT.highest) return [0, 0, 0];
    const [out, aside] = drift(SKIRT, u, y);
    const [c, s] = [Math.cos(u * 2 * Math.PI), Math.sin(u * 2 * Math.PI)];
    // What hangs behind trails a little.
    return [c * out - s * aside, 0, s * out + c * aside + 0.1 * Math.max(0, s) * step(SKIRT.highest, 0.5, y)];
  },
  clings: (u, v) => {
    const y = heightAt(v);
    const [aside, behind] = [Math.abs(Math.cos(u * 2 * Math.PI)), Math.sin(u * 2 * Math.PI)];
    if (y > TIES[0]) return behind > 0 ? 0.35 + 0.5 * behind : 0.15;
    // To the bones of the hips, and to the wet thighs.
    return 0.2 + 0.5 * peak(y, 1.05, 0.05) * step(0.4, 0.8, aside) + 0.2 * peak(y, 0.75, 0.15) * step(0.2, -0.4, behind);
  },
  flesh: measured(underCoat, [-0.34, 0.2, -0.36], [0.34, 1.62, 0.34]),
  stiff: 0.35,
  levels,
  seed: 3,
});
