import { describe, expect, test } from "bun:test";
import { gateAt, GATES, IT_BUILDING, liftAt, storeyOf } from "../src/map";

const { exits } = IT_BUILDING.data;

describe("the gates that survivors can close to the ghost", () => {
  test("are fourteen different ones, with at least three on every floor", () => {
    expect(new Set(GATES.map(({ id }) => id)).size).toBe(14);
    const floors = [0, 1, 2, 3].map((storey) => GATES.filter(({ y }) => storeyOf(y) === storey).length);
    expect(floors).toEqual([3, 3, 4, 4]);
  });

  test("keep away from lifts, ways out and each other", () => {
    const bad = GATES.filter((gate) =>
      liftAt(IT_BUILDING.data, gate) !== undefined ||
      exits.some(({ at }) => Math.hypot(at[0] - gate.x, at[2] - gate.z) < 4 && Math.abs(at[1] - gate.y) < 1) ||
      GATES.some((other) => other !== gate && Math.hypot(other.x - gate.x, other.z - gate.z) < 5 && Math.abs(other.y - gate.y) < 1));
    expect(bad.map(({ id }) => id)).toEqual([]);
  });

  test("belong to whoever stands at them, on the same floor only", () => {
    for (const gate of GATES) {
      const [aheadX, aheadZ] = gate.alongX ? [0, 1.2] : [1.2, 0];
      const { x, y, z } = gate;
      expect(gateAt(GATES, { x: x + aheadX, y, z: z + aheadZ })?.id).toBe(gate.id);
      expect(gateAt(GATES, { x: x - aheadX, y, z: z - aheadZ })?.id).toBe(gate.id);
      expect(gateAt(GATES, { x: x + 2 * aheadX, y, z: z + 2 * aheadZ })).toBeUndefined();
      expect(gateAt(GATES, { x, y: y + 3.6, z })?.id).not.toBe(gate.id);
    }
  });
});
