import { cors } from "@elysia/cors";
import {
  type HealthReport,
  LEAST_PLAYERS,
  LIVES,
  MATCH_ENDS,
  MATCH_PLAYER_COUNT,
  MOST_OF_A_KIND,
  normalizePlayerName,
  parseRoomCode,
  QUICK_MATCH,
  ROLES,
} from "@night-shift/shared";
import { sql } from "drizzle-orm";
import { type Cookie, Elysia, t } from "elysia";
import type { Database } from "./db/client";
import type { GameServer } from "./modules/game-server";
import { createJoinTokenSigner } from "./modules/join-token";
import { createLimit } from "./modules/limit";
import { historyOf, leaderboardFor, saveMatch, statisticsOf } from "./modules/matches";
import { findGameRoomId, saveRoom } from "./modules/rooms";
import { createServerCheck } from "./modules/server-secret";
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
  serverSecret: string;
  webOrigin: string;
  secureCookies: boolean;
}

// Generous on purpose: normalizePlayerName applies the real limit.
const nameBody = t.Object({ name: t.String({ maxLength: 200 }) });
// The name is its own, because a browser keeps the cookies of every project on localhost together, whatever their ports.
const sessionCookie = t.Cookie({ nightShiftSession: t.Optional(t.String({ maxLength: 200 })) });
// Without a limit "urn:uuid:…" would pass as well, which PostgreSQL does not understand.
const uuid = t.String({ format: "uuid", maxLength: 36 });
// `t.Integer` also takes texts, and makes a 0 of an empty one.
const wholeNumber = (maximum: number) => t.Number({ minimum: 0, maximum, multipleOf: 1 });
const part = wholeNumber(MOST_OF_A_KIND);
/** A `SavedMatch`. */
const matchBody = t.Object({
  matchId: uuid,
  end: t.UnionEnum(MATCH_ENDS),
  beganAt: wholeNumber(Date.UTC(9999, 0)),
  endedAt: wholeNumber(Date.UTC(9999, 0)),
  players: t.Array(
    t.Object({
      playerId: uuid,
      role: t.UnionEnum(ROLES),
      life: t.UnionEnum(LIVES),
      // Generous on purpose: the game-server decides what a match is worth.
      score: wholeNumber(1_000_000),
      parts: t.Optional(t.Tuple([part, part, part, part])),
      kills: t.Optional(wholeNumber(1000)),
    }),
    { minItems: LEAST_PLAYERS, maxItems: MATCH_PLAYER_COUNT },
  ),
});

export function createApp(deps: AppDependencies) {
  const { db, gameServer, webOrigin, secureCookies } = deps;
  const signJoinToken = createJoinTokenSigner(deps.joinTokenSecret);
  const isServer = createServerCheck(deps.serverSecret);
  const mayAskForMatch = createLimit(QUICK_MATCH);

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
      // Only for the game-server. A page can never tell what somebody has earned.
      .post(
        "/internal/matches",
        async ({ body, status }) => {
          if (!(await saveMatch(db, body))) return status(422, { error: "unknown-player" });
          return { matchId: body.matchId };
        },
        {
          body: matchBody,
          beforeHandle({ headers, status }) {
            if (!isServer(headers.authorization)) return status(401, { error: "unauthorized" });
          },
        },
      )
      .get(
        "/leaderboard",
        async ({ cookie: { nightShiftSession: session } }) =>
          leaderboardFor(db, (await findPlayer(session))?.id),
        { cookie: sessionCookie },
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
      .get("/me/statistics", ({ player }) => statisticsOf(db, player.id))
      .get("/me/matches", ({ player, query }) => historyOf(db, player.id, query.before), {
        query: t.Object({ before: t.Optional(uuid) }),
      })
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
      // A room with strangers. Everybody who is sent to the same one gets the same code, and joins with that like a friend would.
      .post("/quick-match", async ({ player, status }) => {
        if (!mayAskForMatch(player.id)) return status(429, { error: "too-often" });
        let gameRoomId: string;
        try {
          gameRoomId = await gameServer.quickMatch(player.id);
        } catch (error) {
          console.error("[api] could not find a room", error);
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
