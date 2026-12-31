import { expect, test } from "bun:test";
import { RINGS_MS, type SearchCheck, WAIT_MS } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox } from "@night-shift/shared/map";
import type { Controls } from "../src/game/match/controls";
import type { MatchSession, Pose } from "../src/game/match/match-session";
import { OwnSearch } from "../src/game/match/own-search";

const BOX = "lifts-equipment";
const SPOT = IT_BUILDING.data.boxes.find(({ id }) => id === BOX)!;
const CHECK: SearchCheck = { index: 0, ring: RINGS_MS.equipment[0]!, marks: [0.3, 0.7] };
/** When the light is on the first mark and on the second one, counted from the beginning of the check. */
const [ON_E, ON_Q] = CHECK.marks.map((mark) => WAIT_MS + mark * CHECK.ring) as [number, number];

/** Somebody in front of a box. The server only does what the test says. */
function setUp() {
  const server = { at: "", answers: true };
  const sent: string[] = [];
  const slams: string[] = [];
  const session = {
    selfId: "me",
    asks: () => () => server.answers,
    boxOf: () => server.at,
    search: (id: string) => sent.push(`search ${id}`),
    stopSearch: (jammed: boolean) => sent.push(jammed ? "stop, jammed" : "stop"),
    pressAtBox: ({ key }: { key: string }) => sent.push(key),
  } as unknown as MatchSession;
  const own = new OwnSearch(session, (id) => slams.push(id));
  const controls = {} as Controls;
  const pose: Pose = { ...placeAtBox(SPOT), yaw: 0 };
  const update = (now: number) => own.update(now, pose, controls);
  return { server, sent, slams, own, controls, pose, update };
}

/** On their knees since 0, and the lid jams at 3000. */
function jammed() {
  const all = setUp();
  all.own.begin(BOX, 0);
  all.update(0);
  all.server.at = BOX;
  all.update(100);
  all.own.jam(CHECK, 3000);
  all.sent.length = 0;
  return all;
}

test("they walk up to the box first, and kneel down when they are there", () => {
  const { own, controls, pose, update, sent } = setUp();
  pose.x += 0.5;
  own.begin(BOX, 0);
  update(0);
  expect(controls.guide?.x).toBeCloseTo(-0.5);
  expect([own.box, own.kneels, sent]).toEqual([BOX, false, []]);
  pose.x -= 0.5;
  update(300);
  expect([own.kneels, sent]).toEqual([true, [`search ${BOX}`]]);
  expect(controls.guide).toMatchObject({ x: 0, z: 0 });
});

test("whoever hits both marks stays at the box", () => {
  const { own, update, sent, slams } = jammed();
  own.press("E", 3000 + ON_E);
  own.press("Q", 3000 + ON_Q);
  update(3000 + CHECK.ring + WAIT_MS + 500);
  expect([own.kneels, sent, slams]).toEqual([true, ["E", "Q"], []]);
  expect(own.ring(3000 + CHECK.ring + WAIT_MS + 500)).toBeUndefined();
});

test("whoever misses a mark gets up at once, and can walk", () => {
  const { own, controls, update, sent, slams } = jammed();
  own.press("Q", 3000 + ON_E);
  expect([own.kneels, own.box, sent, slams]).toEqual([false, "", ["Q", "stop, jammed"], [BOX]]);
  update(3000 + ON_E + 16);
  expect(controls.guide).toBeUndefined();
  expect(own.ring(3000 + ON_E + 16)?.missed).toBe(true);
});

test("a mark that nobody hits is a miss as well", () => {
  const { own, update, sent, slams } = jammed();
  update(3000 + ON_E + 0.08 * CHECK.ring);
  expect([own.kneels, sent, slams]).toEqual([false, ["stop, jammed"], [BOX]]);
});

test("the E of a missed check does not begin a new search", () => {
  const { own } = jammed();
  const missed = 3000 + WAIT_MS + 20;
  own.press("E", missed);
  for (const later of [0, 16, 400]) own.begin(BOX, missed + later);
  expect([own.mayBegin(missed + 400), own.box]).toEqual([false, ""]);
  own.begin(BOX, missed + 1500);
  expect(own.box).toBe(BOX);
});

test("the slam that the server tells about is not shown twice", () => {
  const { own, slams } = jammed();
  own.press("Q", 3000 + ON_E);
  expect(slams).toEqual([BOX]);
  expect(own.hear(BOX, 3000 + ON_E + 90)).toBe(true);
  // The next one is somebody else's.
  expect(own.hear(BOX, 9000)).toBe(false);
  expect(slams).toEqual([BOX]);
});

test("the server has the last word about a miss", () => {
  const { own, slams } = jammed();
  own.press("E", 3000 + ON_E);
  own.press("Q", 3000 + ON_Q);
  // By now the ring has gone, and only the miss brings it back.
  const later = 3000 + ON_Q + 600;
  expect(own.ring(later)).toBeUndefined();
  expect(own.hear(BOX, later)).toBe(true);
  expect([own.kneels, own.box, slams, own.ring(later)?.missed]).toEqual([false, "", [BOX], true]);
});

test("a lid that slips out of somebody else's hands does not bring an old ring back", () => {
  const { own } = jammed();
  own.press("E", 3000 + ON_E);
  own.press("Q", 3000 + ON_Q);
  own.stop(8000);
  own.begin(BOX, 9000);
  own.hear(BOX, 9100);
  expect([own.box, own.ring(9100)]).toEqual(["", undefined]);
});

test("whoever walks away ends the search quietly, but not while the lid jams", () => {
  const quiet = setUp();
  expect(quiet.own.stop(0)).toBe(false);
  quiet.own.begin(BOX, 0);
  quiet.update(0);
  expect(quiet.own.stop(500)).toBe(true);
  expect([quiet.own.box, quiet.sent, quiet.slams]).toEqual(["", [`search ${BOX}`, "stop"], []]);

  const { own, slams, sent } = jammed();
  own.stop(3500);
  expect([own.box, sent, slams]).toEqual(["", ["stop, jammed"], [BOX]]);
});

test("whoever walks away and comes back at once is not sent away by what the server says about the first time", () => {
  const { own, server, update } = setUp();
  server.answers = false;
  own.begin(BOX, 0);
  update(0);
  own.stop(50);
  own.begin(BOX, 100);
  update(100);
  // The answers to both of them, and to the end of the first one, come one after the other.
  for (const [at, now] of [[BOX, 210], ["", 260], ["", 1700], [BOX, 1710]] as const) {
    server.at = at;
    update(now);
    expect(own.kneels).toBe(true);
  }
  server.answers = true;
  update(1720);
  expect(own.kneels).toBe(true);
  server.at = "";
  update(1800);
  expect(own.kneels).toBe(false);
});

test("nobody stays on their knees when the server does not want them there", () => {
  const unheard = setUp();
  unheard.server.answers = false;
  unheard.own.begin(BOX, 0);
  unheard.update(0);
  // The question may still be on its way, however long that takes.
  unheard.update(5000);
  expect(unheard.own.kneels).toBe(true);
  unheard.server.answers = true;
  unheard.update(5100);
  expect([unheard.own.kneels, unheard.own.box, unheard.sent.at(-1)]).toEqual([false, "", "stop"]);

  const { own, server, update } = jammed();
  server.at = "";
  update(3100);
  expect([own.kneels, own.box]).toEqual([false, ""]);
});
