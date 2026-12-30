import { expect, test } from "bun:test";
import type { Controls } from "../src/game/match/controls";
import { Errand } from "../src/game/match/errand";

const PLACE = { x: 0, y: 0, z: 0 };
const POSE = { ...PLACE, yaw: 0 };

/** When somebody stops who begins at 0. The server says at these moments that they are at it, and answers at `answers` what was asked after they began. */
function goThrough(answers: number, isOnAt: (time: number) => boolean): number {
  let time = 0;
  const errand = new Errand(PLACE, 0, 0, () => () => time >= answers);
  for (; time <= 6000; time += 10) if (errand.update(time, POSE, {} as Controls, isOnAt(time)) === "over") return time;
  return Infinity;
}

test("whoever comes back at once goes on, whatever the server still says about the last time", () => {
  for (const late of [100, 300, 700, 1500]) {
    // They are at it, or the word of that is on its way as well. Then it is over, and begins again.
    expect(goThrough(late + 60, (time) => time < late || time >= late + 60)).toBe(Infinity);
    expect(goThrough(late + 60, (time) => (time >= late - 50 && time < late) || time >= late + 60)).toBe(Infinity);
  }
});

test("whoever waits for a slow net does not give up before the server has answered", () => {
  expect(goThrough(3400, (time) => time < 900 || time >= 3400)).toBe(Infinity);
  expect(goThrough(Infinity, () => false)).toBe(Infinity);
});

test("somebody stops once the server says that it is over or that they may not", () => {
  expect(goThrough(60, (time) => time >= 60 && time < 3000)).toBe(3000);
  expect(goThrough(400, () => false)).toBe(400);
});
