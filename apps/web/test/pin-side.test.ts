import { expect, test } from "bun:test";
import { PerspectiveCamera, Vector3 } from "three";
import { onScreen } from "../src/game/scene/on-screen";
import { sideOf } from "../src/game/scene/pin-side";

const SIZE = { width: 1920, height: 1080 };
const pin = (x: number, y = 400) => ({ x, y, way: undefined, isInView: true });

test("words are to the right of their circle as long as they have room there", () => {
  expect([sideOf(pin(900), [], SIZE.width), sideOf(pin(1700), [], SIZE.width)]).toEqual(["right", "left"]);
});

test("words make way for the name of a friend, and do not jump to and fro", () => {
  expect(sideOf(pin(900), [{ x: 1050, y: 380 }], SIZE.width)).toBe("left");
  expect(sideOf(pin(900), [{ x: 1050, y: 600 }], SIZE.width)).toBe("right");
  // It is a little too far up to be in their way, but was not in the last picture.
  const near = [{ x: 1050, y: 320 }];
  expect([sideOf(pin(900), near, SIZE.width), sideOf(pin(900), near, SIZE.width, "left")]).toEqual(["right", "left"]);
  // Nothing is better on the other side if there is a name as well.
  expect(sideOf(pin(900), [{ x: 1050, y: 380 }, { x: 750, y: 380 }], SIZE.width)).toBe("right");
});

test("only a place that is not on the screen loses its words, also if its mark is above the feet of the player", () => {
  const camera = new PerspectiveCamera(58.7, SIZE.width / SIZE.height, 0.1, 200);
  camera.position.set(0, 1.5, 0);
  camera.lookAt(0, 1.5, -1);
  const side = (x: number, y: number, z: number) => sideOf(onScreen(camera, SIZE, new Vector3(x, y, z)), [], SIZE.width);
  expect([side(0, 1.5, -5), side(0, 0.3, -2.5), side(20, 1.5, -5), side(0, 1.5, 5)]).toEqual(["right", "right", "edge", "edge"]);
});
