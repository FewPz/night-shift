import { expect, test } from "bun:test";
import { exitAt, IT_BUILDING } from "@night-shift/shared/map";
import { placeAtExit } from "../src/game/match/way-out";

const { exits } = IT_BUILDING.data;

test("whoever pushes a way out open stands right in front of it, looks at it, and is near enough for the server", () => {
  for (const { id, at: [x, y, z] } of exits) {
    for (const [right, back] of [[0, 0], [1.2, 0.4], [-1.2, 0.9]] as const) {
      const { place, facing } = placeAtExit(id, { x: x + right, y, z: z + back });
      expect(exitAt(IT_BUILDING.data, place)?.id).toBe(id);
      // Both doors are in walls that go from west to east.
      expect(Math.abs(place.x - x)).toBeLessThan(1.2);
      const ahead = { x: place.x - Math.sin(facing), y, z: place.z - Math.cos(facing) };
      expect(Math.abs(ahead.z - z)).toBeGreaterThan(Math.abs(place.z - z));
    }
  }
});
