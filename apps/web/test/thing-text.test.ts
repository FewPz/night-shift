import { expect, test } from "bun:test";
import { ITEMS, PARTS } from "@night-shift/shared";
import { tellOf } from "../src/lib/thing-text";

test("a label tells what something does to the ghost right now", () => {
  expect(tellOf("keyboard", 0)).toBe("ความเสียหาย 1 · ชะงัก 1.5 วินาที");
  expect(tellOf("keyboard", 3)).toBe("ความเสียหาย 10 · ชะงัก 1.5 วินาที");
  expect(tellOf("trap", 3)).toBe("ความเสียหาย 100 · ชะงัก 2 วินาที");
  expect(tellOf("mouse", 3)).toBe("ความเสียหาย 40");
  for (const kind of [...PARTS, ...ITEMS]) expect(tellOf(kind, 1)).not.toMatch(/undefined|NaN/);
});
