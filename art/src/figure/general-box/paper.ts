// The two papers of the office: the label on the front, half of which somebody tore off, and the list inside the lid.
// Everything that has to agree about where they are is here, because steel, tape and paper are painted apart.
import type { Vec2 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { rows, signature } from "../../signs/kit";
import { base, color, line, over, tideMark, times } from "../brushes";
import { type Print, type Printed, readPrint } from "../print";
import type { Dab } from "../sheet";

const PAPER = color("#c4b792");
const FIBRE = color("#d3ccb6");
const STAIN = color("#80633a");
const GLUE = color("#4d3a24");
const TAPE = color("#8c7643");

/** Its middle on the front, its size, and how crooked it was glued on. */
const LABEL = { x: 0.212, y: 0.156, wide: 0.26, high: 0.115, turn: -0.024 };
/** Metres to the right and down from the corner of the label, for somebody who stands in front of it. */
export function onLabel(x: number, y: number): Vec2 {
  const [a, b] = [LABEL.x - x, LABEL.y - y];
  return [LABEL.wide / 2 + a * Math.cos(LABEL.turn) + b * Math.sin(LABEL.turn), LABEL.high / 2 + b * Math.cos(LABEL.turn) - a * Math.sin(LABEL.turn)];
}
/** The way back, to x and y. */
export function offLabel(right: number, down: number): Vec2 {
  const [a, b] = [right - LABEL.wide / 2, down - LABEL.high / 2];
  return [LABEL.x - a * Math.cos(LABEL.turn) + b * Math.sin(LABEL.turn), LABEL.y - b * Math.cos(LABEL.turn) - a * Math.sin(LABEL.turn)];
}

/** Somebody pulled at the lower corner, so it is gone from the right edge to the bottom. */
export const TEAR = { from: [0.26, 0.043], to: [0.134, 0.115] } as const satisfies Record<string, Vec2>;
const TEAR_LONG = Math.hypot(TEAR.to[0] - TEAR.from[0], TEAR.to[1] - TEAR.from[1]);
/** Along the tear, and away from the paper that still sticks. */
export const TEAR_WAY: Vec2 = [(TEAR.to[0] - TEAR.from[0]) / TEAR_LONG, (TEAR.to[1] - TEAR.from[1]) / TEAR_LONG];
export const TEAR_OUT: Vec2 = [TEAR_WAY[1], -TEAR_WAY[0]];
/** Metres past the tear, which is as ragged as torn paper is. Negative where the label still sticks. */
function pastTear(right: number, down: number): number {
  const [a, b] = [right - TEAR.from[0], down - TEAR.from[1]];
  const along = a * TEAR_WAY[0] + b * TEAR_WAY[1];
  return a * TEAR_OUT[0] + b * TEAR_OUT[1] + (rough(along * 38, 2, 71, 3) - 0.5) * 0.009 + (noise(along * 620, 1, 72) - 0.5) * 0.0012;
}

export const LABEL_PRINT: Print = {
  size: [LABEL.wide, LABEL.high],
  html: `<style>.item{background:none}</style>
    <div class="toner" style="position:absolute;inset:.5em;border:.2em solid #1c1b19"></div>
    <div class="toner" style="position:absolute;inset:0;text-align:center;color:#1c1b19">
      <div class="b" style="font-size:5.1em;line-height:1.3;letter-spacing:.03em">ของหาย</div>
      <div style="font-size:1.66em;line-height:1.3;margin-top:-.06em">ติดต่อรับคืนที่งานบริการ</div>
    </div>`,
};

/** Printed paper that has turned yellow. `edge` is how far it is to its nearest border, in metres. */
export function yellowed(dab: Dab, print: Printed, right: number, down: number, edge: number): void {
  base(dab, PAPER);
  dab.rough = 0.87;
  times(dab, 0.86 + 0.24 * rough(right * 13, down * 13, 73, 4));
  over(dab, STAIN, 0.5 * step(0.012, 0, edge + 0.006 * noise(right * 60, down * 60, 74)) + 0.45 * tideMark(right * 1.4, down * 1.4, 75, 0.42));
  const [r, g, b, covers] = readPrint(print, right / LABEL.wide, down / LABEL.high);
  over(dab, [r, g, b], covers * 0.88);
}

/** Glues the label onto what is painted there: its paper, and below the tear what it left behind. */
export function glued(dab: Dab, print: Printed, x: number, y: number): void {
  const [right, down] = onLabel(x, y);
  const edge = Math.min(right, LABEL.wide - right, down, LABEL.high - down);
  if (edge < 0) return;
  const past = pastTear(right, down);
  const { height } = dab;
  if (past < 0) {
    yellowed(dab, print, right, down, edge);
    // Along the tear only the lower layer of the paper is left, and at its borders it lies in dirt.
    over(dab, FIBRE, step(-0.0045, -0.0012, past) * 0.85);
    over(dab, GLUE, step(0.0016, 0.0004, edge) * 0.5);
    dab.height = height + 0.0005 * step(0, 0.0012, edge) * (1 - 0.6 * step(-0.004, 0, past));
    // Water of the flood crept up in it.
    const wet = 0.111 + 0.008 * rough(x * 21, 3, 76, 3) - y;
    over(dab, STAIN, 0.35 * step(-0.002, 0.002, wet) + 0.6 * line(wet, 0.0022));
    return;
  }
  // The red was kept from the sun here, and glue has caught the dirt of years.
  times(dab, 0.72, 0.66, 0.66);
  const smeared = rough(x * 70 + y * 30, y * 70, 77, 3);
  over(dab, GLUE, 0.6 * step(0.46, 0.66, smeared));
  over(dab, FIBRE, 0.85 * step(0.6, 0.66, rough(x * 55, y * 55, 78, 4) + 0.2 * step(0.03, 0.004, past)));
  dab.rough = 0.55 + 0.3 * smeared;
  dab.height = height + 0.0002 * smeared;
}

/** The list on the inside of the lid, for somebody who stands in front of the open box. */
export const LIST = { x: 0.13, z: 0.004, wide: 0.297, high: 0.21, turn: 0.022 };
/** Metres to the right and down from its corner. */
export function onList(x: number, z: number): Vec2 {
  const [a, b] = [LIST.x - x, z - LIST.z];
  return [LIST.wide / 2 + a * Math.cos(LIST.turn) + b * Math.sin(LIST.turn), LIST.high / 2 + b * Math.cos(LIST.turn) - a * Math.sin(LIST.turn)];
}
/** Three corners are held by tape. The fourth one has come loose, and its tape stayed on the steel. */
export function taped(right: number, down: number): number {
  let on = 0;
  for (const [a, b, turn] of [[0, 0, -1], [LIST.wide, 0, 1], [0, LIST.high, 1], [LIST.wide + 0.004, LIST.high + 0.004, -1]] as const) {
    const [p, q] = [right - a, down - b];
    const [long, across] = [(p + turn * q) * Math.SQRT1_2, (q - turn * p) * Math.SQRT1_2];
    on = Math.max(on, step(0.0245, 0.0235, Math.abs(long) + 0.0015 * noise(across * 700, 1, 79)) * step(0.0096, 0.009, Math.abs(across)));
  }
  return on;
}
export function tape(dab: Dab, amount: number): void {
  over(dab, TAPE, amount * 0.62);
  dab.rough += (0.4 - dab.rough) * amount;
  dab.height += amount * 0.0002;
}

/** Ordinary lost things, and at the end of the list something that was found on the desk of the night shift. */
const FOUND: readonly (readonly [day: string, what: string, where: string, back?: number])[] = [
  ["1 ธ.ค.", "ร่มสีเขียว", "หน้าลิฟต์ ชั้น 2"], ["2 ธ.ค.", "สมุดจด 2 เล่ม", "ห้อง 205"], ["3 ธ.ค.", "กระเป๋าดินสอ", "ห้อง M21", 23], ["4 ธ.ค.", "กระติกน้ำสแตนเลส", "โรงอาหาร"],
  ["8 ธ.ค.", "หมวก", "สนามหน้าตึก"], ["9 ธ.ค.", "รองเท้าผ้าใบ ข้างขวา", "บันไดหนีไฟ"], ["10 ธ.ค.", "ร่มสีดำ", "ห้องสมุด", 41], ["11 ธ.ค.", "สายคล้องบัตร ไม่มีรูป", "ห้อง 203"],
];
const ROW = 1.58;
/** What is long was written smaller, to stay in its column. */
const tight = (text: string, room: number) => (text.length > room ? ";font-size:.96em" : "");
/** Somebody else wrote the last line, with another pen. */
const LATER = "color:#1a1b20;-webkit-text-stroke:.03em #1a1b20";
/** Ems to the left edge of every column, for what was written by hand. */
const COLUMN = [1.5, 5.75, 16.6, 23.8] as const;
const written = (text: string, column: number, row: number, style = "") => `<div style="position:absolute;left:${COLUMN[column]}em;top:${5.02 + row * ROW}em"><div class="pen" style="position:static;font-size:1.1em;color:#16307e;-webkit-text-stroke:.02em #16307e;${style}">${text}</div></div>`;
export const LIST_PRINT: Print = {
  size: [LIST.wide, LIST.high],
  html: `<style>.item{background:none} td,th{border:.05em solid #2a2a28;height:${ROW}em}</style>
    <div class="toner" style="position:absolute;inset:0;padding:.95em 1.2em">
      <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="b" style="font-size:1.6em;white-space:nowrap">บันทึกรับ - คืนของหาย</span><span style="font-size:.95em;white-space:nowrap">งานบริการ M05 &nbsp; ธันวาคม 2568</span></div>
      <table style="table-layout:fixed;margin-top:.3em"><colgroup><col style="width:4.2em"><col style="width:10.8em"><col style="width:7.4em"><col></colgroup>
        ${rows([["วันที่", "รายการ", "พบที่", "ผู้รับคืน"].map((title) => [title, `style="height:1.5em;font-size:1em"`] as const)], "th")}
        ${rows(Array.from({ length: 9 }, () => ["", "", "", ""]))}
      </table></div>
    ${FOUND.map(([day, what, where, back], row) => `${written(day, 0, row)}${written(what, 1, row, `transform:rotate(${(row % 3) * 0.4 - 0.5}deg)${tight(what, 20)}`)}${written(where, 2, row, tight(where, 15))}${back ? `<div style="position:absolute;left:23.7em;top:${4.85 + row * ROW}em">${signature(back, 4.6)}</div>` : ""}`).join("")}
    ${["14 ธ.ค.", "แป้นพิมพ์ + เมาส์", "โต๊ะเวรดึก"].map((text, i) => written(text, i, 8, LATER)).join("")}
    ${written("ยังอุ่นอยู่", 3, 8, `${LATER};font-size:1.24em;margin-top:-.08em`)}
    <svg viewBox="0 0 100 10" class="over" style="left:23.8em;top:19.3em;width:4.5em;height:.4em;filter:url(#pen)"><path d="M2 6 C30 2 60 8 98 3" fill="none" stroke="#1a1b20" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`,
};

/** The paper of the list: folded once, and stained where damp air found its way in. */
export function listed(dab: Dab, print: Printed, right: number, down: number): void {
  const edge = Math.min(right, LIST.wide - right, down, LIST.high - down);
  base(dab, PAPER);
  dab.rough = 0.86;
  times(dab, 0.94 + 0.2 * rough(right * 12, down * 12, 81, 4));
  over(dab, STAIN, 0.32 * step(0.01, 0, edge) + 0.4 * tideMark(right, down, 82, 0.36));
  const [r, g, b, covers] = readPrint(print, right / LIST.wide, down / LIST.high);
  over(dab, [r, g, b], covers * 0.92);
  const crease = LIST.wide * 0.5 - right;
  dab.height = clamp(1 - Math.abs(crease) / 0.004) * 0.0006;
  times(dab, 1 - 0.12 * line(crease, 0.0012));
}
