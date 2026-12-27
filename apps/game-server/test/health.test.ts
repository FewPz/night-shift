import { createServer } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/server";

const webOrigin = "http://localhost:3000";
const server = createGameServer({ webOrigin });
let url: string;

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === "object" && address
          ? resolve(address.port)
          : reject(new Error("No port available")),
      );
    });
  });
}

beforeAll(async () => {
  const port = await findFreePort();
  await server.listen(port);
  url = `http://127.0.0.1:${port}`;
});

afterAll(() => server.gracefullyShutdown(false));

test("runs on Node.js, not Bun", () => {
  expect(process.versions.bun).toBeUndefined();
});

test("serves a health report to the web origin", async () => {
  const response = await fetch(`${url}/health`, { headers: { origin: webOrigin } });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ service: "game-server", ok: true });
  expect(response.headers.get("access-control-allow-origin")).toBe(webOrigin);
});
