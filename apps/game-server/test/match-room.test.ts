import { SERVER_TICK_RATE } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox } from "@night-shift/shared/map";
import { RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import { ClientMessage, MatchState, MoveInput } from "@night-shift/shared/net";
import { Client } from "@colyseus/sdk";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { gather, getReady, join, openRoom, startGameServer } from "./setup";

vi.mock("@night-shift/shared", async (original) => ({ ...(await original<object>()), COUNTDOWN_MS: 0, INTRO_MS: 0 }));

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

/** The survivors of a match that has begun, side by side in the lobby, where there is room to walk. */
async function play(count: number) {
  const { rooms, roomId } = await gather(url, count);
  getReady(rooms);
  await expect.poll(() => rooms.every(({ state }) => state.phase === "playing")).toBe(true);
  const survivors = rooms.slice(1);
  const { players } = matchMaker.getLocalRoomById(roomId).state as MatchState;
  survivors.forEach(({ sessionId }, i) => Object.assign(players.get(sessionId)!, { x: 21 + 2 * i, y: 0, z: 23.5 }));
  await expect.poll(() => survivors.every((room) => Math.abs(self(room).z - 23.5) < 0.01)).toBe(true);
  return survivors;
}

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
    const [mover, watcher] = (await play(2)) as [JoinedRoom, JoinedRoom];
    const distance = await walk(mover, 1, 1, { moveZ: -127 });
    expect(distance).toBeGreaterThan(WALK_SPEED * 0.75);
    expect(distance).toBeLessThan(WALK_SPEED * 1.15);
    const seen = watcher.state.players.get(mover.sessionId);
    expect(seen?.z).toBeCloseTo(self(mover).z, 1);
  });

  test("sending inputs four times too fast does not make a player faster", async () => {
    const [room] = (await play(1)) as [JoinedRoom];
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

describe("perks", () => {
  const perkOf = (of: JoinedRoom, seenBy = of) => seenBy.state.players.get(of.sessionId)?.perk;

  test("are chosen before a match, seen by everybody, and stay the same during it", async () => {
    const roomId = await openRoom(url);
    const ghost = await join(url, roomId, {}, { preferredRole: "ghost", perk: "aid" });
    const [first, second] = [await join(url, roomId, {}, { perk: "lungs" }), await join(url, roomId, {}, { perk: "flying" as never })];
    const all = [ghost, first, second];
    await Promise.all(all.map((room) => synced(room, 3)));
    expect(all.map((room) => perkOf(room, ghost))).toEqual(["aid", "lungs", ""]);
    // Two can have the same one.
    second.send(ClientMessage.SetPerk, "lungs");
    for (const nonsense of ["flying", 7, null, {}]) first.send(ClientMessage.SetPerk, nonsense);
    await expect.poll(() => perkOf(second, ghost)).toBe("lungs");
    expect(perkOf(first, ghost)).toBe("lungs");
    getReady(all);
    await expect.poll(() => first.state.phase).toBe("playing");
    first.send(ClientMessage.SetPerk, "admin");
    await wait(200);
    expect(perkOf(first, ghost)).toBe("lungs");
    // Back in the line-up they can choose again.
    await ghost.leave();
    await expect.poll(() => first.state.phase).toBe("waiting");
    expect(perkOf(first)).toBe("lungs");
    first.send(ClientMessage.SetPerk, "admin");
    await expect.poll(() => perkOf(first, second)).toBe("admin");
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

describe("searching a box", () => {
  test("holds the player in front of it, is seen by everyone, and ends when they want to go", async () => {
    const [room, watcher] = (await play(2)) as [JoinedRoom, JoinedRoom];
    const box = IT_BUILDING.data.boxes.find(({ id }) => id === "lobby")!;
    room.send(ClientMessage.Search, box.id);
    await wait(150);
    // Too far away.
    expect(self(room).searching).toBe("");

    const goal = placeAtBox(box);
    const input = room.input({ type: MoveInput });
    for (let i = 0; i < 200; i++) {
      const [x, z] = [goal.x - self(room).x, goal.z - self(room).z];
      const left = Math.hypot(x, z);
      if (left < 0.2) break;
      const speed = (127 * Math.min(1, left)) / left;
      Object.assign(input.data, { moveX: x * speed, moveZ: z * speed });
      input.send();
      await wait(1000 / SERVER_TICK_RATE);
    }
    room.send(ClientMessage.Search, box.id);
    const seen = () => watcher.state.players.get(room.sessionId)!;
    await expect.poll(() => seen().searching).toBe(box.id);
    await expect.poll(() => watcher.state.boxes.get(box.id)).toBeGreaterThan(5);
    const { x, z } = seen();
    Object.assign(input.data, { moveX: 127, moveZ: 0 });
    for (let i = 0; i < 15; i++) {
      input.send();
      await wait(1000 / SERVER_TICK_RATE);
    }
    expect(Math.hypot(seen().x - x, seen().z - z)).toBeLessThan(0.05);

    room.send(ClientMessage.StopSearch);
    await expect.poll(() => seen().searching).toBe("");
    const share = watcher.state.boxes.get(box.id)!;
    await wait(300);
    expect(watcher.state.boxes.get(box.id)).toBe(share);
    for (let i = 0; i < 15; i++) {
      input.send();
      await wait(1000 / SERVER_TICK_RATE);
    }
    await expect.poll(() => seen().x).toBeGreaterThan(x + 0.5);
  }, 20_000);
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
