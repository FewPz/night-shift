import { expect, test } from "bun:test";
import { type Item, ITEMS } from "@night-shift/shared";
import { type Bone, Group, Line3, Quaternion, Vector3 } from "three";
import { Gait } from "../src/game/figure/gait";
import { Hand } from "../src/game/figure/hand";
import { InHand } from "../src/game/figure/in-hand";
import type { ThingKind, ThingView } from "../src/game/things/thing-view";
import { bonesOf, FASTEST, FRAME, SIDES, watchTips } from "./bones";

const student = await bonesOf("student");

/** Somebody who carries something, and walks or runs or sneaks. */
function carrier(item: Item, speed = 0) {
  const { group, bones } = student();
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const views: { kind: ThingKind; group: Group }[] = [];
  const make = (kind: ThingKind) => {
    const view = { group: new Group(), fork: new Group(), open: () => undefined, bite: () => undefined, shine: () => undefined };
    view.group.add(view.fork);
    views.push({ kind, group: view.group });
    return view as unknown as ThingView;
  };
  const hand = Object.assign(new InHand(bones, hands, make, undefined), { carries: item as Item | "" });
  const gait = new Gait(bones as never, 0);
  let time = 0;
  /** Lets time go by, and says how far the tip of a finger has moved at most in one frame, as the body sees it. */
  const pass = (seconds: number, free = true, see: () => void = () => undefined): number => {
    const tips = watchTips();
    let most = 0;
    for (const end = time + seconds; time < end; time += FRAME) {
      group.position.z -= speed * FRAME;
      gait.update({ speed, forward: speed, side: 0, turn: 0 }, group, undefined, time, FRAME);
      hand.update(free, group, time, FRAME);
      for (const side of SIDES) hands[side].update(FRAME);
      group.updateMatrixWorld(true);
      most = tips(bones);
      see();
    }
    return most - speed * FRAME;
  };
  const seen = () => views.filter(({ group }) => group.visible);
  return { bones, gait, group, hand, pass, seen };
}
const placeOf = (bone: Bone) => new Vector3().setFromMatrixPosition(bone.matrixWorld);

test("whatever somebody carries is in their right hand, and beside their body and legs, however they move", () => {
  for (const item of ITEMS) {
    for (const [speed, low] of [[0, false], [2.3, false], [4.6, false], [1.2, true]] as const) {
      const { bones, gait, hand, pass, seen } = carrier(item, speed);
      gait.crouches = low;
      pass(1);
      pass(1, true, () => {
        expect([hand.held, seen().map(({ kind }) => kind)]).toEqual([item, [item]]);
        const at = seen()[0]!.group.getWorldPosition(new Vector3());
        expect(at.distanceTo(placeOf(bones["handR"]!))).toBeLessThan(item === "keyboard" || item === "mouse" ? 0.4 : 0.2);
        for (const [from, to, thick] of [["legR", "kneeR", 0.08], ["kneeR", "footR", 0.06], ["hips", "chest", 0.14], ["chest", "neck", 0.15]] as const) {
          const near = new Line3(placeOf(bones[from]!), placeOf(bones[to]!)).closestPointToPoint(at, true, new Vector3());
          expect(near.distanceTo(at)).toBeGreaterThan(thick + 0.03);
        }
      });
    }
  }
}, 30_000);

test("cups stay upright at a run, and when somebody sneaks", () => {
  for (const item of ["noodles", "coffee"] as const) {
    for (const [speed, low] of [[4.6, false], [1.2, true]] as const) {
      const { gait, pass, seen } = carrier(item, speed);
      gait.crouches = low;
      pass(1);
      pass(1.5, true, () => {
        const up = new Vector3(0, 1, 0).applyQuaternion(seen()[0]!.group.getWorldQuaternion(new Quaternion()));
        expect(up.y).toBeGreaterThan(0.99);
      });
    }
  }
});

test("the arm that carries something swings less than the other one", () => {
  const { bones, group, pass } = carrier("duster", 2.3);
  pass(1);
  const [ways, body] = [{ L: [] as number[], R: [] as number[] }, new Vector3()];
  pass(2, true, () => {
    for (const side of SIDES) ways[side].push(placeOf(bones[`hand${side}`]!).z - group.getWorldPosition(body).z);
  });
  const [left, right] = SIDES.map((side) => Math.max(...ways[side]) - Math.min(...ways[side])) as [number, number];
  expect(right).toBeGreaterThan(0.02);
  expect(right).toBeLessThan(0.6 * left);
});

test("it is not in the hand of somebody who needs both, and back there after that", () => {
  const { hand, pass, seen } = carrier("keyboard");
  pass(1);
  expect(pass(0.5, false)).toBeLessThan(FASTEST);
  expect([hand.held, seen().length]).toEqual(["", 0]);
  expect(pass(0.7)).toBeLessThan(FASTEST);
  expect([hand.held, seen().length]).toEqual(["keyboard", 1]);
});

test("a weapon is still there after a blow, and gone after the last one, but not before that is over", () => {
  for (const item of ["duster", "keycaps", "keyboard", "mouse"] as const) {
    const { hand, pass, seen } = carrier(item);
    pass(1);
    hand.use(item);
    pass(0.2);
    expect(seen().length).toBe(1);
    pass(1.3);
    expect([hand.held, seen().length]).toEqual([item, 1]);
    hand.use(item);
    pass(0.1);
    // The server has heard of it.
    hand.carries = "";
    pass(0.1);
    expect([hand.held, seen().length]).toEqual([item, 1]);
    pass(1.3);
    expect([hand.held, seen().length]).toEqual(["", 0]);
  }
});

test("somebody who swaps has the new one in their hand, and nothing jumps", () => {
  const { hand, pass, seen } = carrier("coffee");
  pass(1);
  hand.carries = "mouse";
  expect(pass(1)).toBeLessThan(FASTEST);
  expect([hand.held, seen().map(({ kind }) => kind)]).toEqual(["mouse", ["mouse"]]);
});
