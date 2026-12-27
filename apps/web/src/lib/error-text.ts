import { JoinError } from "@night-shift/shared/net";

const TEXT: Record<string, string> = {
  "invalid-name": "ใช้ชื่อนี้ไม่ได้ ลองชื่อ 1–16 ตัวอักษร",
  "not-signed-in": "ยังไม่ได้ตั้งชื่อผู้เล่น",
  "room-not-found": "ไม่พบห้องนี้ ตรวจสอบรหัสอีกครั้ง",
  "game-server-unavailable": "เซิร์ฟเวอร์เกมยังไม่พร้อม ลองใหม่อีกครั้ง",
  unreachable: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
  [JoinError.InvalidToken]: "บัตรเข้าห้องหมดอายุ ลองเข้าใหม่อีกครั้ง",
  [JoinError.AlreadyInRoom]: "คุณอยู่ในห้องนี้แล้วจากแท็บหรือหน้าต่างอื่น",
};

/** Colyseus uses this code for rooms that closed as well as rooms that are full. */
const ROOM_UNAVAILABLE = "522";

export function errorText(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  if (code === ROOM_UNAVAILABLE) return "ห้องนี้เต็มหรือปิดไปแล้ว";
  return TEXT[code] ?? "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง";
}
