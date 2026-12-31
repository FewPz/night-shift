import { expect, test } from "bun:test";
import { ITEMS, PARTS } from "@night-shift/shared";
import { tellOf } from "../src/lib/thing-text";

test("a label tells what something does to the ghost right now", () => {
  expect(tellOf("keyboard", 0, 3)).toBe("ความเสียหาย 1 · ชะงัก 1.5 วินาที\nใช้ได้ 3 ครั้ง · พัก 8 วินาทีก่อนตีอีก");
  expect(tellOf("keyboard", 3, 1)).toBe("ความเสียหาย 10 · ชะงัก 1.5 วินาที\nใช้ได้ 1 ครั้ง · พัก 8 วินาทีก่อนตีอีก");
  expect(tellOf("trap", 3, 1)).toBe("ความเสียหาย 100 · ชะงัก 2 วินาที\nวางได้เฉพาะที่จุดกั้น · อยู่ได้ 120 วินาที");
  expect(tellOf("mouse", 3, 2)).toBe("ความเสียหาย 20\nใช้ได้ 2 ครั้ง · พัก 6 วินาทีก่อนตีอีก");
  for (const kind of [...PARTS, ...ITEMS]) expect(tellOf(kind, 1, 1)).not.toMatch(/undefined|NaN/);
});
