import { expect, test } from "bun:test";
import { DROPS } from "../src/game/figure/kill";
import { BURNS, burntAt, DARK, doorAt, FLED, heldAt, lastsFor, litAt, outAt, runnerAt, type SceneName, sceneOf, shareAt, standsAt, takeAt, tonightAt, turnAt } from "../src/game/scene/ending";
import { SCENE_LASTS } from "../src/game/sound/pieces";

const SCENES: readonly SceneName[] = ["caught", "burnt", "fled", "dark"];
const moments = (name: SceneName) => Array.from({ length: Math.round(lastsFor(name) * 60) }, (_, i) => i / 60);

test("every end has its scene, and nobody is shown who was not killed", () => {
  expect(sceneOf({ end: "all-dead", last: "skirt" })).toBe("caught");
  expect(sceneOf({ end: "all-dead" })).toBeUndefined();
  expect(sceneOf({ end: "ghost-beaten" })).toBe("burnt");
  expect(sceneOf({ end: "escaped", last: "trousers" })).toBe("fled");
  expect(sceneOf({ end: "time-up" })).toBe("dark");
  expect(sceneOf({ end: "ghost-left" })).toBeUndefined();
});

test("the camera stays above the floor, and never jumps but from one take to the next", () => {
  for (const [name, cuts] of [["caught", 3], ["burnt", 0], ["fled", 1], ["dark", 0]] as const) {
    let [last, jumps] = [takeAt(name, 0, false).eye, 0];
    for (const now of moments(name)) {
      const { eye, aim } = takeAt(name, now, false);
      expect(eye[1]).toBeGreaterThan(0.3);
      // Not inside of anybody.
      const who = name === "fled" ? runnerAt(now) : name === "dark" ? standsAt(now) : 0;
      expect(Math.hypot(eye[0], eye[2] - who)).toBeGreaterThan(name === "fled" ? 0.7 : 1);
      expect(Math.hypot(eye[0] - aim[0], eye[1] - aim[1], eye[2] - aim[2])).toBeGreaterThan(1);
      if (Math.hypot(...eye.map((at, i) => at - last[i]!)) > 0.1) jumps++;
      last = eye;
    }
    expect(jumps).toBe(cuts);
  }
});

test("for whom a moving camera makes ill it stands still in every take", () => {
  for (const [name, takes] of [["caught", 4], ["burnt", 1], ["fled", 2], ["dark", 1]] as const) {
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

test("whoever gets out runs through an open door, and it shuts behind them", () => {
  const goes = moments("fled").find((now) => runnerAt(now) <= 0)!;
  expect(goes).toBeLessThan(FLED.out);
  expect(FLED.out - goes).toBeLessThan(0.15);
  expect([doorAt(0), doorAt(goes), doorAt(lastsFor("fled") - 0.8)]).toEqual([0, 1, 0]);
  // They only ever come nearer, but for the cut.
  const back = moments("fled").filter((now) => runnerAt(now + 1 / 60) > runnerAt(now));
  expect(back.length).toBe(1);
});

test("the ghost is nearer after every lamp that goes out, and moves only while nobody sees it", () => {
  let [last, comes] = [standsAt(0), 0];
  for (const now of moments("dark")) {
    const at = standsAt(now);
    if (at !== last) {
      expect(at).toBeLessThan(last);
      expect(shareAt("dark", now)).toBe(0);
      comes++;
    }
    last = at;
  }
  expect([comes, last]).toEqual([DARK.lamps.length, DARK.comes]);
  expect(outAt(DARK.eyes)).toBe(DARK.lamps.length);
  expect(tonightAt("dark", DARK.eyes)).toEqual({ rooms: 0, sky: 0, dawn: 0 });
});

test("no lamp flashes more than three times in any second", () => {
  const comesOn = moments("dark").filter((now) => litAt(now) > 0.5 && litAt(now - 1 / 60) <= 0.5);
  for (const from of comesOn) expect(comesOn.filter((now) => now >= from && now < from + 1).length).toBeLessThanOrEqual(3);
});

test("the music knows how long every scene is", () => {
  for (const name of SCENES) expect(SCENE_LASTS[name]).toBe(lastsFor(name));
});
