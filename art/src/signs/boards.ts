import { randomFrom } from "../surface";
import { type Item, sheet, signature, stroke } from "./kit";

// Whiteboards as the last lecture left them, and the loose sheets that lie on the floors.

const WHITE = "#cdd0c9";
const INK = { blue: "#142c80", black: "#141518", red: "#a01b14", green: "#0f5c34" };
const n = (value: number) => value.toFixed(1);

/** One line of handwriting. Everything on a board is measured in steps of two centimetres. */
const written = (x: number, y: number, size: number, color: string, text: string, style = ""): string =>
  `<div class="pen" style="left:${x}em;top:${y}em;color:${color}"><div style="font-size:${size}em;line-height:1.25;${style}">${text}</div></div>`;
const drawn = (content: string, style = ""): string => `<svg viewBox="0 0 128 58" class="full" style="width:100%;height:100%;${style}" fill="none" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`;

/** Grey veils from years of wiping, to and fro, and dirt along the edges. */
function veils(seed: number, count: number): string {
  const random = randomFrom(seed);
  const between = (from: number, to: number) => from + random() * (to - from);
  const parts = ["#56627c", "#6a5e56"].map((color, i) => `<linearGradient id="veil${seed}${i}"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset=".22" stop-color="${color}"/><stop offset=".7" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`);
  for (let i = 0; i < count; i++) {
    const [x, y, wide, sag] = [between(-14, 78), between(3, 55), between(34, 74), between(-9, 9)];
    const line = (offset: number, width: number, dark: number) =>
      parts.push(`<path d="M${n(x)} ${n(y + offset)} q${n(wide * 0.5)} ${n(sag)} ${n(wide)} ${n(sag * 0.15 + 0.1)}" stroke="url(#veil${seed}${i % 3 === 0 ? 1 : 0})" stroke-width="${width.toFixed(2)}" opacity="${dark.toFixed(3)}"/>`);
    // The felt as a whole, and then the threads that it leaves behind.
    line(0, between(5, 9), between(0.03, 0.065));
    for (let k = 0; k < 9; k++) line(between(-3.6, 3.6), between(0.12, 0.5), between(0.04, 0.15));
  }
  return `${drawn(parts.join(""), "filter:blur(.1em)")}
    <div class="full" style="background:linear-gradient(rgba(66,60,48,.34),rgba(66,60,48,0) 7%,rgba(66,60,48,0) 84%,rgba(66,60,48,.4)),linear-gradient(90deg,rgba(66,60,48,.3),rgba(66,60,48,0) 4%,rgba(66,60,48,0) 96%,rgba(66,60,48,.32))"></div>
    <div class="full" style="background:radial-gradient(ellipse at 3% 98%,rgba(112,66,30,.55),rgba(112,66,30,0) 9%),radial-gradient(ellipse at 98% 3%,rgba(112,66,30,.45),rgba(112,66,30,0) 7%),radial-gradient(ellipse at 71% 101%,rgba(90,70,44,.4),rgba(90,70,44,0) 12%)"></div>`;
}

/** Words that somebody wiped off, but not well. */
const ghosts = (...lines: readonly string[]): string => `<div class="full" style="opacity:.17;filter:blur(.12em)">${lines.join("")}</div>`;
/** A sweep of the felt, which takes most of the ink along its way. */
const swept = (path: string, width: number, strength = 0.9): string =>
  drawn(`<path d="${path}" stroke="${WHITE}" stroke-width="${width}" opacity="${strength}"/>`, "filter:blur(.55em)") +
  drawn([-0.36, -0.2, -0.04, 0.15, 0.31].map((part, i) => `<path transform="translate(0 ${n(part * width)})" d="${path}" stroke="rgba(60,72,108,.16)" stroke-width="${[0.5, 0.25, 0.7, 0.3, 0.45][i]}"/>`).join(""), "filter:blur(.12em)");
/** Fingers that were dragged through wet ink. */
const fingers = (x: number, y: number, length: number, color: string): string =>
  drawn(`<defs><linearGradient id="fade${x}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".75"/><stop offset=".6" stop-color="${color}" stop-opacity=".34"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${[[0, 0.75, 0.86], [2.1, 0.1, 1], [4.2, 0, 0.96], [6.2, 0.7, 0.8]].map(([dx, dy, long]) =>
      `<path d="M${n(x + dx! - 0.55)} ${n(y + dy!)} a.6 .8 0 0 1 1.2 0 q${n(0.5)} ${n(length * long! * 0.5)} ${n(-1)} ${n(length * long!)} h-.7 q.7 ${n(-length * long! * 0.5)} .5 ${n(-length * long!)} Z" fill="url(#fade${x})" stroke="none"/>`).join("")}`, "filter:blur(.1em)");

const board = (name: string, density: number, html: string): Item => ({
  name, size: [2.56, 1.16], density, unit: 0.02, rough: 0.34, html: `<div class="full" style="background:${WHITE}">${html}</div>`,
});

/** Node of the tree and the one it hangs on. */
const TREE = [[58, 11, "27"], [47, 21, "14"], [70, 21, "35"], [41, 32, "10"], [53, 32, "19"], [64, 32, "31"], [77, 32, "42"], [35, 43, "2"]] as const;
const LINKS = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [3, 7]] as const;

const lecture = board("board-lecture", 190, `
  ${veils(3, 7)}
  ${ghosts(written(6, 30, 4.4, INK.blue, "ส่งงานก่อนวันศุกร์"), written(84, 6, 4, INK.black, "คะแนนเก็บ 40"), written(50, 46, 4, INK.black, "กลุ่มละ 3 คน"))}
  ${written(4.5, 2.5, 5.4, INK.blue, "ทบทวนก่อนสอบ")}
  ${drawn(`<path d="M5 10.4 C16 9.6 26 10.9 38.5 9.9" stroke="${INK.blue}" stroke-width=".55"/>`)}
  ${written(5, 13.2, 3.7, INK.black, "1. Stack, Queue")}${written(5, 19.4, 3.7, INK.black, "2. Tree")}${written(5, 25.6, 3.7, INK.black, "3. Hash Table")}
  ${drawn(`${LINKS.map(([a, b]) => `<path d="M${TREE[a][0]} ${TREE[a][1] + 3} L${TREE[b][0]} ${TREE[b][1] - 3}" stroke="${INK.black}" stroke-width=".42"/>`).join("")}
    ${TREE.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${3.4 + (i % 3) * 0.2}" ry="3.1" transform="rotate(${i * 23} ${x} ${y})" stroke="${i === 7 ? INK.red : INK.black}" stroke-width=".48"/>`).join("")}`)}
  ${TREE.map(([x, y, text], i) => written(x - text.length * 1.02, y - 2.3, 3.4, i === 7 ? INK.red : INK.blue, text)).join("")}
  ${written(88, 12.5, 3.5, INK.green, "while (n > 0)")}${written(92.5, 18.2, 3.5, INK.green, "n = n / 2;")}${written(91, 25.6, 4.4, INK.red, "O(log n)")}
  ${drawn(`<path d="M89 29.4 C87 23.6 98 22.6 107 24 C115 25.4 113 33.4 102 33.8 C93 34 88.6 32.6 89.6 27.4" stroke="${INK.red}" stroke-width=".5"/>`)}
  ${swept("M30 41 C44 33 60 40 74 34 C84 30 92 21 104 19", 7.5, 0.86)}
  ${written(84, 41.5, 3.9, INK.black, "เช็กชื่อ มา 32 คน")}${written(97.5, 48, 4.7, INK.red, "นับได้ 33")}
  ${drawn(`<path d="M97 55 C104 54.2 112 55.2 120 54.4 M99 56.4 C106 55.8 112 56.6 118 56" stroke="${INK.red}" stroke-width=".5"/>`)}`);

const keep = board("board-keep", 190, `
  ${veils(11, 9)}
  ${ghosts(written(8, 6, 4.4, INK.black, "192.168.10.0 / 26"), written(12, 14, 4, INK.blue, "Router → Switch → PC"), written(10, 38, 4.2, INK.black, "สอบกลางภาค 30 %"), written(46, 26, 5, INK.blue, "ห้องนี้ปิด 22.00"))}
  ${written(5, 23.5, 3.8, INK.blue, "Subnet mask")}${written(5, 30, 3.8, INK.black, "255.255.255.192")}
  ${swept("M2 31 C18 25 34 33 52 26", 9, 0.8)}
  ${written(72, 3, 7.6, INK.red, "ห้ามลบ !!")}
  ${drawn(`<path d="M66 14.5 C82 13.6 106 14.8 123 13.9 C124.2 24 123 39 123.6 49.5 C106 50.6 84 49.2 65.4 50.4 C66.4 38 64.9 26 66 14.5" stroke="${INK.red}" stroke-width=".7"/>`)}
  ${ghosts(written(70, 18, 4.6, INK.black, "รหัสเข้าห้องเซิร์ฟเวอร์"), written(76, 27, 6, INK.black, "2 1 4 _ _"))}
  ${fingers(80, 21, 24, "#39415c")}${fingers(99, 18.5, 21, "#39415c")}
  ${written(84, 51.2, 3.4, INK.red, "ใช้ต่อพรุ่งนี้เช้า 13/12")}`);

const DAYS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
const duty = board("board-duty", 190, `
  ${veils(29, 8)}
  ${ghosts(written(8, 27, 5, INK.black, "กิตติ"), written(24, 26, 5, INK.black, "ฝน"), written(41, 27, 5, INK.black, "เอก"), written(57, 26, 5, INK.black, "นิด"), written(73, 27, 5, INK.black, "ตั้ม"), written(90, 26, 5, INK.black, "อร"))}
  ${written(5, 1.8, 5.6, INK.black, "เวรดึก ห้องเซิร์ฟเวอร์")}
  ${drawn(`<path d="M4 12.6 C40 11.9 86 13.2 124 12.3 M4.4 20.4 C44 19.8 88 20.9 123.6 20.1 M4.2 38.6 C46 38 84 39.3 124 38.4 M4 12.6 C4.6 22 3.7 30 4.2 38.6
    ${[1, 2, 3, 4, 5, 6].map((i) => `M${n(4 + i * 17.1)} 12.5 c.5 9 -.5 17 .2 26`).join(" ")} M124 12.3 c-.4 9 .4 17 0 26.1" stroke="${INK.black}" stroke-width=".5"/>`)}
  ${DAYS.map((day, i) => written(9.6 + i * 17.1 - day.length * 0.5, 13.6, 4, INK.black, day)).join("")}
  ${DAYS.slice(0, 6).map((_, i) => `<div class="pen" style="left:${6.4 + i * 17.1}em;top:${25.4 + (i % 2) * 1.1}em;color:${INK.blue};transform:rotate(${[-3, 2, -5, 4, -2, -7][i]}deg)"><div style="font-size:5.3em;line-height:1.2;position:relative">อรุณ${i > 1 ? stroke(70 + i, { color: INK.red, width: 1.6 + i * 0.25, times: i - 1 }) : ""}</div></div>`).join("")}
  ${written(109.4, 25, 5.2, INK.red, "ว่าง")}
  ${written(7, 43.6, 4.2, INK.black, "ใครลงชื่อแล้วห้ามลบ")}
  ${written(76, 43, 5, INK.red, "ยังขาดอีก 1 คน")}
  ${drawn(`<path d="M103 42 C110 36.5 114.6 37 116.4 33.4 M112.6 34.6 L116.6 33 L117.4 37.2" stroke="${INK.red}" stroke-width=".6"/>`)}
  ${swept("M8 52 C22 47 36 54 52 49", 6, 0.75)}`);

const wiped = board("board-wiped", 64, `${veils(47, 13)}${ghosts(written(12, 8, 6, INK.blue, "บทที่ 6"), written(64, 18, 5, INK.black, "ทำแบบฝึกหัดข้อ 1 - 8"), written(20, 34, 5, INK.black, "หน้า 112"))}`);

const random = randomFrom(83);
/** Marks that were filled in with a soft pencil, line by line. */
const answers = Array.from({ length: 4 }, (_, column) =>
  Array.from({ length: 24 }, (_, row) => {
    const picked = Math.floor(random() * 5);
    return Array.from({ length: 5 }, (_, i) => `<circle cx="${n(22 + column * 45 + i * 6.4)}" cy="${n(83 + row * 8.2)}" r="2.3" fill="${i === picked && row + column * 24 < 61 ? "#33343a" : "none"}" stroke="#7a4a52" stroke-width=".7"/>`).join("");
  }).join(""),
).join("");
const exam = sheet("paper-exam", `<div class="full sheet" style="background:#ece6d6"><div class="full" style="padding:1.2em 1.6em"><div class="toner"><div class="c b" style="font-size:1.25em">กระดาษคำตอบ</div>
    ${[["ชื่อ", "รหัส"], ["วิชา", "ห้องสอบ"]].map(([a, b]) => `<div style="font-size:.86em;margin-top:.45em;display:flex;gap:.4em;line-height:1.5"><span>${a}</span><i style="flex:3;border-bottom:.09em dotted #333"></i><span>${b}</span><i style="flex:1.6;border-bottom:.09em dotted #333"></i></div>`).join("")}</div></div>
  <div class="pen" style="left:3.4em;top:2.75em;font-size:1.05em">${signature(9, 4)}</div>
  <svg viewBox="0 0 210 297" class="full" style="width:100%;height:100%">${answers}</svg>
  <svg viewBox="0 0 210 297" class="full" style="width:100%;height:100%" fill="none"><path d="M0 204 L118 176 L210 214 M118 176 L96 0" stroke="rgba(60,50,34,.32)" stroke-width="1.6"/></svg>
  <div class="full" style="background:radial-gradient(ellipse at 14% 10%,rgba(110,86,48,.4),rgba(110,86,48,0) 34%);mix-blend-mode:multiply"></div></div>`, { density: 440 });

/** What the server printed until somebody pulled the plug. */
const log = sheet("paper-log", `<div class="full sheet" style="background:#e6e2d2;font-family:Sarabun">
  ${Array.from({ length: 12 }, (_, i) => `<div style="position:absolute;left:0;right:0;top:${n(i * 2.48)}em;height:1.24em;background:rgba(120,160,130,.2)"></div>`).join("")}
  <div class="toner" style="position:absolute;left:1.7em;top:1em;font-size:.82em;line-height:1.51;white-space:nowrap">
    ${Array.from({ length: 22 }, (_, i) => (i < 9 ? `02:${String(i + 5).padStart(2, "0")}  rack ${1 + ((i * 3) % 4)}  ok  ${31 + i} °C` : `02:14  ${i % 4 === 0 ? "rack 3  no answer" : "login  arun"}`)).join("<br>")}</div>
  <div class="full" style="background:radial-gradient(ellipse at 90% 88%,rgba(100,80,46,.45),rgba(100,80,46,0) 40%);mix-blend-mode:multiply"></div></div>`, { density: 440 });

/** Stuck onto the escape plans, at the place where each of them hangs. */
const here: Item = {
  name: "here", size: [0.124, 0.038], density: 760, rough: 0.5,
  html: `<div class="full b c" style="background:#c4201c;color:#fff"><div style="font-size:1.95em;line-height:1.85">คุณอยู่ที่นี่</div></div>`,
};

export const BOARDS: readonly Item[] = [lecture, keep, duty, wiped, exam, log, here];
