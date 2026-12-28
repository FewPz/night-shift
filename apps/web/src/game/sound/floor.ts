import { IT_BUILDING } from "@night-shift/shared/map";

export type Floor = "tile" | "stone" | "wood";

interface Ground {
  x: readonly [number, number];
  z: readonly [number, number];
  floor: Floor;
  /** How high it is there. */
  at: (x: number, z: number) => number;
}

/** Feet are at most so far above what they stand on. */
const ABOVE = 0.35;
/** Narrower than this it is only a line in another floor. */
const NARROW = 1;

const floorOf = (material: string): Floor => (/plank/i.test(material) ? "wood" : /tile$|mat$/i.test(material) ? "tile" : "stone");

const { slabs, ramps, marks } = IT_BUILDING.data;
/** What lies on something else comes after it. */
const grounds: readonly Ground[] = [
  ...slabs.map(({ x, z, top, m }) => ({ x, z, floor: floorOf(m), at: () => top })),
  ...ramps.map(({ x, z, y: [low, high], up, m }) => {
    const [from, to] = up === "east" || up === "west" ? x : z;
    const isBack = up === "west" || up === "north";
    return {
      x, z, floor: floorOf(m),
      at: (atX: number, atZ: number) => {
        const share = ((up === "east" || up === "west" ? atX : atZ) - from) / (to - from);
        return low + (high - low) * (isBack ? 1 - share : share);
      },
    };
  }),
  ...marks.filter(({ x, z, repeat }) => !repeat && Math.min(x[1] - x[0], z[1] - z[0]) > NARROW).map(({ x, z, y, m }) => ({ x, z, floor: floorOf(m), at: () => y })),
];

/** What somebody walks on at a place. */
export function floorAt(x: number, y: number, z: number): Floor {
  let [floor, highest]: [Floor, number] = ["stone", Number.NEGATIVE_INFINITY];
  for (const ground of grounds) {
    if (x < ground.x[0] || x > ground.x[1] || z < ground.z[0] || z > ground.z[1]) continue;
    const at = ground.at(x, z);
    if (at <= y + ABOVE && at >= highest) [floor, highest] = [ground.floor, at];
  }
  return floor;
}
