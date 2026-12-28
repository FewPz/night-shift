import { expect, test } from "bun:test";
import { ATTACK, bloodOf, CABLES, FULL_HEALTH, isInBlow, isInCables, isInSight, SIGHT, TRICK_LASTS_MS, TRICK_PAUSE_MS } from "../src";

const ghost = { x: 0, y: 0, z: 0, yaw: 0 };

test("a blow lands in front of the ghost, and not behind, beside or far away from it", () => {
  expect(isInBlow(ghost, { x: 0, y: 0, z: -1.8 })).toBe(true);
  expect(isInBlow(ghost, { x: 0.9, y: 0, z: -1.2 })).toBe(true);
  expect(isInBlow(ghost, { x: 0, y: 0, z: 1.2 })).toBe(false);
  expect(isInBlow(ghost, { x: 1.5, y: 0, z: 0 })).toBe(false);
  expect(isInBlow(ghost, { x: 0, y: 0, z: -ATTACK.reach - 0.1 })).toBe(false);
  // One floor above.
  expect(isInBlow(ghost, { x: 0, y: 4.8, z: -1 })).toBe(false);
});

test("two blows draw no blood, and the third one does", () => {
  const after = (blows: number) => bloodOf((blows * ATTACK.damage) / FULL_HEALTH.survivor);
  expect([after(0), after(1), after(2)]).toEqual([0, 0, 0]);
  expect(after(3)).toBeGreaterThan(0);
  expect(after(4)).toBeGreaterThan(after(3));
});

test("a blow follows the way that the ghost faces", () => {
  // A quarter turn to the left looks towards -x.
  expect(isInBlow({ ...ghost, yaw: Math.PI / 2 }, { x: -1.5, y: 0, z: 0 })).toBe(true);
  expect(isInBlow({ ...ghost, yaw: Math.PI / 2 }, { x: 1.5, y: 0, z: 0 })).toBe(false);
});

test("cables hit whoever is on their way, a little further beside it when they are far away", () => {
  expect(isInCables(ghost, { x: 0.4, y: 0, z: -1 })).toBe(true);
  expect(isInCables(ghost, { x: 1.2, y: 0, z: -1 })).toBe(false);
  expect(isInCables(ghost, { x: 1.2, y: 0, z: -8 })).toBe(true);
  expect(isInCables(ghost, { x: 0, y: 0, z: 1 })).toBe(false);
  expect(isInCables(ghost, { x: 0, y: 0, z: -CABLES.reach - 0.1 })).toBe(false);
  expect(isInCables(ghost, { x: 0, y: 4.8, z: -3 })).toBe(false);
  expect(isInCables({ ...ghost, yaw: Math.PI / 2 }, { x: -5, y: 0, z: 0.5 })).toBe(true);
  expect(isInCables({ ...ghost, yaw: Math.PI / 2 }, { x: 0, y: 0, z: -5 })).toBe(false);
});

test("the ghost sees what is on its screen, on its own floor, and everybody next to it", () => {
  expect(isInSight(ghost, { x: 0, y: 0, z: -SIGHT.far + 0.1 })).toBe(true);
  expect(isInSight(ghost, { x: 0, y: 0, z: -SIGHT.far - 0.1 })).toBe(false);
  expect(isInSight(ghost, { x: 8, y: 0, z: -10 })).toBe(true);
  expect(isInSight(ghost, { x: 10, y: 0, z: -5 })).toBe(false);
  expect(isInSight(ghost, { x: 0, y: 4.8, z: -5 })).toBe(false);
  expect(isInSight(ghost, { x: 0, y: 0, z: 5 })).toBe(false);
  expect(isInSight(ghost, { x: 0, y: 0, z: SIGHT.near - 0.1 })).toBe(true);
  expect(isInSight({ ...ghost, yaw: Math.PI / 2 }, { x: -5, y: 0, z: 0 })).toBe(true);
  expect(isInSight({ ...ghost, yaw: Math.PI / 2 }, { x: 5, y: 0, z: 0 })).toBe(false);
});

test("a trick is over before it can be used again", () => {
  expect(TRICK_LASTS_MS.power).toBeLessThan(TRICK_PAUSE_MS.power);
  // Also when the next throw comes soon because this one has missed.
  expect(TRICK_LASTS_MS.door).toBeLessThan(TRICK_PAUSE_MS.cables);
});
