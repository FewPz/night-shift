import { expect, test } from "bun:test";
import { SCREEN_RISES_MS } from "@night-shift/shared";
import { RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import { Bone, Group, Vector3 } from "three";
import type { FigureInfo } from "../src/game/figure/format";
import { measureMotion, newMotion } from "../src/game/figure/motion";
import { Prowl } from "../src/game/figure/prowl";
import { Facing } from "../src/game/match/facing";

const file = Bun.gunzipSync(await Bun.file(new URL("../src/assets/figures/night-shift.bin", import.meta.url)).arrayBuffer()).buffer;
const info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, new DataView(file).getUint32(0, true)))) as FigureInfo;
const FRAME = 1 / 60;
/** What a foot stands on, seen from the ankle: its heel and its toes. */
const SOLE = [[0, -0.09, 0], [0, -0.086, -0.207]] as const;
/** The point of its blade, seen from its fist. */
const POINT = new Vector3(0.034, -0.291, -0.487);

/** What the player wants from a moment on: the way, and how fast. */
type Act = readonly [from: number, x: number, z: number, speed: number];
const [BACK, CORNERS] = [
  (speed: number): Act[] => [[0, 0, -1, speed], [1.2, 0, 1, speed]],
  (speed: number): Act[] => [[0, 0.7, -0.7, speed], [0.6, -0.7, -0.7, speed], [1.2, 0.7, -0.7, speed]],
];
const WAYS: Record<string, readonly Act[]> = {
  "turns back at a walk": BACK(WALK_SPEED),
  "turns back at a run": BACK(RUN_SPEED),
  "goes around corners at a walk": CORNERS(WALK_SPEED),
  "goes around corners at a run": CORNERS(RUN_SPEED),
  "starts and stops": [[0, 0, 0, 0], [0.4, 0, -1, RUN_SPEED], [1.6, 0, 0, 0]],
  "steps off to the left": [[0, 0, 0, 0], [0.4, -1, 0, WALK_SPEED], [1.4, 0, 0, 0]],
};

/** Lets the ghost go the way it does in a match, and dive when it should, and shows its bones after every picture. */
function go(acts: readonly Act[], see: (bone: (name: string) => Bone, prowl: Prowl, time: number) => void, dives = (_time: number) => false, until = 2.4): void {
  const group = new Group();
  const bones = info.bones.map(({ name }) => Object.assign(new Bone(), { name }));
  info.bones.forEach(({ parent, at }, i) => {
    const from = info.bones[parent]?.at ?? [0, 0, 0];
    bones[i]!.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    (bones[parent] ?? group).add(bones[i]!);
  });
  const named = Object.fromEntries(bones.map((bone) => [bone.name, bone]));
  const prowl = new Prowl(named);
  const [facing, motion, goes] = [new Facing(), newMotion(), { x: 0, z: 0 }];
  for (let time = 0; time < until; time += FRAME) {
    const [, x, z, speed] = acts.findLast(([from]) => from <= time)!;
    const wishes = { x: x * speed, z: z * speed };
    facing.update(goes, wishes, 0, FRAME);
    const change = Math.hypot(wishes.x - goes.x, wishes.z - goes.z);
    const share = Math.min(1, (15 * FRAME) / Math.max(change, 1e-6));
    goes.x += (wishes.x - goes.x) * share;
    goes.z += (wishes.z - goes.z) * share;
    const to = { x: group.position.x + goes.x * FRAME, z: group.position.z + goes.z * FRAME, yaw: facing.yaw };
    measureMotion(motion, to, group.position, group.rotation.y, FRAME);
    group.position.set(to.x, 0, to.z);
    group.rotation.y = to.yaw;
    prowl.update(motion, group, time, FRAME, dives(time));
    group.updateMatrixWorld(true);
    see((name) => named[name]!, prowl, time);
  }
}

for (const [name, acts] of Object.entries(WAYS)) {
  test(`it ${name} on feet that stay where they stand`, () => {
    const feet = (["L", "R"] as const).map((side) => ({ side, stood: false, was: SOLE.map(() => new Vector3()) }));
    let [slides, lowest] = [0, 1];
    go(acts, (bone, prowl) => {
      for (const foot of feet) {
        const now = SOLE.map((at) => bone(`foot${foot.side}`).localToWorld(new Vector3(...at)));
        const stands = prowl["footing"].wayOf(foot.side) === 1;
        // It rolls over whichever of the two is lower.
        const i = now[0]!.y < now[1]!.y ? 0 : 1;
        if (stands && foot.stood) slides = Math.max(slides, now[i]!.distanceTo(foot.was[i]!));
        [foot.stood, foot.was] = [stands, now];
      }
      lowest = Math.min(lowest, bone("hips").position.y);
    });
    // In metres for every picture. A foot that went along with the body would do 0.04 or more.
    expect(slides).toBeLessThan(0.005);
    // It does not have to go down to reach a foot that was left behind.
    expect(lowest).toBeGreaterThan(0.8);
  });
}

test("its cables lie on the floor from the beginning, and do not fly around in a turn", () => {
  const highest = (acts: readonly Act[]) => {
    let high = 0;
    go(acts, (bone) => {
      for (const name of ["trailLeft4", "trailLeft5", "trailRight4", "trailRight5"]) high = Math.max(high, bone(name).getWorldPosition(new Vector3()).y);
    });
    return high;
  };
  expect(highest([[0, 0, 0, 0]])).toBeLessThan(0.05);
  expect(highest(BACK(RUN_SPEED))).toBeLessThan(0.7);
});

test("it goes through the floor head first, leaves nothing above it, and stands there again", () => {
  const seen: { time: number; head: number; feet: number; highest: number }[] = [];
  let under = 0;
  go([[0, 0, 0, 0]], (bone, prowl, time) => {
    const high = (name: string) => bone(name).getWorldPosition(new Vector3()).y;
    const feet = Math.max(high("footL"), high("footR"));
    const blade = bone("weapon").localToWorld(POINT.clone()).y;
    seen.push({ time, head: high("head"), feet, highest: Math.max(feet, blade, ...["hips", "chest", "head", "handL", "handR"].map(high)) });
    under = prowl.under;
  }, (time) => time > 0.4 && time < 1.4, 1.6 + SCREEN_RISES_MS / 1000);
  const at = (time: number) => seen.findLast((moment) => moment.time <= time)!;
  expect(at(0.6).feet).toBeCloseTo(at(0.3).feet, 1);
  expect(seen.find(({ head }) => head < 0)!.feet).toBeGreaterThan(0);
  // It has turned around down there, to come up with its hands ahead.
  for (const time of [1.35, 1.43]) expect(at(time).highest).toBeLessThan(0);
  expect(under).toBe(0);
  expect(seen.at(-1)!.head).toBeCloseTo(at(0.3).head, 0);
});
