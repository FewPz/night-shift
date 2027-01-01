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
import { createPlayerFor, deleteAccount, guestWith, joinGuest, playerOf, providersOf } from "./modules/accounts";
import type { GameServer } from "./modules/game-server";
import { createJoinTokenSigner } from "./modules/join-token";
import { createLimit } from "./modules/limit";
import { wordsOf } from "./modules/log";
import { createLogin, LOGIN_PAGES, type LoginSettings, PROVIDERS } from "./modules/login";
import { historyOf, leaderboardFor, saveMatch, statisticsOf } from "./modules/matches";
import { findGameRoomId, saveRoom } from "./modules/rooms";
import { createServerCheck } from "./modules/server-secret";
import {
  createGuest,
  findPlayerBySession,
  GUEST_COOKIE,
  type Player,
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
  /** Without it everybody is a guest. */
  login?: LoginSettings;
}

// Generous on purpose: normalizePlayerName applies the real limit.
const nameBody = t.Object({ name: t.String({ maxLength: 200 }) });
const sessionCookie = t.Cookie({ [GUEST_COOKIE]: t.Optional(t.String({ maxLength: 200 })) });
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

type LoginPage = keyof typeof LOGIN_PAGES;

export function createApp(deps: AppDependencies) {
  const { db, gameServer, webOrigin, secureCookies } = deps;
  const signJoinToken = createJoinTokenSigner(deps.joinTokenSecret);
  const isServer = createServerCheck(deps.serverSecret);
  const mayAskForMatch = createLimit(QUICK_MATCH);
  const login = deps.login && createLogin(db, webOrigin, deps.login);

  const giveCookie = (session: Cookie<unknown>, value: string) =>
    session.set({
      value,
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookies,
      path: "/",
      maxAge: SESSION_LIFETIME_SECONDS,
    });
  /** A request, as far as it tells who sends it. */
  interface Asking {
    cookie: { nightShiftSession: Cookie<string | undefined> };
    headers: Record<string, string | undefined>;
    set: { headers: Record<string, string | number | string[] | undefined> };
  }
  async function findAccount({ headers, set }: Asking): Promise<string | undefined> {
    const account = await login?.accountOf(headers.cookie);
    if (account?.cookies.length) set.headers["set-cookie"] = account.cookies;
    return account?.userId;
  }
  /** An account comes before the guest of this browser, who stays out of it even if the account has no player yet. */
  async function findPlayer(asking: Asking): Promise<(Player & { isGuest: boolean }) | null> {
    const userId = await findAccount(asking);
    if (userId) {
      const player = await playerOf(db, userId);
      return player && { ...player, isGuest: false };
    }
    const session = asking.cookie.nightShiftSession;
    const found = session.value ? await findPlayerBySession(db, session.value) : null;
    if (found?.renewed) giveCookie(session, session.value!);
    return found && { ...found.player, isGuest: true };
  }

  return (
    new Elysia()
      .use(cors({ origin: webOrigin, credentials: true }))
      // A browser sends the cookies along from every page of the same site, and that is more than our own.
      .onRequest(({ request, status }) => {
        const origin = request.headers.get("origin");
        if (origin !== null && origin !== webOrigin && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
          return status(403, { error: "foreign-origin" });
        }
      })
      // The text of an error can have values from the database in it, which are nobody's business.
      .onError(({ code, error, status }) => {
        if (code !== "UNKNOWN") return;
        console.error("[api] could not answer:", wordsOf(error));
        return status(500, { error: "failed" });
      })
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
        async ({ body, cookie, headers, set, status }) => {
          const name = normalizePlayerName(body.name);
          if (!name) return status(422, { error: "invalid-name" });

          const userId = await findAccount({ cookie, headers, set });
          if (userId) return (await createPlayerFor(db, userId, name)) ?? status(401, { error: "not-signed-in" });
          if (login?.isRequired) return status(401, { error: "login-required" });
          const { player, sessionToken } = await createGuest(db, name);
          giveCookie(cookie.nightShiftSession, sessionToken);
          return player;
        },
        { body: nameBody, cookie: sessionCookie },
      )
      // Only for the game-server. A page can never tell what somebody has earned.
      .post(
        "/internal/matches",
        async ({ body, status }) => {
          if (!(await saveMatch(db, body))) return status(422, { error: "same-player-twice" });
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
        async ({ cookie, headers, set }) => leaderboardFor(db, (await findPlayer({ cookie, headers, set }))?.id),
        { cookie: sessionCookie },
      )
      // The only address of Better Auth that is open. Google and Discord send everybody here.
      .get("/api/auth/callback/:provider", ({ params, request, server, status }) => {
        const provider = login?.providers.find((provider) => provider === params.provider);
        if (!login || !provider) return status(404, { error: "no-such-login" });
        return login.finish(provider, request, server?.requestIP(request)?.address);
      })
      /** Everything that a page may know about the login. Who somebody is at the other company is not part of it. */
      .get(
        "/account",
        async ({ cookie, headers, set }) => {
          const userId = await findAccount({ cookie, headers, set });
          const token = cookie.nightShiftSession.value;
          return {
            providers: login?.providers ?? [],
            /** Guests can look at everything, but not play. */
            isRequired: login?.isRequired ?? false,
            /** With which companies, or null for a guest. */
            loggedInWith: userId ? await providersOf(db, userId) : null,
            /** Somebody who has played in this browser, and does not belong to the account. */
            guest: userId && token ? await guestWith(db, token) : null,
          };
        },
        { cookie: sessionCookie },
      )
      .post(
        "/account/login",
        async ({ body, request, server, set, status }) => {
          if (!login?.providers.includes(body.provider)) return status(404, { error: "no-such-login" });
          const room = body.room && parseRoomCode(body.room);
          if (room === null) return status(404, { error: "room-not-found" });
          const begun = await login.begin(body.provider, room ? `/play/${room}` : LOGIN_PAGES[body.page], request, server?.requestIP(request)?.address);
          if (begun === "too-often") return status(429, { error: begun });
          if (begun === "login-failed") return status(502, { error: begun });
          set.headers["set-cookie"] = begun.cookies;
          return { url: begun.url };
        },
        { body: t.Object({ provider: t.UnionEnum(PROVIDERS), page: t.UnionEnum(Object.keys(LOGIN_PAGES) as [LoginPage, ...LoginPage[]]), room: t.Optional(t.String({ maxLength: 20 })) }) },
      )
      .post("/account/logout", async ({ headers, set }) => {
        if (login && headers.cookie) set.headers["set-cookie"] = await login.logOut(headers.cookie);
        return { isLoggedIn: false };
      })
      .post(
        "/account/join",
        async ({ cookie, headers, set, status }) => {
          const userId = await findAccount({ cookie, headers, set });
          if (!userId) return status(401, { error: "not-signed-in" });
          if (cookie.nightShiftSession.value) await joinGuest(db, userId, cookie.nightShiftSession.value);
          return { player: await playerOf(db, userId) };
        },
        { cookie: sessionCookie },
      )
      .delete(
        "/account",
        async ({ cookie, headers, set, status }) => {
          const userId = await findAccount({ cookie, headers, set });
          if (!login || !userId) return status(401, { error: "not-signed-in" });
          await deleteAccount(db, userId);
          set.headers["set-cookie"] = await login.logOut(headers.cookie!);
          return { isLoggedIn: false };
        },
        { cookie: sessionCookie },
      )
      // Every route below needs a signed-in player.
      .guard({ cookie: sessionCookie })
      .resolve(async ({ cookie, headers, set, status }) => {
        const found = await findPlayer({ cookie, headers, set });
        if (!found) return status(401, { error: "not-signed-in" });
        const { isGuest, ...player } = found;
        return { player, isGuest };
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
      // Every route below leads into a room.
      .onBeforeHandle(({ isGuest, status }) => {
        if (login?.isRequired && isGuest) return status(401, { error: "login-required" });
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
