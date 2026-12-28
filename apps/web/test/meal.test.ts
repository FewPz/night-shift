import { expect, test } from "bun:test";
import { DOING_MS } from "@night-shift/shared";
import { type Bone, Group, Vector3 } from "three";
import { Hand } from "../src/game/figure/hand";
import { InHand } from "../src/game/figure/in-hand";
import { type Cue, listen } from "../src/game/sound/cues";
import type { ThingView } from "../src/game/things/thing-view";
import { bonesOf, FASTEST, FINGERS, FRAME, SIDES } from "./bones";

const [student, items] = [await bonesOf("student"), await bonesOf("items")];
type Meal = "noodles" | "coffee";

/** What somebody looks at: places in the world, in metres. */
interface Seen {
  time: number;
  lips: Vector3;
  nose: Vector3;
  chin: Vector3;
  /** The end of the fork or of the straw, and the front of the rim of the cup. */
  end: Vector3;
  rim: Vector3;
  bones: Record<string, Bone>;
}
/** Somebody eats or drinks, and gives up after so many seconds. */
function have(meal: Meal, see: (seen: Seen) => void, gives = DOING_MS.eats / 1000): void {
  const { group, bones } = student();
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const { [meal]: thing, fork } = items().bones as Record<Meal | "fork", Bone>;
  const view = { group: new Group().add(thing), fork, open: () => undefined, bite: () => undefined, shine: () => undefined };
  thing.position.set(0, 0, 0);
  const hand = new InHand(bones, hands, () => view as unknown as ThingView, undefined);
  if (meal === "coffee") hand.use("coffee");
  for (let time = 0; time < 4; time += FRAME) {
    if (meal === "noodles") Object.assign(hand, { eats: time < gives, carries: time < DOING_MS.eats / 1000 ? "noodles" : "" });
    for (const bone of Object.values(bones)) bone.quaternion.identity();
    hand.update(true, group, FRAME);
    for (const side of SIDES) hands[side].update(FRAME);
    group.updateMatrixWorld(true);
    const [lips, nose, chin] = ([[0, -0.001, -0.099], [0, 0.029, -0.116], [0, -0.04, -0.09]] as const).map((at) => bones["head"]!.localToWorld(new Vector3(...at))) as [Vector3, Vector3, Vector3];
    const end = meal === "noodles" ? fork.localToWorld(new Vector3(0, 0, -0.1)) : thing.localToWorld(new Vector3(-0.013, 0.205, -0.016));
    see({ time, lips, nose, chin, end, rim: thing.localToWorld(new Vector3(0, meal === "noodles" ? 0.104 : 0.143, 0.045)), bones });
  }
}

for (const [meal, times] of [["noodles", 3], ["coffee", 1]] as const) {
  test(`${meal} get to the mouth, past the nose and below the chin`, () => {
    let [comes, isThere] = [0, false];
    have(meal, ({ lips, nose, chin, end, rim }) => {
      const now = end.distanceTo(lips) < 0.015;
      if (now && !isThere) comes++;
      isThere = now;
      expect(end.distanceTo(nose)).toBeGreaterThan(0.03);
      expect(chin.y - rim.y).toBeGreaterThan(0.01);
    });
    expect(comes).toBe(times);
  });

  test(`hands never jump with ${meal}, whenever somebody gives up`, () => {
    for (const gives of meal === "noodles" ? [0.1, 0.4, 0.7, 1, 1.4, 1.9, 2.5, 3] : [3]) {
      const before = new Map<string, Vector3>();
      have(meal, ({ bones }) => {
        for (const name of SIDES.flatMap((side) => FINGERS.map((finger) => `${finger}3${side}`))) {
          const now = bones[name]!.getWorldPosition(new Vector3());
          expect(before.get(name)?.distanceTo(now) ?? 0).toBeLessThan(FASTEST);
          before.set(name, now);
        }
      }, gives);
    }
  });
}

test("everybody hears three bites and three sips", () => {
  const heard: Partial<Record<Cue, number>> = {};
  const stop = listen((cue) => (heard[cue] = (heard[cue] ?? 0) + 1));
  have("noodles", () => undefined);
  have("coffee", () => undefined);
  stop();
  expect(heard).toEqual({ slurp: 3, sip: 3, swallow: 6 });
});
