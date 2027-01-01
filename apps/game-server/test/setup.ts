import { createServer } from "node:net";
import { JOIN_TOKEN_TTL_SECONDS, type MatchEnd } from "@night-shift/shared";
import { JOIN_TOKEN_AUDIENCE, JOIN_TOKEN_ISSUER } from "@night-shift/shared/join-token";
import { ClientMessage, type JoinOptions, type MatchResult, MatchState, ServerMessage, type TrickPause } from "@night-shift/shared/net";
import { Client } from "@colyseus/sdk";
import { SignJWT } from "jose";
import { expect } from "vitest";
import { createGameServer } from "../src/server";

export const WEB_ORIGIN = "http://localhost:3000";
export const JOIN_TOKEN_SECRET = "test-join-token-secret-0123456789abcdef";
export const SERVER_SECRET = "test-server-secret-0123456789abcdef0123";

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === "object" && address
          ? resolve(address.port)
          : reject(new Error("No port available")),
      );
    });
  });
}

/** Without an address, nobody is there to take the results. Rooms work all the same. */
export async function startGameServer(apiUrl = "http://127.0.0.1:1") {
  const server = createGameServer({
    webOrigin: WEB_ORIGIN,
    apiUrl,
    joinTokenSecret: JOIN_TOKEN_SECRET,
    serverSecret: SERVER_SECRET,
  });
  const port = await findFreePort();
  await server.listen(port);
  return { url: `http://127.0.0.1:${port}`, stop: () => server.gracefullyShutdown(false) };
}

/** Opens a room the way the api does. */
export async function openRoom(url: string, secret = SERVER_SECRET): Promise<string> {
  const response = await fetch(`${url}/internal/rooms`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  return ((await response.json()) as { roomId: string }).roomId;
}

/** Asks for a room with strangers the way the api does. */
export async function quickMatch(url: string, playerId: string, secret = SERVER_SECRET): Promise<string> {
  const response = await fetch(`${url}/internal/quick-match`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: JSON.stringify({ playerId }),
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  return ((await response.json()) as { roomId: string }).roomId;
}

interface TokenOverrides {
  secret?: string;
  issuer?: string;
  audience?: string;
  playerId?: string;
  name?: string;
  /** Seconds relative to now. */
  issuedAt?: number;
  expiresAt?: number;
}

export function signToken(roomId: string, overrides: TokenOverrides = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const issuedAt = now + (overrides.issuedAt ?? 0);
  return new SignJWT({ roomId, name: overrides.name ?? "tester" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(overrides.issuer ?? JOIN_TOKEN_ISSUER)
    .setAudience(overrides.audience ?? JOIN_TOKEN_AUDIENCE)
    .setSubject(overrides.playerId ?? crypto.randomUUID())
    .setJti(crypto.randomUUID())
    .setIssuedAt(issuedAt)
    .setExpirationTime(now + (overrides.expiresAt ?? JOIN_TOKEN_TTL_SECONDS))
    .sign(new TextEncoder().encode(overrides.secret ?? JOIN_TOKEN_SECRET));
}

export function joinWithToken(url: string, roomId: string, token: string, options?: JoinOptions) {
  const client = new Client(url);
  client.auth.token = token;
  return client.joinById<MatchState>(roomId, options, MatchState);
}

export async function join(
  url: string,
  roomId: string,
  overrides?: TokenOverrides,
  options?: JoinOptions,
) {
  return joinWithToken(url, roomId, await signToken(roomId, overrides), options);
}

/** Everybody says that they are ready, so that a match begins. */
export function getReady(rooms: readonly Awaited<ReturnType<typeof join>>[]) {
  for (const room of rooms) room.send(ClientMessage.Ready, true);
}

/** A room with a ghost, if one is wanted, and survivors. Everybody knows everybody. */
export async function gather(url: string, survivors: number, withGhost = true) {
  const roomId = await openRoom(url);
  const rooms: Awaited<ReturnType<typeof join>>[] = [];
  if (withGhost) rooms.push(await join(url, roomId, {}, { preferredRole: "ghost" }));
  for (let i = 0; i < survivors; i++) rooms.push(await join(url, roomId));
  const ends: MatchEnd[] = [];
  const results: MatchResult[] = [];
  rooms[0]!.onMessage(ServerMessage.MatchOver, (result: MatchResult) => {
    ends.push(result.end);
    results.push(result);
  });
  for (const room of rooms) room.onMessage(ServerMessage.TrickPause, (_: TrickPause) => {});
  await expect.poll(() => rooms.every(({ state }) => state.players?.size === rooms.length)).toBe(true);
  return { rooms, ends, results, roomId };
}
