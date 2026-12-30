import { describe, expect, test } from "bun:test";
import { IT_BUILDING, type Point3, roomAt } from "@night-shift/shared/map";
import { Vector3 } from "three";
import { LampSparks } from "../src/game/particles/lamp-sparks";
import { ceilingOver, DRAUGHTS, fallOf, GROWS, GUSTS, landed, LEAKS, SWARMS } from "../src/game/particles/places";

const { data } = IT_BUILDING;
const floorUnder = ([x, y, z]: Point3) =>
  Math.max(...data.slabs.filter((slab) => x > slab.x[0] && x < slab.x[1] && z > slab.z[0] && z < slab.z[1] && slab.top <= y + 0.05).map(({ top }) => top));

describe("where it drips", () => {
  test("drops come from below a ceiling, and land in a room that somebody can walk into", () => {
    expect(LEAKS.length).toBeGreaterThan(40);
    for (const { from: [x, y, z], floor } of LEAKS) {
      const where = `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
      expect(y - floor, where).toBeGreaterThan(0.1);
      expect(ceilingOver(data, [x, floor, z]), where).toBeGreaterThan(y - 0.35);
      const room = roomAt(data, { x, y: floor, z });
      expect(Math.abs((room?.y ?? 100) - floor), where).toBeLessThan(1.3);
    }
  });

  test("there is blood on every pool that never dries, and water in every storey", () => {
    expect(LEAKS.filter(({ blood }) => blood).length).toBeGreaterThan(4);
    for (const storey of [0, 1.2, 4.8, 8.7]) expect(LEAKS.some(({ blood, floor }) => !blood && Math.abs(floor - storey) < 1), `${storey}`).toBe(true);
  });

  test("one drop lands after the other, each of them after it has grown and fallen", () => {
    for (const leak of LEAKS) {
      const first = GROWS + fallOf(leak) - leak.ahead;
      expect(landed(leak, first - 0.01)).toBe(-1);
      expect(landed(leak, first + 0.01)).toBe(0);
      expect(landed(leak, first + leak.every * 7 + 0.01)).toBe(7);
    }
  });
});

test("flies are over something in a room", () => {
  for (const { at } of SWARMS) {
    expect(at[1] - floorUnder(at)).toBeGreaterThanOrEqual(0);
    expect(at[1] - floorUnder(at)).toBeLessThan(0.8);
    expect(roomAt(data, { x: at[0], y: at[1], z: at[2] })).toBeDefined();
  }
});

test("paper lies on a floor wherever a draught leaves it", () => {
  for (const { x, z, floor } of DRAUGHTS) {
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      const [px, pz] = [x[0] + ((x[1] - x[0]) * i) / 6, z[0] + ((z[1] - z[0]) * j) / 6];
      expect(floorUnder([px, floor, pz]), `${px} ${floor} ${pz}`).toBeCloseTo(floor, 2);
    }
  }
});

test("leaves stay outside", () => {
  for (const { low, high } of GUSTS) {
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      const [x, z] = [low[0] + ((high[0] - low[0]) * i) / 8, low[2] + ((high[2] - low[2]) * j) / 8];
      const inside = data.rooms.some((room) => x > room.x[0] && x < room.x[1] && z > room.z[0] && z < room.z[1] && low[1] < ceilingOver(data, [x, room.y, z]) + 0.3);
      // The glass front is round, and its room is not.
      expect(inside && !(x > 12 && z < 12.2), `${x} ${z}`).toBe(false);
    }
  }
});

test("sparks fall when a lamp comes back, and never so often that it flashes", () => {
  let light = 1;
  const sparks = new LampSparks({ failing: [0, 1, 2].map((i) => ({ at: [i * 2, 3, 0], facing: [0, -1, 0], focus: 1, strength: 1, zone: 1, low: [0, 0, 0], high: [0, 0, 0] })), burning: () => light });
  const eye = new Vector3(0, 1.6, 0);
  const begun: number[] = [];
  let flying = 0;
  for (let i = 0; i < 60 * 60; i++) {
    // Off and on again, three times a second.
    light = Math.floor(i / 10) % 2;
    sparks.update(i / 60, eye);
    const now = sparks.group.children.filter(({ visible }) => visible).length;
    if (now > flying) begun.push(i / 60);
    flying = now;
  }
  expect(begun.length).toBeGreaterThan(10);
  for (const [i, at] of begun.slice(1).entries()) expect(at - begun[i]!).toBeGreaterThan(1);
  // Nobody is near.
  const far = new LampSparks({ failing: [{ at: [0, 3, 0], facing: [0, -1, 0], focus: 1, strength: 1, zone: 1, low: [0, 0, 0], high: [0, 0, 0] }], burning: () => light });
  for (let i = 0; i < 600; i++) {
    light = Math.floor(i / 10) % 2;
    far.update(i / 60, new Vector3(40, 1.6, 0));
  }
  expect(far.group.children.some(({ visible }) => visible)).toBe(false);
});
