import { type Item, rows } from "./kit";

// Larger printed things: posters, stands and the banner over the hall.

const poster = (text: string, html: string, options: Partial<Item> = {}): Item => ({
  name: `poster|${text}`, size: [0.6, 0.85], density: 420, unit: 0.02, rough: 0.5, html, ...options,
});

/** A front of dark windows. In one of them somebody has forgotten the light. */
function facade(): string {
  const windows: string[] = [];
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 9; column++) {
      const lit = row === 1 && column === 6;
      windows.push(`<rect x="${14 + column * 31}" y="${14 + row * 33}" width="22" height="22" fill="${lit ? "#f2cf63" : "#101b34"}"/>`);
      if (lit) windows.push(`<path d="M${22 + column * 31} ${36 + row * 33} v-9 a3.4 3.4 0 0 1 6.8 0 v9 Z M${25.4 + column * 31} ${20.5 + row * 33} a2.6 2.6 0 1 0 .1 0 Z" fill="#101b34"/>`);
    }
  }
  return `<svg viewBox="0 0 300 190" style="position:absolute;left:0;bottom:0;width:30em;height:19em"><rect width="300" height="190" fill="#2b3f6b"/>${windows.join("")}<path d="M0 0 H300" stroke="#101b34" stroke-width="6"/></svg>`;
}

const closing = poster("อาคารปิด 22.00 น.", `<div class="full" style="background:#16233f;color:#f4f1e6">
  <svg viewBox="0 0 100 100" style="position:absolute;right:2em;top:2em;width:4.6em;height:4.6em"><path d="M62 8 A44 44 0 1 0 92 66 A36 36 0 1 1 62 8 Z" fill="#f2cf63"/></svg>
  <div class="b" style="position:absolute;left:1.9em;top:1.35em;font-size:1em"><div style="font-size:4.3em;line-height:1.3">อาคารปิด</div></div>
  <div class="b" style="position:absolute;left:.255em;top:.83em;font-size:7.3em;line-height:1.1;color:#f2cf63;letter-spacing:-.02em">22.00 น.</div>
  <div style="position:absolute;left:1.9em;right:1.5em;top:15.1em;font-size:1em"><div style="font-size:1.55em;line-height:1.5">ออกจากห้องก่อน 21.30 น.</div><div style="font-size:1.18em;line-height:1.55;color:#c9d0de">ใช้อาคารหลังเวลาต้องขออนุญาตล่วงหน้า<br>ที่งานบริการ ห้อง M05</div></div>
  ${facade()}</div>`);

const switchOff = poster("ปิดไฟก่อนกลับ", `<div class="full" style="background:#e9dfc2;color:#28543f">
  <div class="full" style="border:.5em solid #28543f;margin:.9em"></div>
  <div class="b c" style="position:absolute;left:0;right:0;top:2.2em;font-size:1em"><div style="font-size:3.75em;line-height:1.25">ปิดไฟ</div><div style="font-size:3.75em;line-height:1.15">ก่อนกลับ</div></div>
  <svg viewBox="0 0 200 220" style="position:absolute;left:5.5em;top:12.3em;width:19em;height:20.9em"><rect x="18" y="8" width="164" height="204" rx="14" fill="#fbf6e6" stroke="#28543f" stroke-width="7"/><rect x="64" y="50" width="72" height="120" rx="7" fill="#d9ccaa" stroke="#28543f" stroke-width="6"/><path d="M67 112 H133 V163 Q133 167 129 167 H71 Q67 167 67 163 Z" fill="#fbf6e6"/><path d="M67 112 H133" stroke="#28543f" stroke-width="6"/><circle cx="100" cy="82" r="8" fill="none" stroke="#28543f" stroke-width="6"/><path d="M100 128 V150" stroke="#28543f" stroke-width="7"/><circle cx="100" cy="28" r="5" fill="#28543f"/><circle cx="100" cy="192" r="5" fill="#28543f"/></svg>
  <div class="c" style="position:absolute;left:0;right:0;bottom:2.4em"><div class="b" style="font-size:1.75em;color:#c0592b;line-height:1.5">คนสุดท้ายปิดสวิตช์ทุกดวง</div><div style="font-size:1.05em;line-height:1.5">โครงการประหยัดพลังงานในอาคาร ปี 2562</div></div>
  <div class="full" style="background:linear-gradient(100deg,rgba(255,250,232,.5),rgba(255,250,232,.08) 55%);"></div></div>`, { rough: 0.6 });

const noFood = poster("ห้ามนำอาหารเข้าห้องปฏิบัติการ", `<div class="full" style="background:#f4f4f1;color:#17181a">
  <div style="position:absolute;left:0;right:0;top:0;height:2.6em;background:repeating-linear-gradient(-45deg,#e9b91c 0 1.7em,#17181a 1.7em 3.4em)"></div>
  <svg viewBox="0 0 240 240" style="position:absolute;left:5em;top:4.2em;width:20em;height:20em">
    <g fill="none" stroke="#17181a" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"><path d="M66 92 H122 L114 178 H74 Z M60 92 H128 M94 92 L104 52 L118 48 M69 116 H119"/><path d="M132 134 H190 L181 178 H141 Z M128 134 H194 M142 124 C142 112 152 116 150 104 M162 124 C162 112 172 116 170 104"/></g>
    <circle cx="82" cy="160" r="4.5" fill="#17181a"/><circle cx="96" cy="166" r="4.5" fill="#17181a"/><circle cx="106" cy="157" r="4.5" fill="#17181a"/>
    <circle cx="120" cy="120" r="106" fill="none" stroke="#c4201c" stroke-width="19"/><path d="M45 45 L195 195" stroke="#c4201c" stroke-width="19"/></svg>
  <div class="c b" style="position:absolute;left:0;right:0;top:25.2em"><div style="font-size:3.05em;line-height:1.28">ห้ามนำอาหาร</div><div style="font-size:2.35em;line-height:1.3">เข้าห้องปฏิบัติการ</div></div>
  <div class="c" style="position:absolute;left:0;right:0;top:33.4em;font-size:1em"><div style="font-size:1.28em;line-height:1.5">น้ำหกใส่เครื่อง ผู้ใช้ต้องรับผิดชอบค่าซ่อม<br>วางของกินได้ที่ชั้นหน้าห้อง</div></div>
  <div class="c" style="position:absolute;left:0;right:0;bottom:.35em;font-size:.95em;color:#555">งานห้องปฏิบัติการ</div></div>`);

const leaveIt = poster("ของเก่ารอจำหน่าย", `<div class="full" style="background:#f3efe2;color:#1a1a1a">
  <div style="position:absolute;left:0;right:0;top:0;height:7.4em;background:#b5181a;color:#fff" class="c b"><div style="font-size:3.5em;line-height:2.1">ของเก่า</div></div>
  <div class="c b" style="position:absolute;left:0;right:0;top:8.4em"><div style="font-size:3.4em;line-height:1.3">รอจำหน่าย</div><div style="font-size:2.3em;line-height:1.45;color:#b5181a">ห้ามเคลื่อนย้าย</div></div>
  <svg viewBox="0 0 240 150" style="position:absolute;left:3.5em;top:17.2em;width:23em;height:14.4em" fill="none" stroke="#1a1a1a" stroke-width="6" stroke-linejoin="round"><path d="M20 140 V74 H88 V140 Z M20 92 H88 M46 74 V92 H62 V74"/><path d="M88 140 V66 H164 V140 Z M88 84 H164 M118 66 V84 H134 V66"/><path d="M40 74 V22 H104 V66 M40 38 H104"/><path d="M176 140 V96 H222 V140 M170 96 H228 M184 96 L178 40 H216 L216 96"/></svg>
  <div class="c" style="position:absolute;left:0;right:0;top:31.9em"><div style="font-size:1.45em;line-height:1.5">ผู้รับผิดชอบจะมารับภายใน 31 ต.ค. 2566</div></div>
  <div class="pen" style="right:1.2em;bottom:1.05em;font-size:2em;transform:rotate(-4deg);color:#b5181a">แล้วเมื่อไหร่จะมา?</div>
  <div style="position:absolute;left:1.6em;bottom:.7em;font-size:1.05em;color:#555">งานพัสดุ</div></div>`, { rough: 0.6 });

const stand = (name: string, html: string): Item => ({ name, size: [0.42, 0.594], density: 560, unit: 0.02, rough: 0.55, html });

const circle = (number: string, text: string) => `<div style="display:flex;align-items:center;gap:.8em;margin-top:.75em"><div class="b" style="width:2.3em;height:2.3em;border-radius:50%;background:#0f6b63;color:#fff;text-align:center;line-height:2.25em;flex:none"><span style="font-size:1.35em">${number}</span></div><div style="font-size:1.45em;line-height:1.3">${text}</div></div>`;
const queue = stand("stand-queue", `<div class="full" style="background:#f3f5f2;color:#1c2a29">
  <div style="background:#0f6b63;color:#fff;padding:.7em 1.4em .8em"><div class="b" style="font-size:3.05em;line-height:1.25">รับบัตรคิว</div><div style="font-size:1.5em;line-height:1.3">งานบริการ ห้อง M05</div></div>
  <div style="padding:.6em 1.4em">${circle("1", "กดบัตรคิวที่ตู้")}${circle("2", "รอหน้าห้อง ฟังเสียงเรียก")}${circle("3", "ยื่นเอกสารที่ช่อง 1 - 3")}</div>
  <table style="position:absolute;left:1.4em;right:1.4em;bottom:3.7em;width:18.2em;font-size:1em;line-height:1.5"><tbody style="font-size:1.12em">${rows([["จันทร์ - ศุกร์", "08.30 - 16.30 น."], ["พักเที่ยง", "12.00 - 13.00 น."], ["เสาร์ - อาทิตย์", "ปิด"]])}</tbody></table>
  <div class="c" style="position:absolute;left:0;right:0;bottom:1.1em;font-size:1em"><span style="font-size:1.05em">ขาดคิวต้องกดบัตรใหม่ทุกกรณี</span></div></div>`);

const way = (d: string) => `<svg viewBox="0 0 60 40" style="width:3em;height:2em;vertical-align:middle"><path d="${d}" fill="none" stroke="#17181a" stroke-width="6.5"/></svg>`;
const [UP, RIGHT, LEFT] = [way("M30 36 V6 M16 19 L30 5 L44 19"), way("M4 20 H54 M40 6 L55 20 L40 34"), way("M56 20 H6 M20 6 L5 20 L20 34")];
const examWay = stand("stand-exam", `<div class="full" style="background:#fbfaf4;color:#17181a">
  <div class="c b" style="font-size:1em;padding-top:1.1em"><div style="font-size:3.5em;line-height:1.2">ห้องสอบ</div></div>
  <div class="c" style="font-size:1em"><div style="font-size:1.3em;line-height:1.5">ปลายภาค 1/2569 วันที่ 14 - 18 ธ.ค.</div></div>
  <table style="position:absolute;left:1.4em;top:7.7em;width:18.2em;line-height:1.75"><tbody style="font-size:1.34em">${rows([
    ["M03 M04", "ชั้นลอย ซ้าย", LEFT], ["M21 M22", "ชั้นลอย ขวา", RIGHT], ["205 207", "ชั้น 2", UP], ["หอประชุม", "หลังลิฟต์", LEFT],
  ].map(([room, floor, arrow]) => [`<b>${room}</b>`, floor!, arrow!]))}</tbody></table>
  <div style="position:absolute;left:1.4em;right:1.2em;bottom:1.3em;font-size:1em"><div style="font-size:1.22em;line-height:1.55">ฝากกระเป๋าหน้าห้องสอบ<br>ปิดโทรศัพท์ก่อนเข้าห้อง<br><b>เข้าห้องช้าเกิน 30 นาที ไม่มีสิทธิ์สอบ</b></div></div></div>`);

const eyelet = (style: string) => `<div style="position:absolute;width:.32em;height:.32em;border-radius:50%;background:#3b3f45;border:.07em solid #b9bcc0;${style}"></div>`;
const CONTEST = "แข่งขันเขียนโปรแกรม ครั้งที่ 12";
const banner: Item = {
  name: `banner|${CONTEST}`, size: [6.4, 0.75], density: 156, unit: 0.1, rough: 0.6,
  html: `<div class="full" style="background:#17407e;color:#fff">
    <svg viewBox="0 0 640 75" class="full"><path d="M0 0 H86 L62 75 H0 Z" fill="#e2691f"/><path d="M430 75 L454 0 H640 V75 Z" fill="#0e2a57"/><path d="M36 17 Q24 17 24 26 V32 Q24 37.5 17 37.5 Q24 37.5 24 43 V49 Q24 58 36 58 M46 17 Q58 17 58 26 V32 Q58 37.5 65 37.5 Q58 37.5 58 43 V49 Q58 58 46 58" fill="none" stroke="#fff" stroke-width="5.5"/></svg>
    <div class="b" style="position:absolute;left:9.3em;top:1.15em;font-size:1em;white-space:nowrap"><div style="font-size:2.55em;line-height:1.5">${CONTEST}</div></div>
    <div style="position:absolute;left:46.3em;top:1.05em;white-space:nowrap;line-height:1.35"><div class="b" style="font-size:1.75em;color:#ffb27a">19 - 20 ธันวาคม 2569</div><div style="font-size:1.62em">โถงกระจก ชั้น 1</div></div>
    ${["left:.25em;top:.25em", "right:.25em;top:.25em", "left:.25em;bottom:.25em", "right:.25em;bottom:.25em"].map(eyelet).join("")}</div>`,
};

export const POSTERS: readonly Item[] = [closing, switchOff, noFood, leaveIt, queue, examWay, banner];
