import { createApp } from "./app";
import { createDatabase } from "./db/client";
import { loadEnv } from "./env";

const env = loadEnv();
const { client } = createDatabase(env.databaseUrl);

createApp({
  webOrigin: env.webOrigin,
  pingDatabase: () => client`select 1`,
}).listen(env.port);

console.log(`[api] listening on http://localhost:${env.port}`);
