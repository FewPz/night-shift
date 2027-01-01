import { expect, test } from "bun:test";
import { FOOTPRINTS, type Shape } from "@night-shift/shared/map";
import { footprints } from "../src/game/building/furniture/footprints";

/** All numbers of a shape, in order. */
const numbers = ({ variants, odd = [] }: Shape) =>
  [...variants, ...odd.map(({ parts }) => parts)].flatMap((parts) => parts.flatMap(({ top, corners }) => [top, ...corners.flat()]));

test("people walk into the furniture as it is drawn now", () => {
  const drawn = footprints();
  // If this fails, run `bun run footprints`.
  expect(Object.keys(FOOTPRINTS)).toEqual(Object.keys(drawn));
  for (const [kind, shape] of Object.entries(drawn)) {
    const [now, stored] = [numbers(shape), numbers(FOOTPRINTS[kind as keyof typeof FOOTPRINTS]!)];
    expect([kind, stored.length]).toEqual([kind, now.length]);
    expect([kind, Math.max(...now.map((value, i) => Math.abs(value - stored[i]!))) < 0.002]).toEqual([kind, true]);
  }
});
