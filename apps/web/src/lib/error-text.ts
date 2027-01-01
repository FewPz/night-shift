import { JoinError } from "@night-shift/shared/net";

const TEXT: Record<string, string> = {
  "invalid-name": "ใช้ชื่อนี้ไม่ได้ ลองชื่อ 1–16 ตัวอักษร",
  "not-signed-in": "ยังไม่ได้ตั้งชื่อผู้เล่น",
  "room-not-found": "ไม่พบห้องนี้ ตรวจสอบรหัสอีกครั้ง",
  "game-server-unavailable": "เซิร์ฟเวอร์เกมยังไม่พร้อม ลองใหม่อีกครั้ง",
  "too-often": "กดถี่เกินไป รอสักนาทีแล้วลองใหม่",
  "login-failed": "ล็อกอินไม่สำเร็จ ลองใหม่อีกครั้ง",
  "login-required": "ต้องล็อกอินก่อนถึงจะเล่นได้",
  "login-cancelled": "ยังไม่ได้ล็อกอิน",
  "no-such-login": "ตอนนี้ล็อกอินทางนี้ไม่ได้",
  unreachable: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
  [JoinError.InvalidToken]: "บัตรเข้าห้องหมดอายุ ลองเข้าใหม่อีกครั้ง",
  [JoinError.AlreadyInRoom]: "คุณอยู่ในห้องนี้แล้วจากแท็บหรือหน้าต่างอื่น",
  [JoinError.NoPlace]: "ห้องนี้เต็มหรือเริ่มเล่นไปแล้ว",
};

/** Colyseus uses this code for rooms that closed as well as rooms that are full. */
const ROOM_UNAVAILABLE = "522";

const codeOf = (error: unknown): string =>
  typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";

/** Whether another room would do, because this one has no place any more. */
export const isRoomGone = (error: unknown): boolean =>
  [ROOM_UNAVAILABLE, String(JoinError.NoPlace)].includes(codeOf(error));

export function errorText(error: unknown): string {
  const code = codeOf(error);
  if (code === ROOM_UNAVAILABLE) return "ห้องนี้เต็มหรือปิดไปแล้ว";
  return TEXT[code] ?? "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง";
}
