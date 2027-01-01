import { afterEach, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { MATCH_PLAYER_COUNT, parseRoomCode, QUICK_MATCH } from "@night-shift/shared";
import { connectGameServer } from "../src/modules/game-server";
import { createLimit } from "../src/modules/limit";
import { createTestApp, createTestDatabase, SERVER_SECRET } from "./setup";

let db: Awaited<ReturnType<typeof createTestDatabase>>["db"];
beforeAll(async () => {
  ({ db } = await createTestDatabase());
});

describe("quick match", () => {
  test("everybody who is sent to the same room gets the same code, also at the same moment", async () => {
    const asked: string[] = [];
    const { signIn } = createTestApp(db, {
      quickMatch: async (playerId) => `shared-${Math.floor((asked.push(playerId) - 1) / MATCH_PLAYER_COUNT)}`,
    });
    const people = await Promise.all(Array.from({ length: 10 }, () => signIn()));
    const answers = await Promise.all(people.map(({ send }) => send("POST", "/quick-match")));
    expect(answers.map(({ status }) => status)).toEqual(Array(10).fill(200));
    expect(asked.sort()).toEqual(people.map(({ player }) => player.id).sort());
    const codes = answers.map(({ body }) => body.code as string);
    for (const code of codes) expect(parseRoomCode(code)).toBe(code);
    expect([...new Set(codes)].map((code) => codes.filter((other) => other === code).length)).toEqual([5, 5]);

    const joined = await Promise.all(people.map(({ send }, i) => send("POST", `/rooms/${codes[i]}/join-token`)));
    expect(new Set(joined.map(({ body }) => body.gameRoomId))).toEqual(new Set(["shared-0", "shared-1"]));
  });

  test("is not for visitors without a name", async () => {
    expect((await createTestApp(db).createBrowser()("POST", "/quick-match")).status).toBe(401);
  });

  test("answers 503 when the game server is down", async () => {
    const { signIn } = createTestApp(db, { quickMatch: () => Promise.reject(new Error("connection refused")) });
    const { send } = await signIn();
    const log = spyOn(console, "error").mockImplementation(() => {});
    const response = await send("POST", "/quick-match");
    log.mockRestore();
    expect([response.status, response.body]).toEqual([503, { error: "game-server-unavailable" }]);
  });

  test("whoever asks too often has to wait, and nobody else", async () => {
    const { signIn } = createTestApp(db);
    const [eager, other] = [await signIn(), await signIn()];
    for (let i = 0; i < QUICK_MATCH.most; i++) expect((await eager.send("POST", "/quick-match")).status).toBe(200);
    const refused = await eager.send("POST", "/quick-match");
    expect([refused.status, refused.body]).toEqual([429, { error: "too-often" }]);
    expect((await other.send("POST", "/quick-match")).status).toBe(200);
  });
});

test("the limit begins again after its time, and forgets everybody else as well", () => {
  let now = 0;
  const may = createLimit({ most: 2, per: 1000 }, () => now);
  expect([may("a"), may("a"), may("a")]).toEqual([true, true, false]);
  now = 999;
  expect([may("a"), may("b")]).toEqual([false, true]);
  now = 1000;
  expect([may("a"), may("b"), may("b")]).toEqual([true, true, false]);
});

describe("the call to the game server", () => {
  let server: ReturnType<typeof Bun.serve> | undefined;
  afterEach(() => void server?.stop(true));

  test("says who it is for, and shows the secret", async () => {
    const calls: unknown[] = [];
    server = Bun.serve({
      port: 0,
      async fetch(request) {
        calls.push([new URL(request.url).pathname, request.headers.get("authorization"), await request.json()]);
        return Response.json({ roomId: "r" });
      },
    });
    const gameServer = connectGameServer(server.url.href, SERVER_SECRET);
    expect([await gameServer.quickMatch("somebody"), await gameServer.createRoom()]).toEqual(["r", "r"]);
    const secret = `Bearer ${SERVER_SECRET}`;
    expect(calls).toEqual([["/internal/quick-match", secret, { playerId: "somebody" }], ["/internal/rooms", secret, {}]]);
  });
});
