import { isAlongX, type MapData, WALL_THICKNESS } from "@night-shift/shared/map";
import type { StainName } from "./blood-sheet";
import { FINISHES } from "./finishes";
import type { Vec3 } from "./mesh";
import { HOLES } from "./ruin";
import { OUTSIDE, randomFrom, spaceAt } from "./spaces";
import type { Stain } from "./stains";

// What rain and years did to the walls: water that runs down from the ceiling and stands on the
// floor below, and plaster that has come off the bricks. Every wall gets its share by chance.

const BRICKS: readonly (readonly [art: StainName, height: (h: number) => number])[] = [
  ["bricks", (h) => h * 0.36], ["bricksLow", () => 0.32], ["bricksHigh", (h) => h - 0.42],
];

export function damage(data: MapData): Stain[] {
  const stains: Stain[] = HOLES.map(({ x, z, floor }, i) => ({
    art: "heap", at: [(x[0] + x[1]) / 2, floor, (z[0] + z[1]) / 2], into: [0, -1, 0], up: [i % 2, 0, 1], width: x[1] - x[0] + 1.1, bare: true, age: 0, wet: 0,
  }));
  data.walls.forEach((wall, w) => {
    const { from, to, y, h, m, far = m, thick = WALL_THICKNESS, rise, open = [], dado } = wall;
    if (h < 2.5 || rise || m === "glass") return;
    const random = randomFrom(w + 211);
    const alongX = isAlongX(from, to);
    const [start, end, plane] = alongX ? [from[0], to[0], from[1]] : [from[1], to[1], from[0]];
    for (const facing of [-1, 1] as const) {
      const material = facing > 0 ? far : m;
      if (material === "glass" || FINISHES[material].layer !== "paint") continue;
      const point = (along: number, height: number, out: number): Vec3 => (alongX ? [along, height, plane + facing * out] : [plane + facing * out, height, along]);
      const into: Vec3 = alongX ? [0, 0, -facing] : [-facing, 0, 0];
      for (let along = start + 0.7 + random() * 1.6; along < end - 0.6; along += 1.5 + random() * 2.4) {
        const [kind, size, pick, flip] = [random(), 0.85 + random() * 0.5, random(), random() < 0.5];
        if (spaceAt(data, ...point(along, y + 1, 0.4)) === OUTSIDE) continue;
        if (open.some(({ at, w: width }) => Math.abs(at - along) < width / 2 + 0.6 * size)) continue;
        const on = (art: StainName, height: number, width: number, look: Partial<Stain>): Stain => ({
          art, at: point(along, height, thick / 2), into, up: [0, 1, 0], width, flip, bare: true, age: 0, depth: 0.04, ...look,
        });
        if (kind < 0.36) {
          const broad = pick < 0.45;
          const [width, ratio] = broad ? [1.6 * size, 1.9 / 1.6] : [size, 2];
          stains.push(on(broad ? "leakBroad" : "leak", y + h - (width * ratio) / 2, width, { wet: 0.25, strength: 0.7 + pick * 0.3 }));
          if (pick < 0.3 || pick > 0.8) stains.push({ art: "puddle", at: point(along, y, 0.45), into: [0, -1, 0], up: [pick, 0, 1 - pick], width: (1 + pick) * size, flip, bare: true, age: 0, wet: 1, depth: 0.04 });
        } else if (kind < 0.52 && !(dado && dado.side === facing)) {
          const [art, height] = BRICKS[Math.floor(pick * BRICKS.length)]!;
          stains.push(on(art, y + height(h), { bricks: 1.11, bricksLow: 0.78, bricksHigh: 0.63 }[art as "bricks"] * size * 1.1, { wet: 0 }));
        }
      }
    }
  });
  return stains;
}
