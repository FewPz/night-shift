import { EXITS_FOR_THE_LAST, EXITS_PER_MATCH } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { expect, test } from "vitest";
import { drawWaysOut } from "../src/rooms/ways-out";

test("chance picks the ways out of a match, every one of them often enough, and never two at the same stairs", () => {
  const times = new Map(IT_BUILDING.data.exits.map(({ id }) => [id, 0]));
  for (let i = 0; i < 1000; i++) {
    // Two open for the last one, and one more if the third server runs after all.
    const first = drawWaysOut(i % 2 ? EXITS_FOR_THE_LAST : 0);
    const drawn = [...first, ...drawWaysOut(EXITS_PER_MATCH - first.length, first)];
    expect(new Set(drawn).size).toBe(EXITS_PER_MATCH);
    const exits = drawn.map((id) => IT_BUILDING.data.exits.find((exit) => exit.id === id)!);
    expect(new Set(exits.map(({ id, stair }) => stair ?? id)).size).toBe(EXITS_PER_MATCH);
    for (const id of drawn) times.set(id, times.get(id)! + 1);
  }
  expect(Math.min(...times.values())).toBeGreaterThan(120);
});
