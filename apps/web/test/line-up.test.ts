import { expect, test } from "bun:test";
import { IT_BUILDING, type Point3 } from "@night-shift/shared/map";
import { PerspectiveCamera, Vector3 } from "three";
import { LineUpView, type Room, WHOLE_PAGE } from "../src/game/scene/line-up";

const { survivors, ghost } = IT_BUILDING.data.lineUp;
const MIDDLE = { x: 0, y: 0 };
/** Everybody who can be in a room together: one to five survivors, or up to four of them and the ghost. */
const GROUPS = [1, 2, 3, 4, 5].flatMap((count) => {
  const places = survivors.map(({ at }) => at);
  return [places.slice(0, count), [...places.slice(0, count - 1), ghost.at]];
});
/** Where feet and head of somebody are in the picture, and how far to the sides they reach. */
function seen(camera: PerspectiveCamera, [x, y, z]: Point3) {
  camera.updateMatrixWorld();
  const aside = z === ghost.at[2] ? 0.55 : 0.3;
  const at = (right: number, up: number) => new Vector3(x + right, y + up, z).project(camera);
  return { left: at(-aside, 1).x, right: at(aside, 1).x, feet: at(0, 0).y, head: at(0, 1.8).y };
}

// Beside the sheet, over it in an upright window, and in a low one.
const PAGES: readonly [name: string, aspect: number, room: Room][] = [
  ["wide", 16 / 9, { left: -0.34, right: 0.96, bottom: -0.72, top: 0.72 }],
  ["low", 960 / 540, { left: -0.24, right: 0.96, bottom: -0.7, top: 0.66 }],
  ["upright", 420 / 800, { left: -0.95, right: 0.95, bottom: -0.1, top: 0.75 }],
  ["very wide", 21 / 9, { left: -0.45, right: 0.96, bottom: -0.72, top: 0.72 }],
];
test.each(PAGES)("nobody in the line-up stands behind what is in front of the scene (%p)", (_, aspect, room) => {
  for (const people of GROUPS) {
    const camera = new PerspectiveCamera(50, aspect);
    new LineUpView(camera).update(people, room, MIDDLE, 0);
    const all = people.map((at) => seen(camera, at));
    for (const { left, right, feet, head } of all) {
      expect(left).toBeGreaterThan(room.left);
      expect(right).toBeLessThan(room.right);
      expect(feet).toBeGreaterThan(room.bottom - 1e-6);
      if (people.length === 1) expect(feet).toBeCloseTo(room.bottom, 2);
      expect(head).toBeLessThan(room.top);
    }
    // They fill either its width or its height.
    const wide = (Math.max(...all.map(({ right }) => right)) - Math.min(...all.map(({ left }) => left))) / (room.right - room.left);
    const high = (Math.max(...all.map(({ head }) => head)) - Math.min(...all.map(({ feet }) => feet))) / (room.top - room.bottom);
    expect(Math.max(wide, high)).toBeGreaterThan(0.8);
  }
});

test("the camera makes room for somebody who comes without a jump, or at once where nothing may move", () => {
  const camera = new PerspectiveCamera(50, 16 / 9);
  const view = new LineUpView(camera);
  const [one, five] = [GROUPS[0]!, GROUPS[8]!];
  const side = () => seen(camera, one[0]!).left;
  view.update(one, WHOLE_PAGE, MIDDLE, 0);
  let before = side();
  const alone = before;
  for (let i = 0; i < 240; i++) {
    view.update(five, WHOLE_PAGE, MIDDLE, 1 / 60);
    expect(Math.abs(side() - before)).toBeLessThan(0.03);
    before = side();
  }
  expect(alone - before).toBeGreaterThan(0.1);
  view.update(one, WHOLE_PAGE, undefined, 0);
  expect(side()).toBeCloseTo(alone, 1);
});

test("after the line-up the picture is as large as the page again", () => {
  const camera = new PerspectiveCamera(50, 16 / 9);
  const plain = camera.projectionMatrix.clone();
  const view = new LineUpView(camera);
  view.update(GROUPS[2]!, PAGES[0]![2], MIDDLE, 0);
  view.leave();
  camera.fov = 50;
  camera.updateProjectionMatrix();
  expect(camera.projectionMatrix.equals(plain)).toBe(true);
});
