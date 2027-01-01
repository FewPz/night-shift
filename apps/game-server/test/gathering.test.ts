import { PUBLIC_ROOM } from "@night-shift/shared";
import { expect, test } from "vitest";
import { Gathering } from "../src/rooms/gathering";

const { waits, waitsFull, loads } = PUBLIC_ROOM;

/** A line-up with a clock that only moves when the test says so. */
function setup() {
  const gathering = new Gathering();
  const players = new Map<string, { connected: boolean; ready: boolean }>();
  const time = { now: 10_000 };
  const load = (...ids: string[]) => {
    for (const id of ids) {
      players.set(id, { connected: true, ready: false });
      gathering.expect(id, time.now);
    }
  };
  const see = (...ids: string[]) => ids.forEach((id) => gathering.arrive(id, time.now));
  const come = (...ids: string[]) => {
    load(...ids);
    see(...ids);
  };
  const ready = (...ids: string[]) => ids.forEach((id) => (players.get(id)!.ready = true));
  const go = (...ids: string[]) =>
    ids.forEach((id) => {
      players.delete(id);
      gathering.forget(id);
    });
  const after = (ms: number) => {
    time.now += ms;
    return gathering.update([...players], time.now);
  };
  return { players, load, see, come, ready, go, after };
}

test("two wait for a third, even if both are ready", () => {
  const { come, ready, after } = setup();
  come("a", "b");
  ready("a", "b");
  expect(after(0)).toEqual({ left: 0, begins: false, late: [] });
  expect(after(300_000)).toEqual({ left: 0, begins: false, late: [] });
  come("c");
  expect(after(0)).toEqual({ left: waits / 1000, begins: false, late: [] });
  ready("c");
  expect(after(0)).toEqual({ left: 0, begins: true, late: [] });
});

test("whoever is not ready in time has to go, and the others begin", () => {
  const { come, ready, go, after } = setup();
  come("a", "b", "c", "d");
  after(0);
  ready("a", "b", "c");
  expect(after(waits - 1)).toEqual({ left: 1, begins: false, late: [] });
  expect(after(1)).toEqual({ left: 0, begins: false, late: ["d"] });
  go("d");
  expect(after(0).begins).toBe(true);
});

test("with fewer than three left the room waits on, and the time begins again with the next one", () => {
  const { come, ready, go, after } = setup();
  come("a", "b", "c");
  after(0);
  ready("a", "b");
  expect(after(waits).late).toEqual(["c"]);
  go("c");
  expect(after(0)).toEqual({ left: 0, begins: false, late: [] });
  come("d");
  expect(after(0).left).toBe(waits / 1000);
});

test("a full room has less time, and nobody makes it longer by leaving", () => {
  const { come, go, after } = setup();
  come("a", "b", "c", "d");
  after(0);
  come("e");
  expect(after(1000).left).toBe(waitsFull / 1000);
  go("e");
  expect(after(5000).left).toBe(waitsFull / 1000 - 5);
});

test("whoever comes at the last moment still gets time to be ready", () => {
  const { come, after } = setup();
  come("a", "b", "c");
  after(0);
  expect(after(waits - 2000).left).toBe(2);
  come("d");
  expect(after(0).left).toBe(waitsFull / 1000);
});

test("the clock waits for a page that still loads, but not for ever", () => {
  const { load, see, come, after } = setup();
  come("a", "b", "c");
  after(0);
  load("slow", "never");
  expect(after(waits - 1000).left).toBe(waitsFull / 1000);
  see("slow");
  expect(after(5000).left).toBe(waitsFull / 1000);
  // Since "never" has joined, `waits - 1000 + 5000` have passed.
  after(loads - waits - 4000);
  expect(after(waitsFull - 1).late).toEqual([]);
  expect(after(1).late).toEqual(["a", "b", "c", "slow", "never"]);
});

test("a lost connection does not stop the others, and costs the place at the end", () => {
  const { players, come, ready, after } = setup();
  come("a", "b", "c", "d");
  after(0);
  players.get("d")!.connected = false;
  ready("a", "b");
  expect(after(waits).late).toEqual(["c", "d"]);
  ready("c");
  expect(after(0).begins).toBe(true);
});
