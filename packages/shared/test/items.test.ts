import { expect, test } from "bun:test";
import { damageTo, type Fire, FULL_HEALTH, isBehindFire, isInBlow, isOfUse, isWeapon, ITEMS, scoreOf, SCORES, usesOf, WEAPONS } from "../src";

test("the ghost takes one, ten, fifty or a hundred percent, but always something", () => {
  expect([0, 1, 2, 3, 4].map((running) => damageTo(100, running))).toEqual([1, 10, 50, 100, 100]);
  expect(damageTo(5, 0)).toBe(1);
  expect(damageTo(15, 2)).toBe(8);
});

test("half of the items hit the ghost, each in its own reach and in front of whoever uses it", () => {
  expect(ITEMS.filter(isWeapon)).toEqual(["duster", "keycaps", "keyboard", "mouse"]);
  const from = { x: 0, y: 0, z: 0, yaw: 0 };
  for (const weapon of Object.values(WEAPONS)) {
    expect(isInBlow(from, { x: 0, y: 0, z: -weapon.reach + 0.1 }, weapon)).toBe(true);
    expect(isInBlow(from, { x: 0, y: 0, z: -weapon.reach - 0.1 }, weapon)).toBe(false);
    expect(isInBlow(from, { x: 0, y: 0, z: 1.5 }, weapon)).toBe(false);
  }
});

test("a weapon can be used three times with a rest after each, and everything else once", () => {
  expect(ITEMS.map(usesOf)).toEqual([3, 3, 3, 3, 1, 1, 1, 1]);
  expect(Object.entries(WEAPONS).map(([item, { damage, rests }]) => [item, damage, rests])).toEqual([["duster", 15, 10], ["keycaps", 5, 12], ["keyboard", 10, 8], ["mouse", 20, 6]]);
  // What is sprayed or thrown is used up by missing as well.
  expect(ITEMS.filter((item) => isWeapon(item) && WEAPONS[item].lasts)).toEqual(["keyboard", "mouse"]);
});

test("nobody eats who is not hurt", () => {
  expect(isOfUse("noodles", FULL_HEALTH.survivor)).toBe(false);
  expect(isOfUse("noodles", 75)).toBe(true);
  expect(isOfUse("coffee", FULL_HEALTH.survivor)).toBe(true);
});

test("a fire is between two places on its two sides, as far as it goes and on its floor", () => {
  // Along x, two metres to each side.
  const fire: Fire = { x: 0, y: 0, z: 0, alongX: 1, alongZ: 0, half: 2 };
  const at = (x: number, z: number, y = 0) => ({ x, y, z });
  expect(isBehindFire(fire, at(0, -1), at(0, 1))).toBe(true);
  expect(isBehindFire(fire, at(1, 1), at(1.5, -1))).toBe(true);
  expect(isBehindFire(fire, at(0, -1), at(1, -2))).toBe(false);
  expect(isBehindFire(fire, at(3, -1), at(3, 1))).toBe(false);
  expect(isBehindFire(fire, at(0, -1, 4.8), at(0, 1, 4.8))).toBe(false);
  // Whoever has just laid it stands in the middle of it.
  expect(isBehindFire(fire, at(0, -1), at(0, 0))).toBe(true);
  const turned: Fire = { ...fire, alongX: 0, alongZ: 1 };
  expect(isBehindFire(turned, at(-1, 0), at(1, 0))).toBe(true);
  expect(isBehindFire(turned, at(0.5, -1), at(1, 1))).toBe(false);
});

test("getting out is worth a little, beating the ghost a lot, and the ghost gets something for everybody who died", () => {
  const all = (["up", "down", "dead", "escaped"] as const).map((life) => ({ role: "survivor" as const, life }));
  const ghost = { role: "ghost" as const, life: "up" as const };
  const everybody = [...all, ghost];
  expect(all.map((one) => scoreOf(one, "ghost-beaten", everybody))).toEqual([SCORES.victory, SCORES.victory, 0, SCORES.escape]);
  expect(all.map((one) => scoreOf(one, "escaped", everybody))).toEqual([0, 0, 0, SCORES.escape]);
  expect(all.map((one) => scoreOf(one, "time-up", everybody))).toEqual([0, 0, 0, SCORES.escape]);
  expect(scoreOf(ghost, "all-dead", everybody)).toBe(SCORES.kill);
  expect(scoreOf(ghost, "ghost-left", everybody)).toBe(0);
  // Whoever was brought back has died all the same, and can still win.
  const back = { ...all[0]!, returned: true };
  expect(scoreOf(ghost, "all-dead", [...everybody, back])).toBe(2 * SCORES.kill);
  expect(scoreOf(ghost, "all-dead", [{ ...back, life: "dead" }, ghost])).toBe(2 * SCORES.kill);
  expect(scoreOf(back, "ghost-beaten", [...everybody, back])).toBe(SCORES.victory);
  expect(SCORES.victory).toBeGreaterThan(SCORES.escape * 3);
});
