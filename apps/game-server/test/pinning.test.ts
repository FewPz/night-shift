import { PIN, type Pin } from "@night-shift/shared";
import { ClientMessage, type MatchState, type PinWish, ServerMessage } from "@night-shift/shared/net";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { gather, getReady, startGameServer } from "./setup";

vi.mock("@night-shift/shared", async (original) => ({ ...(await original<object>()), COUNTDOWN_MS: 0, INTRO_MS: 50 }));

let server: Awaited<ReturnType<typeof startGameServer>>;
beforeAll(async () => {
  server = await startGameServer();
});
afterAll(() => server.stop());

type Room = Awaited<ReturnType<typeof gather>>["rooms"][number];

/** Keeps every byte that a client gets from now on, whatever its page would do with it. */
function record(room: Room): string[] {
  const all: string[] = [];
  const { events } = room.connection;
  const plain = events.onmessage!;
  events.onmessage = (event: MessageEvent) => {
    all.push(Buffer.from(event.data as ArrayBuffer).toString("latin1"));
    plain(event);
  };
  return all;
}

test("survivors see the pins of each other, and nothing about them ever reaches the ghost", async () => {
  const { rooms, roomId } = await gather(server.url, 2);
  const [ghost, me, friend] = rooms as [Room, Room, Room];
  const [toGhost, toFriend] = [record(ghost), record(friend)];
  const seen = new Map<Room, (readonly Pin[])[]>(rooms.map((room) => [room, []]));
  for (const room of rooms) room.onMessage(ServerMessage.Pins, (pins: readonly Pin[]) => void seen.get(room)!.push(pins));
  getReady(rooms);
  await expect.poll(() => me.state.phase).toBe("playing");
  const state = matchMaker.getLocalRoomById(roomId).state as MatchState;
  const { x, y, z } = state.players.get(me.sessionId)!;
  const wish: PinWish = { x, y: y + 1.45, z, yaw: 0, pitch: -1.2, delay: 0 };

  // The ghost has no pins, whatever its page sends.
  ghost.send(ClientMessage.Pin, wish);
  me.send(ClientMessage.Pin, wish);
  await expect.poll(() => seen.get(friend)!.length).toBe(1);
  expect(seen.get(friend)![0]).toMatchObject([{ by: me.sessionId, kind: "floor" }]);
  expect(seen.get(me)).toEqual(seen.get(friend));
  // It goes by itself. Everything that the ghost got in the meantime was about something else.
  await expect.poll(() => seen.get(friend)!.length, { timeout: PIN.lasts + 2000 }).toBe(2);
  expect(seen.get(friend)![1]).toEqual([]);
  expect(seen.get(ghost)).toEqual([]);
  const about = (all: readonly string[]) => all.filter((message) => message.includes(ServerMessage.Pins)).length;
  expect([about(toFriend), about(toGhost)]).toEqual([2, 0]);
  expect(toGhost.length).toBeGreaterThan(20);
}, 20_000);

test("a survivor who comes back gets the pins that they have missed, and the ghost does not", async () => {
  const { rooms, roomId } = await gather(server.url, 2);
  const [ghost, me, friend] = rooms as [Room, Room, Room];
  for (const room of rooms) room.onMessage(ServerMessage.Pins, () => {});
  getReady(rooms);
  await expect.poll(() => me.state.phase).toBe("playing");
  const { x, y, z } = (matchMaker.getLocalRoomById(roomId).state as MatchState).players.get(me.sessionId)!;
  const back = async (room: Room) => {
    const all: (readonly Pin[])[] = [];
    room.onMessage(ServerMessage.Pins, (pins: readonly Pin[]) => void all.push(pins));
    const returned = new Promise<void>((done) => room.onReconnect(() => done()));
    // They would not come back so soon after they have joined.
    room.reconnection.minUptime = 0;
    room.connection.close(4010);
    await returned;
    await new Promise((done) => setTimeout(done, 200));
    return all;
  };
  me.send(ClientMessage.Pin, { x, y: y + 1.45, z, yaw: 0, pitch: -1.2, delay: 0 } satisfies PinWish);
  await new Promise((done) => setTimeout(done, 200));
  const [toFriend, toGhost] = [await back(friend), await back(ghost)];
  expect(toFriend.map((pins) => pins.map(({ by }) => by))).toEqual([[me.sessionId]]);
  expect(toGhost).toEqual([]);
}, 20_000);
