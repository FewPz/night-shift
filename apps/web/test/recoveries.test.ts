import { describe, expect, test } from "bun:test";
import { type Doing, DOING_MS } from "@night-shift/shared";
import { SCREENS } from "@night-shift/shared/map";
import { Dissolve } from "../src/game/figure/dissolve";
import type { Pose } from "../src/game/match/match-session";
import { comesAt, outOf, Recoveries } from "../src/game/match/recoveries";

const LASTS = DOING_MS.returns / 1000;
/** Metres ahead of a picture, and beside its middle. */
const seenFrom = (screen: (typeof SCREENS)[number], { x, z }: { x: number; z: number }) => {
  const angle = (screen.turn * Math.PI) / 180;
  const [dx, dz] = [x - screen.middle.x, z - screen.middle.z];
  return [dx * Math.sin(angle) + dz * Math.cos(angle), dx * Math.cos(angle) - dz * Math.sin(angle)] as const;
};

describe("coming out of a screen", () => {
  test("begins behind the picture, goes over its lower edge, and ends on the feet where the server has them", () => {
    for (const screen of SCREENS) {
      const first = comesAt(screen, 0);
      const [ahead, aside] = seenFrom(screen, first.at);
      expect(ahead).toBeLessThan(-1);
      expect(Math.abs(aside)).toBeLessThan(screen.size[0] / 2);
      expect(first.at.y).toBeGreaterThan(screen.middle.y - screen.size[1] / 2);
      const last = comesAt(screen, LASTS);
      expect(Math.hypot(last.at.x - screen.place.x, last.at.y - screen.place.y, last.at.z - screen.place.z)).toBeLessThan(0.001);
      expect([last.lies, Math.abs(last.tilt)]).toEqual([false, 0]);
      expect(last.at.yaw).toBe(outOf(screen));
    }
  });

  test("goes on without a jump, never back, and stays over the floor", () => {
    for (const screen of SCREENS) {
      let before = comesAt(screen, 0);
      for (let seconds = 0.01; seconds <= LASTS; seconds += 0.01) {
        const now = comesAt(screen, seconds);
        const [from, to] = [seenFrom(screen, before.at)[0], seenFrom(screen, now.at)[0]];
        expect(to).toBeGreaterThanOrEqual(from - 0.001);
        expect(Math.hypot(now.at.x - before.at.x, now.at.y - before.at.y, now.at.z - before.at.z)).toBeLessThan(0.09);
        expect(Math.abs(now.tilt - before.tilt)).toBeLessThan(0.08);
        expect(now.at.y).toBeGreaterThanOrEqual(screen.place.y - 0.001);
        before = now;
      }
    }
  });

  test("leaves time to get up before they can walk", () => {
    expect(comesAt(SCREENS[0]!, LASTS - 1.05).lies).toBe(false);
  });
});

describe("what a screen shows", () => {
  const newMatch = () => {
    const doing: Record<string, Doing> = { helper: "", friend: "" };
    const at: Record<string, Pick<Pose, "x" | "y" | "z">> = { helper: SCREENS[2]!.aid, friend: { x: 0, y: 0, z: 0 } };
    const recoveries = new Recoveries({ bodyOf: (id: string) => ({ doing: doing[id] }) as never, readPose: (id: string, pose: Pose) => Boolean(Object.assign(pose, at[id])) });
    let now = 1000;
    const run = (ms: number) => {
      for (const end = now + ms; now < end; ) recoveries.update(["helper", "friend"], (now += 20));
      return recoveries.shown().map(({ screen, state }) => [screen.id, state]);
    };
    return { doing, at, recoveries, run };
  };

  test("how far it is, and then whoever comes out of it", () => {
    const { doing, at, recoveries, run } = newMatch();
    expect(run(100)).toEqual([]);
    doing.helper = "recovers";
    expect(run(4000)).toEqual([[SCREENS[2]!.id, "recovers"]]);
    expect(recoveries.shown()[0]!.share).toBeCloseTo(0.5, 1);
    run(3980);
    [doing.helper, doing.friend, at.friend] = ["", "returns", SCREENS[2]!.place];
    expect(run(500)).toEqual([[SCREENS[2]!.id, "returns"]]);
    expect(recoveries.returning("friend")!.seconds).toBeCloseTo(0.48, 1);
    expect(recoveries.returning("helper")).toBeUndefined();
    doing.friend = "";
    expect(run(100)).toEqual([]);
  });

  test("that it has stopped, for a moment, or that somebody tries again", () => {
    const { doing, run } = newMatch();
    doing.helper = "recovers";
    run(3000);
    doing.helper = "";
    expect(run(100)).toEqual([[SCREENS[2]!.id, "fails"]]);
    doing.helper = "recovers";
    expect(run(100)).toEqual([[SCREENS[2]!.id, "recovers"]]);
    doing.helper = "";
    run(100);
    expect(run(1700)).toEqual([]);
  });
});

describe("falling apart into pixels", () => {
  const run = (dissolve: Dissolve, life: "up" | "down" | "dead", held: boolean, seconds: number) => {
    let begun = 0;
    for (let t = 0; t < seconds; t += 0.02) begun += Number(dissolve.update(life, held, 0.02));
    return begun;
  };

  test("begins once, a moment after the ghost has let go, and ends with nothing left", () => {
    const dissolve = new Dissolve();
    run(dissolve, "up", false, 1);
    run(dissolve, "down", true, 2);
    expect(run(dissolve, "dead", true, 2)).toBe(0);
    expect(dissolve.gone).toBe(0);
    expect(run(dissolve, "dead", false, 1.8)).toBe(1);
    expect(dissolve.gone).toBeGreaterThan(0.2);
    expect(run(dissolve, "dead", false, 3)).toBe(0);
    expect(dissolve.gone).toBe(1);
    // A friend brings them back.
    run(dissolve, "up", false, 0.5);
    expect(dissolve.gone).toBeGreaterThan(0.3);
    run(dissolve, "up", false, 1);
    expect(dissolve.gone).toBe(0);
  });

  test("is over already for whoever was dead before anybody saw them", () => {
    const dissolve = new Dissolve();
    expect(run(dissolve, "dead", false, 0.1)).toBe(0);
    expect(dissolve.gone).toBe(1);
  });
});
