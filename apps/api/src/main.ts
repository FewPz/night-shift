import { createApp } from "./app";
import { connectDatabase } from "./db/client";
import { loadEnv } from "./env";
import { connectGameServer } from "./modules/game-server";

const env = loadEnv();

createApp({
  db: connectDatabase(env.databaseUrl),
  gameServer: connectGameServer(env.gameServerUrl, env.serverSecret),
  joinTokenSecret: env.joinTokenSecret,
  serverSecret: env.serverSecret,
  webOrigin: env.webOrigin,
  secureCookies: env.secureCookies,
}).listen(env.port);

console.log(`[api] listening on http://localhost:${env.port}`);
