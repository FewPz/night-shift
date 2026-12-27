import { beforeAll, expect, spyOn, test } from "bun:test";
import { createTestApp, createTestDatabase, WEB_ORIGIN } from "./setup";

const request = (origin: string) =>
  new Request("http://localhost/health", { headers: { origin } });

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createTestApp>["app"];
beforeAll(async () => {
  database = await createTestDatabase();
  app = createTestApp(database.db).app;
});

test("reports healthy when the database answers", async () => {
  const response = await app.handle(request(WEB_ORIGIN));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ service: "api", ok: true });
  expect(response.headers.get("access-control-allow-origin")).toBe(WEB_ORIGIN);
});

test("does not allow other origins", async () => {
  const response = await app.handle(request("https://evil.example"));
  expect(response.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
});

// Closes the shared database, so it has to stay last.
test("reports 503 without leaking details when the database is down", async () => {
  await database.client.close();
  const log = spyOn(console, "error").mockImplementation(() => {});
  const response = await app.handle(request(WEB_ORIGIN));
  log.mockRestore();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ service: "api", ok: false });
});
