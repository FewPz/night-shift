import { beforeEach, describe, expect, test } from "bun:test";
import { type Doing, DOING_MS, LIFT } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import type { LiftDoes } from "@night-shift/shared/net";
import { CABIN, LIFT_DOOR, liftDoorsOf } from "../src/game/building/lifts";
import type { Pose } from "../src/game/match/match-session";
import { LOOKS_OUT, Riding } from "../src/game/match/riding";
import { type Cue, listen } from "../src/game/sound/cues";

const { lifts } = IT_BUILDING.data;
const RIGHT = lifts.findIndex(({ id }) => id === "right");
const [below, above] = lifts[RIGHT]!.stops.map(({ at: [x, y, z] }) => ({ x, y, z })) as [Omit<Pose, "yaw">, Omit<Pose, "yaw">];
const DOOR_Z = 25;
/** Milliseconds between two pictures, and how far somebody reaches to each side, in metres. */
const [FRAME, HALF] = [20, 0.22];

let heard: Cue[] = [];
beforeEach(() => {
  heard = [];
  listen((cue) => void heard.push(cue));
});

/** Five people in front of the right lift on floor 1, without a server. */
function newRiding() {
  const people = new Map([[-0.9, 0.5], [0, 0], [1, 0.9], [0.4, -0.5], [-0.3, 1.2]].map(([x, z], place) => [`${place}`, { doing: "" as Doing, place, at: { ...below, x: below.x + x!, z: below.z + z!, yaw: 0.4 } }]));
  const lift = { at: 0, does: "waits" as LiftDoes };
  const readPose = (id: string, into: Pose) => Boolean(Object.assign(into, people.get(id)!.at));
  const riding = new Riding({ bodyOf: (id: string) => people.get(id) as never, placeOf: (id) => people.get(id)!.place, readPose, lifts: { get: (id: string) => (id === "right" ? lift : { at: 0, does: "waits" }) } as never });
  let now = 1000;
  const run = (ms: number, look?: () => void) => {
    for (let past = 0; past < ms; past += FRAME) {
      riding.update(people.keys(), (now += FRAME), FRAME / 1000);
      look?.();
    }
  };
  const seen = (id: string) => {
    const pose = { x: 0, y: 0, z: 0, yaw: 0 };
    readPose(id, pose);
    riding.place(id, pose);
    return pose;
  };
  const all = (doing: Doing) => people.forEach((one) => (one.doing = doing));
  /** The lift leaves with everybody, and takes them up. */
  const board = (look?: () => void) => {
    lift.does = "leaves";
    run(LIFT.leaves - DOING_MS.boards, look);
    all("boards");
    run(DOING_MS.boards, look);
  };
  const arrive = () => {
    Object.assign(lift, { at: 1, does: "waits" });
    all("alights");
    for (const { at } of people.values()) at.y = above.y;
  };
  run(100);
  return { riding, people, lift, run, seen, all, board, arrive };
}

describe("a lift", () => {
  test("opens at once for whoever wants to leave, and is shut when it does", () => {
    const { riding, board } = newRiding();
    const open: number[] = [];
    board(() => open.push(riding.openOf("right", 0)));
    expect([open[0]! < 0.1, open[Math.ceil(400 / FRAME)], open.at(-1), riding.openOf("right", 1)]).toEqual([true, 1, 0, 0]);
    expect(heard).toEqual(["lift-opens", "lift-closes"]);
  });

  test("lets everybody in and out between its leaves, and nowhere through the wall", () => {
    const { riding, people, board, arrive, run, seen } = newRiding();
    let floor: 0 | 1 = 0;
    const look = () => {
      for (const id of people.keys()) {
        const { x, z } = seen(id);
        if (Math.abs(z - DOOR_Z) > 0.12) continue;
        expect(Math.abs(x - below.x) + HALF).toBeLessThan((LIFT_DOOR.width / 2) * riding.openOf("right", floor) + 0.02);
      }
    };
    board(look);
    arrive();
    floor = 1;
    run(DOING_MS.alights, look);
  });

  test("has a place for everybody in its cabin, where they look out", () => {
    const { people, board, seen } = newRiding();
    board();
    const poses = [...people.keys()].map(seen);
    for (const { x, z, yaw } of poses) {
      expect(Math.abs(x - below.x) + HALF).toBeLessThan(CABIN.width / 2);
      expect(z + HALF).toBeLessThan(DOOR_Z - CABIN.behind);
      expect(z - HALF).toBeGreaterThan(DOOR_Z - CABIN.behind - CABIN.depth);
      expect(Math.cos(yaw - LOOKS_OUT)).toBeCloseTo(1);
    }
    const apart = poses.flatMap((a, i) => poses.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)));
    expect(Math.min(...apart)).toBeGreaterThan(2 * HALF);
  });

  test("lets them out on the other floor, where they stand in front of it, and shuts behind them", () => {
    const { riding, people, board, arrive, run, seen, all } = newRiding();
    board();
    const inside = seen("1");
    arrive();
    // They are at the same place of the cabin, one floor higher.
    expect([seen("1").x, seen("1").y, seen("1").z]).toEqual([inside.x, above.y, inside.z]);
    run(DOING_MS.alights);
    for (const [id, { at }] of people) expect(Math.hypot(seen(id).x - at.x, seen(id).z - at.z)).toBeLessThan(0.05);
    all("");
    run(500);
    expect(seen("1")).toEqual(people.get("1")!.at);
    run(2500);
    expect([riding.openOf("right", 0), riding.openOf("right", 1)]).toEqual([0, 0]);
  });

  test("lets whoever does not come along out again before it shuts", () => {
    const { riding, people, lift, run, seen } = newRiding();
    const one = people.get("1")!;
    lift.does = "leaves";
    run(LIFT.leaves - DOING_MS.boards);
    one.doing = "boards";
    run(DOING_MS.boards * 0.75);
    expect(seen("1").z).toBeLessThan(DOOR_Z - 0.5);
    // The ghost cuts the power.
    [one.doing, lift.does] = ["", "dead"];
    let last = seen("1").z;
    run(500, () => {
      expect(seen("1").z).toBeGreaterThanOrEqual(last);
      last = seen("1").z;
      if (Math.abs(last - DOOR_Z) < 0.15) expect(riding.openOf("right", 0)).toBeGreaterThan(0.6);
    });
    expect(seen("1")).toEqual(one.at);
    run(500);
    expect(riding.openOf("right", 0)).toBe(0);
  });

  test("nobody goes faster than they could run", () => {
    const { people, board, arrive, run, seen } = newRiding();
    const last = new Map<string, Pose>();
    const look = () => {
      for (const id of people.keys()) {
        const [before, pose] = [last.get(id), seen(id)];
        if (before && before.y === pose.y) expect(Math.hypot(pose.x - before.x, pose.z - before.z) / (FRAME / 1000)).toBeLessThan(6);
        last.set(id, pose);
      }
    };
    board(look);
    arrive();
    run(DOING_MS.alights, look);
  });
});

test("the building has six doors, and those on the left of floor 1 and on the right of floor 3 never open", () => {
  const doors = liftDoorsOf(IT_BUILDING.data).map(({ at, opens }) => [at[1], at[0] < 14.5 ? "left" : "right", opens && `${lifts[opens.lift]!.id} to ${opens.goal}`]);
  expect(doors).toEqual([
    [0, "left", undefined], [0, "right", "right to 2"],
    [4.8, "left", "left to 3"], [4.8, "right", "right to 1"],
    [8.7, "left", "left to 2"], [8.7, "right", undefined],
  ]);
});
