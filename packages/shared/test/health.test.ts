import { expect, test } from "bun:test";
import { isHealthReport } from "../src";

test("accepts a health report", () => {
  expect(isHealthReport({ service: "api", ok: true })).toBe(true);
});

test.each([null, "ok", {}, { service: "api" }, { service: "api", ok: "yes" }])(
  "rejects %p",
  (value) => {
    expect(isHealthReport(value)).toBe(false);
  },
);
