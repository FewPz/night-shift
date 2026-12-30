import { expect, test } from "bun:test";
import { WEAPONS } from "@night-shift/shared";
import { Vector3 } from "three";
import { Flinch } from "../src/game/figure/flinch";
import { Prowl } from "../src/game/figure/prowl";
import { Strikers } from "../src/game/match/strikers";
import { bonesOf, FRAME } from "./bones";

const STILL = { speed: 0, forward: 0, side: 0, turn: 0 };
const newGhost = await bonesOf("night-shift");

/** Where chest and head go when something hits the ghost, compared with one that nothing hits, as its body sees it. It is turned by `yaw`. */
function hit(from: Vector3 | undefined, yaw = 0) {
  const both = [true, false].map((isHit) => {
    const { bones, group } = newGhost();
    group.rotation.y = yaw;
    group.position.set(4, 0, -2);
    const [prowl, flinch] = [new Prowl(bones), new Flinch(bones)];
    const seen: { neck: Vector3; head: Vector3 }[] = [];
    for (let frame = -30; frame < 90; frame++) {
      if (frame === 0 && isHit) flinch.hit(from?.clone().applyAxisAngle(new Vector3(0, 1, 0), yaw).add(group.position), group);
      prowl.update(STILL, group, frame * FRAME, FRAME);
      flinch.update(false, frame * FRAME, FRAME);
      group.updateMatrixWorld(true);
      const at = (name: string, y: number) => group.worldToLocal(bones[name]!.localToWorld(new Vector3(0, y, 0)));
      if (frame >= 0) seen.push({ neck: at("neck", 0), head: at("head", 0.12) });
    }
    return seen;
  });
  return both[0]!.map(({ neck, head }, i) => ({ neck: neck.sub(both[1]![i]!.neck), head: head.sub(both[1]![i]!.head) }));
}
const furthest = (ways: { neck: Vector3 }[]) => ways.reduce((best, { neck }) => (neck.length() > best.length() ? neck : best), new Vector3());

test("a blow throws the ghost away from whoever has hit it, whichever way it looks", () => {
  for (const yaw of [0, 2]) {
    // It looks to -z.
    expect(furthest(hit(new Vector3(0, 0, -2), yaw)).z).toBeGreaterThan(0.08);
    expect(furthest(hit(new Vector3(0, 0, 2), yaw)).z).toBeLessThan(-0.08);
    expect(furthest(hit(new Vector3(-2, 0, 0), yaw)).x).toBeGreaterThan(0.06);
    expect(furthest(hit(new Vector3(2, 0, 0), yaw)).x).toBeLessThan(-0.06);
  }
  // A trap comes from nowhere.
  expect(furthest(hit(undefined)).z).toBeGreaterThan(0.08);
});

test("the head comes last, nothing jumps, and it stands as before after that", () => {
  for (const from of [new Vector3(0, 0, -2), new Vector3(0, 0, 2)]) {
    const seen = hit(from);
    const early = seen[6]!;
    expect(Math.abs(early.head.z - early.neck.z)).toBeLessThan(Math.abs(early.neck.z));
    for (const [i, { head }] of seen.entries()) expect(head.distanceTo(seen[i - 1]?.head ?? head)).toBeLessThan(0.07);
    expect(seen.at(-1)!.head.length()).toBeLessThan(0.01);
  }
});

test("the page knows who has hit the ghost, also when two strike at once, and that a trap is nobody", () => {
  const strikers = new Strikers();
  strikers.uses("one", "mouse", 1000);
  strikers.uses("two", "keyboard", 1100);
  strikers.uses("three", "coffee", 1100);
  expect(strikers.whoHits(1000 + WEAPONS.mouse.hits - 150)).toBeUndefined();
  expect(strikers.whoHits(1000 + WEAPONS.mouse.hits + 60)).toBe("one");
  expect(strikers.whoHits(1100 + WEAPONS.keyboard.hits + 60)).toBe("two");
  expect(strikers.whoHits(1100 + WEAPONS.keyboard.hits + 80)).toBeUndefined();
  // Whoever has missed does not count for what comes later.
  strikers.uses("one", "mouse", 3000);
  expect(strikers.whoHits(4000)).toBeUndefined();
});
