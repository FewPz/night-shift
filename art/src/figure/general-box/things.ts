// Where the lost things lie in the trunk, and their rough shapes. Everything that has to agree about it reads it here:
// the things themselves, the jacket that they press down, and the shade that they throw on each other.
import { cross, dot, type Placement, scale, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { peak } from "../brushes";
import { brick, type Distance, egg, limb } from "../solid";
import { through } from "../sweep";
import { lying, placed } from "./parts";

/** A thing that lies along a line: its second axis runs from one end to the other. */
function along(from: Vec3, to: Vec3): Placement {
  const y = unit(subtract(to, from));
  const x = unit(cross([0, 1, 0], y));
  return { at: from, x, y, z: cross(x, y) };
}

/** From its metal tip to where the handle begins. */
export const UMBRELLA = { ...along([0.365, 0.181, 0.052], [-0.262, 0.19, 0.092]), long: 0.628 };
const PROFILE = [[0, 0.0032], [0.036, 0.0036], [0.037, 0.0085], [0.1, 0.0142], [0.22, 0.0205], [0.36, 0.0258], [0.45, 0.0262], [0.505, 0.0232], [0.545, 0.0185], [0.5455, 0.0048], [0.628, 0.0048]] as const;
/** Heights along it where its outline bends. */
export const UMBRELLA_RINGS = PROFILE.map(([s]) => s);
/** Cloth begins and ends here. */
export const CANOPY = { from: 0.037, to: 0.545, strap: 0.41 };
/** Its cloth was wrapped around it, in eight folds that wind along it. */
export function umbrellaAt(s: number, turn: number): number {
  let i = 1;
  while (i < PROFILE.length - 1 && PROFILE[i]![0] < s) i++;
  const [[s0, r0], [s1, r1]] = [PROFILE[i - 1]!, PROFILE[i]!];
  const plain = r0 + (r1 - r0) * clamp((s - s0) / (s1 - s0));
  if (s <= CANOPY.from || s >= CANOPY.to) return plain;
  const wound = ((((turn / (2 * Math.PI)) * 8 + s * 6.5) % 1) + 1) % 1;
  const tied = peak(s, CANOPY.strap, 0.016);
  return plain * (1 + (0.17 * wound ** 1.6 - 0.09) * (1 - 0.6 * tied) - 0.07 * tied);
}
export const umbrella = placed((x, y, z) => {
  const s = clamp(y, 0, UMBRELLA.long);
  const middle = Math.hypot(x, z);
  // From further away than shade reaches, its folds make no difference.
  if (middle > 0.09) return Math.hypot(middle - 0.027, y - s);
  const far = middle - umbrellaAt(s, Math.atan2(z, x));
  return y === s ? far : Math.hypot(Math.max(0, far), y - s);
}, UMBRELLA);

/** A steel flask that rolled against the back wall. It fell down a flight of stairs once. */
export const BOTTLE = { ...along([0.378, 0.178, 0.15], [0.142, 0.186, 0.158]), long: 0.2365 };
const FLASK = [[0, 0.029], [0.0035, 0.0335], [0.012, 0.035], [0.163, 0.035], [0.182, 0.0285], [0.188, 0.0262], [0.1885, 0.0282], [0.229, 0.0268], [0.2365, 0.0215]] as const;
export const FLASK_RINGS = FLASK.map(([s]) => s);
export const FLASK_CAP = 0.188;
export function flaskAt(s: number): number {
  let i = 1;
  while (i < FLASK.length - 1 && FLASK[i]![0] < s) i++;
  const [[s0, r0], [s1, r1]] = [FLASK[i - 1]!, FLASK[i]!];
  return r0 + (r1 - r0) * clamp((s - s0) / (s1 - s0));
}
const flaskDent = (x: number, y: number, z: number) => 0.0062 * peak(Math.hypot(x - 0.012, (y - 0.098) * 0.7, z - 0.034), 0, 0.02) + 0.003 * peak(Math.hypot(x + 0.03, y - 0.03, z - 0.018), 0, 0.012);
export const bottle = placed((x, y, z) => {
  const s = clamp(y, 0, BOTTLE.long);
  return Math.max(Math.hypot(x, z) - flaskAt(s) + flaskDent(x, y, z), Math.abs(y - BOTTLE.long / 2) - BOTTLE.long / 2);
}, BOTTLE);

/** A canvas shoe, the right one of a pair. It stands on its sole, tipped over a little. Its toe points along its own -z. */
export const SHOE = lying([0.232, 0.146, -0.076], 66, 3, -14);
/** A baseball cap whose peak points to the left of somebody who looks in. */
export const CAP = lying([-0.252, 0.148, -0.066], -74, 7, 5);
/** No head fills it out any more: it has sunk in on the side of its front, and lies in soft folds. */
const slack = (x: number, y: number, z: number) => 0.016 * peak(Math.hypot(x + 0.044, (y - 0.09) * 0.8, z + 0.028), 0, 0.036) + 0.007 * (noise(x * 27 + 4, z * 27 - y * 19, 61) - 0.5) + 0.002 * (noise(x * 70, z * 70 + y * 40, 62) - 0.5);
export const cap = placed((x, y, z) => egg(x, y, z, [0, 0.01, 0.006], [0.083, 0.106, 0.098]) + slack(x, y, z), CAP);

/** Two books that stand against the back wall. Their covers look to the front. */
export const BOOKS = [
  { ...lying([-0.116, 0.214, 0.158], 0, 17, 4), half: [0.074, 0.105, 0.0075] as Vec3 },
  { ...lying([-0.248, 0.207, 0.146], 4, 21, -9), half: [0.074, 0.105, 0.011] as Vec3 },
] as const;
const book = BOOKS.map((where) => placed((x, y, z) => brick(x, y, z, [0, 0, 0], where.half, 0.0016), where));

const shoeRoughly = placed((x, y, z) => Math.min(limb(x, y, z, [0, 0.03, 0.1], [-0.004, 0.026, -0.1], 0.033, 0.03), brick(x, y, z, [0, 0.012, 0], [0.041, 0.012, 0.13], 0.01)), SHOE);

/** The inner walls of the trunk, with the paper on them. The front one leans in to stay clear of the dent. */
export const inner: Distance = (x, y, z) => {
  const front = y > 0.185 ? 0.209 - ((0.309 - y) / 0.124) * 0.038 : 0.171 - ((0.185 - y) / 0.179) * 0.012;
  const wall = Math.min(0.423 - Math.abs(x), 0.203 - z, z + front);
  return y > 0.313 ? Math.hypot(Math.max(0, y - 0.313), wall) : wall;
};

/** What rests on the jacket. */
const others: Distance = (x, y, z) => Math.min(umbrella(x, y, z), bottle(x, y, z), cap(x, y, z), book[0]!(x, y, z), book[1]!(x, y, z));
const resting: Distance = (x, y, z) => Math.min(others(x, y, z), shoeRoughly(x, y, z));

/** Long folds with round backs, the way heavy cloth with a lining falls. */
function folded(x: number, z: number, turn: number, across: number, along: number, seed: number): number {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const bent = rough(x * 5 + 2, z * 5, seed + 40, 2) * 1.5;
  const wave = noise((x * c + z * s) * across + bent, (z * c - x * s) * along + bent * 0.4, seed);
  return (1.17 - Math.sqrt((2 * wave - 1) ** 2 + 0.029)) ** 1.5;
}
/** The jacket that was thrown in first: how high its cloth reaches, before anything lay on it. */
const loose = (x: number, z: number) => 0.128 + 0.055 * (rough(x * 3.4 + 5, z * 3.4, 101, 3) - 0.5)
  + 0.03 * folded(x, z, 0.5, 13, 3.4, 103) * step(0.3, 0.62, rough(x * 4, z * 4 + 7, 104, 2)) + 0.017 * folded(x, z, 2.2, 21, 5.5, 105) + 0.005 * folded(x, z, 1.3, 47, 13, 107);
/** The same with everything on it: it gives way, and its edges are tucked down along the walls. */
export function jacketTop(x: number, z: number): number {
  let y = loose(x, z) - 0.055 * step(0.05, 0.004, inner(x, 0.15, z));
  // Things sink in about a finger deep.
  for (let turn = 0; turn < 3; turn++) y += Math.min(0, resting(x, y, z) - 0.0006) * 0.85;
  return Math.max(0.03, y);
}
/** Good enough to see how much light reaches a place between its folds. */
export const jacket: Distance = (x, y, z) => (y - jacketTop(x, z)) * 0.62;

/** Shade asks for the height of the jacket millions of times, so it is remembered every few millimetres. */
const KEPT = { cell: 0.0025, wide: 350, deep: 160, x: -0.4375, z: -0.185 };
const kept = new Float32Array(KEPT.wide * KEPT.deep).fill(Number.NaN);
function jacketNear(x: number, z: number): number {
  const [a, b] = [clamp((x - KEPT.x) / KEPT.cell, 0, KEPT.wide - 1.001), clamp((z - KEPT.z) / KEPT.cell, 0, KEPT.deep - 1.001)];
  const [i, j] = [Math.floor(a), Math.floor(b)];
  const corner = (k: number, n: number) => {
    const at = n * KEPT.wide + k;
    if (Number.isNaN(kept[at]!)) kept[at] = jacketTop(KEPT.x + k * KEPT.cell, KEPT.z + n * KEPT.cell);
    return kept[at]!;
  };
  const [s, t] = [a - i, b - j];
  return (corner(i, j) * (1 - s) + corner(i + 1, j) * s) * (1 - t) + (corner(i, j + 1) * (1 - s) + corner(i + 1, j + 1) * s) * t;
}

/** The cloth is drawn as so many fields between the walls. */
export const SPREAD = { columns: 30, rows: 15, x: 0.424, z: 0.205, wide: 0.848, deep: 0.376 };
/** How high the drawn cloth is, which cuts across the smaller folds. Whatever lies on it has to lie on these triangles. */
function drawn(x: number, z: number): number {
  const [a, b] = [clamp(((SPREAD.x - x) / SPREAD.wide) * SPREAD.columns, 0, SPREAD.columns - 0.001), clamp(((SPREAD.z - z) / SPREAD.deep) * SPREAD.rows, 0, SPREAD.rows - 0.001)];
  const [i, j] = [Math.floor(a), Math.floor(b)];
  const [s, t] = [a - i, b - j];
  const corner = (k: number, n: number) => jacketNear(SPREAD.x - ((i + k) / SPREAD.columns) * SPREAD.wide, SPREAD.z - ((j + n) / SPREAD.rows) * SPREAD.deep);
  if (s + t < 1) return corner(0, 0) * (1 - s - t) + corner(1, 0) * s + corner(0, 1) * t;
  return corner(1, 1) * (s + t - 1) + corner(1, 0) * (1 - t) + corner(0, 1) * (1 - s);
}

/** Everything that keeps the light from the heap. The keyboard and the mouse can be taken out, so they are not in it. */
export const heaped: Distance = (x, y, z) => Math.min(resting(x, y, z), (y - jacketNear(x, z)) * 0.62, inner(x, y, z));
/** The same for the shoe, whose rough shape is a little larger than the shoe itself. */
export const aroundShoe: Distance = (x, y, z) => Math.min(others(x, y, z), (y - jacketNear(x, z)) * 0.62, inner(x, y, z));

/** The deeper something lies in the box, the less of the room it sees. */
export const deep = (y: number) => 0.5 + 0.5 * step(0.09, 0.3, y);

/** The way out of a surface that is given by its two numbers, for things without a shape of their own. */
export function across(place: (u: number, v: number) => Vec3, u: number, v: number, small = 0.004): Vec3 {
  const right = subtract(place(u + small, v), place(u - small, v));
  const down = subtract(place(u, v + small), place(u, v - small));
  const out = cross(down, right);
  const long = Math.sqrt(dot(out, out));
  return long > 0 ? scale(out, 1 / long) : [0, 1, 0];
}

/** How high the heap is at a place, seen from above. */
function topAt(x: number, z: number): number {
  const cloth = drawn(x, z);
  let y = 0.36;
  for (let turn = 0; turn < 60; turn++) {
    const far = Math.min(resting(x, y, z), y - cloth);
    if (far < 0.0004) break;
    y -= far * 0.9;
  }
  return y;
}
/** Which way the heap faces at a place, seen from as far away as half the width of a ribbon. */
export function slopeAt(x: number, z: number): Vec3 {
  const far = 0.006;
  return unit([topAt(x - far, z) - topAt(x + far, z), 2 * far, topAt(x, z - far) - topAt(x, z + far)]);
}
/** Lies on what is below it, and goes straight from one thing to the next. */
export function laid(spots: readonly Vec2[], high: number, count: number): Vec3[] {
  const path = through(spots.map(([x, z]) => [x, 0, z]));
  const places = Array.from({ length: count }, (_, i) => { const [x, , z] = path(i / (count - 1)); return [x, topAt(x, z) + high, z] as [number, number, number]; });
  for (let turn = 0; turn < 5; turn++) {
    for (let i = 1; i < count - 1; i++) places[i]![1] = Math.max(places[i]![1], (places[i - 1]![1] + places[i + 1]![1]) / 2 - 0.0035);
  }
  return places;
}

/** The keyboard and the mouse, tilted the way in which they lie lowest on everything below them. */
export const KEYBOARD = lying([0.02, 0.2275, 0.045], 6, -9, -5);
export const MOUSE = lying([0.048, 0.1945, -0.088], 32, 9, -11);
