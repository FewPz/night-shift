import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export function createDatabase(url: string) {
  const client = postgres(url, { connect_timeout: 5 });
  return { client, db: drizzle({ client, schema }) };
}
