import { expect, test } from "bun:test";
import { normalizePlayerName, parseRoomCode } from "../src";

test.each([
  ["  สมชาย   ใจดี ", "สมชาย ใจดี"],
  ["Player\u200b1\n", "Player1"],
  // 16 visible letters, but 32 code points.
  ["กี่".repeat(16), "กี่".repeat(16)],
])("normalizes %p", (input, expected) => {
  expect(normalizePlayerName(input)).toBe(expected);
});

test.each(["", "   ", "\u202e\u200b", "...", "a".repeat(17), `ก${"้".repeat(60)}`])(
  "rejects the name %p",
  (input) => {
    expect(normalizePlayerName(input)).toBeNull();
  },
);

test("parses room codes however they were typed", () => {
  expect(parseRoomCode(" abc-234 ")).toBe("ABC234");
  for (const invalid of ["", "ABC23", "ABC2345", "ABC10O", "ABC 23!", "กขค234"]) {
    expect(parseRoomCode(invalid)).toBeNull();
  }
});
