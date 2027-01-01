import { beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import type { MatchEnd, MatchRecord } from "@night-shift/shared";
import { eq } from "drizzle-orm";
import { matches, matchPlayers, players } from "../src/db/schema";
import type { SavedMatch } from "../src/modules/matches";
import { createTestApp, createTestDatabase, SERVER_SECRET } from "./setup";

type Fate = Omit<MatchRecord["players"][number], "playerId">;

let db: Awaited<ReturnType<typeof createTestDatabase>>["db"];
let { app, createBrowser, signIn } = {} as ReturnType<typeof createTestApp>;
beforeAll(async () => {
  ({ db } = await createTestDatabase());
  ({ app, createBrowser, signIn } = createTestApp(db));
});
beforeEach(async () => {
  await db.delete(matches);
});

/** Sends a match the way the game-server does. */
async function report(record: unknown, authorization: string | null = `Bearer ${SERVER_SECRET}`) {
  const response = await app.handle(
    new Request("http://localhost/internal/matches", {
      method: "POST",
      headers: { "content-type": "application/json", ...(authorization !== null && { authorization }) },
      body: JSON.stringify(record),
    }),
  );
  return { status: response.status, body: await response.json() };
}

let minutes = 0;
/** Every match ends a minute after the one before. */
function matchOf(end: MatchEnd, cast: [player: { id: string }, fate: Omit<Fate, "parts"> & Partial<Fate>][]): SavedMatch {
  const endedAt = Date.UTC(2026, 11, 1) + ++minutes * 60_000;
  return {
    matchId: crypto.randomUUID(),
    end,
    beganAt: endedAt - 50_000,
    endedAt,
    players: cast.map(([{ id }, fate]) => ({ playerId: id, ...fate })),
  };
}
const ghost = (kills = 0): Fate => ({ role: "ghost", life: "up", score: 25 * kills, parts: [0, 25 * kills, 0, 0], kills });
/** The score can come from any kind, but no kind has more than 100. */
const survivor = (life: Fate["life"], score = 0): Fate => {
  const part = (i: number) => Math.max(0, Math.min(100, score - i * 100));
  return { role: "survivor", life, score, parts: [part(0), part(1), part(2), part(3)] };
};
/** From a game-server that knows nothing of four kinds. */
const old = ({ role, life }: Fate, score: number) => ({ role, life, score });

describe("results from the game-server", () => {
  test("a match counts once, however often it comes, and with the same answer every time", async () => {
    const [a, b] = [await signIn(), await signIn()];
    const match = matchOf("escaped", [[a.player, ghost()], [b.player, survivor("escaped", 200)]]);
    const [first, second] = await Promise.all([report(match), report(match)]);
    expect(first).toEqual({ status: 200, body: { matchId: match.matchId } });
    expect(second).toEqual(first);
    expect(await report(match)).toEqual(first);
    expect((await b.send("GET", "/me/statistics")).body).toMatchObject({ matches: 1, score: 200 });
  });

  test.each([
    ["no secret", null],
    ["a wrong secret", `Bearer ${SERVER_SECRET}x`],
    ["only the word before it", "Bearer "],
  ])("refuses a match with %s", async (_, authorization) => {
    const [a, b] = [await signIn(), await signIn()];
    const match = matchOf("all-dead", [[a.player, ghost(1)], [b.player, survivor("dead")]]);
    expect((await report(match, authorization)).status).toBe(401);
    // Somebody who is signed in has no more rights than others.
    expect((await a.send("POST", "/internal/matches", match)).status).toBe(401);
    expect(await db.$count(matches)).toBe(0);
  });

  test("refuses what no match can be like", async () => {
    const [a, b] = [await signIn(), await signIn()];
    const good = matchOf("escaped", [[a.player, ghost()], [b.player, survivor("escaped", 200)]]);
    const withFate = (fate: object) => ({ ...good, players: [good.players[0], { ...good.players[1], ...fate }] });
    const { matchId: _, ...nameless } = good;
    for (const bad of [
      {},
      nameless,
      { ...good, matchId: "1" },
      { ...good, matchId: `urn:uuid:${good.matchId}` },
      { ...good, end: "ghost-won" },
      { ...good, beganAt: "2026-12-01" },
      { ...good, endedAt: -1 },
      { ...good, players: good.players.slice(1) },
      { ...good, players: Array.from({ length: 6 }, () => ({ ...good.players[1], playerId: crypto.randomUUID() })) },
      withFate({ playerId: "me" }),
      withFate({ role: "spectator" }),
      withFate({ life: "asleep" }),
      // Nobody lies on the floor any more.
      withFate({ life: "down" }),
      withFate({ score: -200 }),
      withFate({ score: 0.5 }),
      withFate({ score: "200" }),
      withFate({ score: 1e12 }),
      withFate({ parts: [100, 100, 0] }),
      withFate({ parts: [101, 99, 0, 0] }),
      withFate({ parts: [-1, 100, 100, 1] }),
      withFate({ parts: [0.5, 100, 99.5, 0] }),
      withFate({ kills: -1 }),
      withFate({ kills: 1.5 }),
    ]) {
      expect([bad, (await report(bad)).status]).toEqual([bad, 422]);
    }
    expect(await db.$count(matches)).toBe(0);
    expect((await report(good)).status).toBe(200);
  });

  test("keeps nothing of a match with somebody in it twice", async () => {
    const { player } = await signIn();
    const match = matchOf("all-dead", [[player, ghost(1)], [player, survivor("dead")]]);
    expect(await report(match)).toEqual({ status: 422, body: { error: "same-player-twice" } });
    expect([await db.$count(matches), await db.$count(matchPlayers)]).toEqual([0, 0]);
  });

  test("leaves out who is not there any more, and keeps the match for the others", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const { send, player } = await signIn();
    const gone = { id: crypto.randomUUID() };
    expect((await report(matchOf("all-dead", [[player, ghost(1)], [gone, survivor("dead")]]))).status).toBe(200);
    expect((await send("GET", "/me/statistics")).body).toMatchObject({ matches: 1, score: 25 });
    // Nobody is left to whom this one would belong.
    expect((await report(matchOf("all-dead", [[{ id: crypto.randomUUID() }, ghost(1)], [gone, survivor("dead")]]))).status).toBe(200);
    expect([await db.$count(matches), await db.$count(matchPlayers)]).toEqual([1, 1]);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

describe("statistics", () => {
  test("are worked out from all matches of a player, and only from theirs", async () => {
    const [me, other, third] = [await signIn("ฉัน"), await signIn(), await signIn()];
    for (const [end, mine, others] of [
      ["escaped", survivor("escaped", 200), survivor("dead")],
      // Whoever had fled before had no part in it, and whoever had died neither.
      ["ghost-beaten", survivor("escaped", 200), survivor("up", 300)],
      ["ghost-beaten", survivor("dead"), survivor("up", 300)],
      ["ghost-beaten", survivor("up", 300), survivor("up", 300)],
      ["all-dead", survivor("dead"), survivor("dead")],
      ["time-up", survivor("up"), survivor("up")],
    ] as const) {
      await report(matchOf(end, [[me.player, mine], [other.player, others], [third.player, ghost(1)]]));
    }
    await report(matchOf("all-dead", [[me.player, ghost(2)], [other.player, survivor("dead")], [third.player, survivor("dead")]]));
    // Somebody brought the third one back before they got out.
    await report(matchOf("escaped", [[me.player, ghost(2)], [other.player, survivor("dead")], [third.player, survivor("escaped", 200)]]));

    expect((await me.send("GET", "/me/statistics")).body).toEqual({
      matches: 8,
      score: 800,
      best: 300,
      asSurvivor: { matches: 6, escaped: 2, died: 2, beatGhost: 1 },
      asGhost: { matches: 2, victims: 4 },
    });
  });

  test("are zero before the first match", async () => {
    const { send } = await signIn();
    expect((await send("GET", "/me/statistics")).body).toEqual({
      matches: 0,
      score: 0,
      best: 0,
      asSurvivor: { matches: 0, escaped: 0, died: 0, beatGhost: 0 },
      asGhost: { matches: 0, victims: 0 },
    });
    expect((await send("GET", "/me/matches")).body).toEqual({ matches: [], hasMore: false });
  });

  test("leave out a match that was cancelled, which only the history has", async () => {
    const [a, b] = [await signIn(), await signIn()];
    // The game-server gives nothing for it. Even if it did, it would not count.
    const match = matchOf("ghost-left", [[a.player, ghost(1)], [b.player, survivor("dead", 200)]]);
    await report(match);
    for (const { send } of [a, b]) {
      expect((await send("GET", "/me/statistics")).body).toMatchObject({
        matches: 0,
        score: 0,
        best: 0,
        asSurvivor: { matches: 0, died: 0 },
        asGhost: { matches: 0, victims: 0 },
      });
    }
    expect((await b.send("GET", "/me/matches")).body.matches).toEqual([
      { matchId: match.matchId, end: "ghost-left", endedAt: match.endedAt, role: "survivor", life: "dead", score: 200 },
    ]);
    expect((await a.send("GET", "/leaderboard")).body).toEqual({ top: [], self: null });
  });
});

test("matches from before there were four kinds count as nights, but what they were worth does not", async () => {
  const [me, other] = [await signIn(), await signIn()];
  // An api from before keeps no kills either. The game-server and the api are not replaced in the same moment.
  for (const [mine, theirs] of [
    [old(survivor("escaped"), 200), old(ghost(), 600)],
    [old(ghost(), 900), old(survivor("dead"), 0)],
  ] as const) expect((await report(matchOf("escaped", [[me.player, mine], [other.player, theirs]]))).status).toBe(200);
  expect((await me.send("GET", "/leaderboard")).body).toEqual({ top: [], self: null });
  expect((await me.send("GET", "/me/statistics")).body).toEqual({
    matches: 2,
    score: 0,
    best: 0,
    asSurvivor: { matches: 1, escaped: 1, died: 0, beatGhost: 0 },
    asGhost: { matches: 1, victims: 3 },
  });
  await report(matchOf("all-dead", [[me.player, ghost(1)], [other.player, survivor("dead", 40)]]));
  expect((await me.send("GET", "/me/statistics")).body).toMatchObject({ matches: 3, score: 25, best: 25, asGhost: { matches: 2, victims: 4 } });
  expect((await me.send("GET", "/leaderboard")).body).toMatchObject({ top: [{ rank: 1, score: 40 }, { rank: 2, score: 25 }], self: { rank: 2, score: 25 } });
  // The history has all of them, with what they were worth then.
  expect((await me.send("GET", "/me/matches")).body.matches.map(({ score }: { score: number }) => score)).toEqual([25, 900, 200]);
});

test("matches from when somebody could still lie on the floor are there as they were, and count as before", async () => {
  const [me, other] = [await signIn(), await signIn()];
  const match = matchOf("ghost-beaten", [[me.player, survivor("up", 300)], [other.player, ghost()]]);
  await report(match);
  await db.update(matchPlayers).set({ life: "down" }).where(eq(matchPlayers.playerId, me.player.id));
  expect((await me.send("GET", "/me/matches")).body.matches).toMatchObject([{ end: "ghost-beaten", life: "down", score: 300 }]);
  expect((await me.send("GET", "/me/statistics")).body.asSurvivor).toMatchObject({ matches: 1, died: 0, beatGhost: 1 });
});

describe("history", () => {
  test("has the newest match first, and comes in pages without a gap", async () => {
    const [me, other] = [await signIn(), await signIn()];
    const sent = Array.from({ length: 45 }, () => matchOf("time-up", [[me.player, survivor("up")], [other.player, ghost()]]));
    // Two that ended at the same moment, on both sides of the end of a page.
    sent[25]!.endedAt = sent[24]!.endedAt;
    for (const match of sent) await report(match);

    const pages: { matchId: string; endedAt: number }[][] = [];
    let hasMore = true;
    while (hasMore) {
      const before = pages.at(-1)?.at(-1)?.matchId;
      const { body } = await me.send("GET", `/me/matches${before ? `?before=${before}` : ""}`);
      pages.push(body.matches);
      ({ hasMore } = body);
    }
    expect(pages.map(({ length }) => length)).toEqual([20, 20, 5]);
    const seen = pages.flat();
    expect(new Set(seen.map(({ matchId }) => matchId)).size).toBe(45);
    expect(seen.map(({ endedAt }) => endedAt)).toEqual(sent.map(({ endedAt }) => endedAt).sort((a, b) => b - a));
  });

  test("refuses a page after something that is not a match", async () => {
    const { send } = await signIn();
    expect((await send("GET", "/me/matches?before=yesterday")).status).toBe(422);
  });

  test.each(["/me/statistics", "/me/matches"])("%s needs somebody who is signed in", async (path) => {
    expect((await createBrowser()("GET", path)).status).toBe(401);
  });
});

describe("leaderboard", () => {
  test("adds up everything that somebody has earned, and equal scores share a rank", async () => {
    const [a, b, c, d] = [await signIn("ก"), await signIn("ข"), await signIn("ค"), await signIn("ง")];
    await report(matchOf("all-dead", [[a.player, survivor("up", 400)], [c.player, survivor("dead")], [d.player, survivor("dead")]]));
    await report(matchOf("escaped", [[a.player, survivor("up", 200)], [b.player, survivor("escaped", 200)]]));
    await report(matchOf("escaped", [[b.player, survivor("escaped", 200)], [c.player, ghost()]]));
    await report(matchOf("escaped", [[d.player, survivor("escaped", 200)], [b.player, survivor("escaped", 200)], [c.player, ghost(0)]]));

    expect((await b.send("GET", "/leaderboard")).body).toEqual({
      top: [
        { rank: 1, name: "ก", score: 600, isSelf: false },
        { rank: 1, name: "ข", score: 600, isSelf: true },
        { rank: 3, name: "ง", score: 200, isSelf: false },
        { rank: 4, name: "ค", score: 0, isSelf: false },
      ],
      self: { rank: 1, score: 600 },
    });
    // Anybody may look at it.
    const { status, body } = await createBrowser()("GET", "/leaderboard");
    expect([status, body.top.length, body.self]).toEqual([200, 4, null]);
  });

  test("ends after 50 places, but whoever is below still gets to know their rank", async () => {
    const [last, spectator] = [await signIn("ท้าย"), await signIn("ผู้ชม")];
    const others = await db
      .insert(players)
      .values(Array.from({ length: 60 }, (_, i) => ({ name: `คนที่ ${i}` })))
      .returning();
    const { matchId, end, beganAt, endedAt } = matchOf("escaped", []);
    await db.insert(matches).values({ id: matchId, end, beganAt: new Date(beganAt), endedAt: new Date(endedAt) });
    const row = (score: number) => ({ role: "survivor" as const, life: "up" as const, score, part1: score });
    // The last twenty of them have the same score.
    const rows = others.map(({ id }, i) => ({ matchId, playerId: id, ...row(Math.max(10, 50 - i)) }));
    await db.insert(matchPlayers).values([...rows, { matchId, playerId: last.player.id, ...row(1) }]);

    const { top, self } = (await last.send("GET", "/leaderboard")).body;
    expect(top).toHaveLength(50);
    expect(top.map(({ rank }: { rank: number }) => rank)).toEqual([...Array.from({ length: 40 }, (_, i) => i + 1), ...Array(10).fill(41)]);
    expect(top.some(({ isSelf }: { isSelf: boolean }) => isSelf)).toBe(false);
    expect(self).toEqual({ rank: 61, score: 1 });
    // Somebody who has not played yet has no rank.
    expect((await spectator.send("GET", "/leaderboard")).body.self).toBeNull();
  });
});
