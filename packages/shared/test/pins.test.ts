import { describe, expect, test } from "bun:test";
import { asideOf, PIN, PinPace, type Shape, wayOf } from "../src";

const EYES = { x: 0, y: 1.5, z: 0 };
const box = (x: number, z: number, more: Partial<Shape> = {}): Shape => ({ x, y: 0, z, size: [1, 1, 1], ...more });

describe("what somebody looks at", () => {
  test("is where the camera looks, which goes to the north without a turn and up with a pitch", () => {
    expect(wayOf(0, 0)).toMatchObject({ x: -0, y: 0, z: -1 });
    expect(wayOf(Math.PI / 2, 0).x).toBeCloseTo(-1);
    expect(wayOf(0, Math.PI / 2).y).toBeCloseTo(1);
    const { x, y, z } = wayOf(1.1, -0.4);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1);
  });

  test("has its middle the nearer to the way, the better they look at it", () => {
    const down = -Math.atan2(1, 5);
    const straight = asideOf(EYES, wayOf(0, down), box(0, -5), 40)!;
    const beside = asideOf(EYES, wayOf(0, down), box(0.5, -5), 40)!;
    expect(straight).toBeCloseTo(0);
    expect(beside).toBeGreaterThan(0.09);
    expect(asideOf(EYES, wayOf(0, down), box(1, -5), 40)).toBeUndefined();
  });

  test("may be a little beside that when it is far away", () => {
    const at = (z: number) => asideOf(EYES, wayOf(0, 0), box(0.9, z, { y: 1, size: [0.2, 1, 0.2] }), 40);
    expect([at(-5), at(-30) !== undefined]).toEqual([undefined, true]);
  });

  test("is neither behind them, nor further away than they see, nor right around the camera", () => {
    expect(asideOf(EYES, wayOf(Math.PI, 0), box(0, -5, { y: 1 }), 40)).toBeUndefined();
    expect(asideOf(EYES, wayOf(0, 0), box(0, -5, { y: 1 }), 3)).toBeUndefined();
    expect(asideOf(EYES, wayOf(0, 0), box(0, 0, { y: 1 }), 40)).toBeUndefined();
  });

  test("can be turned", () => {
    const long = (turn: number) => asideOf(EYES, wayOf(0, 0), box(1.5, -5, { y: 1, size: [4, 1, 0.1], turn }), 40);
    expect([long(0) !== undefined, long(90)]).toEqual([true, undefined]);
  });
});

test("nobody pins more often than once a second, and five times in ten seconds", () => {
  const pace = new PinPace();
  expect([pace.trySet(0), pace.trySet(PIN.rests - 1), pace.trySet(PIN.rests)]).toEqual([true, false, true]);
  expect([2, 3, 4, 5, 6].map((seconds) => pace.trySet(seconds * 1000))).toEqual([true, true, true, false, false]);
  // What was refused does not count, so they only have to wait for the first one to be ten seconds old.
  expect([pace.trySet(PIN.within - 1), pace.trySet(PIN.within)]).toEqual([false, true]);
});
