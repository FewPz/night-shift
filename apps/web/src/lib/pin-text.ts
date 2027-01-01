import type { Item, Part, Pin } from "@night-shift/shared";
import { THING_TEXT } from "./thing-text";

const RACK_TEXT = { usb: `ต้องการ "${THING_TEXT.usb}"`, lan: `ต้องการ "${THING_TEXT.lan}"`, repair: "ช่วยซ่อมเซิร์ฟเวอร์" } as const;
const BOX_TEXT = { general: "กล่องสีแดง", equipment: "กล่องสีน้ำเงิน" } as const;
const EXIT_TEXT = { unknown: "ทางออกอยู่ตรงนี้", open: "หนีออกทางนี้", shut: "ประตูนี้ปิดตาย" } as const;

/** What friends read beside a pin. `nameOf` tells the name of somebody in the match. */
export function pinText(pin: Pin, nameOf: (id: string) => string): string {
  switch (pin.kind) {
    case "ghost": return "ระวังเวรดึก";
    case "thing": return THING_TEXT[pin.what];
    case "card": return `บัตรของ ${nameOf(pin.what)}`;
    case "box": return BOX_TEXT[pin.what];
    case "rack": return RACK_TEXT[pin.what];
    case "closet": return "ซ่อนตู้นี้ได้";
    case "screen": return "กู้คืนเพื่อนที่จอนี้";
    case "exit": return EXIT_TEXT[pin.what];
    case "floor": return "รวมตัวตรงนี้";
  }
}

/** The last line, small: how to get rid of it for whoever has set it, and who that was for everybody else. */
export const pinTells = (pin: Pin, selfId: string, nameOf: (id: string) => string): string => (pin.by === selfId ? "กดอีกครั้งเพื่อยกเลิก" : nameOf(pin.by));

export type PinIcon = "server" | "ghost" | "here" | "box" | "card" | "screen" | "closet" | "exit" | "exit-open" | "exit-shut" | Part | Item;

/** What is in the circle of a pin. Something to take looks like it does in the hand of whoever carries it. */
export function pinIcon(pin: Pin): PinIcon {
  switch (pin.kind) {
    case "thing": return pin.what;
    case "rack": return "server";
    case "floor": return "here";
    case "exit": return pin.what === "unknown" ? "exit" : `exit-${pin.what}`;
    default: return pin.kind;
  }
}
