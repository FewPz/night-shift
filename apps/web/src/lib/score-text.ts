import type { Kind } from "@night-shift/shared";

/** How the kinds of score are called, see `KINDS`. */
export const KIND_TEXT: Readonly<Record<Kind, string>> = {
  work: "ภารกิจ",
  delay: "ถ่วงเวลา",
  items: "ไอเทม",
  team: "ช่วยทีม",
  hunt: "ไล่ล่า",
  punish: "ลงทัณฑ์",
  rampage: "อาละวาด",
  hinder: "ขัดขวาง",
};
