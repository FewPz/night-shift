import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Missing environment variable DATABASE_URL");

// Notices only say that the bookkeeping schema and table already exist.
const client = postgres(url, { max: 1, connect_timeout: 5, onnotice: () => {} });
try {
  await migrate(drizzle({ client }), {
    migrationsFolder: join(import.meta.dir, "../../drizzle"),
  });
  console.log("[db] migrations are up to date");
} finally {
  await client.end();
}
