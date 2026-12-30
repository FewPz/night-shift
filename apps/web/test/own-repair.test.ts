import { expect, test } from "bun:test";
import { COMMAND_MS, LOOK_AT_MS, type RepairCommand } from "@night-shift/shared";
import { IT_BUILDING, placesAtRack } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import type { Controls } from "../src/game/match/controls";
import type { MatchSession, Pose } from "../src/game/match/match-session";
import { commandKey, OwnRepair } from "../src/game/match/own-repair";

const SPOT = IT_BUILDING.data.racks[1]!;
const RACK = SPOT.id;
const [KEYS, LEFT, RIGHT] = placesAtRack(SPOT);
const PING: RepairCommand = { text: "ping", hidden: [] };
const REBOOT: RepairCommand = { text: "reboot", hidden: [2, 4] };
const letter = (key: string) => ({ key, code: `Key${key.toUpperCase()}` });

/** Somebody in front of a rack. The server only does what the test says. `blocked` are the places where something stands. */
function setUp(easy = false, blocked: readonly Vec3[] = []) {
  /** `taken` are the places that others have. */
  const server = { at: "", answers: true, taken: [] as number[] };
  const sent: string[] = [];
  const sparks: string[] = [];
  const session = {
    selfId: "me",
    asks: () => () => server.answers,
    world: { isClear: ({ x, z }: Vec3) => !blocked.some((place) => place.x === x && place.z === z) },
    rackOf: () => server.at,
    isPlaceFree: (_: string, place: number) => !server.taken.includes(place),
    repair: (id: string, place: number, easy: boolean) => sent.push(`repair ${id} at ${place}${easy ? " with arrows" : ""}`),
    stopRepair: (typing: boolean) => sent.push(typing ? "stop, typing" : "stop"),
    pressAtRack: ({ key }: { key: string }) => sent.push(key),
  } as unknown as MatchSession;
  const own = new OwnRepair(session, () => easy, (id) => sparks.push(id));
  const controls = {} as Controls;
  const pose: Pose = { ...KEYS, yaw: 0 };
  const update = (now: number) => {
    controls.guide = undefined;
    own.update(now, pose, controls);
  };
  const type = (keys: string, from: number, each = 100) => [...keys].forEach((key, i) => own.press(letter(key), from + i * each));
  return { server, sent, sparks, own, controls, pose, update, type };
}

/** At the rack since 0, and a command comes at 3000. */
function asked(command = PING) {
  const all = setUp();
  all.own.begin(RACK, all.pose, 0);
  all.update(0);
  all.server.at = RACK;
  all.update(100);
  all.own.ask(command, 3000);
  all.sent.length = 0;
  return all;
}

test("they walk up to the rack first, and stay there for as long as the server says", () => {
  const { own, server, controls, pose, update, sent } = setUp(true);
  pose.z -= 0.4;
  own.begin(RACK, pose, 0);
  update(0);
  expect(controls.guide?.z).toBeCloseTo(0.4);
  expect([own.rack, own.works, sent]).toEqual([RACK, false, []]);
  pose.z += 0.4;
  update(300);
  expect([own.works, sent]).toEqual([true, [`repair ${RACK} at 0 with arrows`]]);
  server.at = RACK;
  update(400);
  expect(controls.guide).toMatchObject({ x: 0, z: 0 });
  // The drive is in, and they have no cable.
  server.at = "";
  update(2400);
  expect([own.works, own.rack, sent.at(-1)]).toEqual([false, "", "stop"]);
});

test("whoever types a command stays at the rack", () => {
  const { own, update, sent, sparks, type } = asked();
  type("ping", 3500, 300);
  expect(own.card(4500)).toMatchObject({ text: "ping", typed: 4, end: "fast" });
  update(3000 + COMMAND_MS + 500);
  expect([own.works, sent, sparks]).toEqual([true, [..."ping"], []]);
  expect(own.card(3000 + COMMAND_MS + 500)).toBeUndefined();
});

test("a wrong key is a miss at once, and they can run", () => {
  const { own, controls, update, sent, sparks, type } = asked();
  type("pl", 3500);
  expect([own.works, sent, sparks]).toEqual([false, ["p", "l", "stop, typing"], [RACK]]);
  expect(own.card(3700)).toMatchObject({ typed: 1, end: "missed" });
  update(3700);
  expect(controls.guide).toBeUndefined();
  // What is left of the command does not switch the torch off, but nobody has to wait before they run.
  expect([own.press(letter("f"), 3700), own.press(letter("w"), 3700)]).toEqual([true, false]);
  expect([own.mayBegin(3700), own.mayBegin(6000)]).toEqual([false, true]);
  // The server says the same later, and it does not spark again.
  expect([own.hear({ rack: RACK, by: "me" }, 3800), sparks]).toEqual([true, [RACK]]);
});

test("a miss of somebody else at the same rack is not theirs", () => {
  const { own, sent, sparks } = asked();
  expect([own.hear({ rack: RACK, by: "a friend" }, 3500), own.works, own.card(3500)?.end, sent, sparks]).toEqual([false, true, "", [], []]);
});

test("the keys come first, and then the nearest place that is free", () => {
  const { own, server } = setUp();
  const placeFrom = (from: Vec3) => own.seatFor(RACK, from)?.place;
  expect([own.seatsAt(RACK), placeFrom(LEFT), placeFrom(RIGHT)]).toEqual([3, 0, 0]);
  server.taken = [0];
  expect([placeFrom(LEFT), placeFrom(RIGHT)]).toEqual([1, 2]);
  server.taken = [0, 1];
  expect(placeFrom(LEFT)).toBe(2);
  server.taken = [0, 1, 2];
  own.begin(RACK, LEFT, 0);
  expect([placeFrom(LEFT), own.rack]).toEqual([undefined, ""]);
});

test("nobody works where something stands", () => {
  const { own, server } = setUp(false, [RIGHT]);
  server.taken = [0];
  expect([own.seatsAt(RACK), own.seatFor(RACK, RIGHT)?.place]).toEqual([2, 1]);
  own.begin(RACK, RIGHT, 0);
  expect([own.rack, own.place]).toEqual([RACK, 1]);
  server.taken = [0, 1];
  expect(own.seatFor(RACK, RIGHT)).toBeUndefined();
});

test("a command that is not finished in time is a miss as well", () => {
  const { own, update, sent, sparks, type } = asked();
  type("pin", 3500);
  update(3000 + COMMAND_MS + 1);
  expect([own.works, sent.at(-1), sparks]).toEqual([false, "stop, typing", [RACK]]);
});

test("some keys are covered after a moment, until they are typed", () => {
  const { own, type } = asked(REBOOT);
  expect(own.card(3000 + LOOK_AT_MS - 1)?.covered).toEqual([]);
  expect(own.card(3000 + LOOK_AT_MS + 1)?.covered).toEqual([2, 4]);
  type("reb", 4000);
  expect(own.card(4400)?.covered).toEqual([4]);
});

test("nobody can begin with two racks, or answer when nothing is asked", () => {
  const { own, pose, sent } = setUp();
  own.ask(PING, 0);
  expect([own.card(0), own.press(letter("p"), 1000), sent]).toEqual([undefined, false, []]);
  own.begin(RACK, pose, 0);
  own.begin(IT_BUILDING.data.racks[0]!.id, pose, 0);
  expect(own.rack).toBe(RACK);
  expect([own.stop(10), own.stop(20), own.rack, sent]).toEqual([true, false, "", []]);
});

test("keys count by what is printed on them, whatever the keyboard writes", () => {
  expect(commandKey({ key: "ย", code: "KeyP" }, PING)).toBe("p");
  expect(commandKey({ key: "P", code: "KeyP" }, PING)).toBe("p");
  // On a French keyboard, A is where others have Q.
  expect(commandKey({ key: "a", code: "KeyQ" }, PING)).toBe("a");
  expect(commandKey({ key: "Shift", code: "ShiftLeft" }, PING)).toBeUndefined();
  const arrows = { text: "↑←" };
  expect([commandKey({ key: "ArrowUp", code: "ArrowUp" }, arrows), commandKey({ key: "ฟ", code: "KeyA" }, arrows), commandKey({ key: "e", code: "KeyE" }, arrows)]).toEqual(["↑", "←", undefined]);
});
