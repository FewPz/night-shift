import { describe, expect, test } from "bun:test";
import { Vector3 } from "three";
import { Bursts } from "../src/game/figure/bursts";

describe("Bursts", () => {
  test("are drawn only while something is in the air", () => {
    const bursts = new Bursts();
    bursts.update(5);
    expect(bursts.mesh.visible).toBe(false);
    bursts.burst("steam", new Vector3(), new Vector3(0, 1, 0), 0, 3);
    expect(bursts.mesh.visible).toBe(true);
    bursts.update(5.9);
    expect(bursts.mesh.visible).toBe(true);
    bursts.update(7);
    expect(bursts.mesh.visible).toBe(false);
  });

  test("take the place of the oldest when there are too many", () => {
    const bursts = new Bursts();
    const begins = bursts.mesh.geometry.getAttribute("aFrom");
    for (let seconds = 1; seconds < 40; seconds++) {
      bursts.update(seconds);
      bursts.burst("cloud", new Vector3(seconds, 0, 0), new Vector3(0, 1, 0), 0, 5);
    }
    const oldest = Math.min(...Array.from({ length: begins.count }, (_, i) => begins.getW(i)));
    expect(oldest).toBeGreaterThan(15);
  });
});
