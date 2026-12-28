import { describe, expect, test } from "bun:test";
import { takesOf } from "../src/game/sound/hearing";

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
