import { expect, test } from "bun:test";
import { PerspectiveCamera, Vector3 } from "three";
import { Hand, PLACE, TALL } from "../src/game/menu/shot";

const MIDDLE = { x: 0, y: 0 };
/** Where feet and head of whoever stands there are in the picture, from -1 to 1. */
function seen(camera: PerspectiveCamera) {
  camera.updateMatrixWorld();
  const [feet, head] = [0, TALL].map((up) => new Vector3(PLACE[0], PLACE[1] + up, PLACE[2]).project(camera));
  return { feet: feet!, head: head! };
}
function handFor(aspect: number) {
  const camera = new PerspectiveCamera(50, aspect);
  return { camera, hand: new Hand(camera) };
}

test.each([16 / 9, 4 / 3, 21 / 9])("beside a sheet somebody stands on the right with head and feet (%p)", (aspect) => {
  const { camera, hand } = handFor(aspect);
  hand.update(0, 0, MIDDLE, true, true);
  const { feet, head } = seen(camera);
  expect(head.y).toBeLessThan(0.65);
  expect(feet.y).toBeGreaterThan(-0.9);
  expect(head.y - feet.y).toBeCloseTo(1.32, 1);
  for (const { x } of [feet, head]) expect(Math.abs(x - 0.46)).toBeLessThan(0.05);
});

test.each([420 / 800, 3 / 4, 1])("on an upright page they stand above it, in the middle (%p)", (aspect) => {
  const { camera, hand } = handFor(aspect);
  hand.update(0, 0, MIDDLE, true, true);
  const { feet, head } = seen(camera);
  // The sheet begins at 42 % of the height, and its tabs are in front of that.
  expect(feet.y).toBeGreaterThan(0.1);
  expect(head.y).toBeLessThan(0.9);
  for (const { x } of [feet, head]) expect(Math.abs(x)).toBeLessThan(0.05);
});

test("the camera walks there without a jump, and back to the picture of the launch page", () => {
  const { camera, hand } = handFor(16 / 9);
  hand.update(0, 0, MIDDLE);
  const [home, fov] = [camera.position.clone(), camera.fov];
  let before = home.clone();
  let fastest = 0;
  const walk = (beside: boolean, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      hand.update(0, 1 / 60, MIDDLE, beside);
      fastest = Math.max(fastest, camera.position.distanceTo(before));
      before = camera.position.clone();
    }
  };
  walk(true, 0.7);
  // Somebody changes their mind on the way.
  walk(false, 0.2);
  walk(true, 2);
  expect(camera.position.distanceTo(home)).toBeGreaterThan(1.5);
  walk(false, 2);
  expect(camera.position.distanceTo(home)).toBeLessThan(1e-6);
  expect(camera.fov).toBeCloseTo(fov, 6);
  expect(fastest).toBeLessThan(0.06);
});

test("where nothing may move, the camera is there at once", () => {
  const { camera, hand } = handFor(16 / 9);
  hand.update(0, 0, MIDDLE, true, true);
  const there = camera.position.clone();
  hand.update(0, 0, MIDDLE, false, true);
  hand.update(0, 0, MIDDLE, true, true);
  expect(camera.position.distanceTo(there)).toBe(0);
});
