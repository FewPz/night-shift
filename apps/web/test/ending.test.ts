import { expect, test } from "bun:test";
import { DROPS } from "../src/game/figure/kill";
import { BURNS, burntAt, heldAt, lastsFor, type SceneName, sceneOf, takeAt, turnAt } from "../src/game/scene/ending";

const SCENES: readonly SceneName[] = ["caught", "burnt"];
const moments = (name: SceneName) => Array.from({ length: Math.round(lastsFor(name) * 60) }, (_, i) => i / 60);

test("every end has its scene, and nobody is shown who was not killed", () => {
  expect(sceneOf({ end: "all-dead", last: "skirt" })).toBe("caught");
  expect(sceneOf({ end: "all-dead" })).toBeUndefined();
  expect(sceneOf({ end: "ghost-beaten" })).toBe("burnt");
  expect(sceneOf({ end: "ghost-left" })).toBeUndefined();
});

test("the camera stays above the floor, and never jumps but from one take to the next", () => {
  for (const [name, cuts] of [["caught", 3], ["burnt", 0]] as const) {
    let [last, jumps] = [takeAt(name, 0, false).eye, 0];
    for (const now of moments(name)) {
      const { eye, aim } = takeAt(name, now, false);
      expect(eye[1]).toBeGreaterThan(0.3);
      // Not inside of the ghost.
      expect(Math.hypot(eye[0], eye[2])).toBeGreaterThan(1);
      expect(Math.hypot(eye[0] - aim[0], eye[1] - aim[1], eye[2] - aim[2])).toBeGreaterThan(1);
      if (Math.hypot(...eye.map((at, i) => at - last[i]!)) > 0.1) jumps++;
      last = eye;
    }
    expect(jumps).toBe(cuts);
  }
});

test("for whom a moving camera makes ill it stands still in every take", () => {
  for (const [name, takes] of [["caught", 4], ["burnt", 1]] as const) {
    expect(new Set(moments(name).map((now) => takeAt(name, now, true).eye.join())).size).toBe(takes);
  }
});

test("the ghost has let go of the last one before it turns, and both are over before the scene is", () => {
  const lasts = lastsFor("caught");
  const lets = moments("caught").find((now) => !heldAt(now))!;
  expect(heldAt(lets - 0.1)!.kills).toBeGreaterThan(DROPS);
  expect(turnAt(lets)).toBeCloseTo(0);
  expect(heldAt(0)!.kills).toBe(-1);
  expect(turnAt(lasts - 1)).toBe(turnAt(lasts));
  expect(Math.abs(turnAt(lasts))).toBeGreaterThan(0.3);
  expect([burntAt(0), burntAt(BURNS.to), BURNS.to < lastsFor("burnt") - 0.8]).toEqual([0, 1, true]);
});
