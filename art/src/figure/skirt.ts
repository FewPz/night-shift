// Dresses the second student: a pleated skirt to below the knees, dark shorts under it, bare shins and socks.
import { add, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { clamp, step } from "../noise";
import { type Follow, type Hold, leg } from "./bones";
import type { Tube } from "./cloth";
import { aroundLeg, loft, PLEATS } from "./garments";
import { grid, newPatch, onTube, type Patch } from "./patch";
import { REGIONS } from "./regions";

/** The game moves the skirt by a net of knots: so many around it, in rings at these heights. The first ring stays on the hips, and the last one is the hem. */
const AROUND = 16;
const RINGS = [0.985, 0.87, 0.745, 0.62, 0.495, 0.374] as const;
const knot = (ring: number, place: number) => `skirt${ring}-${place % AROUND}`;

/** Metres around it at its hem and down it, and the same for what can be seen of a leg. */
export const SKIRT_SIZE = [1.46, 0.66] as const;
export const SHIN_SIZE = [0.3, 0.6] as const;
export const SKIRT_COLUMNS = PLEATS * 4;

type Surface = (u: number, v: number) => Vec3;
/** How far down a surface has to be followed to get to a height. */
function downTo(surface: Surface, height: number): number {
  let [above, below] = [0, 1];
  for (let turn = 0; turn < 24; turn++) {
    const middle = (above + below) / 2;
    if (surface(0, middle)[1] > height) above = middle;
    else below = middle;
  }
  return (above + below) / 2;
}

/** The bones of the net, where it hangs on somebody who stands still. */
export function knots(skirt: Tube): [name: string, parent: string, at: Vec3][] {
  const on = onTube(skirt);
  return RINGS.flatMap((height, ring) => {
    const v = downTo(on, height);
    return Array.from({ length: AROUND }, (_, place): [string, string, Vec3] => {
      // In the middle of all that one pleat is made of.
      const pleat = Array.from({ length: 8 }, (_, i) => on(place / AROUND + (i / 8 - 0.5) / PLEATS, v));
      return [knot(ring, place), ring === 0 ? "hips" : "", scale(pleat.reduce((sum, at) => add(sum, at)), 1 / pleat.length)];
    });
  });
}

/** The four knots around a place. */
function between(u: number, height: number): Hold {
  if (height > RINGS[0]) return [["hips", 1]];
  const place = Math.floor(u * AROUND);
  const ring = Math.max(0, RINGS.findLastIndex((ring, i) => i < RINGS.length - 1 && ring >= height));
  const [aside, down] = [step(0, 1, u * AROUND - place), step(0, 1, clamp((RINGS[ring]! - height) / (RINGS[ring]! - RINGS[ring + 1]!)))];
  return [[knot(ring, place), (1 - aside) * (1 - down)], [knot(ring, place + 1), aside * (1 - down)], [knot(ring + 1, place), (1 - aside) * down], [knot(ring + 1, place + 1), aside * down]];
}

/** Narrower than hips are, so that no movement brings them through the skirt. */
const shorts = loft([
  aroundLeg(0.96, 0.02, 0.12, 0.1, 0.066, 0.08),
  aroundLeg(0.93, 0.03, 0.122, 0.11, 0.07, 0.086),
  aroundLeg(0.88, 0.05, 0.11, 0.11, 0.077, 0.092),
  aroundLeg(0.835, 0.075, 0.086, 0.092, 0.082, 0.092),
  aroundLeg(0.795, 0.088, 0.075, 0.08, 0.082, 0.089),
  aroundLeg(0.75, 0.09, 0.072, 0.075, 0.078, 0.082),
  aroundLeg(0.66, 0.092, 0.069, 0.07, 0.072, 0.074),
  aroundLeg(0.575, 0.094, 0.066, 0.065, 0.067, 0.067),
]);
/** From the shorts down into the shoe. */
const bare = loft([
  aroundLeg(0.66, 0.092, 0.063, 0.061, 0.067, 0.066),
  aroundLeg(0.58, 0.094, 0.056, 0.055, 0.06, 0.057, -0.002),
  aroundLeg(0.53, 0.095, 0.052, 0.053, 0.055, 0.05, -0.005),
  aroundLeg(0.49, 0.095, 0.049, 0.05, 0.053, 0.046, -0.007),
  aroundLeg(0.45, 0.096, 0.046, 0.047, 0.046, 0.048, -0.002),
  aroundLeg(0.4, 0.097, 0.047, 0.047, 0.043, 0.056, 0.004),
  aroundLeg(0.345, 0.098, 0.048, 0.05, 0.041, 0.06, 0.01),
  aroundLeg(0.29, 0.0985, 0.044, 0.046, 0.039, 0.055, 0.014),
  aroundLeg(0.23, 0.099, 0.037, 0.038, 0.036, 0.044, 0.016),
  aroundLeg(0.17, 0.1, 0.031, 0.032, 0.033, 0.036, 0.018),
  aroundLeg(0.12, 0.101, 0.031, 0.032, 0.033, 0.035, 0.02),
  aroundLeg(0.09, 0.101, 0.034, 0.034, 0.034, 0.036, 0.021),
  aroundLeg(0.06, 0.101, 0.03, 0.03, 0.03, 0.03, 0.021),
]);
/** The upper edge of the sock. */
export const SOCK = 0.2;
const onAnkle: Follow = (at) => {
  const foot = step(0.135, 0.08, at[1]);
  return [...leg(at).map(([bone, share]) => [bone, share * (1 - foot)] as const), ["footR", foot]];
};

export function skirted(skirt: Tube): Patch[] {
  const cloth = newPatch("skirt", "trousers");
  const on = onTube(skirt);
  const rows = 22;
  grid(cloth, SKIRT_COLUMNS, rows, (u, v) => {
    const down = (v * rows) / (rows - 1);
    if (down <= 1) return on(u, down);
    // The hem is turned in.
    const [x, y, z] = on(u, 1);
    return add([x, y + 0.002, z], unit([-x, 0, -z]), 0.006);
  }, { region: REGIONS.skirt, follow: () => [], metres: SKIRT_SIZE, closed: true, flip: true, spot: (u, v) => [u, Math.min(1, (v * rows) / (rows - 1))] });
  cloth.hold = cloth.at.map(([, y], i) => between((i % (SKIRT_COLUMNS + 1)) / SKIRT_COLUMNS, y));

  const under = newPatch("shorts", "trousers", true);
  // Cut out of the same cloth as the trousers of the other student.
  const onTrousers = (y: number) => (1.028 - y) / 0.976;
  grid(under, 20, 9, shorts, { region: REGIONS.leg, follow: leg, metres: [0.45, 0.4], closed: true, spot: (u, v) => [u, onTrousers(shorts(0, v)[1])] });

  const shin = newPatch("shin", "skin", true);
  grid(shin, 20, 18, bare, { region: REGIONS.shin, follow: onAnkle, metres: SHIN_SIZE, closed: true });

  const sock = newPatch("sock", "trousers", true);
  const edges = [[SOCK, -0.001], [SOCK, 0.0026], [SOCK - 0.018, 0.0028], [0.155, 0.0024], [0.125, 0.0024], [0.1, 0.0024], [0.075, 0.002]] as const;
  const at = (v: number) => {
    const [height, out] = edges[Math.round(v * (edges.length - 1))]!;
    return { down: downTo(bare, height), out };
  };
  grid(sock, 20, edges.length - 1, (u, v) => {
    const { down, out } = at(v);
    const [here, middle] = [bare(u, down), scale(add(bare(u, down), bare(u + 0.5, down)), 0.5)];
    return add(here, unit(subtract(here, middle)), out);
  }, { region: REGIONS.shin, follow: onAnkle, metres: [0.22, 0.13], closed: true, spot: (u, v) => [u, at(v).down] });

  return [cloth, under, shin, sock].map((patch) => ({ ...patch, look: "skirt" }));
}
