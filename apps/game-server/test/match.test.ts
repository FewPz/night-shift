import { IT_BUILDING, SCREENS, yawOf } from "@night-shift/shared/map";
import { ClientMessage, type MatchResult, type MatchState, MoveInput, ServerMessage } from "@night-shift/shared/net";
import type { MovementWorld } from "@night-shift/shared/movement";
import { KILL, type MatchEnd, RACKS_NEEDED, RACKS_PER_MATCH, SERVER_TICK_RATE, SCREEN_WARNS_MS } from "@night-shift/shared";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, onTestFinished, test, vi } from "vitest";
import { gather as gatherAt, getReady, join, startGameServer } from "./setup";

const limit = vi.hoisted(() => ({ seconds: 900, countdown: 0 }));
vi.mock("@night-shift/shared", async (original) => ({
  ...(await original<object>()),
  // Long enough to try something during the intro.
  INTRO_MS: 400,
  get COUNTDOWN_MS() {
    return limit.countdown;
  },
  get MATCH_TIME_LIMIT_SECONDS() {
    return limit.seconds;
  },
  SECONDS_PER_SERVER: 100,
}));

let server: Awaited<ReturnType<typeof startGameServer>>;
beforeAll(async () => {
  server = await startGameServer();
});
afterAll(() => server.stop());

const gather = (survivors: number, withGhost?: boolean) => gatherAt(server.url, survivors, withGhost);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const self = (room: Awaited<ReturnType<typeof join>>) => room.state.players.get(room.sessionId)!;

test("a match needs two players, and chance draws a ghost if nobody wants to be it", async () => {
  const { rooms: [first], roomId } = await gather(1, false);
  getReady([first!]);
  await wait(150);
  expect(first!.state.phase).toBe("waiting");
  const second = await join(server.url, roomId);
  getReady([second]);
  await expect.poll(() => first!.state.phase).toBe("intro");
  expect([...first!.state.players.values()].map(({ role }) => role).sort()).toEqual(["ghost", "survivor"]);

  const ghost = [first!, second].find((room) => self(room)?.role === "ghost") ?? second;
  expect(self(ghost).health).toBe(300);
  // Everybody is at another place where a match can begin, and looks the way it says.
  const places = [...ghost.state.players.values()].map((player) => IT_BUILDING.data.spawns.findIndex((spawn) =>
    Math.hypot(player.x - spawn.at[0], player.y - spawn.at[1], player.z - spawn.at[2]) < 0.1 && Math.abs(player.yaw - yawOf(spawn)) < 0.01));
  expect(places).not.toContain(-1);
  expect(new Set(places).size).toBe(2);
  // Nobody gets a head start, or turns away from what they are shown.
  const { x, z, yaw } = self(ghost);
  const gone = () => Math.hypot(self(ghost).x - x, self(ghost).z - z);
  const input = ghost.input({ type: MoveInput });
  Object.assign(input.data, { moveX: -127 * Math.sin(yaw), moveZ: -127 * Math.cos(yaw), run: true, yaw: yaw + 1 });
  while (ghost.state.phase === "intro") {
    input.send();
    expect(gone()).toBeLessThan(1e-4);
    expect(self(ghost).yaw).toBe(yaw);
    await wait(1000 / SERVER_TICK_RATE);
  }
  expect(ghost.state.phase).toBe("playing");
  for (let i = 0; i < 10; i++) {
    input.send();
    await wait(1000 / SERVER_TICK_RATE);
  }
  expect(gone()).toBeGreaterThan(0.1);
  expect(self(ghost).yaw).toBeCloseTo(yaw + 1);
  // Roles are fixed until the match is over.
  ghost.send(ClientMessage.SetRole, "survivor");
  await wait(150);
  expect(self(ghost).role).toBe("ghost");
});

test("a match begins a moment after the last one is ready, and not if somebody comes or thinks again", async () => {
  limit.countdown = 700;
  onTestFinished(() => void (limit.countdown = 0));
  const { rooms: [ghost, survivor], roomId } = await gather(1);
  const { state } = survivor!;
  // Nobody goes anywhere before it.
  const { z } = self(survivor!);
  const input = survivor!.input({ type: MoveInput });
  Object.assign(input.data, { moveZ: -127, run: true });
  for (let i = 0; i < 5; i++) input.send();
  getReady([ghost!]);
  await wait(200);
  expect(state.startsIn).toBe(0);
  expect(self(survivor!).z).toBeCloseTo(z, 4);
  getReady([survivor!]);
  await expect.poll(() => state.startsIn).toBe(1);
  ghost!.send(ClientMessage.Ready, "false");
  await expect.poll(() => state.startsIn).toBe(0);
  await wait(900);
  expect(state.phase).toBe("waiting");
  getReady([ghost!]);
  await expect.poll(() => state.startsIn).toBe(1);
  const third = await join(server.url, roomId);
  await expect.poll(() => state.startsIn).toBe(0);
  await third.leave();
  await expect.poll(() => state.phase, { timeout: 2000 }).toBe("intro");
  // The one after that needs everybody again.
  expect([state.startsIn, ...[...state.players.values()].map(({ ready }) => ready)]).toEqual([0, false, false]);
});

test("the match is cancelled when the ghost is gone, and goes on when a survivor is", async () => {
  const { rooms, roomId } = await gather(2);
  const [ghost, a, b] = rooms;
  const ends: MatchEnd[] = [];
  b!.onMessage(ServerMessage.MatchOver, ({ end }: MatchResult) => ends.push(end));
  getReady(rooms);
  await expect.poll(() => b!.state.phase).toBe("playing");
  await a!.leave();
  await expect.poll(() => b!.state.players.size).toBe(2);
  expect(b!.state.phase).toBe("playing");
  // Whoever comes now can only watch.
  const late = await join(server.url, roomId, {}, { preferredRole: "ghost" });
  await expect.poll(() => b!.state.players.get(late.sessionId)?.life).toBe("dead");
  await ghost!.leave();
  await expect.poll(() => ends).toEqual(["ghost-left"]);
  await expect.poll(() => b!.state.phase).toBe("waiting");
  expect(b!.state.players.get(late.sessionId)?.life).toBe("up");
});

test("a match that is cancelled during the intro does not begin after it", async () => {
  const { rooms } = await gather(1);
  const [ghost, victim] = rooms;
  getReady(rooms);
  await expect.poll(() => victim!.state.phase).toBe("intro");
  await ghost!.leave();
  await expect.poll(() => victim!.state.phase).toBe("waiting");
  await wait(600);
  expect(victim!.state.phase).toBe("waiting");
});

test("every match has its racks at other places, and they stay there when it is over", async () => {
  limit.seconds = 1;
  onTestFinished(() => void (limit.seconds = 900));
  const { rooms, ends, roomId } = await gather(1);
  const survivor = rooms[1];
  const { movement } = matchMaker.getLocalRoomById(roomId) as unknown as { movement: MovementWorld };
  const racks = () => [...survivor!.state.racks.keys()].sort();
  // Some stand there before the first one.
  const seen = new Set([racks().join()]);
  for (let match = 1; match <= 3; match++) {
    getReady(rooms);
    await expect.poll(() => survivor!.state.phase).toBe("playing");
    const during = racks();
    // Nobody walks through those that stand, and nothing is in the way where none does.
    const solid = IT_BUILDING.data.racks.filter(({ at: [x, y, z] }) => !movement.isClear({ x, y: y + 0.04, z })).map(({ id }) => id);
    expect([during.length, solid.sort()]).toEqual([RACKS_PER_MATCH, during]);
    await expect.poll(() => ends.length, { timeout: 3000 }).toBe(match);
    await expect.poll(() => survivor!.state.phase).toBe("waiting");
    expect(racks()).toEqual(during);
    seen.add(during.join());
  }
  expect(seen.size).toBeGreaterThan(2);
  // Three matches alone take more than four seconds.
}, 20_000);

test("a match is over when its time is up", async () => {
  limit.seconds = 2;
  onTestFinished(() => void (limit.seconds = 900));
  const { rooms, ends } = await gather(1);
  const survivor = rooms[1];
  getReady(rooms);
  await expect.poll(() => survivor!.state.secondsLeft).toBe(2);
  await expect.poll(() => survivor!.state.secondsLeft, { timeout: 3000 }).toBe(1);
  expect(survivor!.state.phase).toBe("playing");
  await expect.poll(() => ends, { timeout: 3000 }).toEqual(["time-up"]);
  await expect.poll(() => survivor!.state.phase).toBe("waiting");
});

test("every server that runs again gives more time, as far as they are needed", async () => {
  const { rooms, roomId } = await gather(1);
  getReady(rooms);
  await expect.poll(() => rooms[0]!.state.phase).toBe("playing");
  const { state } = matchMaker.getLocalRoomById(roomId) as unknown as { state: MatchState };
  const racks = [...state.racks.values()];
  let before = state.secondsLeft;
  for (const [i, rack] of racks.entries()) {
    rack.needs = "nothing";
    await wait(150);
    const more = state.secondsLeft - before;
    // A second can have gone by meanwhile.
    expect(more).toBeLessThanOrEqual(i < RACKS_NEEDED ? 100 : 0);
    expect(more).toBeGreaterThan(i < RACKS_NEEDED ? 97 : -3);
    before = state.secondsLeft;
  }
  expect(racks).toHaveLength(RACKS_PER_MATCH);
});

test("everybody sees how well somebody is connected", async () => {
  const { rooms: [self, other] } = await gather(1);
  const seen = () => other!.state.players.get(self!.sessionId)?.signal;
  expect(seen()).toBe(3);
  for (const [ping, signal] of [[400, 1], [20, 3], [100, 2]]) {
    self!.send(ClientMessage.Ping, ping);
    await expect.poll(seen).toBe(signal);
  }
  self!.send(ClientMessage.Ping, "20");
  await wait(150);
  expect(seen()).toBe(2);
});

test("an answer comes after the state in which everything can be seen that was sent before", async () => {
  const { rooms: [self] } = await gather(1);
  const seen: [number, number | undefined][] = [];
  self!.onMessage(ServerMessage.Answer, (number: number) => void seen.push([number, self!.state.players.get(self!.sessionId)?.signal]));
  // The number of a question is how many bars the ping before it stands for.
  for (const [ping, signal] of [[400, 1], [100, 2], [20, 3]]) {
    self!.send(ClientMessage.Ping, ping);
    self!.send(ClientMessage.Ask, signal);
    await expect.poll(() => seen.at(-1)).toEqual([signal, signal]);
  }
  self!.send(ClientMessage.Ask, "4");
  await wait(150);
  expect(seen).toHaveLength(3);
});

test("the ghost comes out of a screen in the lobby, and the match ends when nobody is left", async () => {
  const { rooms, ends, roomId } = await gather(1);
  const [ghost, victim] = rooms;
  getReady(rooms);
  await expect.poll(() => ghost!.state.phase).toBe("playing");
  Object.assign((matchMaker.getLocalRoomById(roomId).state as MatchState).players.get(victim!.sessionId)!, { x: 21, y: 0, z: 23.5 });
  const lobby = SCREENS.find(({ id }) => id === "lobby")!;
  ghost!.send(ClientMessage.Trick, { trick: "screen", screen: lobby.id });
  await expect.poll(() => victim!.state.screen).toBe(lobby.id);
  await wait(SCREEN_WARNS_MS);
  await expect.poll(() => self(ghost!).x).toBeCloseTo(lobby.place.x, 1);

  // Straight on to the survivor, who stands in the lobby.
  const input = ghost!.input({ type: MoveInput });
  const stays = victim!.input({ type: MoveInput });
  const goal = ghost!.state.players.get(victim!.sessionId)!;
  /** How far away it has them while it kills them. */
  let held = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 600 && ends.length === 0; i++) {
    const [x, z] = [goal.x - self(ghost!).x, goal.z - self(ghost!).z];
    const far = Math.hypot(x, z);
    const speed = far > 1.2 ? 127 / far : 0;
    Object.assign(input.data, { moveX: x * speed, moveZ: z * speed, run: true, yaw: Math.atan2(-x, -z) });
    input.send();
    stays.send();
    if (far < 1.5) ghost!.send(ClientMessage.Attack, { delay: 100 });
    if (self(ghost!).victim) held = far;
    await wait(1000 / SERVER_TICK_RATE);
  }
  expect(ends).toEqual(["all-dead"]);
  expect(held).toBeCloseTo(KILL.far, 1);
  await expect.poll(() => victim!.state.phase).toBe("waiting");
  expect(self(victim!)).toMatchObject({ life: "up", health: 100 });
}, 30_000);
