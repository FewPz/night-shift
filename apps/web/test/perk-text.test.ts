import { expect, test } from "bun:test";
import { PERKS } from "@night-shift/shared";
import { PERK_DOES, PERK_TEXT } from "../src/lib/perk-text";

test("what a perk does is told in the numbers that count", () => {
  expect(PERK_DOES.hands).toBe("ค้นกล่องเร็วขึ้น 20% กล่องแดงใช้ 5.8 วินาที แทน 7");
  expect(PERK_DOES.lungs).toBe("วิ่งต่อเนื่องได้ 10 วินาที แทน 8");
  expect(PERK_DOES.aid).toBe("กู้คืนเพื่อนที่จอใน 6 วินาที แทน 8 เพื่อนกลับมามีเลือด 65 แทน 50");
  expect(PERK_DOES.admin).toBe("ซ่อมเซิร์ฟเวอร์เร็วขึ้น 15% ซ่อมคนเดียว 52 วินาที แทน 60 พิมพ์พลาดเสียแค่ 5% แทน 10%");
  expect(new Set(PERKS.map((perk) => PERK_TEXT[perk])).size).toBe(PERKS.length);
});
