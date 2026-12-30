import { IT_BUILDING, type MapData, places } from "@night-shift/shared/map";
import { damage } from "../building/damage";
import type { Vec3 } from "../building/mesh";
import { HOLES } from "../building/ruin";
import { randomFrom } from "../building/spaces";

// Where it drips in the building, where flies are, and where paper and leaves blow around.

/** Drops that come loose somewhere, one after the other. */
export interface Leak {
  from: Vec3;
  /** Height of what they land on. */
  floor: number;
  blood: boolean;
  /** Seconds between two of them, and how many seconds the first one is ahead of the clock. */
  every: number;
  ahead: number;
  /** Metres around the place in which they come down. */
  apart: number;
  /** They fall into something that stands there already, and make rings in it. */
  rings: boolean;
}

/** Seconds in which a drop grows before it falls, and in which nothing is left of it on the floor. */
export const [GROWS, SPLASHES] = [1.1, 0.7];
export const FALLS = 9.8;
export const fallOf = ({ from, floor }: Pick<Leak, "from" | "floor">): number => Math.sqrt((2 * (from[1] - floor)) / FALLS);
/** How many drops have landed since the clock began. */
export const landed = (leak: Leak, clock: number): number => Math.floor((clock + leak.ahead - GROWS - fallOf(leak)) / leak.every);

/** The lowest ceiling over a place where somebody can stand. */
export function ceilingOver({ slabs }: Pick<MapData, "slabs">, [x, y, z]: Vec3): number {
  let lowest = Number.POSITIVE_INFINITY;
  for (const { x: xs, z: zs, top, thick } of slabs) {
    if (x > xs[0] && x < xs[1] && z > zs[0] && z < zs[1] && top - thick > y + 1) lowest = Math.min(lowest, top - thick);
  }
  return lowest;
}

/** Somebody bled here, and it goes on: onto the pools of the story, and out of the ceiling in front of the lifts. */
const BLEEDS: readonly (readonly [from: Vec3, floor: number, every: number, apart: number])[] = [
  [[15.1, 4.47, 19.35], 0, 0.8, 0.28],
  // Over the edge of the balcony.
  [[17.18, 4.42, 17.1], 0, 0.55, 0.5],
  [[15.55, 4.47, 25.6], 0, 1.7, 0.14],
  [[13.4, 8.38, 28.2], 4.8, 0.7, 0.42],
  [[15.6, 8.38, 25.75], 4.8, 2.1, 0.16],
  [[3.35, 11.94, 40.35], 8.7, 0.9, 0.3],
];

export function leaksOf(data: MapData): Leak[] {
  const random = randomFrom(77);
  const between = (least: number, most: number) => least + (most - least) * random();
  const leak = (from: Vec3, floor: number, every: number, apart: number, more: Partial<Leak> = {}): Leak => ({ from, floor, every, ahead: random() * 50, apart, blood: false, rings: true, ...more });
  // Every other tap is not shut any more.
  const taps = data.fixtures.filter(({ kind }) => kind === "basin").flatMap((row) => places(row).filter((_, i) => i % 2 === 0).map(([x, y, z]) => {
    const turn = ((row.turn ?? 0) * Math.PI) / 180;
    return leak([x - 0.06 * Math.sin(turn), y + 0.972, z - 0.06 * Math.cos(turn)], y + 0.82, between(2.4, 5), 0, { rings: false });
  }));
  // Rain comes through the roof, along the walls and where the ceiling came down.
  const walls = damage(data).filter(({ art }) => art === "puddle").filter((_, i) => i % 3 !== 2)
    .map(({ at }) => leak([at[0], ceilingOver(data, at) - 0.02, at[2]], at[1], between(1.4, 4.5), 0.12));
  const holes = HOLES.flatMap(({ x, z, y, floor }) => Array.from({ length: 3 }, () => leak([between(...x), y + 0.05, between(...z)], floor + 0.05, between(0.9, 3), 0.1, { rings: false })));
  const bleeds = BLEEDS.map(([from, floor, every, apart]) => leak(from, floor, every, apart, { blood: true }));
  return [...taps, ...walls, ...holes, ...bleeds];
}
export const LEAKS: readonly Leak[] = leaksOf(IT_BUILDING.data);

/** What draws flies: the middle of the swarm, and height and radius of the room that it takes up. */
export interface Swarm {
  at: Vec3;
  high: number;
  wide: number;
  count: number;
}
export function swarmsOf(data: MapData): Swarm[] {
  const over = (at: Vec3, count: number, wide = 0.5, high = 0.7): Swarm => ({ at, count, wide, high });
  return [
    ...data.fixtures.filter(({ kind }) => kind === "bin").flatMap(places).map(([x, y, z]) => over([x, y + 0.62, z], 7, 0.32, 0.45)),
    // On what lies in front of the lifts, on the sofa, where somebody was dragged to, and in the toilets.
    over([15.1, 0.02, 19.35], 14), over([15.7, 0.02, 25.6], 9), over([25.2, 0.42, 20], 9, 0.4), over([15.7, 4.82, 25.7], 10), over([13.5, 8.72, 28.4], 9),
    over([3.35, 8.72, 40.35], 14), over([19.4, 8.72, 55.9], 9), over([10.5, 8.72, 1.4], 7),
  ];
}
export const SWARMS: readonly Swarm[] = swarmsOf(IT_BUILDING.data);

/** Where loose sheets lie, until a draught takes them somewhere else in there. They rise so many metres on the way. */
export interface Draught {
  x: readonly [number, number];
  z: readonly [number, number];
  floor: number;
  rises: number;
  count: number;
}
export const DRAUGHTS: readonly Draught[] = [
  // The hall behind the glass, and in front of its lifts.
  { x: [18.6, 24.6], z: [15.4, 24.6], floor: 0, rises: 2.6, count: 7 },
  { x: [12.6, 17], z: [26.4, 29.4], floor: 0, rises: 0.9, count: 2 },
  { x: [9.5, 11.4], z: [3, 13], floor: 0, rises: 0.8, count: 3 },
  { x: [10, 12.2], z: [31.2, 41.5], floor: 1.2, rises: 1.3, count: 4 },
  { x: [9.6, 11.4], z: [15, 24], floor: 4.8, rises: 0.9, count: 3 },
  { x: [9.6, 11.4], z: [34, 47], floor: 4.8, rises: 0.9, count: 4 },
  { x: [22.5, 24.5], z: [36, 52], floor: 4.8, rises: 0.9, count: 3 },
  { x: [9.6, 11.4], z: [3, 13], floor: 8.7, rises: 0.9, count: 3 },
  { x: [9.6, 11.4], z: [16, 27], floor: 8.7, rises: 0.9, count: 3 },
  { x: [9.6, 11.4], z: [36, 50], floor: 8.7, rises: 1, count: 4 },
  { x: [22.5, 24.5], z: [19, 40], floor: 8.7, rises: 1, count: 4 },
];

/** Where leaves are blown past the windows: boxes outside of the building, from corner to corner. */
export interface Gust {
  low: Vec3;
  high: Vec3;
  count: number;
}
export const GUSTS: readonly Gust[] = [
  // In front of the glass, on both sides of the corner.
  { low: [13, 0, 1], high: [33, 8, 11], count: 110 },
  { low: [34.6, 0, 11], high: [44, 9, 33], count: 90 },
  // Along the labs, over the roof of the auditorium, and past the rooms on the other side.
  { low: [-8, 0, 36], high: [-0.5, 12, 57.5], count: 90 },
  { low: [-8, 6.6, 1], high: [-0.5, 12.5, 34], count: 70 },
  { low: [34.6, 1, 33], high: [42, 12, 58], count: 80 },
];
