import { expect, test } from "bun:test";
import { IT_BUILDING } from "@night-shift/shared/map";
import { PerspectiveCamera, Vector3 } from "three";
import { keepApart, onScreen } from "../src/game/scene/on-screen";

const SIZE = { width: 1280, height: 720 };
const camera = new PerspectiveCamera(58.7, SIZE.width / SIZE.height, 0.1, 200);
/** The marks of the ways out for somebody who stands there and looks at a place. */
function marksFrom(eye: readonly [number, number, number], at: readonly [number, number, number], ids: readonly string[]) {
  camera.position.set(...eye);
  camera.lookAt(...at);
  return IT_BUILDING.data.exits.filter(({ id }) => ids.includes(id)).map(({ at: [x, y, z] }) => onScreen(camera, SIZE, new Vector3(x, y + 1.3, z)));
}
/** How many of them lie on each other. */
const covered = (marks: readonly { x: number; y: number }[]) =>
  marks.flatMap((a, i) => marks.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < 120 && Math.abs(a.y - b.y) < 70)).length;

test("marks of ways out that lie one above the other can all be read", () => {
  const north = ["exit-north", "exit-north-2", "exit-north-3"];
  for (const look of [[10.5, 6.4, 0], [10.5, 6.4, 60]] as const) {
    const marks = marksFrom([10.5, 6.4, 45], look, north);
    expect(covered(marks)).toBeGreaterThan(0);
    keepApart(marks);
    expect(covered(marks)).toBe(0);
    for (const { x, y } of marks) {
      expect(x).toBeGreaterThan(20);
      expect(x).toBeLessThan(SIZE.width - 20);
      expect(y).toBeGreaterThan(20);
      expect(y).toBeLessThan(SIZE.height - 20);
    }
  }
});

test("marks with room around them stay where they are", () => {
  const marks = marksFrom([20, 1.7, 30], [21.2, 1.3, 13.5], ["exit-main", "exit-pond", "exit-west"]);
  const before = structuredClone(marks);
  keepApart(marks);
  expect(marks).toEqual(before);
});
