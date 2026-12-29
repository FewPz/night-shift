import { SIGHT, SURVIVOR_COUNT } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { expect, test } from "vitest";
import { drawSpawns } from "../src/rooms/spawns";

test("everybody begins somewhere else, too far away for the ghost to see them, and no place is rare", () => {
  const times = IT_BUILDING.data.spawns.map((spawn) => ({ spawn, ghost: 0, survivor: 0 }));
  for (let i = 0; i < 1200; i++) {
    const drawn = drawSpawns(SURVIVOR_COUNT);
    const [ghost, ...survivors] = drawn;
    expect(new Set(drawn).size).toBe(SURVIVOR_COUNT + 1);
    for (const { at } of survivors) expect(Math.hypot(...at.map((value, k) => value - ghost.at[k]!))).toBeGreaterThan(SIGHT.far);
    for (const time of times) {
      if (time.spawn === ghost) time.ghost++;
      else if (survivors.includes(time.spawn)) time.survivor++;
    }
  }
  // Each has the ghost about 100 times. Survivors come to the atrium least, because it is in the middle of the building: 200 times.
  expect(Math.min(...times.map(({ ghost }) => ghost))).toBeGreaterThan(50);
  expect(Math.min(...times.map(({ survivor }) => survivor))).toBeGreaterThan(120);
});
