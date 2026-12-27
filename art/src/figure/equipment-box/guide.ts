// The card in the lid, which tells how a server is brought back: first the drive, then the cable, then the repair.
import { stroke } from "../../signs/kit";
import type { Print } from "../print";

export const CARD = [0.272, 0.192] as const;

const INK = "#0c111c";
const [METAL, BLUE, RED, GREEN] = ["#8d959b", "#1f4f8c", "#a83a17", "#16763f"];

/** A server as it looks from the front, in units of a millimetre. Its two sockets are at x 27 and x 49, and its lamp is at x 63. */
const server = (lamp: string) => `<g stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
  <rect x="2" y="3" width="69" height="24" rx="2.4" fill="${METAL}"/>
  <path d="M8 9h10M8 13h10M8 17h10M8 21h10" stroke-width="1.8" stroke-linecap="round"/>
  <rect x="21.5" y="14.5" width="11" height="6.4" rx=".8" fill="#dfdacb"/><path d="M23.6 16.4h6.8" stroke-width="1.8"/>
  <path d="M43 21.6v-10h12v10h-3v2.4h-6v-2.4z" fill="#dfdacb"/>
  <circle cx="63" cy="15" r="3.4" fill="${lamp}"/></g>`;
/** A drive that points upwards. The tip of its plug is at the given place. */
const drive = (x: number, y: number) => `<g transform="translate(${x} ${y})" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
  <rect x="-4.4" y="0" width="8.8" height="10" fill="#dfdacb"/><path d="M-1.9 3.4v2.2M1.9 3.4v2.2" stroke-width="1.8"/>
  <rect x="-6.6" y="9.6" width="13.2" height="24" rx="2.4" fill="${INK}"/><rect x="-6.6" y="14.6" width="13.2" height="12.6" fill="${METAL}"/></g>`;
/** The plug of a cable that points upwards, and its cable. */
const plug = (x: number, y: number, way: string) => `<g transform="translate(${x} ${y})" stroke-linejoin="round">
  <path d="M0 17${way}" fill="none" stroke="${INK}" stroke-width="6.4" stroke-linecap="round"/><path d="M0 17${way}" fill="none" stroke="${BLUE}" stroke-width="3.8" stroke-linecap="round"/>
  <rect x="-5.6" y="0" width="11.2" height="15" rx="1.2" fill="#dfdacb" stroke="${INK}" stroke-width="1.3"/>
  <path d="M-3.5 1.4v4M-1.2 1.4v4M1.2 1.4v4M3.5 1.4v4" stroke="${INK}" stroke-width="1.2"/><rect x="-4" y="13.4" width="8" height="5.4" rx="1" fill="${BLUE}" stroke="${INK}" stroke-width="1.3"/></g>`;
const upwards = (x: number, y: number) => `<path d="M${x} ${y}l6.6 7.6h-3.7v7h-5.8v-7h-3.7z" fill="${RED}"/>`;
/** What is plugged in already only looks out a little. */
const pluggedDrive = `<g stroke="${INK}" stroke-width="1.3"><rect x="20.4" y="15.4" width="13.2" height="21" rx="2.2" fill="${INK}"/><rect x="20.4" y="21" width="13.2" height="10.6" fill="${METAL}"/></g>`;
/** The tip of the screwdriver is at the lower edge of the server. */
const screwdriver = `<g transform="translate(9.5 27.5) rotate(-47)" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
  <path d="M-2 0H2L1.5 3V19H-1.5V3Z" fill="${METAL}"/><path d="M-2.6 18.6H2.6L4.8 22.5V40.5Q4.8 43.6 1.6 43.6H-1.6Q-4.8 43.6 -4.8 40.5V22.5Z" fill="${RED}"/><path d="M-1.4 25V39.5M1.4 25V39.5" stroke-width="1"/></g>`;

const STEPS = [
  { words: "เสียบ USB", hint: "เครื่องละ 1 อัน", drawing: `${server("#dfdacb")}${upwards(43, 41)}${drive(27, 24.5)}` },
  { words: "ต่อสาย LAN", hint: "ดันจนดังแกร๊ก", drawing: `${server("#dfdacb")}${pluggedDrive}${upwards(65, 39)}${plug(49, 26.5, "C0 27 -4 31 -14 31S-34 28 -44 32")}` },
  { words: "ซ่อมเซิร์ฟเวอร์", hint: "ไฟเขียวติด = รอด", drawing: `${server(GREEN)}${pluggedDrive}${plug(49, 16, "C0 29 5 30 10 33S16 41 22 42")}${screwdriver}<path d="M63 5.4v3M56.6 8.8l2.2 2.1M69.4 8.8l-2.2 2.1" stroke="${GREEN}" stroke-width="1.8" stroke-linecap="round"/>` },
];

export const GUIDE: Print = {
  size: CARD, density: 1700,
  html: `<div class="full" style="background:#c6c0ae"></div>
  <div class="full" style="color:${INK};line-height:1;white-space:nowrap">
    <div style="position:absolute;left:0;right:0;top:0;height:2.75em;background:${INK}"></div>
    <div style="position:absolute;left:.62em;top:.34em;font-size:1.62em;font-weight:700;color:#cfcaba">กู้เซิร์ฟเวอร์ใน 3 ขั้น</div>
    <div style="position:absolute;right:1.2em;top:1.06em;font-size:.86em;color:#cfcaba">ทำทีละเครื่อง ห้ามข้ามขั้น</div>
    ${STEPS.map(({ words, hint, drawing }, i) => `<div style="position:absolute;left:${0.85 + i * 8.72}em;top:3.6em;width:8.05em;height:11.5em;border:.09em solid ${INK};border-radius:.35em;background:#d2ccbb">
      <svg style="position:absolute;left:.4em;top:1.35em;width:7.3em;height:6.2em" viewBox="0 0 74 63">${drawing}</svg>
      <div style="position:absolute;left:-.42em;top:-.42em;width:2em;height:2em;border-radius:50%;background:${RED};border:.12em solid #c6c0ae;color:#e6e1d2;text-align:center"><span style="font-size:1.4em;font-weight:700;line-height:1.24">${i + 1}</span></div>
      <div style="position:absolute;left:0;right:0;top:6.62em;font-size:1.22em;font-weight:700;text-align:center">${words}</div>
      <div style="position:absolute;left:0;right:0;top:11.95em;font-size:.83em;text-align:center">${hint}</div></div>
      ${i < 2 ? `<svg style="position:absolute;left:${8.78 + i * 8.72}em;top:8.3em;width:.95em;height:1.5em" viewBox="0 0 10 16"><path d="M1 1 9 8 1 15Z" fill="${RED}" stroke="#c6c0ae" stroke-width="1.4"/></svg>` : ""}`).join("")}
  </div>
  <div class="pen" style="left:.7em;top:8.92em;font-size:1.72em;transform:rotate(-2.2deg);color:#12236b">ทำให้ครบก่อนตีสอง</div>
  <div style="position:absolute;left:9.2em;top:17.45em;width:7.6em;height:.8em;transform:rotate(-2.4deg)">${stroke(31, { color: "#12236b", width: 2.6, times: 2 })}</div>
  <div class="pen" style="left:16.5em;top:15.35em;font-size:1.08em;transform:rotate(1.4deg);color:#101114">อย่าอยู่ถึงเวรดึก</div>`,
};
