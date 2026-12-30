import { expect, test } from "bun:test";
import { ATTACK } from "@night-shift/shared";
import { type Bone, Vector3 } from "three";
import { strikeOf, type Way } from "../src/game/figure/kill";
import { Prowl, SWING } from "../src/game/figure/prowl";
import { bonesOf, FRAME, SIDES } from "./bones";

const STILL = { speed: 0, forward: 0, side: 0, turn: 0 };
const POINT = new Vector3(0.034, -0.291, -0.487);
const HITS = SWING.up + SWING.down;
const newGhost = await bonesOf("night-shift");

/** The ghost strikes once while it stands. Everything is seen from where it stands: to its right, up, and to its back. */
function strike(way: Way, until = 2) {
  const { group, bones } = newGhost();
  const prowl = new Prowl(bones);
  const spot = (bone: Bone, at = new Vector3()) => bone.localToWorld(at.clone());
  const seen: { tip: Vector3; fist: Vector3; feet: Vector3[]; low: number; body: number; strikes: number }[] = [];
  for (let frame = -90; frame * FRAME < until; frame++) {
    if (frame === 0) prowl.strike(way);
    prowl.update(STILL, group, 10 + frame * FRAME, FRAME);
    group.updateMatrixWorld(true);
    if (frame < 0) continue;
    const blade = Array.from({ length: 12 }, (_, i) => spot(bones["weapon"]!, POINT.clone().multiplyScalar(0.15 + (0.85 * i) / 11)));
    const middle = ["head", "chest", "spine", "hips"].map((name) => spot(bones[name]!));
    seen.push({
      tip: blade.at(-1)!, fist: spot(bones["handR"]!), feet: SIDES.map((side) => spot(bones[`foot${side}`]!)),
      low: Math.min(...blade.map(({ y }) => y)), body: Math.min(...blade.flatMap((at) => middle.map((to) => at.distanceTo(to)))), strikes: prowl.striking,
    });
  }
  // The update with number 0 already moves it by one frame.
  return { seen, at: (time: number) => seen[Math.round(time / FRAME) - 1]! };
}
const all = ([0, 1, 2] as const).map((way) => strike(way));

test("it strikes across, back again and straight down, one after the other, and everybody works that out from the same number", () => {
  expect([1, 2, 3, 4, 5, 6].map(strikeOf)).toEqual([0, 1, 2, 0, 1, 2]);
  // The page of the ghost counts on by itself, and the server begins again after 255.
  expect(strikeOf(256)).toBe(strikeOf(0));
  const [across, back, down] = all.map(({ at }) => ({ up: at(SWING.up).tip, hit: at(HITS).tip }));
  expect(across!.up.y).toBeGreaterThan(1.7);
  expect(across!.hit.x).toBeLessThan(-0.2);
  expect(back!.up.x).toBeLessThan(-0.4);
  expect(back!.hit.x).toBeGreaterThan(0.4);
  expect(down!.up.y).toBeGreaterThan(1.7);
  expect(Math.max(Math.abs(down!.up.x), Math.abs(down!.hit.x))).toBeLessThan(0.3);
  expect(down!.hit.z).toBeLessThan(-0.8);
});

test("every strike takes as long as the others, and goes through the same place in front of it when it hits", () => {
  const times = all.map(({ seen }) => seen.map(({ strikes }) => strikes));
  expect(times[1]).toEqual(times[0]!);
  expect(times[2]).toEqual(times[0]!);
  expect(HITS).toBeCloseTo(ATTACK.hits / 1000);
  for (const { seen } of all) {
    const falls = seen.slice(Math.round(SWING.up / FRAME), Math.round(HITS / FRAME) + 1);
    // Far enough ahead for whoever stands in its reach, and as high as a body.
    expect(falls.some(({ tip }) => tip.z < -1 && Math.abs(tip.x) < 0.45 && tip.y > 0.5 && tip.y < 1.7)).toBe(true);
  }
});

test("the blade never goes through its own body or the floor, its feet stay, and its arm comes back to where it was", () => {
  for (const { seen, at } of all) {
    expect(Math.min(...seen.map(({ body }) => body))).toBeGreaterThan(0.12);
    expect(Math.min(...seen.map(({ low }) => low))).toBeGreaterThan(0.02);
    for (const [i, { feet }] of seen.entries()) for (const k of [0, 1]) expect(feet[k]!.distanceTo(all[0]!.seen[i]!.feet[k]!)).toBeLessThan(0.015);
    expect(at(1.9).fist.distanceTo(all[0]!.at(1.9).fist)).toBeLessThan(0.02);
    // It swings, but nothing about it jumps.
    expect(Math.max(...seen.slice(1).map(({ fist }, i) => fist.distanceTo(seen[i]!.fist)))).toBeLessThan(0.46);
  }
});
