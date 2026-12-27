import { expect, spyOn, test } from "bun:test";
import { createApp } from "../src/app";

const webOrigin = "http://localhost:3000";
const request = (origin = webOrigin) =>
  new Request("http://localhost/health", { headers: { origin } });

test("reports healthy when the database answers", async () => {
  const response = await createApp({ webOrigin, pingDatabase: async () => {} }).handle(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ service: "api", ok: true });
  expect(response.headers.get("access-control-allow-origin")).toBe(webOrigin);
});

test("reports 503 without leaking details when the database is down", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const app = createApp({
    webOrigin,
    pingDatabase: () => Promise.reject(new Error("password authentication failed")),
  });
  const response = await app.handle(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ service: "api", ok: false });
  log.mockRestore();
});

test("does not allow other origins", async () => {
  const response = await createApp({ webOrigin, pingDatabase: async () => {} }).handle(
    request("https://evil.example"),
  );
  expect(response.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
});
