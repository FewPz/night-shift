import { cors } from "@elysia/cors";
import { type HealthReport, normalizePlayerName, parseRoomCode } from "@night-shift/shared";
import { sql } from "drizzle-orm";
import { type Cookie, Elysia, t } from "elysia";
import type { Database } from "./db/client";
import type { GameServer } from "./modules/game-server";
import { createJoinTokenSigner } from "./modules/join-token";
import { findGameRoomId, saveRoom } from "./modules/rooms";
import {
  createGuest,
  findPlayerBySession,
  renamePlayer,
  SESSION_LIFETIME_SECONDS,
} from "./modules/sessions";

export interface AppDependencies {
  db: Database;
  gameServer: GameServer;
  joinTokenSecret: string;
  webOrigin: string;
  secureCookies: boolean;
}

// Generous on purpose: normalizePlayerName applies the real limit.
const nameBody = t.Object({ name: t.String({ maxLength: 200 }) });
// The name is its own, because a browser keeps the cookies of every project on localhost together, whatever their ports.
const sessionCookie = t.Cookie({ nightShiftSession: t.Optional(t.String({ maxLength: 200 })) });

export function createApp(deps: AppDependencies) {
  const { db, gameServer, webOrigin, secureCookies } = deps;
  const signJoinToken = createJoinTokenSigner(deps.joinTokenSecret);

  const giveCookie = (session: Cookie<unknown>, value: string) =>
    session.set({
      value,
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookies,
      path: "/",
      maxAge: SESSION_LIFETIME_SECONDS,
    });
  async function findPlayer(session: Cookie<string | undefined>) {
    const found = session.value ? await findPlayerBySession(db, session.value) : null;
    if (found?.renewed) giveCookie(session, session.value!);
    return found?.player ?? null;
  }

  return (
    new Elysia()
      .use(cors({ origin: webOrigin, credentials: true }))
      .get("/health", async ({ status }) => {
        try {
          await db.execute(sql`select 1`);
        } catch (error) {
          console.error("[api] database check failed", error);
          return status(503, { service: "api", ok: false } satisfies HealthReport);
        }
        return { service: "api", ok: true } satisfies HealthReport;
      })
      .post(
        "/guests",
        async ({ body, cookie: { nightShiftSession: session }, status }) => {
          const name = normalizePlayerName(body.name);
          if (!name) return status(422, { error: "invalid-name" });

          const { player, sessionToken } = await createGuest(db, name);
          giveCookie(session, sessionToken);
          return player;
        },
        { body: nameBody, cookie: sessionCookie },
      )
      // Every route below needs a signed-in player.
      .guard({ cookie: sessionCookie })
      .resolve(async ({ cookie: { nightShiftSession: session }, status }) => {
        const player = await findPlayer(session);
        if (!player) return status(401, { error: "not-signed-in" });
        return { player };
      })
      .get("/me", ({ player }) => player)
      .patch(
        "/me",
        async ({ body, player, status }) => {
          const name = normalizePlayerName(body.name);
          if (!name) return status(422, { error: "invalid-name" });
          return renamePlayer(db, player.id, name);
        },
        { body: nameBody },
      )
      .post("/rooms", async ({ player, status }) => {
        let gameRoomId: string;
        try {
          gameRoomId = await gameServer.createRoom();
        } catch (error) {
          console.error("[api] could not open a room", error);
          return status(503, { error: "game-server-unavailable" });
        }
        return { code: await saveRoom(db, { gameRoomId, createdBy: player.id }) };
      })
      .post("/rooms/:code/join-token", async ({ params, player, status }) => {
        const code = parseRoomCode(params.code);
        const gameRoomId = code && (await findGameRoomId(db, code));
        if (!gameRoomId) return status(404, { error: "room-not-found" });
        return { gameRoomId, token: await signJoinToken(player, gameRoomId) };
      })
  );
}

/** Consumed by the web app through Eden. */
export type App = ReturnType<typeof createApp>;
