import { expect, test } from "bun:test";
import { heightOf } from "../src/game/things/loose-things";

const heights = (over: number) => Array.from({ length: 300 }, (_, i) => heightOf(i / 100, over));

test("whatever is dropped comes down from the hand, and floats after that without touching the floor", () => {
  const all = heights(0);
  expect(all[0]).toBeCloseTo(0.95);
  // The largest things reach 0.22 m down from their middle, and go up and down by 0.045 m.
  expect(Math.min(...all)).toBeGreaterThan(0.265);
  for (const height of all.slice(200)) expect(height).toBeCloseTo(0.38, 2);
});

test("what is in a box waits for the lid, and then rises over its edge", () => {
  const all = heights(0.3);
  expect(all.slice(0, 60).every((height) => height === 0)).toBe(true);
  for (const height of all.slice(260)) expect(height).toBeCloseTo(0.68, 2);
});
