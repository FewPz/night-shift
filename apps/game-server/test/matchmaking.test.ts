import { MATCH_PLAYER_COUNT, QUICK_MATCH } from "@night-shift/shared";
import { describe, expect, test } from "vitest";
import { Matchmaking, type PublicRoom } from "../src/rooms/matchmaking";

/** Rooms without a server behind them, and a clock that stands still. */
function setup() {
  const time = { now: 1000 };
  const rooms: (PublicRoom & { inside: string[]; waits: boolean })[] = [];
  const matchmaking: Matchmaking = new Matchmaking(
    async () => {
      // The real one takes a while as well.
      await new Promise((resolve) => setTimeout(resolve, 5));
      open();
    },
    () => time.now,
  );
  function open(...inside: string[]) {
    const room = { id: `room-${rooms.length + 1}`, inside, waits: true, isOpen: () => room.waits, players: () => room.inside };
    rooms.push(room);
    matchmaking.add(room);
    return room;
  }
  /** Somebody whose page gets there. */
  const enter = (room: (typeof rooms)[number], playerId: string) => {
    const may = matchmaking.admit(room, playerId);
    if (may) room.inside.push(playerId);
    return may;
  };
  return { time, rooms, matchmaking, open, enter };
}

const people = (count: number, from = 1) => Array.from({ length: count }, (_, i) => `p${from + i}`);

describe("finding a room", () => {
  test("ten people at once get two full rooms, and never one with more than five", async () => {
    const { matchmaking, rooms } = setup();
    const found = await Promise.all(people(10).map((id) => matchmaking.find(id)));
    expect(rooms.length).toBe(2);
    expect(rooms.map(({ id }) => found.filter((other) => other === id).length)).toEqual([MATCH_PLAYER_COUNT, MATCH_PLAYER_COUNT]);
  });

  test("the last place goes to one of two who ask at the same moment", async () => {
    const { matchmaking, open } = setup();
    const room = open(...people(4));
    const [first, second] = await Promise.all([matchmaking.find("a"), matchmaking.find("b")]);
    expect([first === room.id, second === room.id]).toEqual([true, false]);
  });

  test("the fullest room comes first, and none whose match has begun", async () => {
    const { matchmaking, open } = setup();
    const [, fuller, running] = [open("a"), open("b", "c"), open("d", "e", "f")];
    running.waits = false;
    expect(await matchmaking.find("x")).toBe(fuller.id);
    // Those who are still on their way count as well.
    const [one, other] = [await matchmaking.find("y"), await matchmaking.find("z")];
    expect([one, other]).toEqual([fuller.id, fuller.id]);
    expect(await matchmaking.find("w")).not.toBe(fuller.id);
  });

  test("whoever asks again gets one place and not two", async () => {
    const { matchmaking, rooms } = setup();
    for (let i = 0; i < 8; i++) await matchmaking.find("same");
    const found = await Promise.all(people(4).map((id) => matchmaking.find(id)));
    expect(new Set(found)).toEqual(new Set([rooms[0]!.id]));
    expect(rooms.length).toBe(1);
  });

  test("whoever is in a room already goes back there, also if it is full", async () => {
    const { matchmaking, open } = setup();
    open("a");
    const full = open(...people(5));
    expect(await matchmaking.find("p3")).toBe(full.id);
  });

  test("a room that cannot be opened is told, and the next one is asked for all the same", async () => {
    let fails = true;
    const matchmaking: Matchmaking = new Matchmaking(async () => {
      if (fails) throw new Error("no memory");
      matchmaking.add({ id: "later", isOpen: () => true, players: () => [] });
    });
    await expect(matchmaking.find("a")).rejects.toThrow("no memory");
    fails = false;
    expect(await matchmaking.find("a")).toBe("later");
  });
});

describe("places that are kept", () => {
  test("go back after a while if nobody comes", async () => {
    const { matchmaking, open, time } = setup();
    const room = open(...people(4));
    expect(await matchmaking.find("gone")).toBe(room.id);
    time.now += QUICK_MATCH.holds - 1;
    expect(await matchmaking.find("next")).not.toBe(room.id);
    time.now += 1;
    expect(await matchmaking.find("another")).toBe(room.id);
  });

  test("are not given to somebody who only has the code", async () => {
    const { matchmaking, open, enter, time } = setup();
    const room = open(...people(4));
    await matchmaking.find("sent");
    expect(enter(room, "friend")).toBe(false);
    expect(enter(room, "sent")).toBe(true);
    expect(room.inside.length).toBe(5);
    room.inside.pop();
    // The place was used, and is free again when they leave.
    expect(enter(room, "friend")).toBe(true);
    room.inside.pop();
    await matchmaking.find("slow");
    time.now += QUICK_MATCH.holds;
    expect(enter(room, "friend")).toBe(true);
    expect(enter(room, "slow")).toBe(false);
  });

  test("are worth nothing once the match has begun", async () => {
    const { matchmaking, open, enter } = setup();
    const room = open(...people(3));
    await matchmaking.find("late");
    room.waits = false;
    expect(enter(room, "late")).toBe(false);
    expect(await matchmaking.find("late")).not.toBe(room.id);
  });

  test("nothing is left of a room that is closed", async () => {
    const { matchmaking, open } = setup();
    const room = open("a", "b");
    await matchmaking.find("x");
    matchmaking.remove(room);
    expect(await matchmaking.find("x")).not.toBe(room.id);
  });
});
