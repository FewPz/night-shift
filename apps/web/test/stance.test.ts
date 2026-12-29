import { expect, test } from "bun:test";
import { IT_BUILDING } from "@night-shift/shared/map";
import { Vector3 } from "three";
import { Gait } from "../src/game/figure/gait";
import { Hand } from "../src/game/figure/hand";
import { Stance } from "../src/game/figure/stance";
import { bonesOf, FASTEST, FRAME, SIDES, watchTips } from "./bones";

test("everybody in the line-up takes another pose when they are ready, on their feet and without a jerk", async () => {
  const newBones = await bonesOf("student");
  for (const place of IT_BUILDING.data.lineUp.survivors.keys()) {
    const { group, bones } = newBones();
    const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
    const [gait, stance, fastest] = [new Gait(bones, 0), new Stance(bones, hands), watchTips()];
    const whereAre = (part: "hand" | "foot") => SIDES.map((side) => new Vector3().setFromMatrixPosition(bones[part + side]!.matrixWorld));
    let frame = 0;
    /** Where their hands are two seconds later. */
    const stand = (ready: boolean) => {
      for (const end = frame + 2 / FRAME; frame < end; frame++) {
        gait.update({ speed: 0, forward: 0, side: 0, turn: 0 }, group, undefined, frame * FRAME, FRAME);
        stance.update({ place, ready }, group.position, frame * FRAME, FRAME);
        for (const hand of Object.values(hands)) hand.update(FRAME);
        group.updateMatrixWorld(true);
        expect(fastest(bones)).toBeLessThan(FASTEST);
        // The ankle of somebody who stands is 9 cm high. For a step, one foot is lifted a little.
        const heights = whereAre("foot").map(({ y }) => y).sort();
        expect(heights[0]).toBeCloseTo(0.088, 2);
        expect(heights[1]).toBeLessThan(0.17);
      }
      return whereAre("hand");
    };
    const [waits, ready, again] = [stand(false), stand(true), stand(false)];
    const moved = (hands: Vector3[]) => Math.max(...hands.map((at, i) => at.distanceTo(waits[i]!)));
    expect(moved(ready)).toBeGreaterThan(0.1);
    expect(moved(again)).toBeLessThan(0.02);
  }
});
