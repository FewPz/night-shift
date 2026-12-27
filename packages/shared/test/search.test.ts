import { describe, expect, test } from "bun:test";
import { drawCheck, drawMoments, MARK_HALF, OPENING_MS, RINGS_MS, SearchRun, WAIT_MS } from "../src";

/** Every mark as early on the ring as it can be. */
const first = () => 0;
const last = () => 1;
/** When the light is in the middle of a mark. */
const middleOf = ({ check: { marks, ring } }: SearchRun, i: number) => WAIT_MS + marks[i]! * ring;

describe("when an equipment box jams", () => {
  test("three times, one after the other, and never too late", () => {
    for (const random of [first, last, Math.random, Math.random, Math.random]) {
      const moments = drawMoments("equipment", 0, 0, random);
      expect(moments).toHaveLength(3);
      const ends = moments.map((moment, i) => moment + WAIT_MS + RINGS_MS.equipment[i]!);
      expect(moments[0]).toBeGreaterThan(500);
      expect(moments[1]).toBeGreaterThan(ends[0]! + 500);
      expect(moments[2]).toBeGreaterThan(ends[1]! + 500);
      expect(ends[2]).toBeLessThan(OPENING_MS.equipment);
    }
  });

  test("at moments that nobody can know", () => {
    const early = drawMoments("equipment", 0, 0, first);
    const late = drawMoments("equipment", 0, 0, last);
    early.forEach((moment, i) => expect(late[i]! - moment).toBeGreaterThan(3000));
  });

  test("only as often as is left when somebody goes on", () => {
    const worked = 9000;
    const moments = drawMoments("equipment", worked, 1, Math.random);
    expect(moments).toHaveLength(2);
    for (const moment of moments) expect(moment).toBeGreaterThan(worked + 500);
    expect(drawMoments("equipment", worked, 3, Math.random)).toEqual([]);
  });

  test("and also then nobody knows when", () => {
    // Somebody missed the last check, and the box is almost open.
    const [early, late] = [first, last].map((random) => drawMoments("equipment", 13_000, 2, random)[0]!);
    expect(late! - early!).toBeGreaterThan(1000);
  });

  test("and another box never does", () => {
    expect(drawMoments("general", 0, 0, Math.random)).toEqual([]);
  });
});

describe("one check", () => {
  test("asks for E and then for Q", () => {
    const run = new SearchRun(drawCheck("equipment", 0, Math.random));
    expect(run.key).toBe("E");
    expect(run.press("E", middleOf(run, 0))).toBe("hit");
    expect(run.done).toBe(false);
    expect(run.key).toBe("Q");
    expect(run.press("Q", middleOf(run, 1))).toBe("hit");
    expect(run.done).toBe(true);
    expect(run.press("E", middleOf(run, 1) + 400)).toBe("nothing");
    expect(run.isLate(60_000)).toBe(false);
  });

  test("never puts two marks on top of each other, or one at the top of the ring", () => {
    for (const [e, q] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const numbers = [e!, q!];
      const { marks } = drawCheck("equipment", 0, () => numbers.shift()!);
      expect(marks[0] - MARK_HALF).toBeGreaterThan(0.1);
      expect(marks[1] - marks[0]).toBeGreaterThan(MARK_HALF * 2);
      expect(marks[1] + MARK_HALF).toBeLessThan(0.95);
    }
  });

  test("only counts a press while the light is on the mark", () => {
    const check = drawCheck("equipment", 1, first);
    const half = MARK_HALF * check.ring;
    const middle = middleOf(new SearchRun(check), 0);
    const press = (key: "E" | "Q", ms: number) => new SearchRun(check).press(key, ms);
    expect(press("E", middle - half + 1)).toBe("hit");
    expect(press("E", middle + half - 1)).toBe("hit");
    expect(press("E", middle - half - 1)).toBe("miss");
    expect(press("E", middle + half + 1)).toBe("miss");
    expect(press("Q", middle)).toBe("miss");
    // Nothing runs yet.
    expect(press("E", WAIT_MS - 1)).toBe("nothing");
  });

  test("forgives the same key twice, but not hammering on both", () => {
    const run = new SearchRun(drawCheck("equipment", 0, first));
    const middle = middleOf(run, 0);
    expect(run.press("E", middle)).toBe("hit");
    expect(run.press("E", middle + 100)).toBe("nothing");
    expect(run.press("E", middle + 400)).toBe("miss");
    expect(run.press("Q", middle + 100)).toBe("miss");
  });

  test("knows where the light is, and when it has left a mark behind", () => {
    const run = new SearchRun(drawCheck("equipment", 2, first));
    const { ring } = run.check;
    expect(run.lightAt(WAIT_MS - 100)).toBe(0);
    expect(run.lightAt(WAIT_MS + ring / 2)).toBe(0.5);
    expect(run.lightAt(60_000)).toBe(1);
    const end = middleOf(run, 0) + MARK_HALF * ring;
    expect(run.isLate(end - 1)).toBe(false);
    expect(run.isLate(end + 1)).toBe(true);
  });
});
