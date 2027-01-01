import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createApp } from "../src/app";
import type { Database } from "../src/db/client";
import * as schema from "../src/db/schema";
import type { GameServer } from "../src/modules/game-server";

export const WEB_ORIGIN = "http://localhost:3000";
export const JOIN_TOKEN_SECRET = "test-join-token-secret-0123456789abcdef";
export const SERVER_SECRET = "test-server-secret-0123456789abcdef0123";

/** An in-process PostgreSQL with the real migrations applied. Slow to start, so share it. */
export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle({ client, schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: join(import.meta.dir, "../drizzle") });
  return { client, db };
}

export function createTestApp(db: Database, gameServer: Partial<GameServer> = {}) {
  let roomCount = 0;
  const app = createApp({
    db,
    gameServer: { createRoom: async () => `game-room-${++roomCount}`, quickMatch: async () => `public-room-${++roomCount}`, ...gameServer },
    joinTokenSecret: JOIN_TOKEN_SECRET,
    serverSecret: SERVER_SECRET,
    webOrigin: WEB_ORIGIN,
    secureCookies: false,
  });

  /** Sends a request the way one browser would, keeping its cookie. `others` are cookies that it has from somewhere else. */
  function createBrowser(others = "") {
    let cookie = "";
    return async (method: string, path: string, body?: unknown) => {
      const response = await app.handle(
        new Request(`http://localhost${path}`, {
          method,
          headers: {
            origin: WEB_ORIGIN,
            cookie: [others, cookie].filter(Boolean).join("; "),
            ...(body !== undefined && { "content-type": "application/json" }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) cookie = setCookie.split(";")[0] ?? "";
      const text = await response.text();
      return { status: response.status, headers: response.headers, body: text && JSON.parse(text) };
    };
  }

  async function signIn(name = "ผู้เล่น") {
    const send = createBrowser();
    const { body } = await send("POST", "/guests", { name });
    return { send, player: body as { id: string; name: string } };
  }

  return { app, createBrowser, signIn };
}
