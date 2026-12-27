// Head, neck and the upper end of the chest, as one shape. Behind the ears it is a starved man. Where his face was the
// head is open, and its skin has grown forward onto the broken panel like a hide that is stretched over a frame.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { ball, blend, carve, type Distance, egg, limb } from "../solid";
import { FACING, SCREEN, SKULL } from "./body";
import { below, between, bunch, chain, curve, grown, type Line, stick } from "./flesh";

const UP = unit(cross([1, 0, 0], FACING));
/** The space of the head: to its right, up, and where it looks, from the middle of the skull. */
export const inHead = (at: Vec3): Vec3 => {
  const from = subtract(at, SKULL);
  return [from[0], dot(from, UP), dot(from, FACING)];
};
export const fromHead = ([x, y, z]: Vec3): Vec3 => add(add(add(SKULL, [1, 0, 0], x), UP, y), FACING, z);
/** The space of the panel, for somebody who looks at it: to the right, down, and towards them, from its middle. */
export const onPanel = (at: Vec3): Vec3 => {
  const from = subtract(at, SCREEN.middle);
  return [dot(from, SCREEN.right), dot(from, SCREEN.down), dot(from, FACING)];
};
const fromPanel = ([a, b, c]: Vec3): Vec3 => add(add(add(SCREEN.middle, SCREEN.right, a), SCREEN.down, b), FACING, c);
const panelToHead = (at: Vec3) => inHead(fromPanel(at));
/** Half of its width, height and thickness. */
export const HALF = { a: SCREEN.wide / 2, b: SCREEN.high / 2, c: SCREEN.thick / 2 };

/** How round the way of the skin around the panel is at its corners: above on the left and right, and below. The sharp corners of the panel stick out. */
const ROUND = [0.03, 0.05, 0.036, 0.043] as const;
/** How far a place is outside of a rectangle with round corners. */
export function framed(a: number, b: number, halfA: number, halfB: number, share = 1): number {
  const corner = ROUND[(a < 0 ? 0 : 1) + (b < 0 ? 0 : 2)]! * share;
  const x = Math.abs(a) - halfA + corner;
  const y = Math.abs(b) - halfB + corner;
  if (x <= 0 || y <= 0) return Math.max(x, y) - corner;
  return Math.sqrt(x * x + y * y) - corner;
}
/** Where a place is around the panel, as an angle that goes with the clock from its right side on. */
const aroundPanel = (a: number, b: number) => Math.atan2(b / HALF.b, a / HALF.a);
const TURN = 2 * Math.PI;

/**
 * Where the skin holds on to the glass, with the clock from the upper left corner: the place on the edge of the panel,
 * how far it reaches from there, and how far it still reaches halfway to the next one, where it sags. Where that is
 * less than nothing the panel is bare.
 */
const HOLDS = [
  [-0.052, -0.1025, 0.0125, 0.0085], [-0.012, -0.1025, 0.0205, 0.0085], [0.038, -0.1025, 0.0145, -0.012],
  [0.085, -0.034, 0.0155, 0.0085], [0.085, 0.017, 0.0175, 0.002], [0.085, 0.05, 0.0075, -0.012],
  [0.042, 0.1025, 0.0205, 0.0075], [0.012, 0.1025, 0.0125, 0.0055], [-0.03, 0.1025, 0.0185, 0.0085], [-0.07, 0.1025, 0.0165, 0.007],
  [-0.085, 0.063, 0.0125, -0.0115], [-0.085, 0.012, 0.011, 0.0085], [-0.085, -0.012, 0.0185, 0.0035], [-0.085, -0.058, 0.0175, 0.0075],
] as const;
const ARCS = HOLDS.map(([a, b, reach, middle], i) => {
  const next = HOLDS[(i + 1) % HOLDS.length]!;
  const from = aroundPanel(a, b);
  return { from, long: (aroundPanel(next[0], next[1]) - from + 2 * TURN) % TURN, reach, next: next[2], middle };
});
/** How far the skin reaches from its way around the panel onto the glass. */
function reachOnGlass(a: number, b: number): number {
  const around = aroundPanel(a, b) + 0.03 * Math.sin(a * 130 + 2) + 0.024 * Math.sin(b * 117 + 1);
  const uneven = 0.0009 * Math.sin(a * 420 + b * 260) + 0.0007 * Math.sin(b * 610 - a * 380 + 1);
  for (let i = 0; i < ARCS.length; i++) {
    const { from, long, reach, next, middle } = ARCS[i]!;
    const t = ((around - from + 2 * TURN) % TURN) / long;
    if (t >= 1) continue;
    // Long arcs between tips that are narrow, but round.
    const near = 1 - Math.abs(2 * t - 1);
    const pointed = Math.max(0, 1 - (Math.sqrt(near * near + 0.026) - 0.1612) / 0.8517);
    return middle + ((t < 0.5 ? reach : next) - middle) * pointed ** 1.9 + uneven;
  }
  return 0;
}

/** Skin that ran further down the glass than the rest, before it dried: from where, to where, and how wide it is. */
const RUNS: readonly (readonly [a: Vec3, b: Vec3, wide: number, narrow: number])[] = [
  [[-0.0125, -0.0975, 0], [-0.0165, -0.0785, 0], 0.0175, 0.0062], [[-0.0165, -0.0785, 0], [-0.0215, -0.0585, 0], 0.0062, 0.0038],
  [[0.0325, -0.0985, 0], [0.035, -0.0885, 0], 0.0125, 0.0058], [[0.035, -0.0885, 0], [0.0355, -0.081, 0], 0.0058, 0.0034],
  [[-0.0805, -0.0145, 0], [-0.067, -0.0125, 0], 0.0165, 0.0056], [[-0.067, -0.0125, 0], [-0.0525, -0.0065, 0], 0.0056, 0.003],
  [[0.081, 0.0145, 0], [0.0695, 0.0215, 0], 0.0155, 0.006], [[0.0695, 0.0215, 0], [0.0595, 0.0315, 0], 0.006, 0.0032],
  [[-0.0265, 0.0975, 0], [-0.034, 0.0845, 0], 0.017, 0.0058], [[-0.034, 0.0845, 0], [-0.0375, 0.0695, 0], 0.0058, 0.0034],
];
/** Where the skin on the glass was pulled so thin that it has holes: their middle, and half their length and width. */
const HOLES = [[-0.0455, -0.0945, 0.0042, 0.0021], [0.0005, -0.0945, 0.0026, 0.0014], [-0.0775, -0.0335, 0.0018, 0.0052], [0.0785, -0.0265, 0.0017, 0.0041], [0.0245, 0.0945, 0.0034, 0.0017], [-0.0575, 0.0925, 0.0047, 0.0022], [-0.0775, 0.0765, 0.0022, 0.0031]] as const;

/** How far outside of those drops a place is, seen from the front. */
function besideRuns(a: number, b: number): number {
  let far = 9;
  for (let i = 0; i < RUNS.length; i++) {
    const [from, to, wide, narrow] = RUNS[i]!;
    far = Math.min(far, limb(a, b, 0, from, to, wide, narrow));
  }
  return far;
}
/** How far outside of the holes. */
function besideHoles(a: number, b: number): number {
  let far = 9;
  for (let i = 0; i < HOLES.length; i++) {
    const [x, y, long, high] = HOLES[i]!;
    const u = (a - x) / long;
    const v = (b - y) / high;
    far = Math.min(far, (Math.sqrt(u * u + v * v) - 1) * Math.min(long, high));
  }
  return far;
}
/** Metres that are left from a place on the glass to where the skin ends. */
export const leftOnGlass = (a: number, b: number): number =>
  Math.min(besideHoles(a, b), Math.max(reachOnGlass(a, b) + framed(a, b, HALF.a, HALF.b), -besideRuns(a, b)));

/** Places where the skin has torn: their middle on the panel, and their size. */
const TEARS: readonly { at: Vec3; size: Vec3 }[] = [
  // The upper corner on the right and the lower one stand free.
  { at: [0.079, -0.092, -0.013], size: [0.0225, 0.025, 0.02] },
  { at: [0.078, 0.086, -0.0135], size: [0.0185, 0.0225, 0.0175] },
  // Between cheek and jaw on the left.
  { at: [-0.0795, 0.037, -0.0215], size: [0.0155, 0.0135, 0.0165] },
  { at: [-0.0765, -0.0905, -0.022], size: [0.0115, 0.0085, 0.0105] },
  { at: [0.0815, -0.006, -0.027], size: [0.0095, 0.0065, 0.0095] },
];
export const torn: Distance = (a, b, c) => {
  const deep = c + 0.002 * Math.sin((a + b) * 260);
  let least = 9;
  for (let i = 0; i < TEARS.length; i++) least = Math.min(least, egg(a, b, deep, TEARS[i]!.at, TEARS[i]!.size));
  return least;
};
/** Threads of skin that still hold on across the tears. */
const THREADS: readonly (readonly [from: Vec3, to: Vec3, thick: number])[] = [
  [[-0.0835, 0.0225, -0.012], [-0.0785, 0.0505, -0.019], 0.0015], [[-0.0865, 0.026, -0.004], [-0.0845, 0.0475, -0.007], 0.0012], [[-0.074, 0.026, -0.03], [-0.0825, 0.049, -0.012], 0.001],
  [[0.052, -0.101, -0.012], [0.0845, -0.068, -0.009], 0.0016], [[0.0825, 0.066, -0.009], [0.058, 0.0985, -0.012], 0.0014],
];
/** From where on the edge the skin is pulled, and what on the skull holds it back. */
const PULLED: readonly (readonly [edge: readonly [number, number], anchor: Vec3, thick: number])[] = [
  [[-0.086, -0.047], [0.055, 0.069, 0.014], 0.0062], [[-0.086, -0.05], [0.065, 0.034, 0.004], 0.0048], [[-0.087, -0.004], [0.066, 0.001, 0.012], 0.0068], [[-0.087, 0.004], [0.0665, -0.02, 0.018], 0.005],
  [[-0.086, 0.06], [0.054, -0.05, 0.006], 0.0058], [[-0.084, 0.078], [0.046, -0.082, 0.016], 0.0056],
  [[-0.034, -0.103], [0.04, 0.097, 0.02], 0.0058], [[-0.016, -0.103], [0.012, 0.106, 0.012], 0.0068], [[0.026, -0.103], [-0.03, 0.1, 0.018], 0.006],
  [[0.086, -0.031], [-0.062, 0.05, 0.01], 0.0066], [[0.086, -0.026], [-0.066, 0.022, 0.012], 0.0046], [[0.087, 0.016], [-0.067, -0.009, 0.016], 0.0064], [[0.086, 0.024], [-0.056, -0.046, 0.008], 0.0052],
  [[0.031, 0.104], [-0.03, -0.084, 0.022], 0.006], [[-0.01, 0.104], [0.006, -0.098, 0.03], 0.0052], [[-0.034, 0.104], [0.03, -0.088, 0.026], 0.0062],
];
const PULLS = bunch(PULLED.map(([[a, b], anchor, thick]) => {
  const from = panelToHead([a, b, -0.004]);
  // They sag inwards a little on their way, and get lost in the skull.
  const on = (share: number, sag: number) => scale(between(from, anchor, share), 1 - sag);
  return curve(3, [from, thick * 0.8], [on(0.32, 0.018), thick], [on(0.68, 0.035), thick], [on(1, 0.14), thick * 0.75], [on(1.2, 0.36), thick * 0.4]);
}), 0.007);
const THREAD = bunch(THREADS.map(([from, to, thick]) => {
  const middle = add(between(from, to, 0.45), [0, 0, -1], 0.0015);
  return curve(3, [panelToHead(from), thick * 1.9], [panelToHead(between(from, middle, 0.45)), thick], [panelToHead(middle), thick * 0.85], [panelToHead(to), thick * 2]);
}), 0.001);

/** The bones of the head without its face, in the space of the head. */
function skull(x: number, y: number, z: number): number {
  let all = egg(x, y, z, [0, 0.022, -0.012], [0.0718, 0.0862, 0.0865]);
  all = blend(all, egg(x, y, z, [0.029, 0.037, -0.036], [0.0452, 0.0535, 0.05]), 0.03);
  all = blend(all, egg(x, y, z, [0, -0.007, -0.056], [0.049, 0.042, 0.0445]), 0.03);
  all = blend(all, egg(x, y, z, [0, 0.045, 0.02], [0.0595, 0.051, 0.05]), 0.03);
  // What carried the face, which is a stump now.
  all = blend(all, egg(x, y, z, [0, -0.045, 0.012], [0.047, 0.056, 0.05]), 0.03);
  // The hollow of the temple.
  all = carve(all, egg(x, y, z, [0.083, 0.024, 0.036], [0.0205, 0.03, 0.027]), 0.02);
  // The bow of the cheek bone, and the hollow below it.
  all = blend(all, limb(x, y, z, [0.0672, -0.007, -0.002], [0.0672, -0.013, 0.032], 0.0058, 0.0066), 0.012);
  all = blend(all, limb(x, y, z, [0.0672, -0.013, 0.032], [0.06, -0.02, 0.062], 0.0066, 0.009), 0.012);
  all = carve(all, egg(x, y, z, [0.073, -0.046, 0.034], [0.0215, 0.019, 0.026]), 0.016);
  // The lower jaw, from below the ear to where the chin was.
  all = blend(all, limb(x, y, z, [0.0565, -0.026, 0], [0.0505, -0.0665, -0.002], 0.0092, 0.0112), 0.014);
  all = blend(all, limb(x, y, z, [0.0505, -0.0665, -0.002], [0.036, -0.092, 0.042], 0.0112, 0.0102), 0.01);
  all = blend(all, limb(x, y, z, [0.036, -0.092, 0.042], [0.012, -0.1025, 0.068], 0.0102, 0.0115), 0.01);
  // The bump behind the ear.
  return blend(all, egg(x, y, z, [0.057, -0.03, -0.0205], [0.0118, 0.018, 0.013]), 0.012);
}

/** The skin between the skull and the panel: it opens like a horn, and the panel sits in its mouth. */
function horn(a: number, b: number, c: number): number {
  const t = Math.min(1, Math.max(0, (c + 0.078) / 0.078));
  return Math.max(framed(a, b, 0.055 + 0.0295 * t ** 2.6, 0.077 + 0.025 * t ** 1.9, 1.3 - 0.3 * t) * 0.86, c + 0.001);
}

/** What is empty behind the panel. */
export const hollow: Distance = (a, b, c) => egg(a, b, c, [0, 0, 0.004], [0.074, 0.092, 0.034]);

/** An ear on the right side: up, forward and out from the middle of the head. */
const EAR = {
  rim: bunch([curve(4, [[0.0045, 0.0005, 0.001], 0.0016], [[0.004, 0.0085, 0.0092], 0.0021], [[0.0022, 0.021, 0.0098], 0.0023], [[0.0008, 0.0295, 0.0035], 0.0024], [[0, 0.0308, -0.0058], 0.0026], [[0, 0.0235, -0.0142], 0.0026],
    [[0, 0.011, -0.0172], 0.0024], [[0, -0.003, -0.0155], 0.0022], [[0.0006, -0.014, -0.0102], 0.0022], [[0.001, -0.022, -0.0035], 0.0028], [[0.0008, -0.0268, 0.0032], 0.0031], [[0.0002, -0.0195, 0.0088], 0.0026])], 0.001),
  inner: bunch([
    curve(4, [[0.0028, -0.0125, -0.003], 0.0017], [[0.0042, -0.005, -0.0085], 0.0024], [[0.0048, 0.004, -0.0104], 0.0026], [[0.0046, 0.013, -0.008], 0.0025], [[0.0034, 0.0215, -0.0025], 0.0018]),
    curve(3, [[0.0046, 0.0125, -0.008], 0.0024], [[0.0038, 0.0165, -0.0015], 0.0018], [[0.0026, 0.0172, 0.0052], 0.0013]),
    // The flap in front of the opening, and the knob across from it.
    stick([0.0035, -0.0045, 0.0088], 0.0026, [0.0035, 0.0005, 0.0098], 0.0024), stick([0.0034, -0.0122, 0.0002], 0.0023, [0.0032, -0.0114, 0.0036], 0.002),
  ], 0.002),
};
const EAR_MIDDLE: Vec3 = [0.077, -0.0115, -0.0165];
/** `torn` says how much of its upper edge is missing. */
function ear(x: number, y: number, z: number, torn: number): number {
  // It leans back, and stands off from the head more towards its back edge.
  const [oy, oz] = [y + 0.0115, z + 0.0165];
  const [ey, ez] = [oy * 0.978 + oz * -0.208, oz * 0.978 + oy * 0.208];
  const eo = (x - 0.079 + ez * 0.42) * 0.92;
  let all = egg(eo, ey, ez, [0, 0.0015, -0.0035], [0.0022, 0.0295, 0.0162]);
  all = blend(all, egg(eo, ey, ez, [0.0004, -0.021, 0.002], [0.0032, 0.0088, 0.0082]), 0.004);
  all = grown(all, eo, ey, ez, EAR.rim, 0.0026);
  all = grown(all, eo, ey, ez, EAR.inner, 0.0036);
  all = carve(all, egg(eo, ey, ez, [0.0045, -0.002, 0.001], [0.0068, 0.0098, 0.0074]), 0.003);
  if (torn > 0) {
    // Dried up, and a piece of it is gone.
    all = carve(all, egg(eo, ey, ez, [0, 0.0285 + 0.002 * Math.sin(ez * 700) + 0.0009 * Math.sin(ez * 1900), -0.0125], [0.02, 0.0135 * torn, 0.0125 * torn]), 0.0018);
    all = carve(all, limb(eo, ey, ez, [-0.02, -0.027, -0.0105], [0.02, -0.0205, -0.0035], 0.0024, 0.0016), 0.0015);
  }
  // Its root on the head. A thin egg seems too near when it is seen along its edge, so a ball around the ear says how far it is at least.
  all = blend(all, limb(eo, ey, ez, [-0.0075, 0.0155, 0.0015], [-0.0085, -0.0145, 0.0035], 0.0052, 0.0052), 0.006);
  return Math.max(all, Math.sqrt(eo * eo + ey * ey + ez * ez) - 0.036);
}

const otherSide = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
const both = (...lines: Line[]) => [...lines, ...lines.map((line) => line.map(({ a, b, ra, rb }) => ({ a: otherSide(a), b: otherSide(b), ra, rb })))];

/** Along the back of the bent neck, from the shoulders to the skull, and out of it. */
export const NAPE = { from: [0, 1.4485, 0.0035] as Vec3, way: unit([0, 0.0755, -0.151]), out: unit([0, 0.151, 0.0755]) };
const onNape = (along: number, out: number, aside: number): Vec3 => add(add(add(NAPE.from, NAPE.way, along), NAPE.out, out), [1, 0, 0], aside);
const NECK = bunch([
  stick(onNape(0, 0, 0), 0.0335, onNape(0.165, 0, 0), 0.028),
  // What lies behind the windpipe.
  stick([0, 1.424, -0.038], 0.0245, [0, 1.482, -0.152], 0.0255),
  // The spine, and the two thin muscles beside it that carry the head.
  curve(2, [onNape(-0.075, 0.004, 0), 0.02], [onNape(-0.03, 0.0185, 0), 0.0155], [onNape(0.02, 0.0215, 0), 0.0135], [onNape(0.09, 0.0195, 0), 0.0112], [onNape(0.14, 0.0165, 0), 0.013]),
  ...both(
    curve(2, [onNape(-0.09, -0.03, 0.045), 0.03], [onNape(-0.04, -0.008, 0.036), 0.0225], [onNape(0.01, 0.0055, 0.0285), 0.0182], [onNape(0.06, 0.0095, 0.0225), 0.0162], [onNape(0.115, 0.013, 0.0195), 0.0165], [onNape(0.16, 0.01, 0.021), 0.0185]),
    stick([0.021, 1.4345, -0.018], 0.0262, [0.0235, 1.5, -0.142], 0.0245),
    // Up to the bump behind the ear.
    stick(onNape(0.1, 0, 0.024), 0.017, fromHead([0.046, -0.042, -0.03]), 0.0145),
  ),
], 0.013);
/** The muscles that hold the head up from the front, and those that run down to the shoulders. */
const CORDS = bunch(both(
  curve(3, [fromHead([0.0565, -0.036, -0.021]), 0.0092], [[0.0425, 1.467, -0.117], 0.0082], [[0.0235, 1.4275, -0.0765], 0.0068], [[0.0105, 1.4045, -0.0505], 0.0054]),
  curve(3, [[0.0405, 1.461, -0.111], 0.0054], [[0.0385, 1.43, -0.0715], 0.0048], [[0.0405, 1.411, -0.0465], 0.0042]),
  curve(2, [[0.037, 1.4935, -0.108], 0.0125], [[0.058, 1.4595, -0.05], 0.013], [[0.106, 1.4335, -0.0285], 0.0165]),
), 0.009);
const THROAT = bunch([curve(3, [[0, 1.403, -0.045], 0.0092], [[0, 1.4205, -0.079], 0.0098], [[0, 1.4395, -0.1105], 0.0112], [[0, 1.4485, -0.1235], 0.0136], [[0, 1.4615, -0.146], 0.0118], [[0, 1.473, -0.176], 0.015])], 0.006);
/** What sticks out of the spine in the middle of the neck: where it is, how wide, how far out, and how far aside. Nothing about them is regular. */
const VERTEBRAE = [
  [-0.0465, 0.0116, 0.0044, 0.0014], [-0.0235, 0.0128, 0.0072, -0.0004], [0.001, 0.0134, 0.0092, -0.0014], [0.0268, 0.012, 0.0078, 0.0014], [0.0498, 0.0112, 0.0066, -0.001], [0.0712, 0.0104, 0.0056, 0.0018], [0.0905, 0.0098, 0.004, 0.0002],
] as const;

const CHEST = bunch([
  ...both(
    stick([0.053, 1.388, 0.002], 0.051, [0.057, 1.235, 0.05], 0.062), stick([0.036, 1.4325, -0.02], 0.034, [0.155, 1.396, -0.041], 0.034),
    // The upper back, over which the head hangs forward.
    chain([[0.032, 1.436, 0.0165], 0.041], [[0.054, 1.36, 0.066], 0.052], [[0.055, 1.24, 0.085], 0.055]),
  ),
  stick([0, 1.392, 0.006], 0.047, [0, 1.235, 0.045], 0.052),
], 0.02);
const chest: Distance = (x, y, z) => grown(9, x, y, z, CHEST, 0.001);
const KNOBS = VERTEBRAE.map(([along, thick, out, aside]) => below((x, y, z) => grown(grown(9, x, y, z, NECK, 0.001), x, y, z, CHEST, 0.024), onNape(along, 0.05, aside), scale(NAPE.out, -1), thick - out));
/** A place on the front of the chest, that far out of it. */
const onChest = (x: number, y: number, out: number, thick: number): readonly [Vec3, number] => [below(chest, [x, y, -0.1], [0, 0.12, 1], thick - out), thick];
const BONES = bunch(both(
  // The breast bone is flat and wide.
  chain(onChest(0.0075, 1.396, 0.0022, 0.009), onChest(0.0055, 1.35, 0.0012, 0.0088), onChest(0.006, 1.3, 0.001, 0.0088), onChest(0.005, 1.25, 0.0002, 0.0086)),
  // Collar bones.
  curve(3, [[0.0155, 1.4015, -0.0455], 0.0084], [[0.033, 1.4055, -0.0495], 0.0066], [[0.062, 1.4145, -0.0535], 0.0058], [[0.094, 1.4245, -0.059], 0.0056], [[0.138, 1.416, -0.0565], 0.0064]),
  // The upper ribs, which run down from the breast bone and back up again.
  ...[1.3765, 1.3505, 1.3235, 1.295, 1.2655].map((height, i) => curve(2, ...([[0.012, 0.001, -0.0006], [0.031, -0.0005, 0.0009], [0.052, -0.0045 - i * 0.0011, 0.0018], [0.077, -0.0075 - i * 0.0013, 0.002], [0.101, -0.001, 0.0016]] as const)
    .map(([x, lower, out]) => onChest(x, height + lower, out - 0.0003 * i, 0.0072)))),
), 0.003);

/** Head, neck and chest without their small folds. */
export const head: Distance = (wx, wy, wz) => {
  const dy = wy - SKULL[1];
  const dz = wz - SKULL[2];
  const y = dy * UP[1] + dz * UP[2];
  const z = dy * FACING[1] + dz * FACING[2];
  // No head is the same on both sides.
  const x = wx + 0.0016 * Math.sin(y * 24 + 0.7) + 0.0011 * Math.sin(z * 31);
  const side = Math.abs(x);
  const far = Math.sqrt(x * x + y * y + z * z);

  let all = grown(9, wx, wy, wz, NECK, 0.001);
  all = grown(all, wx, wy, wz, CHEST, 0.024);
  all = grown(all, wx, wy, wz, THROAT, 0.016);
  // The hollows behind the collar bones, beside the muscles of the neck.
  if (wy < 1.5) all = carve(all, egg(Math.abs(wx), wy, wz, [0.063, 1.4365, -0.0575], [0.026, 0.0125, 0.0135]), 0.012);
  all = grown(all, wx, wy, wz, CORDS, 0.015);
  if (wy < 1.5) all = grown(all, wx, wy, wz, BONES, 0.009);
  if (wz > -0.13 && wy > 1.42) {
    for (let i = 0; i < KNOBS.length; i++) {
      const thick = VERTEBRAE[i]![1];
      all = blend(all, egg(wx, wy, wz, KNOBS[i]!, [thick * 0.72, thick * 1.12, thick * 1.02]), 0.0105);
    }
    // Folds of skin where the head is bent back.
    if (far < 0.13) {
      const along = dy * NAPE.way[1] + dz * NAPE.way[2];
      all += 0.0013 * Math.max(0, Math.sin(along * 560 + wx * wx * 260 + 0.6)) ** 2 * Math.min(1, Math.max(0, 1 - Math.abs(along + 0.079) / 0.024));
    }
  }

  if (far > 0.2) return Math.min(all, far - 0.16);
  let bone = skull(side, y, z);
  if (ball(side, y, z, EAR_MIDDLE, 0.038) < bone + 0.005) bone = blend(bone, ear(side, y, z, x > 0 ? 0 : 1), 0.005);
  bone = blend(all, bone, 0.02);
  if (z < -0.016) return bone;

  const a = wx * SCREEN.right[0] + (wy - SCREEN.middle[1]) * SCREEN.right[1] + (wz - SCREEN.middle[2]) * SCREEN.right[2];
  const b = wx * SCREEN.down[0] + (wy - SCREEN.middle[1]) * SCREEN.down[1] + (wz - SCREEN.middle[2]) * SCREEN.down[2];
  const c = z - 0.076;
  if (c > 0.03) return Math.min(bone, c - 0.012);
  bone = blend(bone, horn(a, b, c), 0.022);
  bone = grown(bone, x, y, z, PULLS, 0.016);
  // It is empty behind the panel.
  bone = carve(bone, hollow(a, b, c), 0.006);
  bone = carve(bone, torn(a, b, c), 0.0035);
  bone = grown(bone, x, y, z, THREAD, 0.004);
  return c > -0.022 ? edge(bone, a, b, c) : bone;
};

/** Around the edge of the panel and onto the glass. The skin gets thinner until it ends. */
function edge(bone: number, a: number, b: number, c: number): number {
  const from = framed(a, b, HALF.a, HALF.b);
  if (from < -0.055 || from > 0.03) return bone;
  const reach = reachOnGlass(a, b);
  const whole = Math.min(1, Math.max(0, (reach + 0.0055) / 0.007));
  if (whole === 0) return bone;
  const around = aroundPanel(a, b);
  const thick = 0.0034 + 0.0009 * Math.sin(3 * around + 1) + 0.0007 * Math.sin(8 * around + 2.4);
  // From the edge of the panel to where the skin ends on the glass.
  const [rootC, tipC] = [-0.0004, HALF.c + 0.0003];
  const [n, d] = [-Math.max(0, reach) - 0.0004, tipC - rootC];
  const t = Math.min(1, Math.max(0, ((from - 0.0006) * n + (c - rootC) * d) / (n * n + d * d)));
  // Its edge has dried and rolled up a little.
  const flesh = thick * (1 - t) ** 0.8 + 0.0016 + 0.0005 * Math.exp(-(((t - 0.94) / 0.06) ** 2));
  const beyond = from - 0.0006 - n * t;
  const above = c - rootC - d * t;
  const sheet = Math.sqrt(beyond * beyond + above * above) - flesh * whole + 0.004 * (1 - whole);
  // Beside a tongue its edge runs askew, so that it is nearer than it seems.
  const [sideways, down] = Math.abs(a) - HALF.a > Math.abs(b) - HALF.b ? [0, 0.0012] : [0.0012, 0];
  const askew = t > 0 ? ((reachOnGlass(a + sideways, b + down) - reachOnGlass(a - sideways, b - down)) / 0.0024) * t : 0;
  let skin = sheet / Math.sqrt(1.15 + askew * askew);
  if (c > -0.01) {
    // Flat, like a drop on glass.
    const beside = Math.max(0, besideRuns(a, b) + 0.0019);
    const high = c - HALF.c + 0.0002;
    skin = blend(skin, Math.max(Math.sqrt(beside * beside + high * high) - 0.0019, from - 0.001), 0.0022);
    skin = carve(skin, Math.max(besideHoles(a, b) * 0.8, HALF.c - 0.0025 - c), 0.0012);
  }
  return blend(bone, skin, 0.009);
}
