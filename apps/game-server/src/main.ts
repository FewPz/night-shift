import { loadEnv } from "./env";
import { createGameServer } from "./server";

const { port, ...options } = loadEnv();
await createGameServer(options).listen(port);
console.log(`[game-server] listening on http://localhost:${port}`);
