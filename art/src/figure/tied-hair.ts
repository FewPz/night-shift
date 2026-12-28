// Long hair of the second student: combed back from the hairline to a tie behind the head, from which it hangs down.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { noise, step } from "../noise";
import { randomFrom } from "../surface";
import { head } from "./anatomy";
import { type Follow, type Hold, only } from "./bones";
import { peak } from "./brushes";
import { curve, direction, lay, litAsOne, type LockPoint, MIDDLE, onScalp, RAD, sideways } from "./hair";
import { grid, newPatch, type Patch } from "./patch";
import { REGIONS } from "./regions";
import { outwards } from "./solid";
import { through } from "./sweep";

/** Where the hair begins, for every direction around the head. */
const EDGE = [[0, 61], [25, 64], [44, 73], [57, 88], [75, 91], [96, 91], [110, 104], [126, 122], [145, 137], [165, 144], [180, 146]] as const;
/** Where it is tied, and how thick all of it is there. */
const BACK = direction(76, 180);
const TIED: Vec3 = add(MIDDLE, BACK, onScalp(BACK) + 0.0165);
const BUNCH = 0.0115;
/** Radians between the tie and where the hair comes to it. */
const NEAR = 0.1;

/** The way out of the head for hair that grows at the hairline there, after a share of its way to the tie. It goes above the ears. */
function combed(around: number, share: number): Vec3 {
  const from = direction(curve(EDGE, sideways(around)), around);
  const whole = Math.acos(dot(from, BACK));
  const left = whole + (NEAR - whole) * share;
  const way = unit(add(scale(from, Math.sin(left)), BACK, Math.sin(whole - left)));
  const [down, beside] = [Math.acos(way[1]) / RAD, Math.atan2(way[0], -way[2]) / RAD];
  return direction(Math.min(down, curve(EDGE, sideways(beside)) - 2 * step(0, 0.1, share)), beside);
}
/** How far it stands off there: higher over the forehead, in thin strands, and off to the tie in the end. */
function rise(around: number, share: number): number {
  const [x, y] = [Math.cos(around * RAD), Math.sin(around * RAD)];
  const strands = noise(x * 5.4 + share * 0.7, y * 5.4, 241) - 0.5 + 0.5 * (noise(x * 13, y * 13 + share, 243) - 0.5);
  return 0.0052 * step(0, 0.12, share) + 0.007 * peak(share, 0.3, 0.2) * step(75, 15, sideways(around)) + 0.0042 * strands * step(0, 0.2, share) * step(1, 0.85, share) + 0.0115 * step(0.72, 1, share);
}
const onHair = (around: number, share: number, more = 0): Vec3 => {
  const way = combed(around, share);
  return add(MIDDLE, way, onScalp(way) + rise(around, share) + more);
};

/** How it hangs down from there. */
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
    region: REGIONS.hair, follow: only("head"), metres: [0, 0], closed: true, flip: true, spot: (u, v) => [mirrored(u, 12), v < 0.125 ? 0.86 - v * 3.4 : 0.435 - (v - 0.125) * 0.4],
  });
  for (let n = 0; n < 64; n++) {
    const around = between(-180, 180);
    const from = between(0.03, 0.5);
    const long = between(0.28, 0.46);
    const lift = between(0.0008, 0.0026);
    const path = Array.from({ length: 7 }, (_, i): LockPoint => {
      const share = Math.min(0.98, from + (long * i) / 6);
      const [at, next] = [onHair(around, share, lift * Math.sin(Math.PI * (0.12 + 0.8 * (i / 6)))), onHair(around, share + 0.02, lift)];
      return { at, out: combed(around, share), along: unit(subtract(next, at)) };
    });
    const width = between(0.009, 0.016);
    lay(cap, path, (v) => (width / 2) * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.15 + v))), strip(0.2, 0.32), only("head"));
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

  // What has come loose hangs down in front of the ears and at the nape.
  for (const [around, share, long, width, ahead] of [
    [54, 0.02, 0.112, 0.0075, -0.16], [59, 0.03, 0.086, 0.0062, 0.02], [66, 0.02, 0.05, 0.0052, 0.12],
    [-52, 0.02, 0.094, 0.0068, -0.12], [-58, 0.02, 0.118, 0.006, -0.02], [-67, 0.02, 0.046, 0.0055, 0.1],
    [154, 0.02, 0.021, 0.0055, 0], [173, 0.02, 0.016, 0.006, 0.05], [199, 0.02, 0.024, 0.005, 0],
  ] as const) {
    const steps = 9;
    let at = onHair(around, share);
    const path: LockPoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const out = outwards(head, ...at);
      const way = unit([0.12 * Math.sin(t * 5 + around), -1, ahead + 0.16 * Math.sin(t * 6 + around * 0.1)]);
      // It stays a little away from the skin.
      const over = (point: Vec3) => add(point, out, Math.max(0, 0.0016 + 0.0035 * t - head(...point)));
      path.push({ at, out, along: way });
      at = over(add(at, way, long / steps));
    }
    lay(wisps, path, (v) => (width / 2) * (1 - 0.72 * v ** 1.6), strip(0.12, 0.2), only("head"));
  }

  litAsOne(cap);
  litAsOne(wisps);
  litAsOne(tail, (at) => hanging(along(at)));

  const band = newPatch("band", "trousers");
  const side = unit(cross(BACK, [1, 0, 0]));
  grid(band, 14, 8, (u, v) => {
    const [turn, round] = [u * 2 * Math.PI, v * 2 * Math.PI];
    const out = add(scale([1, 0, 0], Math.cos(turn)), side, Math.sin(turn));
    return add(add(TIED, out, BUNCH + 0.0015 + 0.0036 * Math.cos(round)), BACK, 0.0052 * Math.sin(round));
  }, { region: REGIONS.loop, follow: only("head"), metres: [0.08, 0.02], closed: true });

  return [cap, tail, wisps, band].map((patch) => ({ ...patch, look: "skirt" }));
}
