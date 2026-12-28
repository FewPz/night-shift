import { IT_BUILDING, SCREENS } from "@night-shift/shared/map";
import { ClientMessage, type MatchResult, MoveInput, ServerMessage } from "@night-shift/shared/net";
import type { MovementWorld } from "@night-shift/shared/movement";
import { type MatchEnd, RACKS_PER_MATCH, SERVER_TICK_RATE, SCREEN_WARNS_MS } from "@night-shift/shared";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, onTestFinished, test, vi } from "vitest";
import { gather as gatherAt, join, startGameServer } from "./setup";

const limit = vi.hoisted(() => ({ seconds: 900 }));
vi.mock("@night-shift/shared", async (original) => ({
  ...(await original<object>()),
  // Long enough to try something during the intro.
  INTRO_MS: 400,
  get MATCH_TIME_LIMIT_SECONDS() {
    return limit.seconds;
  },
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
  first!.send(ClientMessage.Start);
  await wait(150);
  expect(first!.state.phase).toBe("waiting");
  const second = await join(server.url, roomId);
  await expect.poll(() => first!.state.players.size).toBe(2);
  first!.send(ClientMessage.Start);
  await expect.poll(() => first!.state.phase).toBe("intro");
  expect([...first!.state.players.values()].map(({ role }) => role).sort()).toEqual(["ghost", "survivor"]);

  const ghost = [first!, second].find((room) => self(room)?.role === "ghost") ?? second;
  await expect.poll(() => self(ghost).y).toBeCloseTo(IT_BUILDING.data.ghostSpawn[1], 1);
  expect(self(ghost).health).toBe(300);
  // Everybody is where the match begins, and nobody gets a head start.
  const { x } = self(ghost);
  const input = ghost.input({ type: MoveInput });
  Object.assign(input.data, { moveX: 127, run: true });
  while (ghost.state.phase === "intro") {
    input.send();
    expect(self(ghost).x).toBe(x);
    await wait(1000 / SERVER_TICK_RATE);
  }
  expect(ghost.state.phase).toBe("playing");
  for (let i = 0; i < 10; i++) {
    input.send();
    await wait(1000 / SERVER_TICK_RATE);
  }
  expect(self(ghost).x).not.toBe(x);
  // Roles are fixed until the match is over.
  ghost.send(ClientMessage.SetRole, "survivor");
  await wait(150);
  expect(self(ghost).role).toBe("ghost");
});

test("the match is cancelled when the ghost is gone, and goes on when a survivor is", async () => {
  const { rooms: [ghost, a, b], roomId } = await gather(2);
  const ends: MatchEnd[] = [];
  b!.onMessage(ServerMessage.MatchOver, ({ end }: MatchResult) => ends.push(end));
  b!.send(ClientMessage.Start);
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
  const { rooms: [ghost, victim] } = await gather(1);
  victim!.send(ClientMessage.Start);
  await expect.poll(() => victim!.state.phase).toBe("intro");
  await ghost!.leave();
  await expect.poll(() => victim!.state.phase).toBe("waiting");
  await wait(600);
  expect(victim!.state.phase).toBe("waiting");
});

test("every match has its racks at other places, and they stay there when it is over", async () => {
  limit.seconds = 1;
  onTestFinished(() => void (limit.seconds = 900));
  const { rooms: [ghost, survivor], ends, roomId } = await gather(1);
  const { movement } = matchMaker.getLocalRoomById(roomId) as unknown as { movement: MovementWorld };
  const racks = () => [...survivor!.state.racks.keys()].sort();
  // Those of the waiting room are for practice.
  const seen = new Set([racks().join()]);
  for (let match = 1; match <= 3; match++) {
    ghost!.send(ClientMessage.Start);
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
});

test("a match is over when its time is up", async () => {
  limit.seconds = 2;
  onTestFinished(() => void (limit.seconds = 900));
  const { rooms: [ghost, survivor], ends } = await gather(1);
  ghost!.send(ClientMessage.Start);
  await expect.poll(() => survivor!.state.secondsLeft).toBe(2);
  await expect.poll(() => survivor!.state.secondsLeft, { timeout: 3000 }).toBe(1);
  expect(survivor!.state.phase).toBe("playing");
  await expect.poll(() => ends, { timeout: 3000 }).toEqual(["time-up"]);
  await expect.poll(() => survivor!.state.phase).toBe("waiting");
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

test("the ghost comes out of a screen in the lobby, and the match ends when nobody is left", async () => {
  const { rooms: [ghost, victim], ends } = await gather(1);
  ghost!.send(ClientMessage.Start);
  await expect.poll(() => ghost!.state.phase).toBe("playing");
  const lobby = SCREENS.find(({ id }) => id === "lobby")!;
  ghost!.send(ClientMessage.Trick, { trick: "screen", screen: lobby.id });
  await expect.poll(() => victim!.state.screen).toBe(lobby.id);
  await wait(SCREEN_WARNS_MS);
  await expect.poll(() => self(ghost!).x).toBeCloseTo(lobby.place.x, 1);

  // Straight on to the survivor, who stands where the match began.
  const input = ghost!.input({ type: MoveInput });
  const goal = ghost!.state.players.get(victim!.sessionId)!;
  for (let i = 0; i < 600 && ends.length === 0; i++) {
    const [x, z] = [goal.x - self(ghost!).x, goal.z - self(ghost!).z];
    const far = Math.hypot(x, z);
    const speed = far > 1.2 ? 127 / far : 0;
    Object.assign(input.data, { moveX: x * speed, moveZ: z * speed, run: true, yaw: Math.atan2(-x, -z) });
    input.send();
    if (far < 1.5) ghost!.send(ClientMessage.Attack, { delay: 100 });
    await wait(1000 / SERVER_TICK_RATE);
  }
  // There is nobody who could help.
  expect(ends).toEqual(["all-dead"]);
  await expect.poll(() => victim!.state.phase).toBe("waiting");
  expect(self(victim!)).toMatchObject({ life: "up", health: 100 });
}, 30_000);
