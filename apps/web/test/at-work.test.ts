import { expect, test } from "bun:test";
import type { RackNeed } from "@night-shift/shared";
import { placesAtRack } from "@night-shift/shared/map";
import { Group, Quaternion, Vector3 } from "three";
import { AtWork, KNEELING, newHold, STANDING, type Workable } from "../src/game/figure/at-work";
import type { Side } from "../src/game/figure/feet";
import { Hand, TOUCHES } from "../src/game/figure/hand";
import { OnFriend } from "../src/game/figure/palms";
import { AtDrives } from "../src/game/racks/at-drives";
import { AtKeys } from "../src/game/racks/at-keys";
import { bonesOf, FASTEST, FRAME, SIDES, watchTips } from "./bones";

const student = await bonesOf("student");

/** Somebody with both hands on something, which they leave after so many seconds. */
function work(thing: Workable, place: { x: number; z: number; turn: number }, isLow: boolean, long: number, gives: number, step: (time: number, works: boolean) => void, see: (off: (side: Side) => number, time: number) => void): void {
  const { group, bones } = student();
  group.position.set(place.x, 0, place.z);
  group.rotation.y = place.turn;
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const body = new AtWork(bones, hands, isLow ? KNEELING : STANDING);
  const tips = watchTips();
  let most = 0;
  for (let time = 0; time < long; time += FRAME) {
    const works = time < gives;
    step(time, works);
    for (const bone of Object.values(bones)) bone.quaternion.identity();
    bones["hips"]!.position.set(0, 0.95, 0);
    body.update(works ? thing : undefined, group, time, FRAME);
    for (const side of SIDES) hands[side].update(FRAME);
    group.updateMatrixWorld(true);
    most = tips(bones);
    if (works) see((side) => {
      const hold = { ...newHold(), touches: undefined };
      thing.hold(side, hold);
      const spot = hands[side].spot(hold.touches ?? TOUCHES[hold.shape], new Vector3());
      return bones[`hand${side}`]!.localToWorld(spot).distanceTo(hold.at);
    }, time);
  }
  expect(most).toBeLessThan(FASTEST);
}

const rack = { isSlammed: false };
const front = new Group();
const places = placesAtRack({ id: "rack", at: [0, 0, 0], facing: "north" } as never).map(({ x, z, turn }) => ({ x, z, turn: (turn * Math.PI) / 180 }));
/** The front of the rack looks to where the first of them stands. */
front.rotation.y = Math.atan2(places[0]!.x, places[0]!.z);
front.updateMatrixWorld(true);

test("hands at the keys of a rack plug in what it needs, and then type, without a jump", () => {
  const needs = (time: number): RackNeed => (time < 2 ? "usb" : time < 5 ? "lan" : "repair");
  for (const gives of [0.3, 0.7, 1.7, 2.1, 3, 5.2, 8]) {
    const keys = new AtKeys(front, rack);
    work(keys, places[0]!, false, gives + 0.7, gives, (time, works) => keys.update(works, needs(time), FRAME), (off, time) => {
      // They need a moment to get there from what they did before.
      if ([0, 2, 5].every((from) => time < from || time > from + 0.6)) for (const side of SIDES) expect(off(side)).toBeLessThan(0.02);
    });
  }
});

test("whoever helps at a rack has their hands on it, on both sides", () => {
  for (const side of [-1, 1] as const) {
    const drives = new AtDrives(front, side, rack);
    work(drives, places[side < 0 ? 1 : 2]!, true, 4, 3, (_, works) => drives.update(works, FRAME), (off, time) => {
      if (time > 0.6) for (const hand of SIDES) expect(off(hand)).toBeLessThan(0.02);
    });
  }
});

test("a friend on the floor is helped with flat hands on their back, from wherever somebody comes", () => {
  const lies = student();
  // As flat as they lie, with the head to -z.
  lies.group.position.set(2, 0, 3);
  lies.group.rotation.y = 0.7;
  lies.group.updateMatrixWorld(true);
  for (const far of [0.35, 0.8, 1.35]) {
    for (let way = 0; way < Math.PI * 2; way += Math.PI / 4) {
      const { group } = student();
      const place = { x: 2 + Math.sin(way) * far, z: 3 + Math.cos(way) * far, turn: way };
      group.position.set(place.x, 0, place.z);
      group.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), way);
      group.updateMatrixWorld(true);
      const friend = new OnFriend(group);
      friend.kneelAt({ group: lies.group, head: lies.bones["head"]! });
      for (const side of SIDES) {
        const hold = { ...newHold(), at: new Vector3(), turn: new Quaternion() };
        friend.hold(side, hold);
        expect(friend.outside(hold.at)).toBeCloseTo(0, 3);
      }
    }
  }
});
