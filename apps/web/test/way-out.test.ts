import { expect, test } from "bun:test";
import { exitAt, IT_BUILDING } from "@night-shift/shared/map";
import { ontoDoor, placeAtExit } from "../src/game/match/way-out";

const { exits } = IT_BUILDING.data;

test("whoever pushes a way out open stands right in front of it, looks at it, and is near enough for the server", () => {
  for (const { id, at: [x, y, z] } of exits) {
    for (const [right, back] of [[0, 0], [1.2, 0.4], [-1.2, 0.9]] as const) {
      const { place, facing } = placeAtExit(id, { x: x + right, y, z: z + back });
      expect(exitAt(IT_BUILDING.data, place)?.id).toBe(id);
      // They look straight at the wall that the door is in, away from the place where the map has the way out.
      const [aheadX, aheadZ] = [-Math.sin(facing), -Math.cos(facing)];
      expect(Math.max(Math.abs(aheadX), Math.abs(aheadZ))).toBeCloseTo(1);
      const beside = (place.x - x) * aheadZ - (place.z - z) * aheadX;
      expect(Math.abs(beside)).toBeLessThan(1.2);
      expect((place.x - x) * aheadX + (place.z - z) * aheadZ).toBeGreaterThan(-0.05);
    }
  }
});

test("their palms get onto the leaves of that door, which are close to where the arms bring them", () => {
  for (const { id, at: [x, y, z] } of exits) {
    for (const right of [0, 0.8, -1.2]) {
      const { place, facing } = placeAtExit(id, { x: x + right, y, z: z + right });
      const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
      for (const aside of [-0.19, 0.19]) {
        const palm = { x: place.x + aside * cos - 0.6 * sin, y: y + 1.24, z: place.z - aside * sin - 0.6 * cos };
        const before = { ...palm };
        ontoDoor(palm);
        expect(Math.hypot(palm.x - before.x, palm.z - before.z)).toBeLessThan(0.12);
        // Never beyond the middle of the wall by more than half a door is thick.
        expect((palm.x - (place.x - 0.65 * sin)) * sin + (palm.z - (place.z - 0.65 * cos)) * cos).toBeWithin(-0.05, 0.06);
      }
    }
  }
});
