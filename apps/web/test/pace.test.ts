import { expect, test } from "bun:test";
import { LEAST, Pace } from "../src/game/pace";

/** A screen that shows 60 pictures a second, and a card that needs so many milliseconds for a full one. */
function play(pace: Pace, seconds: number, full: number, options: { processor?: number; told?: boolean } = {}) {
  const { processor = 4, told = true } = options;
  const changes: number[] = [];
  let time = 0;
  while (time < seconds * 1000) {
    const cost = 1.5 + full * pace.share ** 2;
    const interval = Math.ceil(Math.max(cost, processor) / 16.7 - 1e-6) * 16.7;
    if (told) pace.cost(cost);
    if (pace.picture(interval)) changes.push(pace.share);
    time += interval;
  }
  return changes;
}

test("a strong card keeps the full resolution", () => {
  const pace = new Pace();
  expect(play(pace, 60, 8)).toEqual([]);
  expect(pace.share).toBe(1);
});

test("a weak card gets as many pixels as it can draw in time", () => {
  const pace = new Pace();
  const changes = play(pace, 30, 30);
  expect(1.5 + 30 * pace.share ** 2).toBeLessThan(16.7);
  expect(pace.share).toBeGreaterThan(0.6);
  // It gets there soon, and does not go up and down.
  expect(changes.length).toBeLessThan(6);
});

test("it never gets blurrier than the least", () => {
  const pace = new Pace();
  play(pace, 30, 400);
  expect(pace.share).toBe(LEAST);
});

test("a slow processor does not cost any sharpness", () => {
  const pace = new Pace();
  expect(play(pace, 30, 8, { processor: 40 })).toEqual([]);
});

test("it works without a card that tells how long it takes", () => {
  const pace = new Pace();
  play(pace, 30, 30, { told: false });
  expect(1.5 + 30 * pace.share ** 2).toBeLessThan(16.7);
});

test("the picture gets sharp again when there is less to draw", () => {
  const pace = new Pace(0.5);
  play(pace, 90, 6);
  expect(pace.share).toBe(1);
});

test("what was too slow is not tried again all the time", () => {
  const pace = new Pace();
  play(pace, 30, 30);
  expect(play(pace, 60, 30, { told: false }).length).toBeLessThan(3);
});

test("a pause says nothing about the card", () => {
  const pace = new Pace();
  for (let i = 0; i < 200; i++) expect(pace.picture(i % 20 === 0 ? 900 : 16.7)).toBe(false);
  expect(pace.share).toBe(1);
});
