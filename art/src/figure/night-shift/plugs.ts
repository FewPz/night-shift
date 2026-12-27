// What cables end in: plugs, torn wires and clean cuts. And what holds them: ties, and skin that has grown around them.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise } from "../../noise";
import type { Hold } from "../bones";
import { newPatch, onSheet, type Patch } from "../patch";
import type { Cord } from "./cords";
import type { Ground } from "./lying";
import { REGIONS } from "./regions";

/** A piece of the region, in its pixels without the edge. */
type Spot = readonly [x: number, y: number, w: number, h: number];
export const SPOTS = {
  top: [0, 0, 44, 52], side: [46, 0, 26, 52], low: [74, 0, 38, 52], front: [46, 54, 26, 15],
  bootBlue: [0, 54, 20, 28], bootGrey: [22, 54, 20, 28], bootLit: [0, 84, 20, 28], latch: [74, 54, 12, 28],
  pairs: [88, 54, 24, 28], wires: [46, 71, 26, 26], cut: [24, 84, 14, 14], tie: [24, 100, 46, 10], head: [72, 98, 13, 13], lens: [74, 85, 10, 10], lip: [88, 84, 24, 28],
} satisfies Record<string, Spot>;
export const SIZE = REGIONS.plugs.w - 16;

/** The parts of the ends, each of its own material. */
export interface Ends {
  plastic: Patch;
  glow: Patch;
  skin: Patch;
}
export const newEnds = (): Ends => ({ plastic: newPatch("plugs", "plastic"), glow: newPatch("lamp", "glow"), skin: newPatch("lips", "skin") });

function corner(patch: Patch, at: Vec3, facing: Vec3, [x, y, w, h]: Spot, u: number, v: number, hold: Hold): void {
  patch.at.push(at);
  patch.facing.push(facing);
  patch.spot.push(onSheet(REGIONS.plugs, (x + u * w) / SIZE, (y + v * h) / SIZE));
  // The weave of plastic and skin lies on it in metres.
  patch.metres.push([(at[0] + at[2]) * 1.3, at[1] + at[2]]);
  patch.hold.push(hold);
}

/** Something flat with four corners: two along its upper edge and two along its lower one. */
function plate(patch: Patch, corners: readonly [Vec3, Vec3, Vec3, Vec3], spot: Spot, hold: Hold): void {
  const first = patch.at.length;
  const [a, b, c] = corners;
  const facing = unit(cross(subtract(c, a), subtract(b, a)));
  corners.forEach((at, i) => corner(patch, at, facing, spot, i % 2, i >> 1, hold));
  patch.index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
}

/** A slice through something long: its middle, and the ways to its side and up, as long as it is wide and high. */
interface Ring {
  at: Vec3;
  side: Vec3;
  up: Vec3;
}
/** Joins slices to a tube. The picture runs along it from above to below. */
function tube(patch: Patch, rings: readonly Ring[], sides: number, spot: Spot, hold: Hold): void {
  const first = patch.at.length;
  rings.forEach(({ at, side, up }, row) => {
    for (let k = 0; k <= sides; k++) {
      const angle = (k / sides + 0.125) * 2 * Math.PI;
      const out = add(scale(side, Math.cos(angle)), up, Math.sin(angle));
      corner(patch, add(at, out), unit(out), spot, k / sides, row / (rings.length - 1), hold);
    }
  });
  for (let row = 0; row < rings.length - 1; row++) {
    for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [0, 1, sides + 1, sides + 2].map((more) => first + row * (sides + 1) + k + more) as [number, number, number, number];
      patch.index.push(a, c, b, b, c, d);
    }
  }
}

/** Where a cable ends: which way it points, and what is up and to its side there. */
interface End {
  at: Vec3;
  way: Vec3;
  up: Vec3;
  side: Vec3;
  hold: Hold;
}
function endOf({ points, facing, hold }: Cord, roll: number): End {
  const last = points.length - 1;
  const way = unit(subtract(points[last]!, points[Math.max(0, last - 2)]!));
  const straight = unit(add(facing[last]!, way, -dot(facing[last]!, way)));
  const aside = cross(way, straight);
  const up = add(scale(straight, Math.cos(roll)), aside, Math.sin(roll));
  return { at: points[last]!, way, up, side: cross(way, up), hold: hold[last]! };
}

/** Half of the width and height of a network plug, and how long it is, in metres. */
const PLUG = { wide: 0.00585, high: 0.0033, from: 0.0105, to: 0.032 };

/** A network plug with its sleeve. The little lever on it breaks off easily. */
export function plug(ends: Ends, cord: Cord, look: { boot: "bootBlue" | "bootGrey" | "bootLit"; roll: number; lever: boolean }): void {
  const end = endOf(cord, look.roll);
  const { up, side, hold } = end;
  // On the floor it lies on its edge, and the end of the cable is lifted by it.
  const thick = Math.abs(up[1]) * PLUG.high + Math.abs(side[1]) * PLUG.wide;
  const nose = add(end.at, end.way, PLUG.to);
  const way = unit(subtract([nose[0], Math.max(nose[1], thick + 0.0004), nose[2]], end.at));
  const place = (along: number, right: number, high: number) => add(add(add(end.at, way, along), side, right), up, high);
  const { wide, high, from, to } = PLUG;

  const sleeve = look.boot === "bootLit" ? ends.glow : ends.plastic;
  tube(sleeve, ([[-0.003, 0.0034, 0.0034], [0.0035, 0.0049, 0.0046], [0.013, 0.0062, 0.0045]] as const).map(([along, w, h]) => ({ at: place(along, 0, 0), side: scale(side, w), up: scale(up, h) })), 6, SPOTS[look.boot], hold);
  const box = [from, to].map((along) => [[-wide, high], [wide, high], [-wide, -high], [wide, -high]].map(([x, y]) => place(along, x!, y!))) as [Vec3[], Vec3[]];
  const [back, front] = box;
  plate(ends.plastic, [back[1]!, back[0]!, front[1]!, front[0]!], SPOTS.top, hold);
  plate(ends.plastic, [back[2]!, back[3]!, front[2]!, front[3]!], SPOTS.low, hold);
  plate(ends.plastic, [back[0]!, back[2]!, front[0]!, front[2]!], SPOTS.side, hold);
  plate(ends.plastic, [back[3]!, back[1]!, front[3]!, front[1]!], SPOTS.side, hold);
  plate(ends.plastic, [front[1]!, front[0]!, front[3]!, front[2]!], SPOTS.front, hold);
  if (look.lever) {
    const [low, lifted] = [to - 0.001, from + 0.0015];
    const lever = [0.0026, -0.0026].map((x) => [place(low, x, high + 0.0002), place(lifted, x, high + 0.0046), place(low, x, high + 0.0012), place(lifted, x, high + 0.0056)]) as [Vec3[], Vec3[]];
    const [right, left] = lever;
    plate(ends.plastic, [right[3]!, left[3]!, right[2]!, left[2]!], SPOTS.latch, hold);
    plate(ends.plastic, [left[1]!, right[1]!, left[0]!, right[0]!], SPOTS.latch, hold);
    plate(ends.plastic, [right[1]!, right[3]!, right[0]!, right[2]!], SPOTS.latch, hold);
    plate(ends.plastic, [left[3]!, left[1]!, left[2]!, left[0]!], SPOTS.latch, hold);
    plate(ends.plastic, [left[3]!, right[3]!, left[1]!, right[1]!], SPOTS.latch, hold);
  }
  if (look.boot === "bootLit") {
    const lens = [[0.0045, 0.002], [0.0045, -0.002], [0.0088, 0.002], [0.0088, -0.002]].map(([along, x]) => place(along!, x!, 0.0053)) as [Vec3, Vec3, Vec3, Vec3];
    plate(ends.glow, lens, SPOTS.lens, hold);
  }
}

/** Four twisted pairs that hang out of the sheath, and their eight ends of bare copper. */
export function torn(ends: Ends, cord: Cord, seed: number): void {
  const { at, way, up, side, hold } = endOf(cord, seed);
  const random = (k: number) => noise(k * 3.7, seed * 1.9, 61);
  for (let pair = 0; pair < 4; pair++) {
    const angle = (pair / 4 + 0.12 * random(pair)) * 2 * Math.PI;
    const away = add(scale(side, Math.cos(angle)), up, Math.sin(angle));
    const long = 0.018 + 0.024 * random(pair + 5);
    const spread = 0.004 + 0.014 * random(pair + 11);
    const place = (t: number, along = long): Vec3 => {
      const free = add(add(add(at, way, along * t - 0.002), away, 0.0011 + spread * t * t), [0, -1, 0], 0.012 * t * t * random(pair + 17));
      return [free[0], Math.max(0.0012, free[1]), free[2]];
    };
    const slices = [0, 0.4, 0.75, 1].map((t): Ring => ({ at: place(t), side: scale(side, 0.00105), up: scale(up, 0.00105) }));
    const [x, y, w, h] = SPOTS.pairs;
    tube(ends.plastic, slices, 3, [x + (pair * w) / 4 + 0.5, y, w / 4 - 1, h], hold);
    for (const half of [0, 1]) {
      const bent = add(scale(away, 0.0026 + 0.004 * random(pair * 2 + half + 23)), cross(way, away), (half * 2 - 1) * (0.002 + 0.005 * random(pair * 2 + half + 31)));
      const from = place(0.96);
      const to = add(add(place(1), way, 0.006 + 0.006 * random(pair * 2 + half + 41)), bent);
      const [wx, wy, ww, wh] = SPOTS.wires;
      tube(ends.plastic, [from, [to[0], Math.max(0.0008, to[1]), to[2]] as Vec3].map((middle, i): Ring => ({ at: middle, side: scale(side, 0.0006 - 0.0002 * i), up: scale(up, 0.0006 - 0.0002 * i) })), 3, [wx + ((pair * 2 + half) * ww) / 8 + 0.3, wy, ww / 8 - 0.6, wh], hold);
    }
  }
}

/** The end of a cable that was cut with pliers. */
export function cut(ends: Ends, cord: Cord): void {
  const { at, way, up, side, hold } = endOf(cord, 0);
  const first = ends.plastic.at.length;
  corner(ends.plastic, add(at, way, 0.0003), way, SPOTS.cut, 0.5, 0.5, hold);
  for (let k = 0; k < 5; k++) {
    const angle = (k / 5) * 2 * Math.PI;
    const out = add(scale(side, Math.cos(angle)), up, Math.sin(angle));
    corner(ends.plastic, add(at, out, cord.radius), way, SPOTS.cut, 0.5 + 0.5 * Math.cos(angle), 0.5 - 0.5 * Math.sin(angle), hold);
    ends.plastic.index.push(first, first + 1 + ((k + 1) % 5), first + 1 + k);
  }
}

/** A plastic tie around all cables that run through a place. */
export function tie(ends: Ends, cords: readonly Cord[], at: Vec3, reach: number, turn: number): void {
  const found = cords.flatMap((cord) => {
    const near = cord.points.reduce((best, point, i) => (Math.hypot(...subtract(point, at)) < Math.hypot(...subtract(cord.points[best]!, at)) ? i : best), 0);
    return Math.hypot(...subtract(cord.points[near]!, at)) < reach ? [{ cord, near }] : [];
  });
  if (found.length < 2) throw new Error(`there is nothing to tie together at ${at.join(", ")}`);
  const ways = found.map(({ cord: { points }, near }) => unit(subtract(points[Math.min(points.length - 1, near + 2)]!, points[Math.max(0, near - 2)]!)));
  const way = unit(ways.reduce((sum, one) => add(sum, one, dot(one, ways[0]!) < 0 ? -1 : 1), [0, 0, 0] as Vec3));
  const side = unit(cross(way, Math.abs(way[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]));
  const up = cross(side, way);
  const flat = found.map(({ cord, near }) => {
    const from = subtract(cord.points[near]!, at);
    return { x: dot(from, side), y: dot(from, up), radius: cord.radius };
  });
  const hold = found[0]!.cord.hold[found[0]!.near]!;
  // How far the bundle reaches in every direction, and where it does.
  const out = (angle: number) => Math.max(...flat.map(({ x, y, radius }) => x * Math.cos(angle) + y * Math.sin(angle) + radius)) + 0.0005;
  const place = (angle: number, along: number): Vec3 => {
    const [far, lean] = [out(angle), (out(angle + 0.05) - out(angle - 0.05)) / 0.1];
    const [x, y] = [far * Math.cos(angle) - lean * Math.sin(angle), far * Math.sin(angle) + lean * Math.cos(angle)];
    return add(add(add(at, side, x), up, y), way, along);
  };
  const SIDES = 10;
  const first = ends.plastic.at.length;
  for (let k = 0; k <= SIDES; k++) {
    const angle = turn + (k / SIDES) * 2 * Math.PI;
    const facing = add(scale(side, Math.cos(angle)), up, Math.sin(angle));
    for (const edge of [0, 1]) corner(ends.plastic, place(angle, (edge - 0.5) * 0.0036), facing, SPOTS.tie, k / SIDES, edge, hold);
    if (k > 0) {
      const [a, b, c, d] = [-2, -1, 0, 1].map((more) => first + k * 2 + more) as [number, number, number, number];
      ends.plastic.index.push(a, b, c, b, d, c);
    }
  }
  // Its lock, and the end that nobody cut off.
  const facing = add(scale(side, Math.cos(turn)), up, Math.sin(turn));
  const along = cross(way, facing);
  const middle = place(turn, 0);
  const lock = (x: number, y: number, z: number) => add(add(add(middle, along, x * 0.0027), way, y * 0.0029), facing, z * 0.0036);
  const box = [0, 1].map((z) => [lock(-1, 1, z), lock(1, 1, z), lock(-1, -1, z), lock(1, -1, z)]) as [Vec3[], Vec3[]];
  const [low, high] = box;
  plate(ends.plastic, [high[0]!, high[1]!, high[2]!, high[3]!], SPOTS.head, hold);
  for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]] as const) plate(ends.plastic, [low[a]!, low[b]!, high[a]!, high[b]!], SPOTS.head, hold);
  const tail = (t: number, edge: number) => add(add(add(middle, facing, 0.0018 + 0.03 * t), along, 0.012 * t * t), way, edge * 0.0016 * (1 - 0.4 * t));
  for (const [from, to] of [[0, 0.5], [0.5, 1]] as const) {
    plate(ends.plastic, [tail(from, -1), tail(from, 1), tail(to, -1), tail(to, 1)], SPOTS.tie, hold);
  }
}

/** Skin that swelled around a cable where one of its ends goes into the flesh. */
export function lip(ends: Ends, { points, hold, radius }: Cord, end: "start" | "end", ground: Ground, seed: number): void {
  const order = points.map((_, i) => (end === "start" ? i : points.length - 1 - i)).slice(0, 8);
  const out = order.findIndex((i) => (ground.nearest(points[i]!, 0.02)?.far ?? 1) > 0);
  const through = order[out]!;
  const rest = ground.nearest(points[through] ?? points[0]!, 0.02);
  if (!rest || out <= 0) return;
  const at = add(points[through]!, rest.facing, -rest.far);
  const side = unit(cross(rest.facing, [0.3, 0.2, 1]));
  const up = cross(side, rest.facing);
  const SIDES = 7;
  const first = ends.skin.at.length;
  ([[3.9, -0.0004, 0], [2.7, 0.0016, 0.3], [1.75, 0.0024, 0.6], [0.05, -0.0012, 1]] as const).forEach(([wide, high, v], row) => {
    for (let k = 0; k <= SIDES; k++) {
      const angle = ((k % SIDES) / SIDES) * 2 * Math.PI;
      const away = add(scale(side, Math.cos(angle)), up, Math.sin(angle));
      const uneven = 0.8 + 0.45 * noise((k % SIDES) * 0.9 + 7, seed, 67);
      const flat = add(at, away, radius * wide * (row < 3 ? uneven : 1));
      const below = ground.nearest(flat, 0.02);
      const place = below ? add(flat, below.facing, high * uneven - below.far) : add(flat, rest.facing, high);
      const facing = unit(add(scale(rest.facing, [0.9, 0.7, 0.8, 0.2][row]!), away, [0.4, 0.7, 0, -0.9][row]!));
      corner(ends.skin, place, facing, SPOTS.lip, 1 - Math.abs(1 - (k * 2) / SIDES), v, hold[through]!);
    }
  });
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < SIDES; k++) {
      const [a, b, c, d] = [0, 1, SIDES + 1, SIDES + 2].map((more) => first + row * (SIDES + 1) + k + more) as [number, number, number, number];
      ends.skin.index.push(a, c, b);
      // The last row meets in one point.
      if (row < 2) ends.skin.index.push(b, c, d);
    }
  }
}
