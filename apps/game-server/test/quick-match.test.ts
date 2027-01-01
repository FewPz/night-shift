import { MATCH_PLAYER_COUNT, type PUBLIC_ROOM } from "@night-shift/shared";
import { ClientMessage, JoinError, LeaveCode, ServerMessage } from "@night-shift/shared/net";
import { Client } from "@colyseus/sdk";
import { matchMaker } from "colyseus";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { getReady, join, openRoom, quickMatch, startGameServer } from "./setup";

const times = vi.hoisted(() => ({ least: 3, waits: 1500, waitsFull: 800, loads: 60_000 }) satisfies Record<keyof typeof PUBLIC_ROOM, number>);
vi.mock("@night-shift/shared", async (original) => ({ ...(await original<object>()), COUNTDOWN_MS: 0, INTRO_MS: 200, PUBLIC_ROOM: times }));

// Rooms take a moment to close, and more so while other tests run.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 });

let server: Awaited<ReturnType<typeof startGameServer>>;
let url: string;
beforeAll(async () => {
  server = await startGameServer();
  url = server.url;
});
afterAll(() => server.stop());

type Joined = Awaited<ReturnType<typeof join>>;
const inside: Joined[] = [];
afterEach(async () => {
  await Promise.all(inside.splice(0).map((room) => room.connection.isOpen && room.leave()));
  // Nobody is left, and so is no room.
  await expect.poll(async () => (await matchMaker.query({})).length, { timeout: 8000 }).toBe(0);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Presses the button, and comes in. The page of a real player says later that it has loaded. */
async function play(playerId: string = crypto.randomUUID(), arrives = true) {
  const room = await join(url, await quickMatch(url, playerId), { playerId });
  inside.push(room);
  if (arrives) room.send(ClientMessage.Arrived);
  return room;
}
async function playTogether(count: number) {
  const rooms: Joined[] = [];
  for (let i = 0; i < count; i++) rooms.push(await play());
  await expect.poll(() => rooms.every(({ state }) => state.players?.size === count)).toBe(true);
  return rooms;
}
const left = (room: Joined) => new Promise<number>((resolve) => room.onLeave((code) => resolve(code)));

describe("finding a room", () => {
  test("only the api can ask for one, and only for somebody", async () => {
    await expect(quickMatch(url, "a", "wrong")).rejects.toThrow("status 401");
    await expect(quickMatch(url, "")).rejects.toThrow("status 400");
  });

  test("ten people who press at once play in two rooms of five", async () => {
    const all = await Promise.all(Array.from({ length: 10 }, () => play()));
    const ids = all.map(({ roomId }) => roomId);
    const rooms = [...new Set(ids)];
    expect(rooms.map((id) => ids.filter((other) => other === id).length)).toEqual([MATCH_PLAYER_COUNT, MATCH_PLAYER_COUNT]);
    await expect.poll(() => all.every(({ state }) => state.isPublic)).toBe(true);
  });

  test("a room that was made for friends is never chosen", async () => {
    const own = await openRoom(url);
    const friends = [await join(url, own), await join(url, own)];
    inside.push(...friends);
    const stranger = await play();
    expect(stranger.roomId).not.toBe(own);
    expect((await play()).roomId).toBe(stranger.roomId);
    expect(friends[0]!.state.isPublic).toBe(false);
  });

  test("there is one ghost, whatever everybody has wished for", async () => {
    const all: Joined[] = [];
    for (let i = 0; i < 5; i++) {
      const playerId = crypto.randomUUID();
      all.push(await join(url, await quickMatch(url, playerId), { playerId }, { preferredRole: "ghost" }));
    }
    inside.push(...all);
    await expect.poll(() => all[0]!.state.players?.size).toBe(5);
    expect([...all[0]!.state.players.values()].filter(({ role }) => role === "ghost").length).toBe(1);
  });
});

describe("a public room", () => {
  test("begins at once when three are ready, and is closed for everybody else then", async () => {
    const rooms = await playTogether(2);
    getReady(rooms);
    await wait(200);
    expect(rooms[0]!.state.phase).toBe("waiting");
    const third = await play();
    const late = crypto.randomUUID();
    const roomId = await quickMatch(url, late);
    expect(roomId).toBe(third.roomId);
    await expect.poll(() => third.state.startsIn).toBe(2);
    getReady([third]);
    await expect.poll(() => third.state.phase).toBe("playing");
    await expect(join(url, roomId, { playerId: late })).rejects.toMatchObject({ code: JoinError.NoPlace });
    const next = await play(late);
    expect(next.roomId).not.toBe(roomId);
  });

  test("sends whoever is not ready home, and begins without them", async () => {
    const rooms = await playTogether(4);
    const [idle, ...others] = rooms;
    const gone = left(idle!);
    getReady(others);
    expect(await gone).toBe(LeaveCode.NotReady);
    await expect.poll(() => others[0]!.state.phase).not.toBe("waiting");
    expect(others[0]!.state.players.size).toBe(3);
  });

  test("waits on with those who are left if they are too few", async () => {
    const rooms = await playTogether(3);
    const gone = left(rooms[2]!);
    getReady(rooms.slice(0, 2));
    expect(await gone).toBe(LeaveCode.NotReady);
    await expect.poll(() => rooms[0]!.state.players.size).toBe(2);
    await wait(200);
    const { state } = rooms[0]!;
    expect([state.phase, state.startsIn]).toEqual(["waiting", 0]);
    // The next one comes into the same room.
    const next = await play();
    expect(next.roomId).toBe(rooms[0]!.roomId);
    getReady([next]);
    await expect.poll(() => state.phase).not.toBe("waiting");
  });

  test("gives the place of a lost connection away when the time is up", async () => {
    const rooms = await playTogether(4);
    const lost = rooms[3]!;
    const { reconnectionToken } = lost;
    lost.reconnection.enabled = false;
    lost.connection.close(4010);
    getReady(rooms.slice(0, 3));
    // Everybody who is there is ready.
    await expect.poll(() => rooms[0]!.state.phase).not.toBe("waiting");

    const others = await playTogether(4);
    const gone = others[3]!;
    gone.reconnection.enabled = false;
    gone.connection.close(4010);
    getReady(others.slice(0, 2));
    await expect.poll(() => others[0]!.state.players.size, { timeout: 3000 }).toBe(2);
    await expect(new Client(url).reconnect(gone.reconnectionToken)).rejects.toThrow();
    // In the match, a place is still kept for 30 seconds.
    inside.push((await new Client(url).reconnect(reconnectionToken)) as Joined);
  });

  test("does not count the time in which a page loads", async () => {
    const rooms = await playTogether(3);
    const slow = await play(undefined, false);
    getReady(rooms);
    await wait(times.waits + 500);
    expect([slow.state.phase, slow.state.startsIn, slow.state.players.size]).toEqual(["waiting", 1, 4]);
    slow.send(ClientMessage.Arrived);
    getReady([slow]);
    await expect.poll(() => slow.state.phase).not.toBe("waiting");
    expect(slow.state.players.size).toBe(4);
  });

  test("takes strangers again after a match, and waits until everybody has seen its end", async () => {
    const rooms = await playTogether(3);
    getReady(rooms);
    const { state } = rooms[0]!;
    await expect.poll(() => state.phase).toBe("playing");
    const ghost = rooms.find(({ sessionId }) => state.players.get(sessionId)?.role === "ghost")!;
    const [one, other] = rooms.filter((room) => room !== ghost);
    const over = new Promise((resolve) => one!.onMessage(ServerMessage.MatchOver, resolve));
    await ghost.leave();
    await over;
    const next = await play();
    expect(next.roomId).toBe(ghost.roomId);
    await wait(300);
    expect(next.state.startsIn).toBe(0);
    for (const room of [one!, other!]) room.send(ClientMessage.Arrived);
    await expect.poll(() => next.state.startsIn).toBeGreaterThan(0);
  });

  test("the friend of a friend comes in with the code, as long as there is room", async () => {
    const [first] = await playTogether(1);
    inside.push(await join(url, first!.roomId));
    await expect.poll(() => first!.state.players.size).toBe(2);
  });
});

test("a room that was made for friends still waits for everybody", async () => {
  const roomId = await openRoom(url);
  const rooms = [await join(url, roomId), await join(url, roomId), await join(url, roomId), await join(url, roomId)];
  inside.push(...rooms);
  for (const room of rooms) room.send(ClientMessage.Arrived);
  getReady(rooms.slice(0, 3));
  await wait(times.waits + 400);
  const { state } = rooms[0]!;
  expect([state.phase, state.startsIn, state.players.size]).toEqual(["waiting", 0, 4]);
  getReady([rooms[3]!]);
  await expect.poll(() => state.phase).not.toBe("waiting");
});
