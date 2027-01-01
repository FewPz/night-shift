import { ATTACK, KILL, RECOVERY, SCORES } from "@night-shift/shared";
import { SCREENS } from "@night-shift/shared/map";
import { ClientMessage, type MatchState, type PlayerState, ServerMessage } from "@night-shift/shared/net";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { gather, getReady, startGameServer } from "./setup";

vi.mock("@night-shift/shared", async (original) => ({
  ...(await original<object>()),
  COUNTDOWN_MS: 0,
  INTRO_MS: 50,
  DOING_MS: { returns: 400 },
  recoveryOf: () => ({ ms: 500, health: 50 }),
}));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let server: Awaited<ReturnType<typeof startGameServer>>;
beforeAll(async () => {
  server = await startGameServer();
});
afterAll(() => server.stop());

test("somebody who has died is brought back at a screen, the ghost keeps what it got for them, and no card holds up the end", async () => {
  const { rooms, results, roomId } = await gather(server.url, 2);
  const [ghost, friend, room] = rooms as [(typeof rooms)[number], (typeof rooms)[number], (typeof rooms)[number]];
  const heard: string[] = [];
  for (const one of rooms) one.onMessage(ServerMessage.RecoveryBegun, (id: string) => void (one === ghost && heard.push(id)));
  getReady(rooms);
  await expect.poll(() => room.state.phase).toBe("playing");
  const state = matchMaker.getLocalRoomById(roomId).state as MatchState;
  const [dead, carrier] = [state.players.get(friend.sessionId)!, state.players.get(room.sessionId)!];
  const beast = state.players.get(ghost.sessionId)!;
  /** The ghost stands right in front of somebody, and strikes for the last time. */
  const kill = async (who: PlayerState) => {
    await expect.poll(() => beast.victim, { timeout: KILL.ms + 1000 }).toBe("");
    Object.assign(who, { health: ATTACK.damage });
    Object.assign(beast, { x: who.x, y: who.y, z: who.z, yaw: 0, slow: 0 });
    await expect.poll(() => (ghost.send(ClientMessage.Attack, { delay: 0 }), who.life), { timeout: 4000, interval: 100 }).toBe("dead");
  };
  const screen = SCREENS[0]!;
  Object.assign(dead, { item: "coffee", left: 1, x: carrier.x, y: carrier.y, z: carrier.z + 1.2 });
  Object.assign(carrier, { z: carrier.z + 3 });
  await kill(dead);
  // The card is there with the last stab, and not before.
  expect(room.state.cards.size).toBe(0);
  await expect.poll(() => room.state.cards.size, { timeout: KILL.takes + KILL.hits + 1000 }).toBe(1);
  Object.assign(carrier, { x: dead.x, y: dead.y, z: dead.z });
  room.send(ClientMessage.TakeCard, friend.sessionId);
  await expect.poll(() => ghost.state.players.get(room.sessionId)!.card).toBe(friend.sessionId);
  Object.assign(carrier, screen.aid);
  room.send(ClientMessage.Recover);
  await expect.poll(() => heard).toEqual([screen.id]);
  await expect.poll(() => friend.state.players.get(friend.sessionId)!.life, { timeout: 1500 }).toBe("up");
  const back = friend.state.players.get(friend.sessionId)!;
  expect([back.health, back.item, back.doing, room.state.cards.size]).toEqual([RECOVERY.health, "", "returns", 0]);
  await expect.poll(() => back.doing).toBe("");

  // The next one leaves a card as well, but nobody is there who could take it.
  await kill(dead);
  await kill(carrier);
  // All three of them count, and so does what the carrier had done for a friend.
  // Everybody sees the last one die before it is over.
  await wait(KILL.takes);
  expect(results).toEqual([]);
  await expect.poll(() => results.map(({ end, players }) => [end, players.map(({ life, parts }) => [life, parts[1], parts[3]])]), { timeout: KILL.ms + 1000 }).toEqual([["all-dead", [["up", 3 * SCORES.kills.points, 0], ["dead", expect.any(Number), 0], ["dead", expect.any(Number), SCORES.cards.points + SCORES.recovers.points]]]]);
  await expect.poll(() => [room.state.phase, room.state.cards.size]).toEqual(["waiting", 0]);
}, 25_000);
