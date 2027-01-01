import { COMMAND_LOSS, lossOf, OPENING_MS, PERK, type Perk, RECOVERY, recoveryOf, REPAIR_MS } from "@night-shift/shared";
import { RUN_SECONDS } from "@night-shift/shared/movement";

export const PERK_TEXT: Readonly<Record<Perk, string>> = { hands: "มือไว", lungs: "ปอดเหล็ก", aid: "ปฐมพยาบาล", admin: "แอดมินระบบ" };

const percent = (times: number) => Math.round((times - 1) * 100);
const seconds = (ms: number) => Number((ms / 1000).toFixed(1));

/** What a perk does, in numbers, and against what everybody else has. */
export const PERK_DOES: Readonly<Record<Perk, string>> = {
  hands: `ค้นกล่องเร็วขึ้น ${percent(PERK.hands.searches)}% กล่องแดงใช้ ${seconds(OPENING_MS.general / PERK.hands.searches)} วินาที แทน ${seconds(OPENING_MS.general)}`,
  lungs: `วิ่งต่อเนื่องได้ ${PERK.lungs.runs} วินาที แทน ${RUN_SECONDS}`,
  aid: `กู้คืนเพื่อนที่จอใน ${seconds(PERK.aid.ms)} วินาที แทน ${seconds(recoveryOf("").ms)} เพื่อนกลับมามีเลือด ${PERK.aid.health} แทน ${RECOVERY.health}`,
  admin: `ซ่อมเซิร์ฟเวอร์เร็วขึ้น ${percent(PERK.admin.repairs)}% ซ่อมคนเดียว ${Math.round(REPAIR_MS / PERK.admin.repairs / 1000)} วินาที แทน ${seconds(REPAIR_MS)} พิมพ์พลาดเสียแค่ ${100 * lossOf("admin")}% แทน ${100 * COMMAND_LOSS}%`,
};
