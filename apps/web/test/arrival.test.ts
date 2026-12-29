import { expect, test } from "bun:test";
import { COMIC_MS, INTRO_MS } from "@night-shift/shared";
import { Arrival, wayLeft } from "../src/game/scene/arrival";

test("after the comic the camera goes once around the player, never back, and rests when the match begins", () => {
  const way = Array.from({ length: 101 }, (_, i) => wayLeft(COMIC_MS + ((INTRO_MS - COMIC_MS) * i) / 100));
  expect([wayLeft(0), way[0], way.at(-1), wayLeft(INTRO_MS * 2)]).toEqual([1, 1, 0, 0]);
  const steps = way.slice(1).map((left, i) => way[i]! - left);
  for (const [i, step] of steps.entries()) {
    expect(step).toBeGreaterThan(0);
    // It never gets faster.
    expect(step).toBeLessThan((steps[i - 1] ?? 1) + 1e-9);
  }
  expect(steps.at(-1)).toBeLessThan(steps[0]! / 20);
});

test("whom a moving camera makes ill sees the place from where they stay", () => {
  const arrival = new Arrival();
  const halfway = (COMIC_MS + INTRO_MS) / 2;
  arrival.update(true, true, 1, 0);
  arrival.update(true, true, halfway, 0);
  expect([arrival.around, arrival.near, arrival.lit]).toEqual([0, 0, 1]);
  arrival.update(true, false, halfway, 0);
  expect(Math.abs(arrival.around)).toBeGreaterThan(1);
  expect(arrival.near).toBe(1);
  // Whoever is late is there soon after the match has begun.
  for (let i = 0; i < 180; i++) arrival.update(false, false, halfway, 1 / 60);
  expect([arrival.around, arrival.near, arrival.lit]).toEqual([0, 0, 0]);
});
