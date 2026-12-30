import { describe, expect, test } from "bun:test";
import { IT_BUILDING } from "@night-shift/shared/map";
import { Box3, Matrix4, Vector3 } from "three";
import { buildBuilding } from "../src/game/building/build";
import { fall, stillFalls } from "../src/game/building/loose-chain";

const { exits } = IT_BUILDING.data;
const chains = buildBuilding(IT_BUILDING).meshes.filter(({ chain }) => chain !== undefined);
/** The corners of a chain, and the box around them. */
const cornersOf = (position: Float32Array) => Array.from({ length: position.length / 3 }, (_, i) => new Vector3().fromArray(position, i * 3));

describe("the chains of the ways out", () => {
  test("there is one at every door, beside the place where somebody pushes it open", () => {
    expect(chains.map(({ chain }) => chain).sort()).toEqual(exits.map((_, i) => i));
    for (const { chain, position } of chains) {
      const { at: [x, y, z] } = exits[chain!]!;
      const { min, max } = new Box3().setFromPoints(cornersOf(position));
      expect(Math.hypot((min.x + max.x) / 2 - x, (min.z + max.z) / 2 - z)).toBeLessThan(1.3);
      expect(min.y - y).toBeGreaterThan(0.6);
      expect(max.y - y).toBeLessThan(1.25);
    }
  });

  test("falls onto the floor in front of its door, and lies flat there", () => {
    for (const { chain, position } of chains) {
      const inside = new Vector3(...exits[chain!]!.at);
      const corners = cornersOf(position);
      const hangs = new Box3().setFromPoints(corners);
      const boxAt = (since: number) => new Box3().setFromPoints(corners.map((corner) => corner.clone().applyMatrix4(fall(new Matrix4(), hangs, inside.y, inside, since))));
      // At first nothing has moved, and it never goes through the floor.
      expect(boxAt(0).min.distanceTo(hangs.min)).toBeLessThan(1e-6);
      const heights = Array.from({ length: 21 }, (_, i) => boxAt(i / 20).max.y);
      expect(heights).toEqual([...heights].sort((a, b) => b - a));
      for (let since = 0; since <= 1; since += 0.05) expect(boxAt(since).min.y - inside.y).toBeGreaterThan(-1e-6);
      const lies = boxAt(1);
      expect(stillFalls(1)).toBe(false);
      expect(boxAt(5).max.y).toBeCloseTo(lies.max.y, 6);
      expect(lies.max.y - inside.y).toBeLessThan(0.05);
      const [from, to] = [hangs, lies].map((box) => box.getCenter(new Vector3()).setY(inside.y).distanceTo(inside));
      expect(to!).toBeLessThan(from!);
    }
  });
});
