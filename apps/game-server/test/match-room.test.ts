import { SERVER_TICK_RATE } from "@night-shift/shared";
import { RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import { ClientMessage, MatchState, MoveInput } from "@night-shift/shared/net";
import { Client } from "@colyseus/sdk";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { join, openRoom, startGameServer } from "./setup";

let server: Awaited<ReturnType<typeof startGameServer>>;
let url: string;
beforeAll(async () => {
  server = await startGameServer();
  url = server.url;
});
afterAll(() => server.stop());

type JoinedRoom = Awaited<ReturnType<typeof join>>;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const self = (room: JoinedRoom) => {
  const player = room.state.players.get(room.sessionId);
  if (!player) throw new Error("not in the room yet");
  return player;
};
const synced = (room: JoinedRoom, count = 1) =>
  expect.poll(() => room.state.players?.size).toBe(count);

/** Sends `perTick` inputs every tick for a while and returns the distance travelled. */
async function walk(room: JoinedRoom, seconds: number, perTick: number, values: object) {
  const input = room.input({ type: MoveInput });
  Object.assign(input.data, values);
  const { x, z } = self(room);
  const start = performance.now();
  let sent = 0;
  while (performance.now() - start < seconds * 1000) {
    const due = ((performance.now() - start) / 1000) * SERVER_TICK_RATE * perTick;
    for (; sent < due; sent++) input.send();
    await wait(5);
  }
  await wait(200);
  return Math.hypot(self(room).x - x, self(room).z - z);
}

describe("movement", () => {
  test("others see a player move at walking speed", async () => {
    const roomId = await openRoom(url);
    const [mover, watcher] = [await join(url, roomId), await join(url, roomId)];
    await Promise.all([synced(mover, 2), synced(watcher, 2)]);
    const distance = await walk(mover, 1, 1, { moveZ: -127 });
    expect(distance).toBeGreaterThan(WALK_SPEED * 0.75);
    expect(distance).toBeLessThan(WALK_SPEED * 1.15);
    const seen = watcher.state.players.get(mover.sessionId);
    expect(seen?.z).toBeCloseTo(self(mover).z, 1);
  });

  test("sending inputs four times too fast does not make a player faster", async () => {
    const room = await join(url, await openRoom(url));
    await synced(room);
    const distance = await walk(room, 1.5, 4, { moveZ: -127, run: true });
    // 1.5 s of running plus the 10 steps of catch-up allowance.
    expect(distance).toBeLessThan(RUN_SPEED * (1.5 + 10 / SERVER_TICK_RATE + 0.25));
  });

  test("a client cannot write positions", async () => {
    const room = await join(url, await openRoom(url));
    await synced(room);
    const start = self(room).x;
    self(room).x = 9;
    room.send("set-position", { x: 9 });
    await wait(200);
    const observer = await join(url, room.roomId);
    await synced(observer, 2);
    expect(observer.state.players.get(room.sessionId)?.x).toBeCloseTo(start, 1);
  });
});

describe("looks", () => {
  test("a known look is shown to everyone and anything else is ignored", async () => {
    const roomId = await openRoom(url);
    const a = await join(url, roomId, {}, { look: "skirt" });
    const b = await join(url, roomId, {}, { look: "armour" as never });
    await synced(b, 2);
    expect(b.state.players.get(a.sessionId)?.look).toBe("skirt");
    expect(self(b).look).toBe("trousers");
  });
});

describe("roles", () => {
  test("only one player can hold the ghost slot, until it is given up", async () => {
    const roomId = await openRoom(url);
    const a = await join(url, roomId, {}, { preferredRole: "ghost" });
    const b = await join(url, roomId, {}, { preferredRole: "ghost" });
    await synced(b, 2);
    const roles = () => [a, b].map((room) => b.state.players.get(room.sessionId)?.role);
    expect(roles()).toEqual(["ghost", "survivor"]);

    b.send(ClientMessage.SetRole, "ghost");
    await wait(150);
    expect(roles()).toEqual(["ghost", "survivor"]);

    a.send(ClientMessage.SetRole, "survivor");
    await expect.poll(roles).toEqual(["survivor", "survivor"]);
    b.send(ClientMessage.SetRole, "ghost");
    await expect.poll(roles).toEqual(["survivor", "ghost"]);
    b.send(ClientMessage.SetRole, "admin");
    await wait(150);
    expect(roles()).toEqual(["survivor", "ghost"]);
  });
});

describe("reconnecting", () => {
  test("a dropped player keeps their seat and can come back", async () => {
    const roomId = await openRoom(url);
    const [dropped, watcher] = [await join(url, roomId), await join(url, roomId)];
    await synced(watcher, 2);
    const { sessionId, reconnectionToken } = dropped;
    dropped.reconnection.enabled = false;
    dropped.connection.close(4010);

    const connected = () => watcher.state.players.get(sessionId)?.connected;
    await expect.poll(connected).toBe(false);
    const back = await new Client(url).reconnect<MatchState>(reconnectionToken, MatchState);
    expect(back.sessionId).toBe(sessionId);
    await expect.poll(connected).toBe(true);
  });

  test("leaving on purpose frees the seat at once", async () => {
    const roomId = await openRoom(url);
    const [leaver, watcher] = [await join(url, roomId), await join(url, roomId)];
    await synced(watcher, 2);
    await leaver.leave();
    await synced(watcher, 1);
  });
});
