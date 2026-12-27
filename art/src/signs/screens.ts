import type { Item } from "./kit";
import { LAST_NIGHT, STOPPED } from "./notices";

// Two screens that froze in the same minute, a year ago.

/** Shows strips of a picture shifted sideways, as a damaged signal does. */
function torn(picture: string, strips: readonly (readonly [top: number, bottom: number, shift: number, filter?: string])[]): string {
  const strip = ([top, bottom, shift, filter = "none"]: (typeof strips)[number]) =>
    `<div class="full" style="clip-path:inset(${top}% 0 ${100 - bottom}% 0);background:#05080d;overflow:hidden"><div class="full" style="transform:translateX(${shift}em);filter:${filter}">${picture}</div></div>`;
  return `<div class="full">${picture}</div>${strips.map(strip).join("")}`;
}

/** The rows of light that a cheap panel is made of. */
const LINES = `<div class="full" style="background:repeating-linear-gradient(rgba(0,0,0,0) 0 2px,rgba(0,0,0,.2) 2px 3px)"></div>`;

const liftScreen = `<div class="full" style="background:#0b1a33;color:#dbe7f5">
  <div style="position:absolute;left:0;right:0;top:0;height:3em;background:#143260;padding:0 1em;display:flex;justify-content:space-between;align-items:center"><span style="font-size:1.5em">ลิฟต์ 1</span><span style="font-size:1.5em">อา. ${LAST_NIGHT}</span></div>
  <div class="b" style="position:absolute;left:1em;top:4.1em"><div style="font-size:7.2em;line-height:1;letter-spacing:-.01em">${STOPPED}</div></div>
  <div style="position:absolute;left:1.1em;top:12.4em;width:32em"><div class="b" style="font-size:2.5em;color:#ff9b8c;line-height:1.3">หยุดให้บริการ</div></div>
  <div style="position:absolute;left:0;right:0;bottom:0;height:3.7em;background:#081327;padding:0 1.1em;display:flex;justify-content:space-between;align-items:center"><span style="font-size:1.75em">ผู้โดยสาร 1 คน</span><span style="font-size:1.75em">62 กก.</span></div>
  <svg viewBox="0 0 60 80" style="position:absolute;right:2.2em;top:4.3em;width:6em;height:8em"><path d="M30 8 L52 38 H8 Z" fill="none" stroke="#3c5b8d" stroke-width="4"/><path d="M30 74 L52 46 H8 Z" fill="#dbe7f5"/></svg></div>`;

const bookings: readonly (readonly [string, string, string])[] = [
  ["M21", "13.00 - 16.00", "โครงสร้างข้อมูล"], ["M22", "13.00 - 16.00", "สถิติ"], ["205", "16.00 - 19.00", "กลุ่มติว"], ["227", "18.00 - 20.00", "ประชุมสโมสร"], ["203", "22.00 - --.--", "อรุณ"],
];
const boardScreen = `<div class="full" style="background:#0a1730;color:#dde6f2">
  <div style="position:absolute;left:0;right:0;top:0;height:7em;background:#133a75"><div class="b" style="position:absolute;left:.55em;top:.42em;font-size:3.2em;line-height:1.5">ตารางใช้ห้องวันนี้</div>
    <div style="position:absolute;right:1.4em;top:.35em;text-align:right;line-height:1.2"><div class="b" style="font-size:3.5em;line-height:1.1">${STOPPED}</div><div style="font-size:1.75em">อา. ${LAST_NIGHT}</div></div></div>
  <div style="position:absolute;left:1.6em;top:8.6em;width:46em">
    ${bookings.map(([room, time, what], i) => `<div style="display:flex;align-items:center;height:5.3em;border-bottom:.12em solid #29436f;${i === 4 ? "background:#3a1418;color:#ffc4b8" : ""}"><span class="b" style="width:${11 / 2.5}em;font-size:2.5em;white-space:nowrap">&nbsp;${room}</span><span style="width:${15.5 / 2.2}em;font-size:2.2em;white-space:nowrap">${time}</span><span style="font-size:2.2em;white-space:nowrap">${what}</span></div>`).join("")}</div>
  <div style="position:absolute;left:50.4em;top:9em;width:30em;height:26em;background:#0f2a55;border:.12em solid #35568d">
    <div class="b" style="font-size:2.3em;padding:.35em .6em;line-height:1.4">ประกาศ</div>
    <div style="font-size:2.05em;padding:0 .68em;line-height:1.5">ขอให้ทุกคนออกจากอาคาร<br>ก่อน 22.00 น.<br>ผู้ที่ยังอยู่โปรดติดต่อ<br>เจ้าหน้าที่เวรดึก</div></div>
  <div style="position:absolute;left:0;right:0;bottom:0;height:5em;background:#050c1a;overflow:hidden;white-space:nowrap"><span style="font-size:2.1em;line-height:2.4;margin-left:-3.2em">อกจากอาคารก่อน 22.00 น.  ขอให้ทุกคนออกจากอาคารก่อน 22.00 น.  ขอให้ทุกคนออก</span></div></div>`;

/** A box that the computer behind the screen put on top of everything. */
const DIALOG = `<div style="position:absolute;left:39em;top:26.6em;width:34em;height:13.6em;background:#d6d8da;color:#17181a;box-shadow:0 0 0 .14em #6a7078,.8em .8em 0 rgba(0,0,0,.45)"><div class="b" style="background:#5c6570;color:#fff;font-size:1.75em;line-height:1.7;padding:0 .6em">display-01</div><div style="padding:.5em 1.1em;line-height:1.5"><div style="font-size:1.95em">ติดต่อเครื่องแม่ข่ายไม่ได้</div><div style="font-size:1.95em">ลองใหม่ครั้งที่ 545,506</div></div><div style="position:absolute;right:1em;bottom:.8em;border:.12em solid #6a7078;background:#e9eaeb;padding:0 1.5em"><span style="font-size:1.75em;line-height:1.6">ตกลง</span></div></div>`;

const screen = (name: string, size: Item["size"], density: number, html: string): Item => ({ name, size, density, unit: 0.02, rough: 0.15, html });
export const SCREENS: readonly Item[] = [
  screen("lift-screen", [0.68, 0.4], 560, `${torn(liftScreen, [[41, 45.5, 1.3], [45.5, 48, -0.6, "hue-rotate(40deg)"], [79, 82, 2.6]])}${LINES}`),
  screen("board-screen", [1.64, 0.92], 390, `${torn(`${boardScreen}${DIALOG}`, [[33, 37.5, 4.2], [37.5, 39, -7, "hue-rotate(60deg) brightness(1.4)"], [55, 57, 2.4, "hue-rotate(-40deg)"], [78, 84, -3.1], [84, 85.5, 11, "brightness(1.6)"]])}
    <div style="position:absolute;left:3.4em;top:33.7em;width:25em;height:1.1em;background:repeating-linear-gradient(90deg,#d64fd0 0 .5em,#39e08a .5em .8em,#0a1730 .8em 2.1em,#e8e8e8 2.1em 2.3em)"></div>${LINES}`),
];
