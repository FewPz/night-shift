import { createGameServer } from "./server";

const port = Number(process.env.GAME_SERVER_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("GAME_SERVER_PORT must be a port number");
}
const webOrigin = process.env.WEB_ORIGIN;
if (!webOrigin) throw new Error("Missing environment variable WEB_ORIGIN");

await createGameServer({ webOrigin }).listen(port);
console.log(`[game-server] listening on http://localhost:${port}`);
