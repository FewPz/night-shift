import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { type MatchRecord, SCORES, sumOf } from "@night-shift/shared";
import type { MatchState } from "@night-shift/shared/net";
import { matchMaker } from "colyseus";
import { afterAll, expect, onTestFinished, test, vi } from "vitest";
import { connectApi } from "../src/api";
import { getReady, join, openRoom, SERVER_SECRET, startGameServer } from "./setup";

vi.mock("@night-shift/shared", async (original) => ({ ...(await original<object>()), COUNTDOWN_MS: 0, INTRO_MS: 100 }));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Answer = number | "hangs up" | "says nothing";
/** Stands in for the api. It gives these answers one after the other, and is content from then on. */
async function startApi(answers: Answer[] = []) {
  const got: { path: string; authorization: string | undefined; record: MatchRecord }[] = [];
  const api = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    got.push({ path: `${request.method} ${request.url}`, authorization: request.headers.authorization, record: JSON.parse(text) });
    const answer = answers.shift() ?? 200;
    if (answer === "hangs up") request.socket.destroy();
    else if (answer !== "says nothing") response.writeHead(answer).end("{}");
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const { port } = api.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, got, answers, stop: () => (api.closeAllConnections(), api.close()) };
}

const api = await startApi();
const server = await startGameServer(api.url);
afterAll(async () => {
  await server.stop();
  api.stop();
});

/** A room with these players. The first one wants to be the ghost. */
async function gather(names: string[]) {
  const roomId = await openRoom(server.url);
  const rooms: Awaited<ReturnType<typeof join>>[] = [];
  for (const [i, playerId] of names.entries()) rooms.push(await join(server.url, roomId, { playerId }, { preferredRole: i === 0 ? "ghost" : "survivor" }));
  await expect.poll(() => rooms.every(({ state }) => state.players?.size === names.length)).toBe(true);
  const state = matchMaker.getLocalRoomById(roomId).state as MatchState;
  const start = async () => {
    getReady(rooms.filter(({ sessionId }) => state.players.has(sessionId)));
    await expect.poll(() => state.phase).toBe("playing");
  };
  return { roomId, rooms, state, start };
}
/** With what everybody has of the kind that tells of an escape or of kills. Chance may have put them where the ghost chases them. */
const fates = ({ players }: MatchRecord) => players.map(({ playerId, role, life, parts, kills }) => [playerId, role, life, parts[role === "ghost" ? 1 : 0], kills]);

test("the api gets every match once, with everybody who was in it", async () => {
  const before = Date.now();
  const { roomId, rooms, state, start } = await gather(["ghost", "a", "b", "c"]);
  await start();
  // Whoever leaves belongs to it, and whoever comes now does not.
  await rooms[2]!.leave();
  await expect.poll(() => state.players.size).toBe(3);
  const late = await join(server.url, roomId, { playerId: "late" });
  rooms.push(late);
  state.players.get(rooms[1]!.sessionId)!.life = "escaped";
  state.players.get(rooms[3]!.sessionId)!.life = "dead";
  await expect.poll(() => api.got.length).toBe(1);
  const [{ path, authorization, record }] = api.got as [(typeof api.got)[number]];
  expect([path, authorization]).toEqual(["POST /internal/matches", `Bearer ${SERVER_SECRET}`]);
  expect(record.end).toBe("escaped");
  expect(fates(record)).toEqual([
    // Whoever has left is one of those whom it has killed.
    ["ghost", "ghost", "up", SCORES.kills.points, 1],
    ["a", "survivor", "escaped", 0, undefined],
    ["b", "survivor", "dead", 0, undefined],
    ["c", "survivor", "dead", 0, undefined],
  ]);
  expect(record.players.map(({ score }) => score)).toEqual(record.players.map(({ parts }) => sumOf(parts)));
  expect(record.matchId).toMatch(/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/);
  expect(record.beganAt).toBeGreaterThanOrEqual(before);
  expect(record.endedAt).toBeGreaterThanOrEqual(record.beganAt + 100);
  expect(record.endedAt).toBeLessThanOrEqual(Date.now());

  // The next one is another match, of those who are there now.
  await start();
  await rooms[0]!.leave();
  await expect.poll(() => api.got.length).toBe(2);
  const next = api.got[1]!.record;
  expect(next.end).toBe("ghost-left");
  expect(next.matchId).not.toBe(record.matchId);
  expect(next.players.map(({ playerId, score }) => [playerId, score])).toEqual([["ghost", 0], ["a", 0], ["c", 0], ["late", 0]]);
  await late.leave();
  await wait(200);
  expect(api.got).toHaveLength(2);
});

test("a room works on while the api does not answer", async () => {
  api.got.length = 0;
  api.answers.push("says nothing", 500);
  const { rooms, state, start } = await gather(["ghost", "a"]);
  for (const match of [1, 2]) {
    await start();
    state.players.get(rooms[1]!.sessionId)!.life = "dead";
    await expect.poll(() => state.phase).toBe("waiting");
    await expect.poll(() => api.got.length).toBe(match);
  }
});

test("a match is cancelled when the server stops", async () => {
  const { roomId, start } = await gather(["last ghost", "z"]);
  await start();
  matchMaker.getLocalRoomById(roomId).onBeforeShutdown();
  // What the api has refused in another test may come once more in the meantime.
  const sent = () => api.got.map(({ record }) => [record.end, fates(record)] as const).filter(([, [ghost]]) => ghost![0] === "last ghost");
  await expect.poll(() => sent().length).toBe(1);
  await wait(200);
  expect(sent()).toEqual([["ghost-left", [["last ghost", "ghost", "up", 0, 0], ["z", "survivor", "up", 0, undefined]]]]);
});

const record: MatchRecord = {
  matchId: crypto.randomUUID(),
  end: "all-dead",
  beganAt: 1,
  endedAt: 2,
  players: [{ playerId: "a", role: "ghost", life: "up", score: 75, parts: [0, 75, 0, 0], kills: 3 }],
};
/** Sends it with four tries that follow each other quickly. */
async function send(...answers: Answer[]) {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => errors.mockRestore());
  const other = await startApi(answers);
  onTestFinished(() => void other.stop());
  await connectApi(other.url, SERVER_SECRET, [0, 5, 5, 5])(record);
  return { got: other.got, errors };
}

test("a match is sent again until the api has taken it", async () => {
  const { got, errors } = await send("hangs up", 503);
  expect(got.map((sent) => sent.record)).toEqual([record, record, record]);
  expect(errors).not.toHaveBeenCalled();
});

test("a match that the api refuses is not sent again", async () => {
  const { got, errors } = await send(422);
  expect(got).toHaveLength(1);
  expect(errors).toHaveBeenCalledWith(expect.any(String), JSON.stringify(record), "422 {}");
});

test("nobody tries for ever", async () => {
  const { got, errors } = await send(500, 500, 500, 500, 500);
  expect(got).toHaveLength(4);
  expect(errors).toHaveBeenCalledOnce();
});
