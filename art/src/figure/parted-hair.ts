// The hair of the first student: thick, parted above his left eye, and combed from there over the forehead and down to the ears.
import { add, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { noise, step } from "../noise";
import { randomFrom } from "../surface";
import { FACE } from "./anatomy";
import { only } from "./bones";
import { FIRST } from "./first-head";
import { curve, direction, lay, litAsOne, type LockPoint, MIDDLE, onScalp } from "./hair";
import { grid, newPatch, type Patch } from "./patch";
import { REGIONS } from "./regions";
import { through } from "./sweep";

type Side = 1 | -1;

/** The way out of the head to a place that somebody sees who stands in front of him. */
function seenAt([x, y]: readonly [number, number]): Vec3 {
  let z = -0.13;
  for (let i = 0; i < 40; i++) z += FIRST.scalp(FACE[0] + x, FACE[1] + y, FACE[2] + z);
  return unit(subtract(add(FACE, [x, y, z]), MIDDLE));
}
const ways = (points: readonly Vec3[]) => {
  const line = through(points);
  return (t: number): Vec3 => unit(line(t));
};
/** From the forehead back to the crown. */
const PARTING = ways([seenAt([-0.021, 0.0685]), direction(47, -17), direction(30, -22), direction(14, -48), direction(13, -165)]);
/** The hair beside the forehead: how it falls to the temple on his right side, and on his left. */
const FRINGE: Record<Side, (t: number) => Vec3> = {
  1: ways(([[-0.021, 0.0685], [-0.003, 0.0672], [0.018, 0.0595], [0.0355, 0.0435], [0.0485, 0.0225]] as const).map(seenAt)),
  [-1]: ways(([[-0.021, 0.0685], [-0.0325, 0.0605], [-0.0425, 0.0465], [-0.05, 0.0315], [-0.0555, 0.0165]] as const).map(seenAt)),
};
/** How far down its tips are, for every direction around the head. */
const TIPS = [[38, 94], [50, 99], [62, 104], [76, 106], [90, 101], [104, 106], [118, 120], [138, 133], [160, 139], [180, 141]] as const;
/** How far it stands off, from the parting to the tips: beside the forehead, at the temples, above the ears, behind them and at the nape. */
const RISE = [
  [0, [0.007, 0.0135, 0.0155, 0.0125, 0.008, 0.004]], [0.15, [0.0115, 0.0195, 0.0215, 0.018, 0.012, 0.0055]], [0.4, [0.015, 0.0205, 0.0215, 0.0175, 0.011, 0.005]],
  [0.7, [0.016, 0.019, 0.0205, 0.0165, 0.0095, 0.0035]], [1, [0.0165, 0.019, 0.02, 0.0155, 0.0075, 0.0015]],
] as const;
const SHARES = [0, 0.12, 0.3, 0.55, 0.8, 1] as const;

/** From one way out of the head to another one, or on beyond it. */
function between(from: Vec3, to: Vec3, share: number): Vec3 {
  const whole = Math.acos(Math.min(1, dot(from, to)));
  return whole < 1e-4 ? from : unit(add(scale(from, Math.sin((1 - share) * whole)), to, Math.sin(share * whole)));
}
/** Which way out of the head hair is that grows on one side of the parting: `back` goes from 0 beside the forehead to 1 at the nape, and `share` from the parting to its tips. */
function wayOf(side: Side, back: number, share: number): Vec3 {
  // In front of its edge lies the forehead, where only a few strands fall.
  if (back < 0) return between(wayOf(side, 0.03, share), wayOf(side, 0, share), 1 - back / 0.03);
  if (share > 1) return between(wayOf(side, back, 0.94), wayOf(side, back, 1), 1 + (share - 1) / 0.06);
  const around = 38 + 142 * back;
  const way = between(PARTING(back / 0.5), direction(curve(TIPS, around), side * around), share);
  const near = step(0.34, 0, back);
  if (near === 0) return way;
  const straight = between(PARTING(0), direction(curve(TIPS, 38), side * 38), share);
  return unit(add(way, subtract(FRINGE[side](share), straight), near));
}
function heightOf(side: Side, back: number, share: number): number {
  const at = RISE.map(([from, heights]) => [from, curve(SHARES.map((to, i) => [to, heights[i]!] as const), Math.min(1, share))] as const);
  // It lies in strands, on the left side a little flatter.
  const strands = noise(back * 17 + side * 5, share * 1.7, 261) - 0.5 + 0.6 * (noise(back * 41 + side * 9, share * 2.6, 263) - 0.5);
  return curve(at, back) * (side > 0 ? 1 : 0.93) + 0.0048 * strands * step(0, 0.2, share);
}
const onHair = (side: Side, back: number, share: number, more = 0): Vec3 => {
  const way = wayOf(side, back, share);
  return add(MIDDLE, way, onScalp(way, FIRST.scalp) + heightOf(side, back, share) + more);
};

/** Where the short hair below it ends, for every direction around the head. In front of the ears it goes down further. */
export const SIDEBURNS = [[0, 61], [25, 64], [44, 74], [56, 88], [64, 101], [70, 119], [76, 127], [81, 124], [86, 107], [96, 99], [110, 113], [126, 130], [145, 146], [165, 151], [180, 152]] as const;

interface Row {
  /** How many locks it has on either side of the parting. */
  count: number;
  back: readonly [number, number];
  /** Where its locks begin, and where they end: more than 1 is beyond the tips of what lies below them. */
  from: readonly [number, number];
  to: readonly [number, number];
  width: readonly [number, number];
  /** How far their tips stand off from what lies below them. */
  tip: readonly [number, number];
}
/** Its layers, from the lowest one up. Every one of them covers the roots of the one before. */
const ROWS: readonly Row[] = [
  { count: 36, back: [0.0, 1], from: [0.56, 0.72], to: [1.0, 1.09], width: [0.011, 0.018], tip: [0.0002, 0.0022] },
  { count: 32, back: [0.0, 1], from: [0.36, 0.52], to: [0.84, 1.0], width: [0.012, 0.019], tip: [0.0014, 0.0046] },
  { count: 26, back: [0.0, 0.96], from: [0.17, 0.32], to: [0.6, 0.82], width: [0.012, 0.02], tip: [0.0016, 0.005] },
  { count: 20, back: [0.02, 0.9], from: [0.0, 0.1], to: [0.4, 0.62], width: [0.012, 0.02], tip: [0.0014, 0.0046] },
  // Its edge above the forehead, and thin strands that go their own way.
  { count: 11, back: [-0.012, 0.05], from: [0.12, 0.5], to: [0.72, 1.12], width: [0.006, 0.011], tip: [0.0006, 0.0034] },
  { count: 13, back: [0.0, 0.8], from: [0.2, 0.6], to: [0.9, 1.16], width: [0.0028, 0.0048], tip: [0.004, 0.0085] },
];
/** Strands that fall from the parting onto the forehead. */
const LOOSE = [
  [[-0.0185, 0.074], [-0.0065, 0.066], [0.0045, 0.0545], [0.0105, 0.0405], [0.0115, 0.0265]], [[-0.0165, 0.0745], [0.0005, 0.0675], [0.0135, 0.0555], [0.0205, 0.041], [0.0225, 0.028]],
  [[-0.012, 0.0755], [0.0075, 0.068], [0.0225, 0.0555], [0.0305, 0.0405], [0.0335, 0.025]], [[-0.0235, 0.0735], [-0.0315, 0.0635], [-0.0355, 0.0505], [-0.0355, 0.0375], [-0.0335, 0.0265]],
] as const;

export function partedHair(): Patch[] {
  const cap = newPatch("parted", "hair");
  // The lowest layer, which is closed. Its edge beside the forehead rolls in to the skin, and so do its tips.
  grid(cap, 58, 13, (u, v) => {
    const [side, near]: [Side, number] = u < 0.5 ? [1, (u * 2) ** 1.45] : [-1, (2 - u * 2) ** 1.45];
    const back = 0.012 + 0.988 * near;
    const inwards = Math.min(step(0, 0.03, near), v > 0.999 ? 0 : 1);
    const way = wayOf(side, back, v * (0.95 + 0.05 * step(0.3, 0, back)));
    return add(MIDDLE, way, onScalp(way, FIRST.scalp) - 0.0015 + heightOf(side, back, v) * inwards);
  }, {
    region: REGIONS.hair, follow: only("head"), metres: [0, 0], flip: true,
    spot: (u, v) => [Math.abs((((u * 8) % 2) + 2) % 2 - 1) * 0.98 + 0.01, v < 0.8 ? 0.06 + v * 0.45 : 0.42 + (v - 0.8) * 2.7],
  });

  const locks = newPatch("locks", "hair");
  const random = randomFrom(91);
  const pick = ([low, high]: readonly [number, number]) => low + (high - low) * random();
  const strand = (segments: number, place: (t: number, more: number) => Vec3, high: (t: number) => number, width: number) => {
    const path = Array.from({ length: segments + 1 }, (_, k): LockPoint => {
      const t = k / segments;
      const at = place(t, high(t));
      return { at, out: unit(subtract(at, MIDDLE)), along: unit(subtract(place(t + 0.02, high(t)), place(t - 0.02, high(t)))) };
    });
    const strip = Math.min(0.5, width * 17) * (0.85 + 0.3 * random());
    lay(locks, path, (v) => (width / 2) * (v < 0.12 ? 0.45 : 1 - 0.8 * v ** 2.4), [random() * (0.98 - strip), strip], only("head"), 0.2);
  };
  ROWS.forEach((row, layer) => {
    for (const side of [1, -1] as const) {
      for (let n = 0; n < row.count; n++) {
        // Evenly spread, but not in line.
        const back = row.back[0] + (row.back[1] - row.back[0]) * ((n + 0.15 + 0.7 * random()) / row.count) ** 1.12;
        const [from, to, width, tip] = [pick(row.from), pick(row.to), pick(row.width), pick(row.tip)];
        // Neighbours lean the same way, so that some tips come together and others part.
        const lean = (noise(back * 13 + side * 3, layer * 5.3, 267) - 0.5) * 0.13 + (random() - 0.5) * 0.035;
        const [wave, turn] = [(random() - 0.5) * 0.016, random() * 6];
        const place = (t: number, more: number): Vec3 =>
          onHair(side, Math.min(1, Math.max(-0.05, back + lean * t * Math.abs(t) + wave * Math.sin(t * 3.4 + turn))), Math.max(0, from + (to - from) * t), more);
        // Its root lies below the others.
        strand(5, place, (t) => 0.0014 * Math.sin(Math.PI * t) - 0.0026 * (1 - t) ** 6 + tip * t ** 1.6, width);
      }
    }
  });
  for (const points of LOOSE) {
    const line = ways(points.map((point) => seenAt(point)));
    const high = 0.0095 + random() * 0.004;
    strand(6, (t, more) => {
      const way = line(Math.min(1, Math.max(0, t)));
      return add(MIDDLE, t < 0 || t > 1 ? unit(add(way, subtract(way, line(t < 0 ? 0.02 : 0.98)))) : way, onScalp(way, FIRST.scalp) + more);
    }, (t) => high * (1 - t) ** 0.8 + 0.002 + 0.0055 * Math.sin(Math.PI * t), 0.0026 + random() * 0.0018);
  }
  for (const patch of [cap, locks]) litAsOne(patch, undefined, 0.15);
  return [cap, locks].map((patch) => ({ ...patch, look: "trousers" }));
}
