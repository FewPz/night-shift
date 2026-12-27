import { afterAll, beforeAll, expect, test } from "vitest";
import { startGameServer, WEB_ORIGIN } from "./setup";

let server: Awaited<ReturnType<typeof startGameServer>>;
beforeAll(async () => {
  server = await startGameServer();
});
afterAll(() => server.stop());

test("runs on Node.js, not Bun", () => {
  expect(process.versions.bun).toBeUndefined();
});

test("serves a health report to the web origin", async () => {
  const response = await fetch(`${server.url}/health`, { headers: { origin: WEB_ORIGIN } });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ service: "game-server", ok: true });
  expect(response.headers.get("access-control-allow-origin")).toBe(WEB_ORIGIN);
});
