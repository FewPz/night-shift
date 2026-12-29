import { describe, expect, test } from "bun:test";
import { Vector3 } from "three";
import { wallsBetween } from "../src/game/boxes/sight";
import { floorAt } from "../src/game/sound/floor";
import { givesWay, leftAt, takesOf, Told } from "../src/game/sound/hearing";

const RATE = 1000;
/** Silence, and a tone from one moment to another. */
const recording = (seconds: number, ...sounds: [from: number, to: number][]) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => (sounds.some(([from, to]) => i >= from * RATE && i < to * RATE) ? (i % 2 ? 0.5 : -0.5) : 0));

describe("recordings", () => {
  test("a file is cut where it is silent, however much silence a browser puts in front", () => {
    for (const before of [0, 0.05]) {
      const takes = takesOf(recording(3, [before, before + 0.4], [before + 0.7, before + 1.5]), RATE);
      expect(takes.map(({ length }) => Math.round(length / 100))).toEqual([4, 8]);
    }
  });

  test("a short pause belongs to a sound", () => {
    expect(takesOf(recording(1, [0.1, 0.3], [0.4, 0.6]), RATE)).toHaveLength(1);
  });

  test("a sound may go on until the end of the file", () => {
    expect(takesOf(recording(1, [0.5, 1]), RATE)).toHaveLength(1);
    expect(takesOf(recording(1), RATE)).toHaveLength(0);
  });
});

describe("distance", () => {
  test("a sound gets quieter all the way, and ends where its reach does", () => {
    const left = [0, 1, 2, 5, 9, 13.9].map((distance) => leftAt(distance, 14));
    for (let i = 2; i < left.length; i++) expect(left[i]!).toBeLessThan(left[i - 1]!);
    expect(left[0]).toBe(1);
    expect(leftAt(14, 14)).toBe(0);
    expect(leftAt(200, 14)).toBe(0);
    // Whoever hardly moves is not heard at all.
    expect(leftAt(3, 0)).toBe(0);
  });
});

describe("too many at once", () => {
  const playing = [{ loud: 0.5 }, { loud: 0.1 }, { loud: 0.3 }];

  test("the faintest one gives way, but only to one that is louder", () => {
    expect(givesWay(playing, 0.01, 4)).toBe("room");
    expect(givesWay(playing, 0.2, 3)).toBe(playing[1]!);
    expect(givesWay(playing, 0.05, 3)).toBe("none");
  });
});

describe("what two of them tell", () => {
  const [box, beside] = [{ x: 1, y: 0, z: 1 }, { x: 1.4, y: 0.6, z: 1 }];

  test("a slammed box is heard once, although its lid, its page and the server all say so", () => {
    const told = new Told();
    expect(told.isNew("slam", box, 0)).toBe(true);
    expect(told.isNew("lid-shut", beside, 0.12)).toBe(false);
    expect(told.isNew("slam", box, 0.4)).toBe(false);
    expect(told.isNew("slam", { x: 9, y: 0, z: 1 }, 0.4)).toBe(true);
    expect(told.isNew("slam", box, 3)).toBe(true);
  });

  test("a lid that only falls shut may do so again soon", () => {
    const told = new Told();
    expect(told.isNew("lid-shut", box, 0)).toBe(true);
    expect(told.isNew("lid-shut", box, 0.02)).toBe(false);
    expect(told.isNew("lid-shut", box, 0.5)).toBe(true);
  });
});

describe("the building", () => {
  test("knows what somebody walks on, also on the floor above", () => {
    expect([floorAt(4, 0, 4), floorAt(4, 0, 24), floorAt(14.5, 0, 24), floorAt(30, 4.8, 40), floorAt(8, 4.8, 24)]).toEqual(["wood", "tile", "stone", "wood", "tile"]);
  });

  test("knows how many walls and floors are in between", () => {
    const here = new Vector3(8, 1.6, 24);
    expect(wallsBetween(here, new Vector3(6, 1, 25), 3)).toBe(0);
    expect(wallsBetween(here, new Vector3(8, 6.4, 24), 3)).toBeGreaterThan(0);
    expect(wallsBetween(here, new Vector3(4, 2.8, 50), 3)).toBe(3);
  });
});
