import { IT_BUILDING } from "@night-shift/shared/map";
import type { Item } from "./kit";

// Signs that are screwed or glued to the building.

const [WHITE, BLUE, RED, GREEN] = ["#eceeee", "#1d4c97", "#b5181a", "#0b8a4c"];

const plate = (name: string, size: Item["size"], density: number, html: string, options: Partial<Item> = {}): Item => ({ name, size, density, rough: 0.32, html, ...options });
const field = (color: string, content: string, style = "") => `<div class="full" style="background:${color};${style}">${content}</div>`;
/** Letters in the middle of a box. */
const middle = (content: string, style = "") => `<div class="full" style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.2;${style}">${content}</div>`;

const ONE = ["00100", "01100", "00100", "00100", "00100", "00100", "01110"];
const floorNumber = plate("lift-1", [0.12, 0.12], 560, field("#060505", `<svg viewBox="0 0 90 90" class="full">${ONE.flatMap((row, y) =>
  [...row].map((dot, x) => `<circle cx="${17 + x * 14}" cy="${9 + y * 12}" r="5" fill="${dot === "1" ? "#ff3420" : "#260b08"}"/>`)).join("")}</svg>`), { rough: 0.15 });

/** A fire extinguisher as seen from the side. */
const EXTINGUISHER = `<path d="M34 46 C34 36 42 31 50 31 C58 31 66 36 66 46 V118 H34 Z M44 31 V22 H56 V31 M40 22 L72 14 M40 22 H66 M34 52 C16 52 18 70 19 96" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 47 C36 38 43 33 50 33 C57 33 64 38 64 47 V116 H36 Z" fill="#fff"/><path d="M15 94 H24 L26 110 H13 Z" fill="#fff"/>`;
const extinguisherSign = plate("extinguisher-sign", [0.2, 0.3], 800, field(RED, `
  <div class="full" style="border:.28em solid #fff;margin:.6em;border-radius:.7em"></div>
  <svg viewBox="0 0 90 126" style="position:absolute;left:5.2em;top:2em;width:10em;height:14em">${EXTINGUISHER}</svg>
  <div style="position:absolute;left:0;right:0;bottom:2.1em;text-align:center;color:#fff;line-height:1.2"><div class="b" style="font-size:3.4em">ถังดับเพลิง</div><div class="b" style="font-size:1.42em;letter-spacing:.04em;margin-top:.3em">FIRE EXTINGUISHER</div></div>`));

const step = (number: number, picture: string, text: string) => `<div style="display:flex;align-items:center;gap:.3em;margin-top:.5em">
  <svg viewBox="0 0 60 44" style="width:2.35em;height:1.75em;background:#e9e2b8;flex:none" fill="none" stroke="#1a1a1a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${picture}</svg>
  <div class="b" style="font-size:.8em;line-height:1.15;white-space:nowrap">${number}. ${text}</div></div>`;
const extinguisherLabel = plate("extinguisher-label", [0.074, 0.21], 1500, field("#e8e4d4", `
  <div style="background:#1d2c52;color:#fff;text-align:center;line-height:1.25;padding:.25em 0"><div class="b" style="font-size:1.42em">ถังดับเพลิง</div><div style="font-size:.86em">ผงเคมีแห้ง 10 ปอนด์</div></div>
  <div style="display:flex;justify-content:center;gap:.35em;margin:.4em 0 .25em">${[["A", "#2d7d3c"], ["B", "#b5181a"], ["C", "#1d4c97"]].map(([letter, color]) => `<div class="b" style="background:${color};color:#fff;width:1.35em;text-align:center;font-size:1.3em;line-height:1.35">${letter}</div>`).join("")}</div>
  <div style="padding:0 .35em">
    ${step(1, `<path d="M14 32 V20 H34 M34 14 L48 8 M34 20 H48"/><circle cx="24" cy="12" r="5"/>`, "ดึงสลัก")}
    ${step(2, `<path d="M12 36 V20 H26 C40 20 40 30 50 32 M50 26 V38"/>`, "ปลดสาย")}
    ${step(3, `<path d="M8 14 L30 22 L8 30 M34 22 L52 12 M34 22 H54 M34 22 L52 34"/>`, "กดคันบีบ")}
    ${step(4, `<path d="M8 12 H52 M44 6 L52 12 L44 18 M52 30 H8 M16 24 L8 30 L16 36"/>`, "ส่ายไปมา")}
  </div>
  <div style="position:absolute;left:.35em;right:.35em;bottom:.4em;border:.05em solid #222;font-size:.8em;line-height:1.35;background:#fff;text-align:center"><div style="border-bottom:.05em solid #222">ตรวจล่าสุด</div><div class="b" style="font-family:Mali;color:#1d3a96;font-size:1.15em">พ.ย. 68</div></div>`), { rough: 0.45 });

const hose = plate("hose", [0.62, 0.13], 560, field("#a01c18", middle(`<div class="b" style="font-size:5.4em">สายฉีดน้ำดับเพลิง</div><div class="b" style="font-size:2.7em;letter-spacing:.14em;margin-top:.05em">FIRE HOSE</div>`, "color:#f3efe9")));

const callPoint = plate("call-point", [0.07, 0.07], 1700, field("#f1f0ec", `
  <div class="c b" style="font-size:.78em;color:${RED};margin-top:.2em;line-height:1.3">แจ้งเหตุเพลิงไหม้</div>
  <svg viewBox="0 0 70 40" style="position:absolute;left:0;top:1.35em;width:7em;height:4em"><circle cx="35" cy="20" r="9.5" fill="#17181a"/><path d="M4 20 H18 M12 14 L19 20 L12 26 M66 20 H52 M58 14 L51 20 L58 26" stroke="#17181a" stroke-width="4" fill="none"/></svg>
  <div class="c b" style="position:absolute;left:0;right:0;bottom:.22em;font-size:.86em;line-height:1.2">กดตรงนี้</div>`), { rough: 0.25 });

const emergency = plate("emergency", [0.16, 0.06], 1000, field("#dfe1df", `
  <div style="position:absolute;left:.7em;top:.45em;line-height:1.2"><div class="b" style="font-size:2em">ไฟฉุกเฉิน</div><div style="font-size:1.06em">EMERGENCY LIGHT</div><div style="font-size:.72em;color:#444;margin-top:.15em">12 V 7 Ah / 2 x 9 W</div></div>
  <div style="position:absolute;right:.9em;top:1.35em;width:2.4em;height:2.4em;border-radius:50%;background:${RED}"></div><div class="b" style="position:absolute;right:1.1em;bottom:.5em;font-size:1em;line-height:1">TEST</div>`), { rough: 0.45 });

/** Somebody running through a door. */
const RUNNER = `<path d="M122 14 H186 V126 H122" fill="none" stroke="#fff" stroke-width="10"/><path d="M122 14 V126" stroke="#fff" stroke-width="4"/>
  <circle cx="84" cy="24" r="12.5" fill="#fff"/>
  <path d="M82 42 L62 78 L84 96 L74 124 M63 78 L48 98 L22 94 M80 46 L58 48 L42 66 M82 48 L98 66 L118 62" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M80 42 L66 78" stroke="#fff" stroke-width="22" stroke-linecap="round"/>`;
const exit = plate("exit", [0.57, 0.21], 620, field(GREEN, `
  <svg viewBox="0 0 200 140" style="position:absolute;left:1.6em;top:1.6em;width:25.4em;height:17.8em">${RUNNER}</svg>
  <div style="position:absolute;right:2.2em;top:.8em;width:27em;color:#fff;text-align:center;line-height:1.22"><div class="b" style="font-size:7.6em">ทางออก</div><div class="b" style="font-size:7em;letter-spacing:.09em;line-height:1.05">EXIT</div></div>`), { rough: 0.3 });

const PERSON = { man: `<circle cx="30" cy="12" r="10"/><path d="M14 26 H46 Q50 26 50 31 V66 H42 V36 H41 V124 H31.5 V72 H28.5 V124 H19 V36 H18 V66 H10 V31 Q10 26 14 26 Z"/>`, woman: `<circle cx="30" cy="12" r="10"/><path d="M20 26 H40 Q44 26 45 30 L56 64 L48 67 L40 40 L50 88 H41 V124 H32 V88 H28 V124 H19 V88 H10 L20 40 L12 67 L4 64 L15 30 Q16 26 20 26 Z"/>` };
const toilets = plate("toilets", [0.6, 0.3], 460, field("#1c56a3", `
  <svg viewBox="0 0 60 126" style="position:absolute;left:4.5em;top:4em;width:10.5em;height:22em" fill="#fff">${PERSON.man}</svg>
  <svg viewBox="0 0 60 126" style="position:absolute;left:17.5em;top:4em;width:10.5em;height:22em" fill="#fff">${PERSON.woman}</svg>
  <div style="position:absolute;left:30.5em;right:1em;top:5em;color:#fff;line-height:1.2"><div class="b" style="font-size:8.2em">ห้องน้ำ</div><div style="font-size:5.9em;letter-spacing:.05em">TOILET</div></div>`));

/** The number of the floor, between the lifts. */
const floors = ["1", "2", "3"].map((number) => plate(`floor|${number}`, [0.24, 0.24], 420, field("#1c56a3", middle(`<div class="b" style="font-size:19em;line-height:1">${number}</div>`, "color:#fff"))));

const POINTS = { left: "M14 4 L4 14 L14 24", right: "M4 4 L14 14 L4 24" };
const point = (way: keyof typeof POINTS, style = "") => `<svg viewBox="0 0 18 28" style="flex:none;width:3.4em;height:5.3em;${style}"><path d="${POINTS[way]}" fill="none" stroke="#fff" stroke-width="4.4"/></svg>`;
/** A column of blue plates that tells what lies on either side. */
function directions(name: string, way: keyof typeof POINTS, places: readonly (readonly [thai: string, english: string, number?: string])[]): Item {
  const rows = places.map(([thai, english, number]) => {
    const text = `<div style="flex:1;min-width:0;line-height:1.22;white-space:nowrap;text-align:${way}"><div class="b" style="font-size:5em">${thai}</div><div style="font-size:2.8em;letter-spacing:.04em">${english}</div></div>`;
    const own = number ? `<div class="b" style="flex:none;font-size:${number.length > 3 ? 4.7 : 8}em;line-height:1">${number}</div>` : "";
    return `<div style="flex:1;display:flex;flex-direction:${way === "left" ? "row" : "row-reverse"};align-items:center;gap:1.6em;padding:0 2em;border-bottom:.35em solid #0f3f7e;color:#fff">${point(way)}${own}${text}</div>`;
  });
  return plate(`directions|${name}`, [0.6, 0.92], 460, field("#1c56a3", `<div class="full" style="display:flex;flex-direction:column">${rows.join("")}</div>`));
}
const LAB = ["ห้องปฏิบัติการ", "COMPUTER LAB"] as const;
const ROOM = ["ห้องเรียน", "CLASSROOM"] as const;
const FIRE = ["ทางหนีไฟ", "FIRE EXIT"] as const;
const TOILETS = ["ห้องน้ำ", "TOILET"] as const;
const guides = [
  directions("west-left", "left", [[...LAB, "306"], [...LAB, "304"], TOILETS, FIRE]),
  directions("west-right", "right", [[...LAB, "308"], ["ห้องพักอาจารย์", "FACULTY OFFICE", "313-315"], [...ROOM, "316-317"], FIRE]),
  directions("east-left", "left", [[...ROOM, "328"], ["โครงงาน", "PROJECT BASE", "4"], ["บันไดกลาง", "STAIRS"], ["ลิฟต์", "LIFT"]]),
  directions("east-right", "right", [[...ROOM, "329-334"], [...ROOM, "323-325"], TOILETS, FIRE]),
];
const toiletWays = (["left", "right"] as const).map((way) => plate(`way-toilets|${way}`, [0.62, 0.31], 420, field("#1c56a3", `
  <svg viewBox="0 0 62 31" class="full" fill="#fff"><g transform="${way === "left" ? "" : "translate(62 0) scale(-1 1)"}"><path d="M5 15.5 L15 6.5 V12.2 H28 V18.8 H15 V24.5 Z"/></g>
    <g transform="translate(${way === "left" ? 34 : 6} 5.2) scale(.162)">${PERSON.man}</g><g transform="translate(${way === "left" ? 46.5 : 18.5} 5.2) scale(.162)">${PERSON.woman}</g></svg>`)));

const reception = plate("reception", [0.9, 0.2], 480, field(WHITE, middle(`<div class="b" style="font-size:3.7em;color:${BLUE}">ประชาสัมพันธ์</div><div style="font-size:1.75em;letter-spacing:.42em;margin:.1em -.42em 0 0;color:#4b5563">INFORMATION</div>`)), { unit: 0.02 });

const automatic = plate("door-auto", [0.24, 0.24], 620, field("#1c5fa8", `
  <svg viewBox="0 0 240 110" style="position:absolute;left:0;top:2.2em;width:24em;height:11em" fill="none" stroke="#fff" stroke-width="11" stroke-linejoin="miter"><path d="M114 14 V96 H78 V14 Z M126 14 V96 H162 V14 Z" stroke-width="7"/><path d="M64 55 H18 M37 35 L16 55 L37 75 M176 55 H222 M203 35 L224 55 L203 75" stroke-width="10"/></svg>
  <div style="position:absolute;left:0;right:0;bottom:1.6em;color:#fff;text-align:center;line-height:1.2"><div class="b" style="font-size:3.3em">ประตูอัตโนมัติ</div><div style="font-size:2.05em;letter-spacing:.03em">AUTOMATIC DOOR</div></div>`), { rough: 0.4 });

const mainDoor = plate("main-door", [1.5, 0.21], 430, field("#1c1d20", middle(`<div class="b" style="font-size:4.4em;letter-spacing:.02em">คณะเทคโนโลยีสารสนเทศ</div><div style="font-size:1.72em;letter-spacing:.3em;margin:.05em -.3em 0 0">SCHOOL OF INFORMATION TECHNOLOGY</div>`, "color:#d5d7d8")), { unit: 0.02, rough: 0.35 });

/** Vinyl letters that have come off leave a cleaner shape behind. */
const peeled = (text: string, gone: readonly number[]) => [...text].map((letter, i) => (gone.includes(i) ? `<span style="color:#e3e6e7;text-shadow:0 0 .04em #b9c0c6">${letter}</span>` : letter)).join("");

function doorLabel(label: readonly string[]): Item {
  const [thai, english, number] = label as [string, string, string];
  const worn = number === "203";
  // Long names are set narrower, as sign makers do.
  const fit = (text: string, size: number, room: number, wide: number) => {
    const marks = [...text].filter((letter) => !/[ัิ-ฺ็-๎]/.test(letter)).length;
    return Math.min(1, room / (marks * size * wide)).toFixed(3);
  };
  const line = (text: string, size: number, wide: number, style: string, shown = text) =>
    `<div style="font-size:${size}em;line-height:1.24;white-space:nowrap;transform-origin:left;transform:scaleX(${fit(text, size, 94, wide)});${style}">${shown}</div>`;
  return plate(label.join("|"), [1.35, 0.324], 262, field(WHITE, `
    <div style="position:absolute;left:0;top:0;bottom:0;width:32.4em;background:${BLUE};color:#fff;display:flex;align-items:center;justify-content:center"><div class="b" style="font-size:${number.length > 4 ? 7.6 : number.length > 2 ? 14.5 : 21}em;line-height:1;white-space:nowrap">${number}</div></div>
    <div style="position:absolute;left:36.5em;right:0;top:3.6em;color:${BLUE}">
      ${line(thai, 11.2, 0.6, "font-weight:700")}
      ${line(english, 7, 0.66, "letter-spacing:.03em;margin-top:.12em", worn ? peeled(english, [2, 9, 10, 15]) : english)}
    </div>`));
}
const labels = new Map(IT_BUILDING.data.walls.flatMap((wall) => (wall.open ?? []).flatMap(({ label }) => (label ? [[label.join("|"), label] as const] : []))));

export const PLATES: readonly Item[] = [
  floorNumber, ...floors, extinguisherSign, extinguisherLabel, hose, callPoint, emergency, exit, toilets, ...guides, ...toiletWays, reception, automatic, mainDoor,
  ...[...labels.values()].map(doorLabel),
];
