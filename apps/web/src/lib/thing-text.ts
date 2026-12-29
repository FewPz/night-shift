import { COFFEE, damageTo, DOING_MS, FIREWALL, isWeapon, type Item, NOODLES, type Part, TRAP, type Weapon, WEAPONS } from "@night-shift/shared";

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

/** What the label of something says that lies there. What it does to the ghost depends on how many servers run. */
export function tellOf(kind: Part | Item, running: number): string {
  if (kind === "usb") return "เสียบเซิร์ฟเวอร์ที่ดับ";
  if (kind === "lan") return "เสียบเซิร์ฟเวอร์ต่อจาก USB";
  if (kind === "firewall") return `กั้นเวรดึก ${FIREWALL.lasts / 1000} วินาที`;
  if (kind === "noodles") return `เลือด +${NOODLES.health} · ยืนกิน ${DOING_MS.eats / 1000} วินาที`;
  if (kind === "coffee") return `หายเหนื่อย · วิ่งเร็วขึ้น ${COFFEE.hastens} วินาที`;
  const { damage, stuns, blurs, blocks }: Pick<Weapon, "damage" | "stuns" | "blurs" | "blocks"> = isWeapon(kind) ? WEAPONS[kind] : TRAP;
  return [
    `ความเสียหาย ${damageTo(damage, running)}`,
    stuns && `ชะงัก ${stuns} วินาที`, blurs && `จอเบลอ ${blurs} วินาที`, blocks && `ใช้สกิลไม่ได้ ${blocks} วินาที`,
  ].filter(Boolean).join(" · ");
}
