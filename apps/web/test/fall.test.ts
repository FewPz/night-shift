import { expect, test } from "bun:test";
import { Vector3 } from "three";
import { Fall } from "../src/game/figure/fall";
import { Gait } from "../src/game/figure/gait";
import { bonesOf, FASTEST, FRAME, SIDES, watchTips } from "./bones";

const newStudent = await bonesOf("student");
const STILL = { speed: 0, forward: 0, side: 0, turn: 0 };

test("whoever comes out of a screen crawls with both arms ahead of their head, above the floor, and gets up without a jerk", () => {
  const { group, bones } = newStudent();
  const [gait, fall] = [new Gait(bones as never, 0), new Fall(bones)];
  const at = (name: string) => new Vector3().setFromMatrixPosition(bones[name]!.matrixWorld);
  let time = 0;
  const pass = (seconds: number, life: "up" | "dead", see: () => void = () => undefined): number => {
    const tips = watchTips();
    let most = 0;
    for (const end = time + seconds; time < end; time += FRAME) {
      gait.update(STILL, group, undefined, time, FRAME);
      fall.update(life, undefined, time, FRAME);
      group.updateMatrixWorld(true);
      most = tips(bones);
      see();
    }
    return most;
  };
  pass(0.5, "up");
  fall.crawls = true;
  pass(0.5, "dead");
  const reach = { L: new Set<string>(), R: new Set<string>() };
  pass(2, "dead", () => {
    const head = at("head");
    for (const side of SIDES) {
      const hand = at(`hand${side}`);
      expect(hand.z).toBeLessThan(head.z);
      reach[side].add(hand.z.toFixed(2));
    }
    expect(head.y).toBeGreaterThan(0.1);
    expect(head.y).toBeLessThan(0.7);
    for (const name of Object.keys(bones)) expect(at(name).y).toBeGreaterThan(-0.02);
  });
  // Each of their arms pulls.
  for (const side of SIDES) expect(reach[side].size).toBeGreaterThan(3);
  fall.crawls = false;
  expect(pass(1.5, "up")).toBeLessThan(FASTEST);
  expect(at("head").y).toBeGreaterThan(1.3);
});
