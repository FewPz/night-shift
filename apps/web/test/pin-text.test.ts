import { expect, test } from "bun:test";
import { ITEMS, PARTS, type Pin, type Pinned } from "@night-shift/shared";
import { pinIcon, pinTells, pinText } from "../src/lib/pin-text";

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
});

test("only whoever has set it is told how to take it away, and the others who it was", () => {
  expect([pinTells(pin({ kind: "floor" }), "me", nameOf), pinTells(pin({ kind: "floor" }, "friend"), "me", nameOf)]).toEqual(["กดอีกครั้งเพื่อยกเลิก", "แบงค์"]);
});

test("every kind of pin has a picture of its own, and there is a file for each", async () => {
  const styles = await Bun.file(new URL("../src/styles/pins.css", import.meta.url)).text();
  const all: Pinned[] = [
    { kind: "ghost" }, { kind: "rack", what: "repair" }, { kind: "floor" }, { kind: "card", what: "friend" }, { kind: "box", what: "general" }, { kind: "closet" }, { kind: "screen" },
    ...(["unknown", "open", "shut"] as const).map((what) => ({ kind: "exit", what }) as const),
    ...[...PARTS, ...ITEMS].map((what) => ({ kind: "thing", what }) as const),
  ];
  const files = all.map((pinned) => styles.match(new RegExp(`\\[data-icon="${pinIcon(pin(pinned))}"\\] \\{ --picture: url\\("([^"]+)"`))?.[1] ?? "");
  expect(new Set(files).size).toBe(all.length);
  for (const file of files) expect(await Bun.file(new URL(`../src/styles/${file}`, import.meta.url)).exists()).toBe(true);
});
