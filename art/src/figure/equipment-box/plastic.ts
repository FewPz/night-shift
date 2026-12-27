// The plastic of the case and everything that has happened to it. Walls are painted by how far around the case and
// how high a place is, so that scratches, stains and tape run on around its corners.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { base, color, drops, edge, line, over, peak, times } from "../brushes";
import type { Printed } from "../print";
import type { Dab, Painter } from "../sheet";
import type { Distance } from "../solid";
import { COLLAR, HOLLOW, LATCH, POCKET, SHELL, SIZE, WHEEL } from "./size";
import { label, tornSticker, warningTape } from "./stickers";
import { bodyBlock, lidBlock, outline, RAIL, TOP } from "./case";
import { bundle, chipped, drips, scraped, scratches, type Scrape, smear } from "./wear";

const SPLIT = SIZE.split;
const BLUE = color("#355c79");
/** The lid stood in the sun of a window for years. */
const FADED = color("#4b6f87");
const CHALKY = color("#7f939e");
const BRUISED = color("#aab5b9");
const GRIME = color("#2e2a22");
const DUST = color("#857d6c");
const RUST = color("#4a2c19");
const RUBBER = color("#1c1d1f");
const COFFEE = color("#3a2415");

/** Around the case at the height of its rim, in metres. */
export const PERIMETER = (() => {
  const { wide, front, back, corner } = SHELL;
  return 4 * (wide - corner) + 2 * (back - front - 2 * corner) + 2 * Math.PI * corner;
})();
/** How far around the case a place is, from 0 to 1: from the middle of its back over the right side to the front, and on. */
export function turnAt(x: number, z: number): number {
  const { wide, front, back, corner } = SHELL;
  const [a, b, middle] = [wide - corner, (back - front) / 2 - corner, (front + back) / 2];
  const [px, pz] = [Math.abs(x) - a, Math.abs(z - middle) - b];
  const along = px > 0 && pz > 0 ? a + corner * Math.atan2(px, pz) : pz >= px ? Math.min(a, Math.abs(x)) : a + (corner * Math.PI) / 2 + b - Math.abs(z - middle);
  const turn = (z > middle ? along : PERIMETER / 2 - along) / PERIMETER;
  return x < 0 ? 1 - turn : turn;
}

/** Around the case and up: dragged over stairs, pushed along walls, and lifted into cars. Heights are negative, because `way` counts downwards. */
const ON_WALLS: readonly Scrape[] = [
  { at: [0.475, -0.21], way: 86, long: 0.17, wide: 0.02, strength: 0.75 }, { at: [0.52, -0.1], way: 12, long: 0.1, wide: 0.008, strength: 0.6 },
  { at: [0.83, -0.16], way: 94, long: 0.13, wide: 0.022, strength: 0.9 }, { at: [0.74, -0.075], way: -8, long: 0.12, wide: 0.012, strength: 0.7 },
  { at: [0.63, -0.17], way: 61, long: 0.07, wide: 0.006, strength: 0.7 }, { at: [0.905, -0.4], way: 78, long: 0.24, wide: 0.01, strength: 0.55 },
  { at: [1.02, -0.3], way: 97, long: 0.2, wide: 0.014, strength: 0.5 }, { at: [0.31, -0.36], way: 100, long: 0.26, wide: 0.016, strength: 0.55 },
  { at: [0.4, -0.13], way: 8, long: 0.11, wide: 0.01, strength: 0.7 }, { at: [0.2, -0.24], way: 74, long: 0.12, wide: 0.008, strength: 0.5 },
  { at: [0.42, -0.458], way: 1, long: 0.16, wide: 0.007, strength: 0.8 }, { at: [0.79, -0.455], way: 0, long: 0.2, wide: 0.006, strength: 0.75 },
  { at: [0.35, -0.488], way: -1, long: 0.22, wide: 0.006, strength: 0.65 }, { at: [0.51, -0.545], way: 24, long: 0.05, wide: 0.005, strength: 0.6 },
];
/** Soles of shoes and wheels of other carts leave black marks. */
const KICKED: readonly Scrape[] = [
  { at: [0.6, -0.128], way: 9, long: 0.075, wide: 0.011, strength: 0.75 }, { at: [0.655, -0.09], way: -14, long: 0.05, wide: 0.007, strength: 0.6 },
  { at: [0.94, -0.12], way: 4, long: 0.09, wide: 0.009, strength: 0.6 }, { at: [0.28, -0.19], way: -6, long: 0.08, wide: 0.008, strength: 0.5 },
];
const ON_TOP: readonly Scrape[] = [
  { at: [-0.142, -0.1], way: 88, long: 0.19, wide: 0.014, strength: 0.75 }, { at: [0.105, -0.12], way: 92, long: 0.15, wide: 0.018, strength: 0.7 },
  { at: [0.132, 0.02], way: 80, long: 0.09, wide: 0.01, strength: 0.6 }, { at: [-0.06, 0.1], way: -21, long: 0.1, wide: 0.006, strength: 0.55 },
];

/** Plastic that nobody has touched yet, with the uneven colour of old pigment. It has gone dull, or a torch would only show its own light on it. */
function plastic(dab: Dab, x: number, y: number, faded: number): void {
  base(dab, BLUE);
  over(dab, FADED, faded);
  const cloudy = rough(x * 6, y * 6, 301, 4);
  times(dab, 0.88 + 0.24 * cloudy);
  dab.rough = 0.66 + 0.16 * rough(x * 13, y * 17, 303, 3);
}

/** Dirt stays where a cloth never gets to, and along ledges. */
function grimy(dab: Dab, x: number, y: number, more: number): void {
  const hidden = step(0.02, 0.5, 1 - dab.open);
  const patchy = rough(x * 21, y * 21, 311, 5);
  over(dab, GRIME, clamp(hidden * (0.35 + 0.6 * patchy) + 0.5 * step(0.5, 0.85, patchy + more * 0.35) * (0.15 + more)));
  dab.rough += 0.2 * hidden;
}

/** What rubs the colour away: first it goes pale, and then white where the plastic broke. */
function rubbed(dab: Dab, x: number, y: number, amount: number, seed: number): void {
  const pale = chipped(x, y, amount * 1.15, seed);
  const white = chipped(x, y, amount * 0.92, seed + 3);
  over(dab, CHALKY, pale * 0.55);
  over(dab, BRUISED, white * 0.72);
  dab.height -= white * 0.0004 + pale * 0.0001;
  dab.rough += (0.8 - dab.rough) * pale;
}
function scratched(dab: Dab, amount: number, deep: number): void {
  over(dab, CHALKY, amount * 0.75);
  dab.height -= amount * deep;
  dab.rough += amount * 0.1;
}

/** How far it is from a rectangle on the front to a place next to it. */
const beside = (x: number, y: number, middleX: number, middleY: number, wide: number, high: number) =>
  Math.hypot(Math.max(0, Math.abs(x - middleX) - wide / 2), Math.max(0, Math.abs(y - middleY) - high / 2));

/** Everything that stands upright. */
const wall = (block: Distance, ofLid: boolean, print?: Printed): Painter => ({ at, facing }, dab) => {
  const [x, y, z] = at;
  const s = turnAt(x, z) * PERIMETER;
  plastic(dab, s, y, ofLid ? 0.55 + 0.35 * step(0.5, 0.6, y) : 0.3 * step(0.1, 0.45, y));
  if (y < 0.026) base(dab, RUBBER);

  const low = step(0.17, 0.03, y);
  const collar = step(0.026, 0.02, Math.abs(y - SPLIT) - 0.008) * step(-0.0005, 0.002, outline(x, z, SHELL));
  // The corners take every blow.
  const corner = step(0.03, 0.008, Math.min(...[0.4795, 0.825, 0.17, 1.13].map((middle) => Math.abs(s - middle))));
  grimy(dab, s, y, low * 0.7 + 0.2 * collar);
  over(dab, GRIME, 0.75 * drips(s, 0.439 - y, ofLid ? 321 : 323, 0.2) + (ofLid ? 0.5 * drips(s, 0.5005 - y, 325, 0.02) : 0));
  if (!ofLid) over(dab, RUST, 0.8 * drips(Math.abs(x) * 0.9 + 3, LATCH[1] - 0.018 - y, 327, 0.13) * step(0.022, 0.014, Math.abs(Math.abs(x) - LATCH[0])) * step(-0.12, -0.15, z));
  over(dab, RUBBER, 0.8 * scraped(s, -y, KICKED, smear, 331));

  // Single scratches are not everywhere: where things rub, there are many of them.
  scratched(dab, scratches(s, y, 0.026, 341, 0.6, 78, 50) * step(0.45, 0.8, noise(s * 8, y * 8, 343) + 0.2 * low + 0.15 * corner), 0.00012);
  scratched(dab, scraped(s, -y, ON_WALLS, bundle, 345), 0.00018);
  const worn = edge(block, at, facing, 0.0045);
  rubbed(dab, s, y, worn * (0.42 + 0.3 * collar + 0.34 * low + 0.4 * corner) + 0.3 * corner * (low + 0.5 * collar) + 0.12 * collar, 351);

  if (ofLid) {
    cracked(dab, s, y);
    if (z < -0.1) tornSticker(dab, -x, y);
    warningTape(dab, s, y);
  } else if (print && z < -0.12) {
    label(dab, -x, y, print);
    // Dirt gathers around whatever is fixed to the front.
    const near = Math.min(beside(x, y, 0, 0.406, 0.1, 0.037), beside(x, y, POCKET.x, POCKET.y, POCKET.wide, POCKET.high));
    over(dab, GRIME, step(0.0036, 0, near) * (0.15 + 0.75 * step(0.3, 0.7, rough(x * 70, y * 70, 353))));
    dab.open *= 1 - 0.3 * step(0.0035, 0, near);
  }

  const muddy = splashed(dab, s, y, z);
  // Dust lies on every ledge.
  over(dab, DUST, 0.75 * step(0.25, 0.8, facing[1]) * (0.5 + 0.5 * noise(s * 90, z * 90, 375)));
  dab.rough = clamp(dab.rough + muddy * 0.3, 0.2, 0.97);
};

/** Dirty water: what the wheels threw up when it was pulled over a wet floor, and the line up to which it once stood in it. */
function splashed(dab: Dab, s: number, y: number, z: number): number {
  const low = step(0.21, 0.035, y);
  const byWheel = peak(Math.hypot(y - WHEEL.y, z - WHEEL.z), 0.078, 0.022);
  const spots = Math.max(drops(s, y, 0.0068, 361, 0.8 * low ** 1.5 + 0.4 * byWheel), drops(s + 3, y, 0.0125, 363, 0.4 * low ** 2.4));
  const film = low ** 2 * step(0.3, 0.8, rough(s * 19, y * 26, 365, 5) + 0.25 * byWheel);
  over(dab, DUST, 0.5 * spots * (0.5 + 0.5 * noise(s * 300, y * 300, 367)) + 0.34 * film);
  const tide = 0.066 + 0.009 * (noise(s * 7, 1, 369) - 0.5) + 0.003 * noise(s * 60, 2, 370);
  over(dab, DUST, 0.42 * line(y - tide, 0.0018) * step(0.25, 0.6, noise(s * 23, 3, 371)) + 0.2 * step(tide, tide - 0.004, y));
  over(dab, GRIME, 0.4 * step(0.045, 0.03, y) * rough(s * 40, y * 60, 373));
  return Math.max(film, spots);
}

/** A blow went through this corner of the lid. */
function cracked(dab: Dab, s: number, y: number): void {
  for (const [start, lean, from, to] of [[0.818, 0.35, 0.474, 0.519], [0.836, -0.5, 0.488, 0.52], [0.822, 0.22, 0.56, 0.588]] as const) {
    const way = start + lean * (y - from) + 0.0032 * (noise(y * 330, 4, 371) - 0.5);
    const on = line(s - way, 0.0009) * step(from - 0.001, from, y) * step(to + 0.001, to, y);
    over(dab, BRUISED, 0.3 * line(s - way, 0.0028) * step(from - 0.001, from, y) * step(to + 0.001, to, y));
    over(dab, GRIME, on * 0.95);
    dab.height -= on * 0.0006;
  }
}

/** The top of the lid, on which cups, cases and people have sat. */
const roof: Painter = ({ at, facing }, dab) => {
  const [x, y, z] = at;
  plastic(dab, x + 5, z, 0.85);
  const rail = step(0.002, -0.001, outline(Math.abs(x), z, RAIL)) * step(TOP + 0.002, TOP + 0.006, y);
  const deep = step(TOP - 0.004, TOP - 0.011, y);
  grimy(dab, x, z, 0.25 + deep * 0.8);
  scratched(dab, scratches(x, z, 0.04, 381, 0.42, 30, 90) * 0.7, 0.0001);
  scratched(dab, scraped(-x, z, ON_TOP, bundle, 383), 0.00016);
  const worn = edge(lidBlock, at, facing, 0.004);
  rubbed(dab, x, z, worn * 0.42, 387);
  // Everything that was put onto the rails has slid on them, and rubbed them dull.
  const dull = rail * step(0.3, 0.75, noise(x * 21, z * 11, 385));
  over(dab, CHALKY, 0.3 * dull * (0.4 + 0.6 * rough(x * 60, z * 240, 386)));
  scratched(dab, 0.8 * dull * scratches(x, z, 0.012, 389, 0.95, 4, 28), 0.0001);
  cupRing(dab, x, z);

  // Years of dust, wiped off by whoever opened it last.
  const hand = Math.max(swept(x, z, 0.03, -0.075, 200), swept(x, z, -0.045, -0.055, 214) * 0.8);
  const sheltered = step(0.024, 0.002, outline(Math.abs(x), z, RAIL)) * (1 - rail) + 0.7 * deep;
  const settled = step(0.45, 0.9, facing[1]) * (0.14 + 0.62 * step(0.25, 0.85, rough(x * 9, z * 9, 391, 5)) + 0.45 * sheltered + 0.16 * noise(x * 420, z * 420, 393)) * (1 - 0.6 * rail);
  const dust = clamp(settled * (1 - 0.9 * hand));
  over(dab, DUST, dust * 0.72);
  dab.rough = clamp(dab.rough + dust * 0.4, 0.2, 0.97);
};

/** Four fingers and a palm that went over it, from a place into some direction. */
function swept(x: number, z: number, fromX: number, fromZ: number, way: number): number {
  const angle = (way * Math.PI) / 180;
  const [dx, dz] = [x - fromX, z - fromZ];
  const [along, across] = [dx * Math.cos(angle) + dz * Math.sin(angle), dz * Math.cos(angle) - dx * Math.sin(angle)];
  if (along < -0.02 || along > 0.13) return 0;
  const fingers = 0.45 + 0.55 * step(0.25, 0.6, Math.abs(Math.sin((across / 0.021) * Math.PI)));
  return step(0.044, 0.034, Math.abs(across + 0.006 * Math.sin(along * 30))) * step(-0.02, 0.004, along) * step(0.13, 0.085, along) * fingers * (0.7 + 0.3 * noise(across * 700, along * 20, 395));
}

/** Somebody used it as a table, twice. */
function cupRing(dab: Dab, x: number, z: number): void {
  for (const [cx, cz, strength, seed] of [[0.036, 0.074, 0.8, 397], [0.022, 0.081, 0.45, 398]] as const) {
    const [far, angle] = [Math.hypot(x - cx, z - cz), Math.atan2(z - cz, x - cx)];
    const ring = line(far - 0.0375, 0.0021 + 0.0012 * noise(angle * 2, 1, seed)) * step(0.25, 0.6, noise(angle * 1.7 + 4, 2, seed));
    over(dab, COFFEE, strength * (ring * 0.75 + 0.12 * step(0.0375, 0.036, far) * noise(x * 60, z * 60, seed)));
  }
}

/** The top edge of a wall, and what can be seen of its inside. */
const rim = (block: Distance, ofLid: boolean): Painter => ({ at, facing }, dab) => {
  const [x, y, z] = at;
  const s = turnAt(x, z) * PERIMETER;
  plastic(dab, s, y + z, ofLid ? 0.4 : 0.1);
  const inside = outline(x, z, HOLLOW);
  const seal = ofLid ? 0 : step(0.0027, 0.0022, Math.abs(inside - 0.0075)) * step(SPLIT - 0.004, SPLIT - 0.002, y);
  grimy(dab, s, y + inside, 0.2);
  scratched(dab, scratches(s, inside * 3, 0.022, 403, 0.35, 5, 40) * 0.6, 0.00008);
  rubbed(dab, s, inside, edge(block, at, facing, 0.003) * 0.5 * step(0.35, 0.75, noise(s * 17, 3, 405)), 407);
  over(dab, RUBBER, seal * 0.95);
  // Hair and dust stick to the grease of the seal.
  over(dab, DUST, 0.3 * step(0.55, 0.85, rough(s * 60, inside * 200, 409, 4)));
  dab.rough = clamp(dab.rough + 0.25 * seal, 0.2, 0.97);
};

/** The knuckles of the hinges, which nothing ever rubs against. Grease has gathered dust there. */
export const isHinge = ([, y, z]: Vec3) => z > SHELL.back + COLLAR + 0.0002 && Math.abs(y - SPLIT) < 0.011;
const hinge: Painter = ({ at: [x, y, z] }, dab) => {
  plastic(dab, x, y, 0.1);
  times(dab, 0.75);
  over(dab, GRIME, 0.5 + 0.4 * rough(x * 90, (y + z) * 90, 411));
};

export function painterOf(side: string, print?: Printed): Painter {
  const ofLid = side === "top" || side.startsWith("lid");
  const block = ofLid ? lidBlock : bodyBlock;
  const paint = side === "top" ? roof : /rim$/i.test(side) ? rim(block, ofLid) : wall(block, ofLid, print);
  return (place, dab) => {
    if (isHinge(place.at)) hinge(place, dab);
    else paint(place, dab);
  };
}
