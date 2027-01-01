import { CLOSET, EXITS_FOR_THE_LAST, EXITS_PER_MATCH, FRIGHT, PERKS, RECOVERY, SECONDS_PER_SERVER, SPOIL_LOSS } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import type { FileCount } from "../lib/files-loaded";

// What the lift tells that somebody rides in while a room is loaded.

/** What has to be done, in this order: who plays, a place in the room, the files, all that the graphics card needs, and then the doors open. */
export const RIDE_STEPS = ["player", "room", "files", "graphics", "there"] as const;
export type RideStep = (typeof RIDE_STEPS)[number];

/** The storeys of the building, from the lowest one. */
export const STOREYS = ["1", "M", "2", "3"] as const;
export type Storey = (typeof STOREYS)[number];

/** Where the lift is during a step, what the sign says, and which share of the way is behind it at least. */
const STOPS: Readonly<Record<RideStep, { storey: Storey; text: string; from: number }>> = {
  player: { storey: "1", text: "กำลังดูชื่อผู้เล่น", from: 0.03 },
  room: { storey: "M", text: "กำลังเข้าห้อง", from: 0.12 },
  files: { storey: "2", text: "กำลังโหลดตึก", from: 0.22 },
  graphics: { storey: "3", text: "กำลังเตรียมภาพ", from: 0.75 },
  there: { storey: "3", text: "ถึงแล้ว", from: 1 },
};
export const stopOf = (step: RideStep) => STOPS[step];

/** The later one of two steps. The lift never goes back down. */
export const further = (a: RideStep, b: RideStep): RideStep => (RIDE_STEPS.indexOf(b) > RIDE_STEPS.indexOf(a) ? b : a);

/** Which share of the way is behind the lift, from 0 to 1. Files only count from `before` on. */
export function wayOf(step: RideStep, now: FileCount, before: FileCount): number {
  const { from } = STOPS[step];
  if (step !== "files") return from;
  const begun = now.begun - before.begun;
  return begun > 0 ? from + (STOPS.graphics.from - from) * ((now.ready - before.ready) / begun) : from;
}

/** What is good to know, one after the other. Every one of them has to be true, see `ride.test.ts`. */
export const TIPS: readonly string[] = [
  `ซ่อนในตู้เกิน ${CLOSET.creaks / 1000} วินาที ตู้จะลั่นให้เวรดึกได้ยิน`,
  "กด C เพื่อย่อตัว เสียงเท้าจะไปไม่ไกลเท่าตอนวิ่ง",
  "ยิ่งเวรดึกเห็นตัวใครนาน มันยิ่งวิ่งเร็วขึ้น",
  `โดนฟันแล้วยังไม่ตาย จะวิ่งเร็วขึ้น ${FRIGHT.hastens} วินาที รีบหนีให้พ้น`,
  "กดพลาดตอนเปิดกล่องอุปกรณ์ เวรดึกจะรู้ว่าอยู่ตรงไหน",
  "ช่วยกันซ่อมเซิร์ฟเวอร์ได้ถึง 3 คน ยิ่งหลายคนยิ่งเสร็จเร็ว",
  `ทิ้งเซิร์ฟเวอร์ที่ซ่อมค้างไว้ เวรดึกมาพังได้ เสียทีละ ${100 * SPOIL_LOSS}%`,
  "เซิร์ฟเวอร์ต้องเสียบ USB ก่อน แล้วจึงต่อสายแลน",
  `ซ่อมเซิร์ฟเวอร์เสร็จ 1 เครื่อง ได้เวลาเพิ่ม ${SECONDS_PER_SERVER / 60} นาที`,
  "ช่องที่กำแพงต้องย่อตัวมุด เวรดึกมุดตามไม่ได้",
  `ทางออกมี ${IT_BUILDING.data.exits.length} จุด แต่ละเกมสุ่มเปิดแค่ ${EXITS_PER_MATCH} จุด`,
  `เหลือรอดคนเดียวและกู้ใครไม่ได้แล้ว ประตูหนีจะเปิดเอง ${EXITS_FOR_THE_LAST} จุด`,
  "จอไหนกะพริบ เวรดึกกำลังจะออกมาจากจอนั้น",
  "ลิฟต์ขวาไปชั้น 1 กับ 2 ลิฟต์ซ้ายไปชั้น 2 กับ 3",
  "เลือดหมดคือตายทันที ไม่มีใครพยุงขึ้นมาได้",
  `เพื่อนที่ตายทิ้งบัตรนักศึกษาไว้ ${RECOVERY.lasts / 1000} วินาที พาไปกู้คืนที่จอได้คนละครั้ง`,
  `ก่อนเริ่มเกม ผู้รอดเลือกความถนัดได้ 1 จาก ${PERKS.length} อย่าง เลือกซ้ำกันได้`,
  "กด V เพื่อย้ายกล้องไปอีกฝั่งของไหล่",
];

/** The same in another order. `random` returns numbers from 0 to 1. */
export function shuffled<T>(all: readonly T[], random: () => number = Math.random): T[] {
  const rest = [...all];
  return all.map(() => rest.splice(Math.floor(random() * rest.length), 1)[0]!);
}
