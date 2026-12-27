import { describe, expect, test } from "bun:test";
import { drawCheck, MARK_HALF, ROUND_MS, SEARCH_HITS, SearchRun } from "../src";

/** Every mark as early on the ring as it can be. */
const first = () => 0;
/** When the light is in the middle of a mark, in a check that begins with round 0 and waits for a second. */
const middleOf = (marks: readonly number[], i: number) => {
  const round = Math.floor(i / 2);
  return 1000 + ROUND_MS.slice(0, round).reduce((sum, ms) => sum + ms, 0) + marks[i]! * ROUND_MS[round]!;
};

describe("the check at a box", () => {
  test("asks for E and Q in turn, three rounds long", () => {
    const run = new SearchRun(drawCheck(0, 1000, Math.random));
    const keys: string[] = [];
    while (!run.done) {
      keys.push(run.key);
      expect(run.press(run.key, middleOf(run.check.marks, run.hits))).toBe("hit");
    }
    expect(keys).toEqual(["E", "Q", "E", "Q", "E", "Q"]);
    expect(run.allHits).toBe(SEARCH_HITS);
  });

  test("never puts two marks on top of each other, or one at the top of the ring", () => {
    for (const edge of [0, 1]) {
      // One mark as late as it can be, and the next one as early.
      let i = edge;
      const { marks } = drawCheck(0, 0, () => (i++ % 2 === 0 ? 1 : 0));
      const ends = marks.flatMap((middle, n) => [n >> 1, middle - MARK_HALF, middle + MARK_HALF]);
      for (let n = 0; n < marks.length; n += 2) {
        expect(marks[n]! - MARK_HALF).toBeGreaterThan(0.1);
        expect(marks[n + 1]! - marks[n]!).toBeGreaterThan(MARK_HALF * 2);
        expect(marks[n + 1]! + MARK_HALF).toBeLessThan(0.95);
      }
      expect(ends).toHaveLength(SEARCH_HITS * 3);
    }
  });

  test("only counts a press while the light is on the mark", () => {
    const check = drawCheck(0, 1000, first);
    const half = MARK_HALF * ROUND_MS[0];
    const middle = middleOf(check.marks, 0);
    const press = (key: "E" | "Q", ms: number) => new SearchRun(check).press(key, ms);
    expect(press("E", middle - half + 1)).toBe("hit");
    expect(press("E", middle + half - 1)).toBe("hit");
    expect(press("E", middle - half - 1)).toBe("miss");
    expect(press("E", middle + half + 1)).toBe("miss");
    expect(press("Q", middle)).toBe("miss");
    // Nothing runs yet.
    expect(press("E", 999)).toBe("nothing");
  });

  test("forgives the same key twice, but not hammering on both", () => {
    const run = new SearchRun(drawCheck(0, 1000, first));
    const middle = middleOf(run.check.marks, 0);
    expect(run.press("E", middle)).toBe("hit");
    expect(run.press("E", middle + 100)).toBe("nothing");
    expect(run.press("E", middle + 400)).toBe("miss");
    expect(run.press("Q", middle + 100)).toBe("miss");
  });

  test("knows when a mark was left behind", () => {
    const run = new SearchRun(drawCheck(0, 1000, first));
    const end = middleOf(run.check.marks, 0) + MARK_HALF * ROUND_MS[0];
    expect(run.isLate(end - 1)).toBe(false);
    expect(run.isLate(end + 1)).toBe(true);
  });

  test("goes on with the round in which somebody missed", () => {
    const check = drawCheck(2, 500, first);
    expect(check.marks).toHaveLength(2);
    const run = new SearchRun(check);
    expect(run.allHits).toBe(4);
    expect(run.lightAt(400)).toEqual({ round: 2, turn: 0 });
    expect(run.lightAt(500 + ROUND_MS[2] / 2)).toEqual({ round: 2, turn: 0.5 });
    expect(run.lightAt(9000)).toEqual({ round: 2, turn: 1 });
    expect(run.press("E", 500 + check.marks[0]! * ROUND_MS[2])).toBe("hit");
  });
});
