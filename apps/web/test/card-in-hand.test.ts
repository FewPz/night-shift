import { expect, test } from "bun:test";
import { Line3, Quaternion, Vector3 } from "three";
import { CardInHand } from "../src/game/figure/card-in-hand";
import { Gait } from "../src/game/figure/gait";
import { Hand } from "../src/game/figure/hand";
import { bonesOf, FASTEST, FRAME, SIDES, watchTips } from "./bones";

const newStudent = await bonesOf("student");

/** Somebody who walks with the card of a friend. They look to the north. */
function carrier(speed: number) {
  const { group, bones } = newStudent();
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const [hand, gait] = [new CardInHand(bones, hands), new Gait(bones as never, 0)];
  const [at, turn] = [new Vector3(), new Quaternion()];
  let time = 0;
  /** Lets time go by, and says how far the tip of a finger has moved at most in one frame, as the body sees it. */
  const pass = (seconds: number, carries: boolean, shows = false, see: () => void = () => undefined): number => {
    const tips = watchTips();
    let most = 0;
    for (const end = time + seconds; time < end; time += FRAME) {
      group.position.z -= speed * FRAME;
      gait.update({ speed, forward: speed, side: 0, turn: 0 }, group, undefined, time, FRAME);
      hand.update(carries, shows, FRAME);
      for (const side of SIDES) hands[side].update(FRAME);
      group.updateMatrixWorld(true);
      hand.read(group, at, turn);
      most = tips(bones);
      see();
    }
    return most - speed * FRAME;
  };
  const placeOf = (name: string) => new Vector3().setFromMatrixPosition(bones[name]!.matrixWorld);
  return { gait, pass, at, turn, placeOf };
}

test("the card is between the fingers, in front of the chest, and faces whoever looks at them, also at a run and when they sneak", () => {
  for (const [speed, low] of [[0, false], [3.3, false], [5.5, false], [1.2, true]] as const) {
    const { gait, pass, at, turn, placeOf } = carrier(speed);
    gait.crouches = low;
    pass(1, true);
    pass(1, true, false, () => {
      expect(at.distanceTo(placeOf("handR"))).toBeLessThan(0.2);
      const near = new Line3(placeOf("hips"), placeOf("neck")).closestPointToPoint(at, true, new Vector3());
      expect(near.distanceTo(at)).toBeGreaterThan(0.2);
      expect(at.z).toBeLessThan(near.z - 0.1);
      expect(Math.abs(new Vector3(0, 0, 1).applyQuaternion(turn).z)).toBeGreaterThan(0.9);
    });
  }
});

test("they hold it out to a screen, and nothing jerks when they lift, show or lower it", () => {
  const { pass, at, placeOf } = carrier(0);
  const ahead = () => placeOf("chest").z - at.z;
  pass(0.5, false);
  expect(pass(1, true)).toBeLessThan(FASTEST);
  const carried = ahead();
  expect(pass(1, true, true)).toBeLessThan(FASTEST);
  expect(ahead()).toBeGreaterThan(carried + 0.1);
  expect(pass(1, false)).toBeLessThan(FASTEST);
  expect(placeOf("handR").y).toBeLessThan(placeOf("chest").y - 0.25);
});
