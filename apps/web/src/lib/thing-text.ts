import { DOING_MS, type Item, NOODLES, type Part } from "@night-shift/shared";

/** A name right behind a Thai word. Only Latin letters and numbers stand apart from it. */
export const behindThai = (name: string): string => (/^[a-z\d]/i.test(name) ? ` ${name}` : name);

/** What the players call everything that they can carry. */
export const THING_TEXT: Readonly<Record<Part | Item, string>> = {
  usb: "USB",
  lan: "สาย LAN",
  duster: "สเปรย์ลมเป่าฝุ่น",
  keycaps: "กำปุ่มคีย์บอร์ด",
  keyboard: "คีย์บอร์ด",
  mouse: "เมาส์เหวี่ยงสาย",
  trap: "กับดักสาย LAN",
  firewall: "Firewall",
  noodles: "มาม่าคัพ",
  coffee: "กาแฟเย็น",
};

/** What happens when they use an item. */
export const USE_TEXT: Readonly<Record<Item, string>> = {
  duster: "ฉีดใส่เวรดึก จอเบลอ",
  keycaps: "ปาใส่เวรดึก ใช้สกิลไม่ได้",
  keyboard: "ฟาดเวรดึก ให้ชะงัก",
  mouse: "เหวี่ยงใส่เวรดึก เจ็บหนัก",
  trap: "วางดักเวรดึก",
  firewall: "กางกำแพงไฟกั้นเวรดึก",
  noodles: `กินเพิ่มเลือด ${NOODLES.health} ยืนนิ่ง ${DOING_MS.eats / 1000} วินาที`,
  coffee: "ดื่ม หายเหนื่อย วิ่งเร็วขึ้น",
};
