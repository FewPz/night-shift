import { expect, test } from "bun:test";
import { DOING_MS } from "@night-shift/shared";
import { gateAt, GATES } from "@night-shift/shared/map";
import type { PlayerState } from "@night-shift/shared/net";
import { Vector3 } from "three";
import { newHold } from "../src/game/figure/at-work";
import { GateWork, LINES, placeAtGate, pulledAt } from "../src/game/match/gate-work";
import { GateViews } from "../src/game/things/gate-views";

test("somebody stands on their side of a doorway to put something up, and looks through it", () => {
  for (const gate of GATES) {
    for (const side of [1, -1]) {
      const { place, facing } = placeAtGate(gate, { x: gate.x + (gate.alongX ? 0.4 : side), z: gate.z + (gate.alongX ? side : 0.4) });
      expect(gateAt(GATES, place)?.id).toBe(gate.id);
      expect(Math.sign(gate.alongX ? place.z - gate.z : place.x - gate.x)).toBe(side);
      // One step ahead they are in the middle of it.
      expect(Math.hypot(place.x - Math.sin(facing) * 0.5 - gate.x, place.z - Math.cos(facing) * 0.5 - gate.z)).toBeLessThan(0.001);
    }
  }
});

test("hands pull line after line from the middle to the posts, and never jump", () => {
  for (const gate of [GATES.find(({ alongX }) => alongX)!, GATES.find(({ alongX }) => !alongX)!]) {
    const { place } = placeAtGate(gate, { x: gate.x + 1, z: gate.z + 1 });
    let doing: PlayerState["doing"] = "";
    const work = new GateWork({ bodyOf: () => ({ doing }) as PlayerState, readPose: (_, to) => Boolean(Object.assign(to, place)) });
    work.update(["one"], 0);
    expect(work.handsOf("one")).toBeUndefined();
    doing = "ties";
    const [holds, before] = [{ L: newHold(), R: newHold() }, { L: new Vector3(), R: new Vector3() }];
    for (let ms = 0; ms <= DOING_MS.ties; ms += 10) {
      work.update(["one"], 1000 + ms);
      for (const side of ["L", "R"] as const) {
        const { at } = holds[side];
        work.handsOf("one")!.hold(side, holds[side]);
        if (ms > 0) expect(at.distanceTo(before[side])).toBeLessThan(0.05);
        before[side].copy(at);
        expect(Math.hypot(at.x - gate.x, at.z - gate.z)).toBeLessThan(gate.half);
      }
      expect(holds.L.at.distanceTo(holds.R.at)).toBeGreaterThan(0.05);
    }
    expect(holds.R.at.y).toBeCloseTo(gate.y + LINES.at(-1)!);
    expect([...work.begun()]).toEqual([[gate.id, 1]]);
    doing = "";
    work.update(["one"], 9000);
    expect([...work.begun()]).toEqual([]);
  }
  expect(LINES.map((_, i) => [pulledAt(0, i), pulledAt(1, i)])).toEqual(LINES.map(() => [0, 1]));
});

test("a cable is seen while it is tied, as long as it is up, and until it has fallen down", () => {
  const views = new GateViews();
  const { id } = GATES[0]!;
  // The posts, their lamps, the cables and what somebody sees before.
  const seen = () => views.group.children.slice(2).filter(({ visible }) => visible).length;
  const show = (tied: string[], begun: [string, number][] = [], offered = "") => views.update({ tied, begun, carries: "trap", offered }, 0, 0.1);
  show([]);
  expect(seen()).toBe(0);
  show([], [], id);
  expect(seen()).toBe(1);
  show([], [[id, 0.5]]);
  expect(seen()).toBe(1);
  show([id]);
  expect(seen()).toBe(1);
  show([]);
  expect(seen()).toBe(1);
  for (let i = 0; i < 5; i++) show([]);
  expect(seen()).toBe(0);
});
