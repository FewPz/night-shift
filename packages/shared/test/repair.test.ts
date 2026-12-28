import { describe, expect, test } from "bun:test";
import { ARROWS, COMMAND_MS, CommandRun, drawCommand, drawPause, isCommandKey, type RepairCommand } from "../src";

/** Many commands, as they are drawn when so many racks run. */
const many = (running: number, easy = false) => Array.from({ length: 300 }, () => drawCommand(running, easy, Math.random));
const lengths = (commands: readonly RepairCommand[]) => commands.map(({ text }) => text.length);

/** Types all of it, with so many milliseconds between two keys. Returns what came of every key. */
function type(run: CommandRun, first: number, between: number): string[] {
  return [...run.command.text].map((key, i) => run.press(key, first + i * between));
}
const runOf = (text: string) => new CommandRun({ text, hidden: [] });

describe("commands", () => {
  test("only have keys that are on every keyboard", () => {
    for (const running of [0, 1, 2, 3]) {
      for (const { text } of many(running)) expect(text).toMatch(/^[a-z]+$/);
      for (const { text } of many(running, true)) expect([...text].every((key) => (ARROWS as readonly string[]).includes(key))).toBe(true);
    }
  });

  test("are short for the first rack and longer for the second one", () => {
    for (const easy of [false, true]) {
      const [first, second] = [lengths(many(0, easy)), lengths(many(1, easy))];
      expect([Math.min(...first), Math.max(...first)]).toEqual([3, 4]);
      expect(Math.min(...second)).toBe(5);
      expect(Math.max(...second)).toBeLessThanOrEqual(7);
    }
  });

  test("have hidden keys for the third rack, but never the first one", () => {
    for (const easy of [false, true]) {
      for (const running of [0, 1]) expect(many(running, easy).every(({ hidden }) => hidden.length === 0)).toBe(true);
      for (const { text, hidden } of many(2, easy)) {
        expect(new Set(hidden).size).toBe(2);
        expect(Math.min(...hidden)).toBeGreaterThan(0);
        expect(Math.max(...hidden)).toBeLessThan(text.length);
      }
    }
  });

  test("come every six to ten seconds", () => {
    expect([drawPause(() => 0), drawPause(() => 1)]).toEqual([6000, 10_000]);
  });

  test("can be drawn with any chance", () => {
    for (const chance of [0, 1]) for (const running of [0, 1, 2, 3]) for (const easy of [false, true]) {
      const { text, hidden } = drawCommand(running, easy, () => chance);
      expect(text.length).toBeGreaterThan(2);
      expect(hidden.every((place) => text[place] !== undefined)).toBe(true);
    }
  });
});

describe("typing a command", () => {
  test("is done after its last key", () => {
    const run = runOf("sudo");
    expect(type(run, 800, 300)).toEqual(["hit", "hit", "hit", "hit"]);
    expect([run.done, run.fast]).toEqual([true, false]);
    expect([run.press("x", 2000), run.isLate(9000)]).toEqual(["nothing", false]);
  });

  test("is very fast when there is hardly any time between the keys, also for a long one", () => {
    for (const text of ["ssh", "reboot", "restart"]) {
      const [quick, slow] = [runOf(text), runOf(text)];
      type(quick, 600, 180);
      type(slow, 800, 300);
      expect([text, quick.fast, slow.fast]).toEqual([text, true, false]);
    }
  });

  test("is over with the first wrong key", () => {
    const run = runOf("ping");
    expect(run.press("p", 700)).toBe("hit");
    expect(run.press("o", 1000)).toBe("miss");
  });

  test("is over when the time is up", () => {
    const run = runOf("ping");
    run.press("p", 700);
    expect([run.isLate(COMMAND_MS), run.isLate(COMMAND_MS + 1)]).toEqual([false, true]);
    expect(run.press("i", COMMAND_MS + 1)).toBe("miss");
  });

  test("forgives a key that was meant for something else, and a finger that slipped", () => {
    const run = runOf("ping");
    expect(run.press("w", 100)).toBe("nothing");
    expect(run.press("p", 700)).toBe("hit");
    expect(run.press("p", 800)).toBe("nothing");
    expect(run.press("p", 1000)).toBe("miss");
    // Two of the same in a row are typed like all others.
    expect(type(runOf("ssh"), 700, 90)).toEqual(["hit", "hit", "hit"]);
  });
});

test("only single keys are keys", () => {
  for (const key of ["a", "z", "↑", "→"]) expect(isCommandKey(key)).toBe(true);
  for (const key of ["A", "ab", "", " ", "é", "ก", 3, null, undefined, {}, ["a"]]) expect(isCommandKey(key)).toBe(false);
});
