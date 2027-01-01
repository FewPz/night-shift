import { DOING_MS, RECOVERY, SCORES } from "@night-shift/shared";
import { SCREENS } from "@night-shift/shared/map";
import { ClientMessage, type MatchState, ServerMessage } from "@night-shift/shared/net";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { gather, getReady, startGameServer } from "./setup";

vi.mock("@night-shift/shared", async (original) => ({
  ...(await original<object>()),
  COUNTDOWN_MS: 0,
  INTRO_MS: 50,
  BLEED_OUT_MS: 200,
  LAST_BREATH_MS: 200,
  DOING_MS: { recovers: 500, returns: 400 },
}));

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
  const screen = SCREENS[0]!;
  Object.assign(dead, { life: "down", health: 0, item: "coffee", left: 1, x: carrier.x, y: carrier.y, z: carrier.z });
  await expect.poll(() => [dead.life, room.state.cards.size]).toEqual(["dead", 1]);
  room.send(ClientMessage.TakeCard, friend.sessionId);
  await expect.poll(() => ghost.state.players.get(room.sessionId)!.card).toBe(friend.sessionId);
  Object.assign(carrier, screen.aid);
  room.send(ClientMessage.Recover);
  await expect.poll(() => heard).toEqual([screen.id]);
  await expect.poll(() => friend.state.players.get(friend.sessionId)!.life, { timeout: DOING_MS.recovers + 1000 }).toBe("up");
  const back = friend.state.players.get(friend.sessionId)!;
  expect([back.health, back.item, back.doing, room.state.cards.size]).toEqual([RECOVERY.health, "", "returns", 0]);
  await expect.poll(() => back.doing).toBe("");

  // The next one leaves a card as well, but nobody is there who could take it.
  Object.assign(dead, { life: "down", health: 0 });
  await expect.poll(() => dead.life).toBe("dead");
  Object.assign(carrier, { life: "down", health: 0 });
  await expect.poll(() => results.map(({ end, players }) => [end, players.map(({ life, score }) => [life, score])])).toEqual([["all-dead", [["up", 3 * SCORES.kill], ["dead", 0], ["dead", 0]]]]);
  await expect.poll(() => [room.state.phase, room.state.cards.size]).toEqual(["waiting", 0]);
});
