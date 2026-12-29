// Long hair of the second student: combed back from the hairline to a tie behind the head, from which it hangs down. What is too short
// for that is parted above the forehead and falls down beside the cheeks.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { noise, step } from "../noise";
import { randomFrom } from "../surface";
import { type Follow, type Hold, only } from "./bones";
import { peak } from "./brushes";
import { curve, direction, lay, litAsOne, type LockPoint, MIDDLE, onScalp, RAD, sideways } from "./hair";
import { grid, newPatch, type Patch } from "./patch";
import { REGIONS } from "./regions";
import { SECOND } from "./second-head";
import { outwards } from "./solid";
import { through } from "./sweep";

/** Where the hair begins, for every direction around the head: above the forehead, in front of the ears, close above them, behind them and at the nape. */
export const HAIRLINE = [[0, 65], [20, 67], [34, 73], [46, 84], [57, 96], [68, 105], [77, 106], [86, 100], [97, 101], [104, 113], [111, 126], [121, 137], [141, 145], [160, 148], [180, 149]] as const;
/** Where it is tied, and how thick all of it is there. */
const BACK = direction(76, 180);
const TIED: Vec3 = add(MIDDLE, BACK, onScalp(BACK, SECOND.scalp) + 0.0165);
const BUNCH = 0.0115;
/** Radians between the tie and where the hair comes to it. */
const NEAR = 0.1;

/** The way out of the head for hair that grows at the hairline there, after a share of its way to the tie. It goes above the ears. */
function combed(around: number, share: number): Vec3 {
  const from = direction(curve(HAIRLINE, sideways(around)), around);
  const whole = Math.acos(dot(from, BACK));
  const left = whole + (NEAR - whole) * share;
  const way = unit(add(scale(from, Math.sin(left)), BACK, Math.sin(whole - left)));
  const [down, beside] = [Math.acos(way[1]) / RAD, Math.atan2(way[0], -way[2]) / RAD];
  return direction(Math.min(down, curve(HAIRLINE, sideways(beside)) - 2 * step(0, 0.1, share)), beside);
}
/** How far it stands off there: higher over the forehead, in thin strands, and off to the tie in the end. */
function rise(around: number, share: number): number {
  const [x, y] = [Math.cos(around * RAD), Math.sin(around * RAD)];
  const strands = noise(x * 5.4 + share * 0.7, y * 5.4, 241) - 0.5 + 0.5 * (noise(x * 13, y * 13 + share, 243) - 0.5);
  return 0.0052 * step(0, 0.12, share) + 0.007 * peak(share, 0.3, 0.2) * step(75, 15, sideways(around)) + 0.0042 * strands * step(0, 0.2, share) * step(1, 0.85, share) + 0.0115 * step(0.72, 1, share);
}
const onHair = (around: number, share: number, more = 0): Vec3 => {
  const way = combed(around, share);
  return add(MIDDLE, way, onScalp(way, SECOND.scalp) + rise(around, share) + more);
};

/**
 * What is too short for the tie. It is parted a little to the left, and falls from there to both sides of the forehead and down beside
 * the cheeks. For places on its way: how far down they are, how far around for the lock next to the forehead and for the one next to
 * the ear, and how far off the skin.
 */
const PARTED = -6;
const FALLS = [
  [39, 0, 2, 0.0062], [55, 5, 32, 0.0122], [72, 12, 53, 0.0138], [89, 22, 67, 0.0118], [105, 34, 75, 0.0088], [121, 44, 77, 0.0066], [137, 48, 77, 0.0066], [150, 48, 75, 0.0105],
] as const;
/** How many locks a layer of it has on either side, which of them (0 is next to the forehead), where they begin and end, how wide they are, and how far their tips stand off. */
const LAYERS = [
  { count: 15, beside: [0, 1], from: [0.16, 0.3], to: [0.9, 1.04], width: [0.0075, 0.0125], tip: [0, 0.0014] },
  { count: 12, beside: [0.02, 1], from: [0.08, 0.2], to: [0.72, 0.95], width: [0.008, 0.013], tip: [0.001, 0.003] },
  { count: 10, beside: [0.05, 1], from: [0, 0.08], to: [0.5, 0.75], width: [0.009, 0.014], tip: [0.0016, 0.004] },
  { count: 12, beside: [-0.3, 0.9], from: [0.1, 0.3], to: [0.85, 1.12], width: [0.0016, 0.0032], tip: [0.0015, 0.005] },
] as const;
/** The way out of the head for one of these locks, and how far it stands off there. */
function falling(side: 1 | -1, beside: number): (t: number) => readonly [way: Vec3, off: number] {
  const line = through(FALLS.map(([down, inner, outer, off]): Vec3 => [down, inner + (outer - inner) * beside, off]));
  return (t) => {
    const [down, around, off] = line(t);
    return [direction(down, side * around + PARTED * (1 - t) ** 2), off];
  };
}

/** How it hangs down from the tie. */
const HANGS: readonly Vec3[] = [[0, 0, 0], [0, 0.006, 0.017], [0.002, -0.008, 0.031], [0.003, -0.058, 0.038], [0.005, -0.118, 0.036], [0.006, -0.178, 0.031], [0.007, -0.228, 0.028], [0.008, -0.273, 0.027]];
const hanging = through(HANGS.map((from) => add(TIED, from)));
/** Where the links of it begin, as shares of its length. */
const LINKS = [0, 0.27, 0.51, 0.75] as const;
export const TAIL = LINKS.map((share, i): [name: string, parent: string, at: Vec3] => [`tail${i + 1}`, i === 0 ? "head" : `tail${i}`, hanging(share)]);
const POINTS = Array.from({ length: 121 }, (_, i) => hanging(i / 120));
/** The share of its length that is nearest to a place. */
const along = (at: Vec3): number => {
  const far = POINTS.map((point) => Math.hypot(...subtract(at, point)));
  return far.indexOf(Math.min(...far)) / 120;
};
const swinging: Follow = (at) => {
  const share = along(at);
  const pulls = LINKS.map((link, i) => (i === 0 ? 1 : step(link - 0.1, link + 0.1, share)));
  return pulls.map((pull, i): Hold[number] => [`tail${i + 1}`, pull - (pulls[i + 1] ?? 0)]);
};
/** Half its width and half its depth. */
const WIDE = [[0, 0.0115], [0.06, 0.0125], [0.22, 0.02], [0.45, 0.0235], [0.7, 0.021], [0.9, 0.0135], [1, 0.005]] as const;
const DEEP = [[0, 0.0115], [0.06, 0.012], [0.22, 0.0165], [0.45, 0.0175], [0.7, 0.015], [0.9, 0.0095], [1, 0.004]] as const;
/** A place on it, or so many metres above it, and the way out there. */
function onTail(turn: number, share: number, more = 0): LockPoint {
  const [at, way] = [hanging(share), unit(subtract(hanging(share + 0.01), hanging(share - 0.01)))];
  const back = unit(cross(way, [-1, 0, 0]));
  const [x, z] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
  const strands = 1 + 0.16 * (noise(x * 2.2 + share, z * 2.2, 251) - 0.5) + 0.1 * (noise(x * 5, z * 5 + share, 253) - 0.5);
  const [wide, deep] = [curve(WIDE, share) * strands + more, curve(DEEP, share) * strands + more];
  return { at: add(add(at, [x, 0, 0], wide), back, z * deep), out: unit(add(scale([1, 0, 0], x), back, z)), along: way };
}

export function tiedHair(): Patch[] {
  const [cap, tail, wisps] = ["combed", "tail", "wisps"].map((name) => newPatch(name, "hair")) as [Patch, Patch, Patch];
  const random = randomFrom(83);
  const between = (low: number, high: number) => low + (high - low) * random();
  /** A piece of the picture, so many shares of it wide. */
  const strip = (low: number, high: number) => {
    const wide = between(low, high);
    return [random() * (0.98 - wide), wide] as const;
  };
  const mirrored = (u: number, times: number) => Math.abs((((u * times) % 2) + 2) % 2 - 1) * 0.98 + 0.01;

  grid(cap, 72, 16, (u, v) => onHair(u * 360, v, v === 0 ? -0.0015 : 0), {
    // At the hairline the picture ends in single hairs.
    region: REGIONS.hair, follow: only("head"), metres: [0, 0], closed: true, flip: true, spot: (u, v) => [mirrored(u, 24), v < 0.125 ? 0.88 - v * 3.56 : 0.435 - (v - 0.125) * 0.4],
  });
  // Strands on top of that go from the tie as far as the hairline, or less far, and thin out there.
  const STRANDS = 84;
  for (let n = 0; n < STRANDS; n++) {
    const around = -180 + (360 * (n + between(0.1, 0.9))) / STRANDS;
    const [ends, lift, sway] = [between(0.03, 0.5) ** 1.3, between(0.0004, 0.0019), between(-5, 5)];
    const onto = (t: number) => onHair(around + sway * t, 0.98 + (ends - 0.98) * t, lift * step(0, 0.25, t) - 0.0008);
    const path = Array.from({ length: 10 }, (_, i): LockPoint => {
      const [t, at] = [i / 9, onto(i / 9)];
      return { at, out: unit(subtract(at, MIDDLE)), along: unit(subtract(onto(Math.min(1, t + 0.03)), onto(Math.max(0, t - 0.03)))) };
    });
    const width = between(0.007, 0.0135);
    lay(cap, path, (v) => (width / 2) * (0.3 + 0.7 * step(0, 0.5, v)) * (1 - 0.35 * v ** 3), strip(0.14, 0.26), only("head"), 0.12);
  }

  grid(tail, 18, 16, (u, v) => onTail(u, v).at, { region: REGIONS.hair, follow: swinging, metres: [0, 0], closed: true, flip: true, spot: (u, v) => [mirrored(u, 4), 0.05 + 0.85 * v ** 1.4] });
  for (let n = 0; n < 34; n++) {
    const turn = random();
    const from = between(0.02, 0.45);
    const to = Math.min(1, from + between(0.45, 0.62));
    const [lift, flick] = [between(0.0006, 0.003), between(-0.003, 0.009)];
    const path = Array.from({ length: 8 }, (_, i) => onTail(turn + 0.03 * Math.sin(i + n), from + ((to - from) * i) / 7, lift + flick * (i / 7) ** 3));
    const width = between(0.009, 0.017);
    lay(tail, path, (v) => (width / 2) * (v < 0.1 ? 0.6 : 1 - 0.7 * v ** 2.6), strip(0.2, 0.34), swinging);
  }

  LAYERS.forEach((layer, height) => {
    const pick = ([low, high]: readonly [number, number]) => between(low, high);
    for (const side of [1, -1] as const) {
      for (let n = 0; n < layer.count; n++) {
        const beside = layer.beside[0] + ((layer.beside[1] - layer.beside[0]) * (n + between(0.15, 0.85))) / layer.count;
        const [from, width, tip] = [pick(layer.from), pick(layer.width), pick(layer.tip)];
        // The locks next to the forehead are the shortest. Neighbours lean the same way, so that some tips come together and others part.
        const to = Math.min(1.05, (0.6 + 0.4 * step(-0.1, 0.75, beside)) * pick(layer.to));
        const lean = (noise(beside * 6 + side * 3, height * 5.3, 269) - 0.5) * 0.22 + between(-0.04, 0.04);
        const place = (t: number): Vec3 => {
          const [way, off] = falling(side, beside + lean * t * Math.abs(t))(from + (to - from) * t);
          // Its root lies below the others.
          return add(MIDDLE, way, onScalp(way, SECOND.earless) + off + 0.0012 * height - 0.0026 * (1 - t) ** 6 + tip * t ** 1.6);
        };
        const path = Array.from({ length: 8 }, (_, i): LockPoint => {
          const [t, at] = [i / 7, place(i / 7)];
          return { at, out: unit(subtract(at, MIDDLE)), along: unit(subtract(place(Math.min(1, t + 0.03)), place(Math.max(0, t - 0.03)))) };
        });
        const wide = Math.max(0.09, width * 17) * between(0.85, 1.15);
        lay(wisps, path, (v) => (width / 2) * (v < 0.12 ? 0.45 : 1 - 0.8 * v ** 2.4), strip(wide, wide), only("head"));
      }
    }
  });
  // What has come loose at the nape.
  for (const [around, long, width] of [[152, 0.021, 0.0055], [171, 0.016, 0.006], [198, 0.024, 0.005]] as const) {
    let at = onHair(around, 0.02);
    const path = Array.from({ length: 6 }, (_, i): LockPoint => {
      const out = outwards(SECOND.shape, ...at);
      const point: LockPoint = { at, out, along: unit([0.07 * Math.sin(i * 0.8 + around), -1, 0.1 * Math.sin(i + around * 0.1)]) };
      const next = add(at, point.along, long / 5);
      // It stays a little away from the skin.
      at = add(next, out, Math.max(0, 0.0018 + 0.0004 * i - SECOND.shape(...next)));
      return point;
    });
    lay(wisps, path, (v) => (width / 2) * (v < 0.1 ? 0.6 : 1 - 0.72 * v ** 2), strip(0.1, 0.2), only("head"));
  }

  litAsOne(cap, undefined, 0.12);
  litAsOne(wisps, undefined, 0.3);
  litAsOne(tail, (at) => hanging(along(at)));

  // The tie is a band of cloth in folds.
  const band = newPatch("band", "trousers");
  const side = unit(cross(BACK, [1, 0, 0]));
  grid(band, 36, 8, (u, v) => {
    const [turn, round] = [u * 2 * Math.PI, v * 2 * Math.PI];
    const out = add(scale([1, 0, 0], Math.cos(turn)), side, Math.sin(turn));
    const fold = 1 + 0.2 * Math.sin(turn * 9) + 0.14 * Math.sin(turn * 5 + 1);
    return add(add(TIED, out, BUNCH + 0.0012 + 0.0048 * fold * Math.cos(round)), BACK, 0.0066 * (2 - fold) * Math.sin(round));
  }, { region: REGIONS.loop, follow: only("head"), metres: [0.08, 0.02], closed: true });

  return [cap, tail, wisps, band].map((patch) => ({ ...patch, look: "skirt" }));
}
