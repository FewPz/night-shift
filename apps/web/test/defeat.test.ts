import { expect, test } from "bun:test";
import { GHOST_FALLS_MS } from "@night-shift/shared";
import { type Bone, Vector3 } from "three";
import { DEFEAT, lightOf } from "../src/game/figure/defeat";
import { Prowl } from "../src/game/figure/prowl";
import { bonesOf, FASTEST, FRAME, SIDES } from "./bones";

const STILL = { speed: 0, forward: 0, side: 0, turn: 0 };
const POINT = new Vector3(0.034, -0.291, -0.487);
const newGhost = await bonesOf("night-shift");

/** The ghost is beaten, and gets up for a new match after so many seconds. */
function beat(fromBehind: boolean, until = GHOST_FALLS_MS / 1000, again = Number.POSITIVE_INFINITY) {
  const { group, bones } = newGhost();
  const prowl = new Prowl(bones);
  const spot = (bone: Bone, at = new Vector3()) => bone.localToWorld(at.clone());
  const seen: { at: number; bones: Map<string, Vector3>; blade: number }[] = [];
  for (let now = -1; now < until; now += FRAME) {
    prowl.falls = now >= 0 && now < again;
    prowl.defeat.fromBehind = fromBehind;
    prowl.update(STILL, group, now + 5, FRAME);
    group.updateMatrixWorld(true);
    if (now < -FRAME) continue;
    const sunk = new Vector3(0, -prowl.defeat.sunk, 0);
    seen.push({ at: now, bones: new Map(Object.entries(bones).map(([name, bone]) => [name, spot(bone).add(sunk)])), blade: spot(bones["weapon"]!, POINT).add(sunk).y });
  }
  const at = (time: number) => {
    const { bones } = seen.find(({ at }) => at >= time - 1e-6)!;
    return (name: string) => bones.get(name)!;
  };
  return { seen, at };
}

for (const [from, fromBehind] of [["ahead", false], ["behind", true]] as const) {
  test(`beaten from ${from}, it goes down on its knees and then on its face, without a jump`, () => {
    const { seen, at } = beat(fromBehind);
    const [before, thrown, kneels, lies] = [at(-FRAME), at(DEFEAT.thrown * 0.7), at(DEFEAT.kneels), at(DEFEAT.lies)];
    // Only a hit from ahead throws its head back.
    const back = thrown("head").z - before("head").z;
    if (fromBehind) expect(back).toBeLessThan(0.15);
    else expect(back).toBeGreaterThan(0.25);
    for (const side of SIDES) expect(kneels(`knee${side}`).y).toBeLessThan(0.15);
    expect(kneels("hips").y).toBeGreaterThan(0.4);
    expect(kneels("head").y).toBeGreaterThan(0.6);
    expect(lies("hips").y).toBeLessThan(0.2);
    expect(lies("head").y).toBeLessThan(0.3);
    expect(lies("head").z).toBeLessThan(lies("hips").z - 0.4);
    for (const [i, { at, bones, blade }] of seen.entries()) {
      if (at < DEFEAT.sinks) {
        for (const name of ["handL", "handR", "kneeL", "kneeR", "footL", "footR"]) expect(bones.get(name)!.y).toBeGreaterThan(0.05);
        for (const name of ["head", "neck", "hips"]) expect(bones.get(name)!.y).toBeGreaterThan(0.08);
        expect(blade).toBeGreaterThan(0);
      }
      const last = seen[i - 1];
      if (last) for (const name of ["handL", "handR", "head", "hips", "footL", "footR"]) expect(bones.get(name)!.distanceTo(last.bones.get(name)!)).toBeLessThan(FASTEST);
    }
  });
}

test("nothing of it is left over the floor when the server ends the match", () => {
  const { at } = beat(false);
  const gone = at(DEFEAT.gone);
  // As thick as it is around every bone.
  for (const name of ["hips", "spine", "chest", "head", "armL", "armR", "handL", "handR", "kneeL", "kneeR", "footL", "footR"]) expect(gone(name).y).toBeLessThan(-0.15);
  for (const n of [1, 2, 3, 4, 5]) for (const side of ["Left", "Right"]) expect(gone(`trail${side}${n}`).y).toBeLessThan(-0.02);
  expect(DEFEAT.gone).toBeLessThan(GHOST_FALLS_MS / 1000);
});

test("in the next match it stands as if nothing had happened", () => {
  const { at } = beat(false, 4, 2.6);
  expect(at(3.9)("hips").y).toBeGreaterThan(0.85);
  expect(at(3.9)("head").y).toBeGreaterThan(1.3);
});

test("its screen drops no more than twice, never fast enough to hurt anybody, and stays dark", () => {
  const drops = (calm: boolean) => {
    const levels = Array.from({ length: 160 }, (_, i) => lightOf(i * FRAME, calm));
    return levels.flatMap((level, i) => (level < (levels[i - 1] ?? 1) - 1e-6 && (levels[i + 1] ?? 0) > level + 1e-6 ? [i * FRAME] : []));
  };
  expect(drops(true)).toEqual([]);
  const [first, second, ...more] = drops(false);
  expect(more).toEqual([]);
  expect(second! - first!).toBeGreaterThan(0.5);
  expect(lightOf(-1, false)).toBe(1);
  expect(lightOf(2.1, false)).toBe(0);
});

test("after the match it stays on its knees, trembles, and lifts its face", () => {
  const { group, bones } = newGhost();
  const prowl = new Prowl(bones);
  prowl.defeat.kneels = prowl.falls = true;
  const head = (at = new Vector3()) => bones["head"]!.localToWorld(at);
  const up: number[] = [];
  let last = new Map<string, Vector3>();
  for (let now = 0; now < 8; now += FRAME) {
    prowl.update(STILL, group, now, FRAME);
    group.updateMatrixWorld(true);
    // How far its screen looks up.
    up.push(head(new Vector3(0, 0, -1)).sub(head()).y);
    const places = new Map(Object.entries(bones).map(([name, bone]) => [name, bone.getWorldPosition(new Vector3())]));
    if (now < DEFEAT.kneels + 0.1) { last = places; continue; }
    expect(prowl.defeat.sunk).toBe(0);
    for (const side of SIDES) expect(places.get(`knee${side}`)!.y).toBeLessThan(0.15);
    // Two metres a second would be a jump.
    for (const name of ["hips", "head", "handL", "handR"]) expect(places.get(name)!.distanceTo(last.get(name)!)).toBeLessThan(2 * FRAME);
    last = places;
  }
  expect(up.at(-1)! - up[Math.round((DEFEAT.kneels + 0.2) / FRAME)]!).toBeGreaterThan(0.6);
});
