import { expect, test } from "bun:test";
import { GRIP, KILL, type Life } from "@night-shift/shared";
import { type Bone, Vector3 } from "three";
import { Fall } from "../src/game/figure/fall";
import { Gait } from "../src/game/figure/gait";
import { DROPS, type Held, killOf, stabsAt, stabsOf, type Way } from "../src/game/figure/kill";
import { Prowl } from "../src/game/figure/prowl";
import { shotOf } from "../src/game/scene/film";
import { bonesOf, FRAME, SIDES } from "./bones";

const WAYS = [0, 1, 2] as const;
const STILL = { speed: 0, forward: 0, side: 0, turn: 0 };
/** The point of the blade, seen from its fist. */
const POINT = new Vector3(0.034, -0.291, -0.487);
const [newStudent, newGhost] = await Promise.all([bonesOf("student"), bonesOf("night-shift")]);

/** The ghost has got hold of somebody. After `kills` seconds it kills them, or it lets go of them after `leaves` seconds. */
function hold({ kills = Number.POSITIVE_INFINITY, leaves = Number.POSITIVE_INFINITY, way = 0 as Way }, until: number) {
  const [ghost, victim] = [newGhost(), newStudent()];
  victim.group.position.z = -GRIP.far;
  victim.group.rotation.y = Math.PI;
  const [prowl, gait, fall] = [new Prowl(ghost.bones), new Gait(victim.bones, 0), new Fall(victim.bones)];
  const at = (bone: Bone, spot = new Vector3()) => bone.localToWorld(spot.clone());
  const seen: { hand: number; blade: number; head: number; knees: number; feet: number; lowest: number; hips: Vector3; strikes: number }[] = [];
  for (let frame = -60; frame * FRAME < until; frame++) {
    const since = frame * FRAME;
    const held: Held | undefined = since < 0 || since >= Math.min(leaves, kills + KILL.ms / 1000) ? undefined : { since, kills: since - kills, way };
    const life: Life = since < 0 ? "up" : since < kills + KILL.hits / 1000 ? "down" : "dead";
    // The server lets them fall further away.
    if (since >= leaves) victim.group.position.z = Math.max(-GRIP.far - GRIP.falls, victim.group.position.z - 2.5 * FRAME);
    gait.update(STILL, victim.group, undefined, since, FRAME);
    fall.update(life, held, since, FRAME);
    victim.group.updateMatrixWorld(true);
    prowl.held = held;
    const neck = at(victim.bones["neck"]!);
    ghost.group.worldToLocal(prowl.throat.copy(neck));
    prowl.update(STILL, ghost.group, since, FRAME);
    ghost.group.updateMatrixWorld(true);
    if (since < 0) continue;
    seen.push({
      hand: at(ghost.bones["handL"]!).distanceTo(neck),
      blade: at(ghost.bones["weapon"]!, POINT).distanceTo(at(victim.bones["spine"]!)),
      head: at(victim.bones["head"]!).y,
      knees: Math.max(...SIDES.map((side) => at(victim.bones[`knee${side}`]!).y)),
      feet: Math.min(...SIDES.map((side) => at(victim.bones[`toes${side}`] ?? victim.bones[`foot${side}`]!).y)),
      lowest: Math.min(...Object.values(victim.bones).map((bone) => at(bone).y)),
      hips: at(victim.bones["hips"]!),
      strikes: prowl.striking,
    });
  }
  return { seen, at: (time: number) => seen[Math.round(time / FRAME)]! };
}

test.each(WAYS)("whom the ghost holds is on their knees with its hand at their throat, and falls when it lets go, whatever it would have done to them: %i", (way) => {
  const { seen, at } = hold({ leaves: 2, way }, 4);
  for (const time of [GRIP.takes / 1000, 1.9]) {
    expect(at(time).hand).toBeLessThan(0.13);
    expect(at(time).knees).toBeLessThan(0.12);
    expect(at(time).head).toBeGreaterThan(1);
  }
  expect(at(3.9).hand).toBeGreaterThan(0.5);
  expect(at(3.9).head).toBeLessThan(0.3);
  // It has only shown them its blade.
  expect(seen.some(({ strikes }) => strikes > 0)).toBe(false);
  expect(Math.min(...seen.map(({ blade }) => blade))).toBeGreaterThan(0.15);
});

test.each(WAYS)("its blade is in them at the moments that the server and the blood know of, and then they sink down: %i", (way) => {
  const kills = 1;
  const { seen, at } = hold({ kills, way }, kills + KILL.ms / 1000 + 1);
  expect(stabsOf(way).at(-1)).toBe(KILL.hits / 1000);
  for (const stab of stabsOf(way)) {
    expect(at(kills + stab).blade).toBeLessThan(0.1);
    expect(at(kills + stab - 0.15).blade).toBeGreaterThan(0.35);
    expect(at(kills + stab).hand).toBeLessThan(0.16);
  }
  // It only waits with its blade until then.
  const waits = seen.slice(Math.round((kills + 0.3) / FRAME), Math.round((kills + stabsOf(way)[0]! - 0.15) / FRAME));
  expect(Math.min(...waits.map(({ blade }) => blade))).toBeGreaterThan(0.2);
  const last = at(kills + KILL.hits / 1000 - 0.1);
  if (way === 2) expect(last.head).toBeLessThan(0.3);
  else {
    // Lifted, and dropped again. Its arm holds them high up, with nothing under their feet, or their toes stay on the floor.
    expect(at(kills + 0.5).knees).toBeGreaterThan(0.2);
    if (way === 1) expect(last.feet).toBeGreaterThan(0.25);
    else expect(last.feet).toBeLessThan(0.2);
  }
  expect(at(kills + DROPS + 1).head).toBeLessThan(0.75);
  expect(seen.at(-1)!.head).toBeLessThan(0.45);
  expect(seen.at(-1)!.hand).toBeGreaterThan(0.5);
  for (const [i, { lowest, hips }] of seen.entries()) {
    // Fingers may brush through the floor while they tip over.
    expect(lowest).toBeGreaterThan(-0.04);
    expect(hips.distanceTo(seen[i - 1]?.hips ?? hips)).toBeLessThan(0.09);
  }
});

test("everybody counts the same stabs, and works out the same kill from the blows of the ghost", () => {
  for (const way of WAYS) expect([0, 0.7, 1.3, KILL.hits / 1000].map((kills) => stabsAt({ since: 3, kills, way }))).toEqual(way === 0 ? [0, 1, 2, 3] : [0, 0, 0, 1]);
  expect(stabsAt({ since: 3, kills: 0.7 })).toBe(1);
  // All of them come, and as often as each other.
  const kills = Array.from({ length: 90 }, (_, blows) => killOf(blows));
  for (const way of WAYS) expect(kills.filter((one) => one === way)).toHaveLength(30);
});

test("the camera looks through the eyes of the ghost until it has decided, and only jumps when it lets go of them", () => {
  const [kills, frames] = [1.5, Array.from({ length: 300 }, (_, i) => i * FRAME)];
  for (const [isHeld, way] of WAYS.flatMap((way) => [false, true].map((isHeld) => [isHeld, way] as const))) {
    const [moves, still] = [false, true].map((isCalm) => frames.map((since) => shotOf({ since, kills: since - kills, way }, isHeld, isCalm)));
    const far = ({ eye: [x, , z] }: { eye: readonly number[] }) => Math.hypot(x!, z!);
    expect(far(moves![0]!) < 0.4).toBe(!isHeld);
    expect(far(moves![Math.round((kills + 0.5) / FRAME)]!)).toBeGreaterThan(1.2);
    const jumps = (shots: typeof moves) => shots!.flatMap(({ eye }, i) => (Math.hypot(...eye.map((at, k) => at - shots![Math.max(0, i - 1)]!.eye[k]!)) > 0.2 ? [i * FRAME] : []));
    expect(jumps(moves).map((time) => time.toFixed(1))).toEqual([(kills + DROPS).toFixed(1)]);
    // For whom a moving camera makes ill there are three pictures that stand still.
    expect(new Set(still!.map((shot) => JSON.stringify(shot))).size).toBe(3);
  }
});
