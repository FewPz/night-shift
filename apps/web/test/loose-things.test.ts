import { expect, test } from "bun:test";
import { heightOf } from "../src/game/things/loose-things";

test("whatever is dropped comes down from the hand, hops once, and lies still after that", () => {
  const heights = Array.from({ length: 200 }, (_, i) => heightOf(i / 100));
  expect(heights[0]).toBeCloseTo(0.8);
  expect(Math.min(...heights)).toBe(0);
  const lands = heights.findIndex((height) => height < 0.05);
  const hop = Math.max(...heights.slice(lands));
  expect(hop).toBeGreaterThan(0.04);
  expect(hop).toBeLessThan(0.1);
  expect(heights.slice(70).every((height) => height === 0)).toBe(true);
});
