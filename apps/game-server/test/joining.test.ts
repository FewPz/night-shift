import { MATCH_PLAYER_COUNT } from "@night-shift/shared";
import { JoinError, MATCH_ROOM } from "@night-shift/shared/net";
import { Client } from "@colyseus/sdk";
import { SignJWT, UnsecuredJWT } from "jose";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  join,
  JOIN_TOKEN_SECRET,
  joinWithToken,
  openRoom,
  signToken,
  startGameServer,
} from "./setup";

let server: Awaited<ReturnType<typeof startGameServer>>;
let url: string;
beforeAll(async () => {
  server = await startGameServer();
  url = server.url;
});
afterAll(() => server.stop());

const invalidToken = { code: JoinError.InvalidToken };

describe("join tokens", () => {
  test("a valid token admits the player under the signed name", async () => {
    const room = await join(url, await openRoom(url), { name: "สมชาย" });
    await expect.poll(() => room.state.players?.get(room.sessionId)?.name).toBe("สมชาย");
    await room.leave();
  });

  test.each([
    ["signed with another secret", { secret: "x".repeat(40) }],
    ["expired", { issuedAt: -120, expiresAt: -60 }],
    ["issued too long ago but not expired", { issuedAt: -120, expiresAt: 600 }],
    ["from another issuer", { issuer: "someone-else" }],
    ["meant for another audience", { audience: "someone-else" }],
  ])("a token %s is rejected", async (_label, overrides) => {
    const roomId = await openRoom(url);
    await expect(join(url, roomId, overrides)).rejects.toMatchObject(invalidToken);
  });

  test("missing, malformed and unsigned tokens are rejected", async () => {
    const roomId = await openRoom(url);
    const unsigned = new UnsecuredJWT({ roomId, name: "x" })
      .setSubject("p")
      .setJti("j")
      .setIssuedAt()
      .setExpirationTime("60s")
      .encode();
    for (const token of ["", "not-a-token", unsigned]) {
      await expect(joinWithToken(url, roomId, token)).rejects.toMatchObject(invalidToken);
    }
  });

  test("a token without the custom claims is rejected", async () => {
    const roomId = await openRoom(url);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("night-shift-api")
      .setAudience("night-shift-game-server")
      .setSubject("p")
      .setJti("j")
      .setIssuedAt()
      .setExpirationTime("60s")
      .sign(new TextEncoder().encode(JOIN_TOKEN_SECRET));
    await expect(joinWithToken(url, roomId, token)).rejects.toMatchObject(invalidToken);
  });

  test("a token for one room does not open another", async () => {
    const [roomA, roomB] = [await openRoom(url), await openRoom(url)];
    const token = await signToken(roomA);
    await expect(joinWithToken(url, roomB, token)).rejects.toMatchObject(invalidToken);
  });

  test("a token works once, even when used twice at the same moment", async () => {
    const roomId = await openRoom(url);
    const token = await signToken(roomId);
    const results = await Promise.allSettled([
      joinWithToken(url, roomId, token),
      joinWithToken(url, roomId, token),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(joinWithToken(url, roomId, token)).rejects.toMatchObject(invalidToken);
  });
});

describe("rooms", () => {
  test("only the server secret can open one", async () => {
    await expect(openRoom(url, "wrong")).rejects.toThrow("status 401");
    expect((await fetch(`${url}/internal/rooms`, { method: "POST" })).status).toBe(401);
  });

  test("a browser cannot create or search for one, even with a valid token", async () => {
    const client = new Client(url);
    client.auth.token = await signToken("any");
    await expect(client.create(MATCH_ROOM)).rejects.toThrow();
    await expect(client.join(MATCH_ROOM)).rejects.toThrow();
    await expect(client.joinOrCreate(MATCH_ROOM)).rejects.toThrow();
  });

  test("the sixth player does not fit", async () => {
    const roomId = await openRoom(url);
    for (let i = 0; i < MATCH_PLAYER_COUNT; i++) await join(url, roomId);
    await expect(join(url, roomId)).rejects.toThrow();
  });

  test("one player cannot take two seats", async () => {
    const roomId = await openRoom(url);
    await join(url, roomId, { playerId: "same" });
    await expect(join(url, roomId, { playerId: "same" })).rejects.toMatchObject({
      code: JoinError.AlreadyInRoom,
    });
  });
});
