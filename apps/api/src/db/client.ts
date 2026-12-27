import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/** Any PostgreSQL driver: postgres.js when running, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export function connectDatabase(url: string): Database {
  const client = postgres(url, { connect_timeout: 5 });
  return drizzle({ client, schema, casing: "snake_case" });
}
