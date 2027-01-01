import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createApp } from "../src/app";
import type { Database } from "../src/db/client";
import * as schema from "../src/db/schema";
import type { GameServer } from "../src/modules/game-server";
import type { LoginSettings } from "../src/modules/login";

export const WEB_ORIGIN = "http://localhost:3000";
export const JOIN_TOKEN_SECRET = "test-join-token-secret-0123456789abcdef";
export const SERVER_SECRET = "test-server-secret-0123456789abcdef0123";

let browserCount = 0;

/** An in-process PostgreSQL with the real migrations applied. Slow to start, so share it. */
export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle({ client, schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: join(import.meta.dir, "../drizzle") });
  return { client, db };
}

export function createTestApp(db: Database, gameServer: Partial<GameServer> = {}, login?: LoginSettings) {
  let roomCount = 0;
  const isLive = login?.origin.startsWith("https:") ?? false;
  const app = createApp({
    db,
    gameServer: { createRoom: async () => `game-room-${++roomCount}`, quickMatch: async () => `public-room-${++roomCount}`, ...gameServer },
    joinTokenSecret: JOIN_TOKEN_SECRET,
    serverSecret: SERVER_SECRET,
    webOrigin: isLive ? login!.origin : WEB_ORIGIN,
    secureCookies: isLive,
    login,
  });

  /** Sends a request the way one browser would, keeping its cookies. `others` are cookies that it has from somewhere else. */
  function createBrowser(others = "", more: Record<string, string> = {}) {
    const cookies = new Map<string, string>();
    // Everybody is somewhere else, because logins are counted.
    const address = `10.0.${++browserCount >> 8}.${browserCount & 255}`;
    const send = async (method: string, path: string, body?: unknown) => {
      const response = await app.handle(
        new Request(`http://localhost${path}`, {
          method,
          headers: {
            origin: WEB_ORIGIN,
            "x-forwarded-for": address,
            cookie: [others, ...[...cookies].map((pair) => pair.join("="))].filter(Boolean).join("; "),
            ...(body !== undefined && { "content-type": "application/json" }),
            ...more,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
      for (const cookie of response.headers.getSetCookie()) {
        const [, name = "", value = ""] = cookie.match(/^([^=]+)=([^;]*)/) ?? [];
        if (/max-age=0/i.test(cookie)) cookies.delete(name);
        else cookies.set(name, value);
      }
      const text = await response.text();
      return { status: response.status, headers: response.headers, body: text && text !== "NOT_FOUND" && JSON.parse(text) };
    };
    return Object.assign(send, { cookies });
  }

  async function signIn(name = "ผู้เล่น") {
    const send = createBrowser();
    const { body } = await send("POST", "/guests", { name });
    return { send, player: body as { id: string; name: string } };
  }

  return { app, createBrowser, signIn };
}
