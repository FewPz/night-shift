import { SERVER_TICK_RATE } from "@night-shift/shared";
import { describe, expect, test } from "vitest";
import { InputBudget } from "../src/rooms/input-budget";

const TICK = 1000 / SERVER_TICK_RATE;

/** How many of so many steps somebody may take now. */
function spend(budget: InputBudget, wanted: number): number {
  let taken = 0;
  while (taken < wanted && budget.trySpend()) taken++;
  return taken;
}

describe("the steps of a player", () => {
  test("never come faster than time passes, however many are sent", () => {
    const budget = new InputBudget();
    let taken = 0;
    for (let i = 0; i < 300; i++) {
      budget.startTick(1000 + i * TICK);
      taken += spend(budget, 50);
    }
    expect(taken).toBeLessThanOrEqual(301);
    expect(taken).toBeGreaterThanOrEqual(299);
  });

  test("can be saved up for a third of a second, and no longer", () => {
    const budget = new InputBudget();
    for (let i = 0; i < 90; i++) budget.startTick(1000 + i * TICK);
    expect(spend(budget, 50)).toBe(SERVER_TICK_RATE / 3);
  });

  test("do not wait for ever after the server has stopped for a second", () => {
    const budget = new InputBudget();
    let waiting = 0;
    const tick = (now: number, sent: number) => {
      waiting += sent;
      budget.startTick(now);
      waiting -= spend(budget, waiting);
    };
    for (let i = 0; i < 30; i++) tick(1000 + i * TICK, 1);
    expect(waiting).toBe(0);
    const back = 1000 + 29 * TICK + 1000;
    // It makes up for five ticks at once, and leaves out the others.
    tick(back, 30);
    for (let i = 0; i < 4; i++) tick(back, 0);
    expect(waiting).toBeLessThanOrEqual(1);
    for (let i = 1; i < 30; i++) tick(back + i * TICK, 1);
    expect(waiting).toBe(0);
  });
});
