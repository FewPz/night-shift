import { expect, test } from "bun:test";
import { CROUCH_SPEED, RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import { Bone, Euler, Group, Quaternion, Vector3 } from "three";
import type { FigureInfo } from "../src/game/figure/format";
import { Gait } from "../src/game/figure/gait";
import { Hurt } from "../src/game/figure/hurt";
import { measureMotion, newMotion } from "../src/game/figure/motion";
import { Facing } from "../src/game/match/facing";

const file = Bun.gunzipSync(await Bun.file(new URL("../src/assets/figures/student.bin", import.meta.url)).arrayBuffer()).buffer;
const info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, new DataView(file).getUint32(0, true)))) as FigureInfo;
const SIDES = ["L", "R"] as const;
/** What a shoe rolls over, seen from the ankle: its heel and its toes. */
const SOLE = [new Vector3(0, -0.088, 0.044), new Vector3(0, -0.088, -0.18)] as const;

/** What the player wants from a moment on: the way, how fast, and where they look, in radians to the left. */
type Act = readonly [from: number, x: number, z: number, speed: number, view?: number];
/** A quarter of a circle to the right, in one second. */
const curve = (speed: number): Act[] =>
  Array.from({ length: 21 }, (_, i) => [0.4 + i / 20, Math.sin((i * Math.PI) / 40), -Math.cos((i * Math.PI) / 40), speed]);
const walks = (speed: number): Record<string, readonly Act[]> => ({
  "walk straight on": [[0, 0, -1, speed]],
  "walk around a curve": [[0, 0, -1, speed], ...curve(speed)],
  "start to walk and stop": [[0, 0, 0, 0], [0.4, 0, -1, speed], [1.6, 0, 0, 0]],
  "turn to the right on the spot": [[0, 0, 0, 0], [0.3, 0, 0, 0, -1.6]],
  "turn around on the spot": [[0, 0, 0, 0], [0.3, 0, 0, 0, 3.1]],
});
const [SNEAKS, WALKS] = [walks(CROUCH_SPEED), walks(WALK_SPEED)];
const RUNS: Record<string, readonly Act[]> = {
  "run straight on": [[0, 0, -1, RUN_SPEED]],
  "run around a curve": [[0, 0, -1, RUN_SPEED], ...curve(RUN_SPEED)],
  "start to run and stop": [[0, 0, 0, 0], [0.4, 0, -1, RUN_SPEED], [1.6, 0, 0, 0]],
};
const HURRIES: Record<string, readonly Act[]> = {
  "turn back at a walk": [[0, 0, -1, WALK_SPEED], [1.2, 0, 1, WALK_SPEED]],
  "turn back at a run": [[0, 0, -1, RUN_SPEED], [1.2, 0, 1, RUN_SPEED]],
  "walk around a corner": [[0, 0, -1, WALK_SPEED], [1.2, 1, 0, WALK_SPEED]],
  "run around a corner": [[0, 0, -1, RUN_SPEED], [1.2, 1, 0, RUN_SPEED]],
  "run in a zigzag": [[0, 0.7, -0.7, RUN_SPEED], [0.6, -0.7, -0.7, RUN_SPEED], [1.2, 0.7, -0.7, RUN_SPEED]],
};

function newStudent() {
  const group = new Group();
  const bones = info.bones.map(({ name }) => Object.assign(new Bone(), { name }));
  info.bones.forEach(({ parent, at }, i) => {
    const from = info.bones[parent]?.at ?? [0, 0, 0];
    bones[i]!.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    (bones[parent] ?? group).add(bones[i]!);
  });
  const named: Record<string, Bone> = Object.fromEntries(bones.map((bone) => [bone.name, bone]));
  const [gait, hurt] = [new Gait(named as never), new Hurt(named)];
  gait.hurt = hurt;
  return { group, bones: named, gait, hurt };
}
type Student = ReturnType<typeof newStudent>;

/** Lets a student go the way they do in a match, and shows them after every picture. After a second a blow takes a part of their health. */
function go(acts: readonly Act[], pictures: number, see: (student: Student, time: number) => void, lost = 0): void {
  const student = newStudent();
  const { group, gait, hurt } = student;
  const delta = 1 / pictures;
  const [facing, motion, goes] = [new Facing(), newMotion(), { x: 0, z: 0 }];
  for (let i = 0; i < 3 * pictures; i++) {
    const [, x, z, speed, view = 0] = acts.findLast(([from]) => from <= i * delta + 1e-6)!;
    const wishes = { x: x * speed, z: z * speed };
    facing.update(goes, wishes, view, delta);
    const change = Math.hypot(wishes.x - goes.x, wishes.z - goes.z);
    const share = Math.min(1, (15 * delta) / Math.max(change, 1e-6));
    goes.x += (wishes.x - goes.x) * share;
    goes.z += (wishes.z - goes.z) * share;
    const to = { x: group.position.x + goes.x * delta, z: group.position.z + goes.z * delta, yaw: facing.yaw };
    measureMotion(motion, to, group.position, group.rotation.y, delta);
    group.position.set(to.x, 0, to.z);
    group.rotation.y = to.yaw;
    if (lost && i === pictures) {
      hurt.lost = lost;
      hurt.hit(new Vector3(0.6, 0, 0.8).add(group.position), group, 1);
    }
    gait.update(motion, group, undefined, i * delta, delta);
    hurt.update(i * delta, delta);
    group.updateMatrixWorld(true);
    see(student, i * delta);
  }
}

const soleOf = ({ bones }: Student, side: "L" | "R") => SOLE.map((at) => bones[`foot${side}`]!.localToWorld(at.clone()));

/** How far a foot moves over the floor at most from when it lands until it is lifted, in metres. */
function slide(acts: readonly Act[], pictures: number, lost = 0): number {
  const feet = SIDES.map((side) => ({ side, slid: 0, was: undefined as Vector3[] | undefined }));
  let most = 0;
  go(acts, pictures, (student) => {
    for (const foot of feet) {
      const now = soleOf(student, foot.side);
      const stands = student.gait["feet"].wayOf(foot.side) === 1;
      // It rolls over whichever of the two is lower, and turns on one of them when it is flat on the floor.
      const lowest = Math.min(...now.map(({ y }) => y)) + 0.01;
      const moved = now.map((at, i) => (at.y < lowest && foot.was ? Math.hypot(at.x - foot.was[i]!.x, at.z - foot.was[i]!.z) : 1));
      foot.slid = stands && foot.was ? foot.slid + Math.min(...moved) : 0;
      foot.was = stands ? now : undefined;
      most = Math.max(most, foot.slid);
    }
  }, lost);
  return most;
}

for (const pictures of [60, 30]) {
  test(`feet stay where they stand, at ${pictures} pictures a second`, () => {
    for (const acts of [SNEAKS, WALKS, RUNS].flatMap((all) => Object.values(all))) for (const lost of [0, 0.75]) expect(slide(acts, pictures, lost)).toBeLessThan(0.02);
    // Here the body turns away faster than the next foot can land, so that the last one is dragged along a little.
    for (const acts of Object.values(HURRIES)) expect(slide(acts, pictures)).toBeLessThan(0.2);
  });

  test(`whoever sneaks always has a foot on the floor, and nobody has one in it, at ${pictures} pictures a second`, () => {
    for (const [acts, highest] of [SNEAKS, WALKS].flatMap((all) => Object.values(all).map((acts) => [acts, all === SNEAKS ? 0.01 : 0.08] as const))) {
      go(acts, pictures, (student) => {
        const lowest = Math.min(...SIDES.flatMap((side) => soleOf(student, side).map(({ y }) => y)));
        // Whoever goes at their usual speed jogs, and leaves the floor for a moment.
        expect(lowest).toBeLessThan(highest);
        expect(lowest).toBeGreaterThan(-0.015);
      });
    }
  });

  test(`no leg stays out at the side when they go another way, at ${pictures} pictures a second`, () => {
    for (const acts of Object.values(HURRIES)) {
      const out = { L: 0, R: 0 };
      go(acts, pictures, ({ bones }) => {
        const ahead = new Vector3(0, 0, -1).applyQuaternion(bones["hips"]!.getWorldQuaternion(new Quaternion()));
        const long = Math.hypot(ahead.x, ahead.z);
        for (const side of SIDES) {
          const leg = bones[`foot${side}`]!.getWorldPosition(new Vector3()).sub(bones[`leg${side}`]!.getWorldPosition(new Vector3()));
          const aside = Math.atan2(Math.abs(leg.z * ahead.x - leg.x * ahead.z) / long, -leg.y);
          out[side] = aside > 0.35 ? out[side] + 1 / pictures : 0;
          // In seconds. It pushes them the other way, and has to come along after that.
          expect(out[side]).toBeLessThan(0.2);
        }
      });
    }
  });

  test(`no joint jumps from one picture to the next, at ${pictures} pictures a second`, () => {
    for (const [acts, lost] of Object.values({ ...WALKS, ...RUNS, ...HURRIES }).flatMap((acts) => [[acts, 0], [acts, 0.75]] as const)) {
      const was = new Map<Bone, Quaternion>();
      let [fastest, hips] = [0, 0];
      go(acts, pictures, ({ bones }) => {
        for (const bone of Object.values(bones)) {
          const turned = (was.get(bone)?.angleTo(bone.quaternion) ?? 0) * pictures;
          expect(Number.isFinite(turned + bone.position.length())).toBe(true);
          fastest = Math.max(fastest, turned);
          was.set(bone, bone.quaternion.clone());
        }
        const { y } = bones["hips"]!.position;
        // In metres a second. A blow alone does 1.8, and may come while they go down on a foot.
        if (hips) expect(Math.abs(y - hips) * pictures).toBeLessThan(2.4);
        hips = y;
      }, lost);
      // In radians a second. The knee of somebody who runs does 26.
      expect(fastest).toBeLessThan(30);
    }
  });
}

test("a turn on the spot takes a few steps, and ends with both feet below the body", () => {
  for (const acts of [WALKS["turn to the right on the spot"]!, WALKS["turn around on the spot"]!, WALKS["start to walk and stop"]!]) {
    let [steps, last] = [0, 0];
    const stood = { L: true, R: true };
    go(acts, 60, ({ gait, group, bones }, time) => {
      for (const side of SIDES) {
        const stands = gait["feet"].wayOf(side) === 1;
        if (stood[side] && !stands) [steps, last] = [steps + 1, time];
        stood[side] = stands;
        if (time < 2.9) continue;
        const out = side === "R" ? 1 : -1;
        const at = group.worldToLocal(bones[`foot${side}`]!.getWorldPosition(new Vector3()));
        expect(Math.hypot(at.x - 0.1 * out, at.z - 0.02)).toBeLessThan(0.12);
        expect(Math.abs(gait["feet"].turnOf(side) + 0.12 * out)).toBeLessThan(0.35);
      }
    });
    expect(steps).toBeGreaterThan(1);
    expect(steps).toBeLessThan(9);
    // Nobody shuffles on forever.
    expect(last).toBeLessThan(2.3);
  }
});

test("whoever is somewhere else at once has their feet below them there", () => {
  const student = newStudent();
  const { group, gait, bones } = student;
  const see = () => {
    gait.update(newMotion(), group, undefined, 0, 1 / 60);
    group.updateMatrixWorld(true);
    for (const side of SIDES) {
      const at = group.worldToLocal(bones[`foot${side}`]!.getWorldPosition(new Vector3()));
      expect(Math.hypot(Math.abs(at.x) - 0.1, at.z - 0.02)).toBeLessThan(0.02);
      expect(gait["feet"].wayOf(side)).toBe(1);
    }
  };
  see();
  group.position.set(12, 3.4, -7);
  group.rotation.y = 2;
  see();
});

test("the head looks where they look, but no further than a neck can turn, and never whips around", () => {
  const { group, gait, bones } = newStudent();
  const look = { yaw: 0, pitch: 0 };
  const angles = new Euler(0, 0, 0, "YXZ");
  const [turn, was] = [new Quaternion(), new Quaternion()];
  let fastest = 0;
  /** Which way the face is after that, in radians to the left and up. */
  const watch = (yaw: number, pitch: number, seconds = 1) => {
    Object.assign(look, { yaw, pitch });
    for (let i = 0; i < seconds * 60; i++) {
      gait.update(newMotion(), group, look, 5 + i / 60, 1 / 60);
      group.updateMatrixWorld(true);
      bones["head"]!.getWorldQuaternion(turn);
      if (fastest || i) fastest = Math.max(fastest, was.angleTo(turn) * 60);
      was.copy(turn);
    }
    return angles.setFromQuaternion(turn);
  };
  expect(watch(0.7, 0).y).toBeCloseTo(0.7, 1);
  expect(watch(-0.7, 0).y).toBeCloseTo(-0.7, 1);
  expect(watch(0, 0.4).x).toBeGreaterThan(0.25);
  expect(watch(0, -0.4).x).toBeLessThan(-0.25);
  expect(watch(1.5, 0).y).toBeLessThan(1.3);
  expect(watch(0, 2).x).toBeLessThan(0.7);
  // The same place, counted the other way around.
  const before = watch(1, 0).y;
  expect(watch(1 - Math.PI * 2, 0, 0.1).y).toBeCloseTo(before, 1);
  // What is behind them comes over the other shoulder without a jump.
  watch(3.1, 0);
  watch(-3.1, 0);
  expect(fastest).toBeLessThan(9);
});

test("a blow throws somebody away from it, and leaves them bent with both hands on their belly", () => {
  for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
    const { group, gait, hurt, bones } = newStudent();
    group.rotation.y = 0.8;
    const pass = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        gait.update(newMotion(), group, { yaw: 0, pitch: 0 }, 0, 1 / 60);
        hurt.update(0, 1 / 60);
        group.updateMatrixWorld(true);
      }
    };
    const at = (name: string) => bones[name]!.getWorldPosition(new Vector3());
    pass(1);
    const [head, hips, feet] = [at("head"), at("hips"), SIDES.map((side) => at(`foot${side}`))];
    hurt.lost = 0.25;
    hurt.hit(new Vector3(x, 0, z), group, 1);
    pass(0.12);
    expect(at("hips").sub(hips).dot(new Vector3(-x, 0, -z))).toBeGreaterThan(0.05);
    pass(3);
    expect(head.y - at("head").y).toBeGreaterThan(0.05);
    const belly = bones["chest"]!.localToWorld(new Vector3(0, -0.15, -0.12));
    for (const side of SIDES) expect(at(`hand${side}`).distanceTo(belly)).toBeLessThan(0.12);
    SIDES.forEach((side, i) => expect(at(`foot${side}`).distanceTo(feet[i]!)).toBeLessThan(0.02));
    // In the next match nothing of it is left.
    hurt.lost = 0;
    pass(3);
    expect(at("head").distanceTo(head)).toBeLessThan(0.01);
  }
});
