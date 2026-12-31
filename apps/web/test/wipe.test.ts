import { expect, test } from "bun:test";
import { ATTACK } from "@night-shift/shared";
import { RUN_SPEED } from "@night-shift/shared/movement";
import { type Bone, Vector3 } from "three";
import { measureMotion, newMotion } from "../src/game/figure/motion";
import { Prowl, SWING } from "../src/game/figure/prowl";
import { WIPE } from "../src/game/figure/wipe";
import { type Cue, listen } from "../src/game/sound/cues";
import type { Way } from "../src/game/figure/kill";
import { bonesOf, FASTEST, FRAME, SIDES } from "./bones";

/** The point of its blade, seen from its fist, and what its left hand closes around, seen from the wrist. */
const POINT = new Vector3(0.034, -0.291, -0.487);
const GRASP = new Vector3(0.028, -0.095, -0.03);
/** Seconds from the key to the blow. */
const HITS = SWING.up + SWING.down;
/** Its body as balls: bone, where, and how thick, in metres. */
const BODY: readonly (readonly [string, readonly [number, number, number], number])[] = [
  ...[-0.066, 0, 0.066].flatMap((x) => [["chest", [x, 0.05, -0.05], 0.076], ["chest", [x, -0.06, -0.025], 0.07], ["spine", [x, 0, -0.01], 0.07], ["hips", [x, 0, 0], 0.08]] as const),
  ["head", [0, 0.05, -0.05], 0.12],
];
const newGhost = await bonesOf("night-shift");

/** The ghost strikes while it moves at a speed, hits or misses, and wipes its blade for some seconds. */
function strike(speed: number, wipes = ATTACK.wipes / 1000, way: Way = 0, until = 4) {
  const { group, bones } = newGhost();
  const prowl = new Prowl(bones);
  const motion = newMotion();
  const cues: { cue: Cue; at: number }[] = [];
  const seen: { at: number; tip: Vector3; left: Vector3; right: Vector3; gap: number; body: number; legs: number; high: number; feet: Vector3[] }[] = [];
  const spot = (bone: Bone, at = new Vector3()) => bone.localToWorld(at.clone());
  let now = -1.5 - HITS;
  const stop = listen((cue) => cues.push({ cue, at: now }));
  for (; now < until; now += FRAME) {
    const to = { x: 0, z: group.position.z - speed * FRAME, yaw: 0 };
    measureMotion(motion, to, group.position, 0, FRAME);
    group.position.z = to.z;
    if (now >= -HITS && now < -HITS + FRAME) prowl.strike(way);
    prowl.wipes = now >= 0 && now < wipes;
    prowl.update(motion, group, now + 10, FRAME);
    group.updateMatrixWorld(true);
    if (now < 0) continue;
    const blade = Array.from({ length: 12 }, (_, i) => spot(bones["weapon"]!, POINT.clone().multiplyScalar(0.15 + (0.85 * i) / 11)));
    const grasp = spot(bones["handL"]!, GRASP);
    const nearest = (points: readonly Vector3[], to: Vector3) => Math.min(...points.map((point) => point.distanceTo(to)));
    const own = (at: Vector3) => group.worldToLocal(at);
    seen.push({
      at: now,
      gap: nearest(blade, grasp),
      body: Math.min(...BODY.map(([bone, at, thick]) => nearest(blade, spot(bones[bone]!, new Vector3(...at))) - thick)),
      legs: Math.min(...SIDES.flatMap((side) => [0.3, 0.5, 0.7, 0.9, 1].map((down) => nearest(blade, spot(bones[`leg${side}`]!, bones[`knee${side}`]!.position.clone().multiplyScalar(down))) - 0.07))),
      high: Math.min(...blade.map(({ y }) => y)),
      tip: own(blade.at(-1)!), left: own(spot(bones["handL"]!)), right: own(spot(bones["handR"]!)),
      feet: SIDES.map((side) => own(spot(bones[`foot${side}`]!))),
    });
  }
  stop();
  return { seen, cues, at: (time: number) => seen[Math.round(time / FRAME)]! };
}
/** How far something of it moves in one picture at most, seen from the body. */
const fastest = (seen: readonly { left: Vector3; right: Vector3 }[]) =>
  Math.max(...seen.slice(1).flatMap((now, i) => [now.left.distanceTo(seen[i]!.left), now.right.distanceTo(seen[i]!.right)]));

for (const [name, speed, way] of ([0, 1, 2] as const).flatMap((way) => [["stands", 0, way], ["runs", RUN_SPEED, way]] as const)) {
  test(`after strike ${way}, while it ${name}, its left hand goes along the blade from the fist to the tip, and then it shakes it off`, () => {
    const { seen, cues, at } = strike(speed, undefined, way);
    const strips = seen.filter(({ at }) => at > WIPE.grips && at < WIPE.stripped);
    expect(Math.max(...strips.map(({ gap }) => gap))).toBeLessThan(0.04);
    const fromFist = (time: number) => at(time).left.distanceTo(at(time).right);
    expect(fromFist(WIPE.stripped)).toBeGreaterThan(fromFist(WIPE.grips) + 0.25);
    // In front of its chest, and not through its body, its legs or the floor.
    expect(Math.min(...strips.map(({ high }) => high))).toBeGreaterThan(0.6);
    expect(Math.min(...strips.map(({ legs }) => legs))).toBeGreaterThan(0);
    expect(Math.min(...seen.map(({ body }) => body))).toBeGreaterThan(0.1);
    expect(Math.min(...seen.map(({ high }) => high))).toBeGreaterThan(0);
    expect(fastest(seen)).toBeLessThan(FASTEST);
    expect(cues.filter(({ cue }) => cue === "wipe" || cue === "flick").map(({ cue }) => cue)).toEqual(["wipe", "flick"]);
  });

  test(`after strike ${way}, while it ${name}, its legs know nothing of that, and its arms are free before it may strike again`, () => {
    const [wiped, missed] = [strike(speed, undefined, way), strike(speed, 0, way)];
    for (const [i, { feet }] of wiped.seen.entries()) for (const k of [0, 1]) expect(feet[k]!.distanceTo(missed.seen[i]!.feet[k]!)).toBeLessThan(1e-6);
    const late = ATTACK.wipes / 1000;
    expect(wiped.at(late).left.distanceTo(missed.at(late).left)).toBeLessThan(0.01);
    expect(wiped.at(late).right.distanceTo(missed.at(late).right)).toBeLessThan(0.01);
    expect(missed.cues.some(({ cue }) => cue === "wipe" || cue === "flick")).toBe(false);
  });
}

test("when something stops it, its arms sink without a jump and nothing more is heard", () => {
  for (const [stops, way] of ([0, 1, 2] as const).flatMap((way) => [0.4, 1.1, 1.65].map((stops) => [stops, way] as const))) {
    const [{ seen, cues, at }, missed] = [strike(0, stops, way), strike(0, 0, way)];
    expect(fastest(seen)).toBeLessThan(FASTEST);
    expect(at(stops + 0.6).left.distanceTo(missed.at(stops + 0.6).left)).toBeLessThan(0.01);
    expect(cues.filter(({ cue, at }) => at > stops && (cue === "wipe" || cue === "flick"))).toEqual([]);
  }
});
