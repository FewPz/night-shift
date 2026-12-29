import { beforeAll, describe, expect, spyOn, test } from "bun:test";
import { JOIN_TOKEN_TTL_SECONDS, parseRoomCode } from "@night-shift/shared";
import { JOIN_TOKEN_AUDIENCE, JOIN_TOKEN_ISSUER } from "@night-shift/shared/join-token";
import { eq } from "drizzle-orm";
import { jwtVerify } from "jose";
import { players, sessions } from "../src/db/schema";
import { generateRoomCode, saveRoom } from "../src/modules/rooms";
import { createTestApp, createTestDatabase, JOIN_TOKEN_SECRET } from "./setup";

let db: Awaited<ReturnType<typeof createTestDatabase>>["db"];
let { createBrowser, signIn } = {} as ReturnType<typeof createTestApp>;
beforeAll(async () => {
  ({ db } = await createTestDatabase());
  ({ createBrowser, signIn } = createTestApp(db));
});

describe("guests", () => {
  test("creates a player and remembers them with an httpOnly cookie", async () => {
    const send = createBrowser();
    const created = await send("POST", "/guests", { name: "  สมชาย  " });
    expect(created.status).toBe(200);
    expect(created.body.name).toBe("สมชาย");
    expect(created.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(created.headers.get("set-cookie")).toMatch(/SameSite=Lax/i);
    expect((await send("GET", "/me")).body).toEqual(created.body);
  });

  test("stores only a hash of the session token", async () => {
    const send = createBrowser();
    const { headers } = await send("POST", "/guests", { name: "hash" });
    const token = headers.get("set-cookie")?.match(/^nightShiftSession=([^;]+)/)?.[1] ?? "";
    expect(token.length).toBeGreaterThan(40);
    const hashes = (await db.select().from(sessions)).map((row) => row.tokenHash);
    expect(hashes).not.toContain(token);
  });

  test("a session gets its full time again when somebody comes back, but not with every request", async () => {
    const { send, player } = await signIn();
    const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const isTheirs = eq(sessions.playerId, player.id);
    const end = async () => (await db.select().from(sessions).where(isTheirs))[0]!.expiresAt;
    const first = await end();
    expect((await send("GET", "/me")).headers.get("set-cookie")).toBeNull();
    expect(await end()).toEqual(first);

    await db.update(sessions).set({ expiresAt: inDays(2) }).where(isTheirs);
    const back = await send("GET", "/me");
    expect(back.body).toEqual(player);
    expect((await end()).getTime()).toBeGreaterThan(inDays(29.9).getTime());
    // The browser has to keep the cookie for longer as well.
    expect(back.headers.get("set-cookie")).toMatch(/^nightShiftSession=[^;]{40,}; Max-Age=2592000;.* HttpOnly/);
    const again = await send("GET", "/me");
    expect([again.body, again.headers.get("set-cookie")]).toEqual([player, null]);
  });

  test("is not disturbed by the cookies of another project on the same host", async () => {
    const send = createBrowser(`session=${"x".repeat(300)}; theme={"dark":true}`);
    expect((await send("GET", "/me")).status).toBe(401);
    const created = await send("POST", "/guests", { name: "เพื่อนบ้าน" });
    expect(created.status).toBe(200);
    expect((await send("GET", "/me")).body).toEqual(created.body);
  });

  test("renames", async () => {
    const { send, player } = await signIn();
    expect((await send("PATCH", "/me", { name: "ใหม่" })).body).toEqual({ ...player, name: "ใหม่" });
  });

  test.each([{ name: "" }, { name: "x".repeat(17) }, {}, { name: 5 }])(
    "rejects the body %p",
    async (body) => {
      expect((await createBrowser()("POST", "/guests", body)).status).toBe(422);
    },
  );
});

describe("signed-out visitors", () => {
  test.each([
    ["GET", "/me"],
    ["POST", "/rooms"],
    ["POST", "/rooms/ABC234/join-token"],
  ])("%s %s is refused", async (method, path) => {
    expect((await createBrowser()(method, path)).status).toBe(401);
  });

  test("an expired session is refused", async () => {
    const { send } = await signIn();
    expect((await send("GET", "/me")).status).toBe(200);
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await send("GET", "/me")).status).toBe(401);
  });
});

describe("rooms", () => {
  test("opens a room and gives a friend a token for exactly that room", async () => {
    const host = await signIn("โฮสต์");
    const friend = await signIn("เพื่อน");
    const { body: room } = await host.send("POST", "/rooms");
    expect(parseRoomCode(room.code)).toBe(room.code);

    const joined = await friend.send("POST", `/rooms/${room.code.toLowerCase()}/join-token`);
    expect(joined.status).toBe(200);
    const { payload } = await jwtVerify(
      joined.body.token,
      new TextEncoder().encode(JOIN_TOKEN_SECRET),
      { issuer: JOIN_TOKEN_ISSUER, audience: JOIN_TOKEN_AUDIENCE },
    );
    expect(payload.sub).toBe(friend.player.id);
    expect(payload.roomId).toBe(joined.body.gameRoomId);
    expect(payload.name).toBe("เพื่อน");
    expect(payload.jti).toBeString();
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(JOIN_TOKEN_TTL_SECONDS);
  });

  test("answers 404 for unknown and malformed codes", async () => {
    const { send } = await signIn();
    expect((await send("POST", "/rooms/ZZZZZZ/join-token")).status).toBe(404);
    expect((await send("POST", "/rooms/nope/join-token")).status).toBe(404);
  });

  test("answers 503 when the game server is down", async () => {
    const offline = createTestApp(db, {
      createRoom: () => Promise.reject(new Error("connection refused")),
    });
    const send = offline.createBrowser();
    await send("POST", "/guests", { name: "a" });
    const log = spyOn(console, "error").mockImplementation(() => {});
    const response = await send("POST", "/rooms");
    log.mockRestore();
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: "game-server-unavailable" });
  });

  test("picks another code when one is taken", async () => {
    const [player] = await db.insert(players).values({ name: "a" }).returning();
    const createdBy = player?.id ?? "";
    const codes = ["AAAAAA", "AAAAAA", "BBBBBB"];
    const next = () => codes.shift() ?? "";
    expect(await saveRoom(db, { gameRoomId: "r1", createdBy }, next)).toBe("AAAAAA");
    expect(await saveRoom(db, { gameRoomId: "r2", createdBy }, next)).toBe("BBBBBB");
  });

  test("generated codes are always valid", () => {
    for (let i = 0; i < 1000; i++) {
      const code = generateRoomCode();
      expect(parseRoomCode(code)).toBe(code);
    }
  });
});
