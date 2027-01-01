import { expect, test } from "bun:test";
import { fieldsOf, openingTime, secondsUntil } from "../src/lib/opening";

const digits = (seconds: number) => fieldsOf(seconds).map((field) => field.digits).join(":");

test("without a time the game is open, and a mistake in it is noticed", () => {
  expect(openingTime(undefined)).toBeUndefined();
  expect(openingTime("")).toBeUndefined();
  expect(openingTime("2027-01-05T18:00:00+07:00")).toBe(Date.UTC(2027, 0, 5, 11));
  expect(() => openingTime("05/01/2570 18:00 น.")).toThrow("OPENS_AT");
});

test("zero comes at the moment of the opening", () => {
  expect(secondsUntil(10_000, 8_999)).toBe(2);
  expect(secondsUntil(10_000, 9_999)).toBe(1);
  expect(secondsUntil(10_000, 10_000)).toBe(0);
  expect(secondsUntil(10_000, 99_000)).toBe(0);
});

test("days, hours, minutes and seconds", () => {
  expect(digits(0)).toBe("00:00:00:00");
  expect(digits(86_399)).toBe("00:23:59:59");
  expect(digits(3 * 86_400 + 4 * 3600 + 5 * 60 + 6)).toBe("03:04:05:06");
});
