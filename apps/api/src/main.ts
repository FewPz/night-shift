import { createApp } from "./app";
import { connectDatabase } from "./db/client";
import { loadEnv } from "./env";
import { connectGameServer } from "./modules/game-server";

const env = loadEnv();
for (const problem of env.problems) console.error(`[api] ${problem}`);

createApp({
  db: connectDatabase(env.databaseUrl),
  gameServer: connectGameServer(env.gameServerUrl, env.serverSecret),
  joinTokenSecret: env.joinTokenSecret,
  serverSecret: env.serverSecret,
  webOrigin: env.webOrigin,
  secureCookies: env.secureCookies,
  login: env.login,
}).listen(env.port);

console.log(`[api] listening on http://localhost:${env.port}`);
console.log(`[api] login: ${env.login ? Object.keys(env.login.providers).join(", ") + (env.login.isRequired ? ", and nobody plays without it" : "") : "off"}`);
