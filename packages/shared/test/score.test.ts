import { expect, test } from "bun:test";
import { type Deed, hasWon, KINDS, MOST_OF_A_KIND, NO_PARTS, partsOf, SCORES, sumOf } from "../src";

const did = (deeds: Partial<Record<Deed, number>>) => new Map(Object.entries(deeds) as [Deed, number][]);

test("everything that somebody does counts for one kind of their side", () => {
  expect(partsOf("survivor", did({ plugs: 2, repairs: 0.5, delays: 31.4, opens: 3, strikes: 1, cards: 1 }))).toEqual([40, 31, 25, 10]);
  expect(partsOf("ghost", did({ chases: 60, blows: 5, kills: 2, catches: 1, spoils: 1 }))).toEqual([30, 50, 12, 20]);
  // Nobody has something of the other side.
  expect(partsOf("ghost", did({ escapes: 1, opens: 9 }))).toEqual(NO_PARTS);
  const kinds = Object.values(KINDS).flat();
  expect(new Set(kinds).size).toBe(8);
  for (const kind of kinds) expect([kind, Object.values(SCORES).some((score) => score.kind === kind)]).toEqual([kind, true]);
});

test("no kind is worth more than 100, and all of them 400", () => {
  const lots = did(Object.fromEntries(Object.keys(SCORES).map((deed) => [deed, 1000])));
  for (const role of ["survivor", "ghost"] as const) expect(sumOf(partsOf(role, lots))).toBe(4 * MOST_OF_A_KIND);
  expect(partsOf("survivor", did({ repairs: -3 }))).toEqual(NO_PARTS);
});

test("a good night of the ghost is worth 60 to 80 of each kind", () => {
  const good = partsOf("ghost", did({ chases: 120, blows: 14, kills: 3, catches: 3, pullOuts: 1, darkens: 1, dives: 1, spoils: 3.5 }));
  for (const part of good) {
    expect(part).toBeGreaterThanOrEqual(60);
    expect(part).toBeLessThanOrEqual(80);
  }
});

test("whoever is out has won, and with the ghost beaten whoever is still there, and the ghost with anybody whom it has killed", () => {
  const survivor = (life: "up" | "dead" | "escaped") => ({ role: "survivor" as const, life, parts: NO_PARTS });
  const all = [survivor("up"), survivor("dead"), survivor("escaped")];
  expect(all.map((one) => hasWon(one, "ghost-beaten"))).toEqual([true, false, true]);
  for (const end of ["escaped", "time-up"] as const) expect(all.map((one) => hasWon(one, end))).toEqual([false, false, true]);
  const ghost = (kills: number) => ({ role: "ghost" as const, life: "up" as const, parts: partsOf("ghost", did({ kills, blows: 3 })) });
  expect([hasWon(ghost(0), "time-up"), hasWon(ghost(1), "escaped"), hasWon(ghost(1), "ghost-left")]).toEqual([false, true, false]);
});
