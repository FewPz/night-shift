import { expect, test } from "bun:test";
import type { Pin, Pinned } from "@night-shift/shared";
import { PIN_ICONS, pinTells, pinText } from "../src/lib/pin-text";

const names: Record<string, string> = { me: "มายด์", friend: "แบงค์" };
const nameOf = (id: string) => names[id]!;
const pin = (pinned: Pinned, by = "me"): Pin => ({ ...pinned, id: 1, by, x: 0, y: 0, z: 0 });
const says = (pinned: Pinned) => pinText(pin(pinned), nameOf);

test("a pin on a server asks for what it needs next", () => {
  expect((["usb", "lan", "repair"] as const).map((what) => says({ kind: "rack", what }))).toEqual(['ต้องการ "USB"', 'ต้องการ "สาย LAN"', "ช่วยซ่อมเซิร์ฟเวอร์"]);
});

test("every other pin says what is there", () => {
  expect([says({ kind: "ghost" }), says({ kind: "thing", what: "noodles" }), says({ kind: "card", what: "friend" }), says({ kind: "floor" })]).toEqual(["ระวังเวรดึก", "มาม่าคัพ", "บัตรของ แบงค์", "รวมตัวตรงนี้"]);
  const all: Pinned[] = [{ kind: "box", what: "general" }, { kind: "box", what: "equipment" }, { kind: "closet" }, { kind: "screen" }, { kind: "exit", what: "unknown" }, { kind: "exit", what: "open" }, { kind: "exit", what: "shut" }];
  expect(new Set(all.map(says)).size).toBe(all.length);
  expect(all.every(({ kind }) => PIN_ICONS[kind])).toBe(true);
});

test("only whoever has set it is told how to take it away, and the others who it was", () => {
  expect([pinTells(pin({ kind: "floor" }), "me", nameOf), pinTells(pin({ kind: "floor" }, "friend"), "me", nameOf)]).toEqual(["กดอีกครั้งเพื่อยกเลิก", "แบงค์"]);
});
