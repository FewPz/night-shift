import { randomFrom } from "../surface";
import { type Cell, folds, type Item, rows, ruled, sheet, signature, stamp, stroke } from "./kit";

// The sheets on the notice boards. Most are what every faculty has. A few are about Arun, who
// had the night shift in the server room and never signed out.

/** The night when it happened, a year before the game. */
export const LAST_NIGHT = "14 ธ.ค. 2568";
export const STOPPED = "02:14";
const NIGHT_SHIFT = "อรุณ";

const page = (content: string, style = "", overlay = "", tint = ""): string =>
  `<div class="full sheet" style="${tint}"><div class="full" style="padding:1.7em 1.9em 1em;${style}">${content}</div>${overlay}</div>`;

const exams = sheet("notice-1", page(`
  <div class="toner" style="transform:rotate(-.35deg)">
    <div class="c b" style="font-size:.98em">ประกาศคณะเทคโนโลยีสารสนเทศ</div>
    <div class="c b" style="font-size:.86em">เรื่อง กำหนดการสอบปลายภาค</div>
    <div class="c" style="font-size:.7em">ภาคการศึกษาที่ 1 ปีการศึกษา 2569</div>
    <div style="border-top:.04em solid #111;width:6em;margin:.35em auto .5em"></div>
    <p style="font-size:.58em;text-indent:3em">คณะฯ ขอแจ้งกำหนดการสอบปลายภาคให้นักศึกษาทราบ ผู้เข้าสอบต้องแสดงบัตรนักศึกษาทุกครั้ง และมาถึงห้องสอบก่อนเวลาอย่างน้อย 15 นาที ดังนี้</p>
    <table style="font-size:.62em;margin:.7em 0">
      ${rows([["วันที่", "เวลา", "รายวิชา", "ห้องสอบ"]], "th")}
      ${rows([
        ["จ. 14 ธ.ค.", "09.00 - 12.00", "แคลคูลัส 1", "M03, M04"],
        ["อ. 15 ธ.ค.", "09.00 - 12.00", "<b>โครงสร้างข้อมูล</b>", "M21, M22"].map((text): Cell => [text, `style="background:#f3ea62"`]),
        ["พ. 16 ธ.ค.", "13.00 - 16.00", "ระบบปฏิบัติการ", "205, 207"],
        ["พฤ. 17 ธ.ค.", "09.00 - 12.00", "เครือข่ายคอมพิวเตอร์", "207"],
        ["ศ. 18 ธ.ค.", "13.00 - 16.00", "สถิติ", "M04"],
      ])}
    </table>
    <p style="font-size:.58em;text-indent:3em">ผู้ที่ขาดสอบโดยไม่แจ้งเหตุผลภายใน 3 วันทำการ ถือว่าไม่ประสงค์จะสอบในรายวิชานั้น</p>
    <p style="font-size:.58em;text-indent:3em;margin-top:.5em">จึงประกาศมาให้ทราบโดยทั่วกัน</p>
    <div class="c" style="font-size:.58em;margin:1.3em 0 0 9em">ประกาศ ณ วันที่ 1 ธันวาคม พ.ศ. 2569</div>
    <div class="c" style="margin:.5em 0 0 5.2em;height:1.7em">${signature(3, 4.6)}</div>
    <div class="c" style="font-size:.58em;margin-left:9em">รองคณบดีฝ่ายวิชาการ</div>
  </div>`, "", `${stamp(["งานบริการการศึกษา", "2 ธ.ค. 2569"], "left:2.4em;bottom:4.6em;font-size:.72em;transform:rotate(-9deg)")}
  <div class="pen" style="left:2.1em;bottom:1.7em;font-size:.8em;transform:rotate(-2deg)">เอาเครื่องคิดเลขเข้าได้</div>`));

const shifts = Array.from({ length: 15 }, (_, i) => {
  const [morning, noon] = [["กิตติ", "อร", "ปอนด์", "นิด"][i % 4]!, ["เอก", "ฝน", "ตั้ม"][(i * 2) % 3]!];
  // Up to a point nobody minded.
  const night: Cell = i < 7 ? NIGHT_SHIFT : [`${NIGHT_SHIFT}${stroke(40 + i, { times: i < 9 ? 1 : i < 12 ? 2 : 4, width: i < 12 ? 2.4 : 3 })}`, ""];
  return [`${i + 1}`, morning, noon, night] as const;
});

const roster = sheet("notice-2", page(`
  <div class="toner">
    <div class="c b" style="font-size:1.12em">ตารางเวรดูแลห้องเซิร์ฟเวอร์</div>
    <div class="c" style="font-size:.84em;margin-bottom:.45em">1 - 15 ธันวาคม 2569</div>
    <table style="font-size:.92em;line-height:1.23;table-layout:fixed">
      <colgroup><col style="width:17%"><col><col><col style="width:33%"></colgroup>
      <tr><th>วันที่</th><th>เช้า</th><th>บ่าย</th><th>ดึก</th></tr>
      ${rows(shifts)}
    </table>
    <div style="font-size:.5em;margin-top:.5em;display:flex;justify-content:space-between"><span>งานระบบเครือข่าย</span><span>พิมพ์จากระบบ 30/11/2569 เวลา ${STOPPED} น.</span></div>
  </div>`, "padding:1.2em 1.7em", `<div class="pen" style="right:2em;bottom:1.75em;font-size:1.02em;color:#a8231f;transform:rotate(-3deg)">ใครใส่ชื่อนี้มาอีก</div>
  <div class="pen" style="right:2.4em;bottom:.42em;font-size:1.02em;color:#a8231f;transform:rotate(-3deg)">ลบไปแล้วนะ</div>${folds(0.5)}`), { density: 1450 });

const missing = sheet("notice-3", page(`
    <div class="c b faint" style="font-size:3.5em;line-height:1.16;letter-spacing:.06em;color:#8d1d19">ตามหา</div>
    <div style="display:flex;gap:.9em;margin-top:.25em">
      <div style="position:relative;width:8.2em;height:10.4em;flex:none;background:#c9d3dc;overflow:hidden;border:.05em solid #555">
        <div class="full" style="filter:url(#photo)">
          <div class="full" style="background:linear-gradient(#5f7488,#7f93a4 55%,#56697b)"></div>
          <div style="position:absolute;left:.9em;top:6.7em;width:6.4em;height:5em;border-radius:3em 3em 0 0;background:#d3d9da"></div>
          <div style="position:absolute;left:2.05em;top:1.35em;width:4.1em;height:6.2em;border-radius:50%;background:#1b1f26"></div>
          <div style="position:absolute;left:1.55em;top:1.7em;width:5.1em;height:5.1em;border-radius:50%;background:radial-gradient(#ffffff 34%,#d5ecff 50%,rgba(150,205,255,.8) 62%,rgba(140,190,240,0) 75%)"></div>
        </div>
        <div class="full" style="background:repeating-linear-gradient(rgba(255,255,255,.0) 0 .16em,rgba(40,70,110,.13) .16em .22em)"></div>
      </div>
      <div class="faint" style="flex:1;font-size:.92em;line-height:1.42">
        <div class="b" style="font-size:1.75em;line-height:1.25">คุณ${NIGHT_SHIFT}</div>
        <div>เจ้าหน้าที่ดูแล</div><div>ห้องเซิร์ฟเวอร์ เวรดึก</div>
        <div style="margin-top:.5em">หายไปคืนวันเสาร์ที่</div><div class="b">13 ธันวาคม 2568</div>
        <div style="margin-top:.5em">สวมเสื้อคลุม</div><div>กันฝุ่นสีขาว</div>
      </div>
    </div>
    <div class="faint" style="font-size:.95em;line-height:1.5;margin-top:.75em">
      <div>แตะบัตรเข้าห้องเซิร์ฟเวอร์เวลา 22.00 น.</div>
      <div class="b">ไม่มีบันทึกว่าออกจากตึก</div>
    </div>
    <div style="font-size:.95em;margin-top:.6em;border-top:.07em solid #444;padding-top:.35em">ผู้พบเห็นโปรดแจ้งงานอาคาร ห้อง M05</div>`, "padding:1.1em 1.8em",
  `<div class="full" style="background:radial-gradient(ellipse at 45% 45%,rgba(236,214,160,.0) 45%,rgba(201,163,92,.42));mix-blend-mode:multiply"></div>
  <div class="soak" style="right:-1.5em;bottom:.6em;width:8.5em;height:5em"></div>${folds(0.34, 0.67)}`,
  "background:#ece6d3"), { density: 1450 });

/** What is left when strips were torn off the bottom of a sheet: felt, under a ragged edge. */
function tornStrips(count: number, kept: number, text: string): string {
  const random = randomFrom(11);
  const [wide, tall] = [210 / count, 72];
  const parts = Array.from({ length: count }, (_, i) => {
    const x = i * wide;
    if (i === kept) return `<path d="M${x} 0 V${tall} M${x + wide} 0 V${tall}" stroke="#4a4740" stroke-width=".5"/>`;
    const stub = 3 + random() * 9;
    const edge = Array.from({ length: 7 }, (_, k) => `L${(x + (k / 6) * wide).toFixed(1)} ${(stub + (random() - 0.5) * 3.4 + k * (random() - 0.4)).toFixed(1)}`);
    return `<path d="M${x} ${tall} ${edge.join(" ")} L${(x + wide).toFixed(1)} ${tall} Z" fill="#2b5650"/><path d="M${edge.join(" ").slice(1)}" fill="none" stroke="#fffdf4" stroke-width="1"/><path transform="translate(0 1.1)" d="M${edge.join(" ").slice(1)}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/>`;
  });
  return `<svg viewBox="0 0 210 ${tall}" class="over" style="top:auto;bottom:0;height:7.2em">${parts.join("")}</svg>
    <div class="pen" style="left:${(kept * wide) / 10}em;bottom:0;width:${wide / 10}em;height:7.2em;color:#17181c;font-size:1em;display:flex;align-items:center;justify-content:center"><div style="writing-mode:vertical-rl;font-size:.86em;line-height:1.05;text-align:center">${text}</div></div>`;
}

/** Written by Arun on the last evening. Nine people took a strip, and nobody came. */
const stand = sheet("notice-4", `<div class="full sheet" style="background:#f4f1e4">
    <div class="pen" style="left:.62em;top:.6em;color:#17181c;-webkit-text-stroke:.045em #17181c;font-size:2.3em;transform:rotate(-1.6deg)">หาคนอยู่เวรแทน</div>
    <div class="pen" style="left:1.15em;top:1.78em;color:#b3221d;-webkit-text-stroke:.05em #b3221d;font-size:3.2em;transform:rotate(-3deg)">คืนนี้ ด่วน</div>
    <svg viewBox="0 0 160 14" style="position:absolute;left:3.7em;top:10.35em;width:13.4em;height:1.2em;filter:url(#pen)"><path d="M3 9 C50 5 100 4 156 2 M8 13 C60 9 108 8 150 6" fill="none" stroke="#b3221d" stroke-width="2.2" stroke-linecap="round"/></svg>
    <div class="pen" style="left:1.2em;top:8.12em;color:#1d3a96;font-size:1.44em;line-height:1.62;transform:rotate(-1deg)">เสาร์ 13 ธ.ค. สี่ทุ่มถึงตีห้า<br>ห้อง 203 นั่งเฝ้าเครื่องเฉยๆ<br>จ่ายให้สองเท่าเลย</div>
    <div class="pen" style="left:4.6em;top:14.8em;color:#1d3a96;font-size:1.28em;transform:rotate(-3.5deg)">ขอร้อง ไม่ไหวแล้วจริงๆ</div>
    ${tornStrips(10, 6, "อยู่เวรแทน<br>ต่อ 214 (อรุณ)")}</div>`, { density: 1250 });

const club = sheet("notice-5", page(`
  <div class="toner" style="font-family:Mali;color:#17181c">
    <div class="b" style="font-size:3em;line-height:1.15;transform:rotate(-3deg) scaleX(.94);transform-origin:left;-webkit-text-stroke:.03em #17181c">ชมรมคอม</div>
    <div class="b" style="font-size:2.35em;line-height:1.25;transform:rotate(-3deg) translate(1.1em,.05em)">รับสมาชิกใหม่!</div>
    <svg viewBox="0 0 200 110" style="width:15em;height:8.25em;margin:.7em 0 0 1em" fill="none" stroke="#17181c" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 14 L116 8 L121 70 L26 75 Z M31 22 L108 17 L112 62 L35 66 Z M62 74 L60 90 M86 72 L89 88 M44 92 L104 88 M14 101 L132 94"/>
      <path d="M48 34 L58 43 L49 52 M66 53 L84 51" stroke-width="4.2"/>
      <path d="M150 60 C140 60 140 96 152 97 L172 96 C182 95 182 60 172 59 Z M177 68 C190 66 190 88 176 86 M156 50 C152 42 162 40 158 31 M168 49 C164 41 174 39 170 30"/>
    </svg>
    <div style="font-size:1.08em;line-height:1.6;margin-top:.55em">เจอกันทุกวันพุธ 16.30 น. ห้อง M15<br>เขียนโปรแกรมไม่เป็นก็มาได้<br>มีขนมทุกครั้ง (ถ้าพี่ไม่กินหมดก่อน)</div>
  </div>`, "padding:1.6em 1.6em", `<div class="pen" style="right:1.2em;bottom:1em;font-size:.95em;transform:rotate(-5deg)">งดช่วงสอบนะ เจอกันปีหน้า</div>`, "background:#f0dd6a"));

const failures: readonly (readonly string[])[] = [1, 2, 3, 4, 7, 8, 9, 10, 11].map((day, i) => [`${i + 1}`, `${day} ธ.ค.`, STOPPED, ["ดับทั้งตู้", "ดับทั้งตู้", "ดับ 2 ตู้", "ดับทั้งตู้"][i % 4]!, "ไม่พบ"]);

const report = sheet("notice-6", page(`
  <div class="toner" style="transform:rotate(.5deg)">
    <div style="display:flex;justify-content:space-between;font-size:.62em"><span>แบบ คส. 07</span><span>เลขที่ 214 / 2569</span></div>
    <div class="c b" style="font-size:1.14em;line-height:1.4">บันทึกเหตุขัดข้องระบบเครือข่าย</div>
    <table style="font-size:.98em;line-height:1.36;margin-top:.35em">
      ${rows([["ที่", "วันที่", "เวลา", "อาการ", "สาเหตุ"]], "th")}
      ${rows(failures)}
    </table>
    <div style="font-size:.8em;margin-top:.55em">ความเห็นผู้ตรวจ</div>
    ${[0, 1, 2, 3].map(() => `<div style="border-bottom:.04em dotted #333;height:1.5em"></div>`).join("")}
  </div>`, "padding:1.2em 1.6em", `
  <div class="pen" style="left:1.9em;bottom:6.15em;font-size:1.02em;transform:rotate(-1deg)">ดูกล้องแล้ว ไม่มีใครเข้าห้อง</div>
  <div class="pen" style="left:1.9em;bottom:4.6em;font-size:1.02em;transform:rotate(-1.6deg);color:#17181c">แต่ประตูบันทึกว่ามีคนแตะบัตร</div>
  <div class="pen" style="left:1.9em;bottom:3.05em;font-size:1.02em;transform:rotate(-1deg);color:#17181c">ทุกคืน ชื่อ ${NIGHT_SHIFT}</div>
  ${folds(0.5)}`), { density: 1450 });

const people = ["กฤต ส.", "กัญญา ว.", "จิรายุ ท.", "ชลธิชา พ.", "ณัฐ ก.", "ธันวา ร.", "", "ปาลิน จ.", "พีรพล น.", "ภูริ ข.", "มินตรา ล.", "วริศ บ."];
const seats = sheet("notice-7", page(`
  <div class="toner">
    <div class="c b" style="font-size:1.1em;line-height:1.35">รายชื่อผู้เข้าสอบ ห้อง M21</div>
    <div class="c" style="font-size:.78em;margin-bottom:.45em">โครงสร้างข้อมูล อังคารที่ 15 ธันวาคม 2569 09.00 น.</div>
    <table style="font-size:.95em;line-height:1.36;table-layout:fixed">
      <colgroup><col style="width:19%"><col><col style="width:34%"></colgroup>
      <tr><th>ที่นั่ง</th><th>ชื่อ</th><th>ลงชื่อ</th></tr>
      ${rows(people.map((name, i): Cell[] => [
        `${i + 8}`,
        [name || "&nbsp;", `style="text-align:left;padding-left:.6em"`],
        name ? `<span style="position:absolute;left:0;right:0;top:-.02em;line-height:1">${signature(60 + i, 3.1)}</span>` : "",
      ]))}
    </table>
  </div>`, "padding:1.15em 1.6em", `<svg viewBox="0 0 160 24" preserveAspectRatio="none" style="position:absolute;left:5.3em;top:14.42em;width:7.75em;height:1.16em"><path d="M4 5 L154 3 L6 10 L156 9 L5 15 L157 15 L7 20 L152 21" fill="none" stroke="#0c0c0e" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round"/></svg>
  <div class="pen" style="left:1.8em;bottom:2.05em;font-size:1.06em;color:#a8231f;transform:rotate(-2deg)">ที่ 14 ไม่มีคนนั่ง</div>
  <div class="pen" style="left:2.6em;bottom:.65em;font-size:1.06em;color:#a8231f;transform:rotate(-2deg)">แต่มีกระดาษคำตอบส่งมา</div>`), { density: 1450 });

const closed = sheet("notice-8", `<div class="full" style="background:#f2f3f1;padding:1.5em 1.4em">
    <div class="full" style="border:.35em solid #c21f1b;margin:.55em"></div>
    <div class="c b" style="font-size:3.1em;line-height:1.3;color:#c21f1b;margin-top:.15em">งดใช้ห้อง 203</div>
    <div class="c b" style="font-size:1.35em;line-height:1.5;margin-top:.3em">อุปกรณ์เครือข่ายชำรุด</div>
    <div class="c" style="font-size:1.1em;line-height:1.6;margin-top:.9em">ตั้งแต่วันจันทร์ที่ 14 ธันวาคม 2569<br>จนกว่าจะมีประกาศเปลี่ยนแปลง</div>
    <div class="c" style="font-size:1.05em;margin-top:1.1em;line-height:1.6">นักศึกษาที่มีเรียนห้องนี้<br>ให้ย้ายไปห้อง <b>205</b></div>
    <div class="c" style="font-size:.8em;margin-top:2.4em">งานห้องปฏิบัติการ</div>
  </div>`, { rough: 0.3, relief: undefined });

const found = sheet("notice-9", `<div class="full sheet" style="background:#f3f1e6">
    ${ruled(3.6, 1.18, 29.7)}
    <div class="pen" style="left:2.05em;top:.62em;font-size:1.7em;-webkit-text-stroke:.025em #1d3a96">เก็บกุญแจได้</div>
    <div class="pen" style="left:3.2em;top:4.2em;font-size:1.03em;transform:rotate(-.2deg);line-height:2.291">
      ตกอยู่ตรงบันไดหน้าลิฟต์<br>เมื่อวันพฤหัสตอนเย็น<br>มีพวงกุญแจรูปแมวสีส้ม<br>กับกุญแจรถ 1 ดอก<br><br>มารับได้ที่งานบริการ M05<br>ก่อนสี่โมงเย็นค่ะ</div>
    <svg viewBox="0 0 120 80" style="position:absolute;right:1.6em;bottom:1.9em;width:6.4em;height:4.3em;filter:url(#pen)" fill="none" stroke="#1d3a96" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 40 C20 22 32 16 44 20 L52 8 L58 22 C70 28 70 52 56 60 C40 68 20 60 20 40 Z M20 30 L16 12 L32 19 M34 38 h.5 M52 37 h.5 M40 46 C42 49 46 49 48 46 M62 40 L108 34 M96 36 L97 45 M104 35 L106 46"/></svg>
  </div>`);

const rules = [
  "แต่งกายสุภาพและแสดงบัตรนักศึกษาก่อนเข้าห้อง", "ห้ามนำอาหารและเครื่องดื่มเข้าห้อง", "ห้ามถอดหรือย้ายสายเครือข่ายทุกชนิด",
  "ห้ามติดตั้งโปรแกรมก่อนได้รับอนุญาต", "บันทึกงานลงอุปกรณ์ของตนเอง เครื่องจะล้างข้อมูลทุกคืน", "ปิดเครื่อง ปิดจอ และเก็บเก้าอี้ก่อนออกจากห้อง",
  "พบอุปกรณ์ชำรุดให้แจ้งเจ้าหน้าที่ทันที", "ออกจากห้องก่อนเวลา 21.30 น.",
];
const labRules = sheet("notice-10", page(`
  <div class="faint">
    <div class="c b" style="font-size:.95em">ระเบียบการใช้ห้องปฏิบัติการคอมพิวเตอร์</div>
    <div class="c" style="font-size:.62em;margin-bottom:1em">(ฉบับปรับปรุง พ.ศ. 2561)</div>
    ${rules.map((rule, i) => `<div style="font-size:.68em;display:flex;margin-bottom:.62em"><span style="width:1.9em;flex:none">${"๑๒๓๔๕๖๗๘"[i]}.</span><span>${rule}</span></div>`).join("")}
    <div style="font-size:.66em;margin-top:1.1em;text-indent:2.4em">ผู้ฝ่าฝืนจะถูกงดสิทธิ์ใช้ห้องเป็นเวลา 1 ภาคการศึกษา</div>
    <div class="c" style="margin:.9em 0 0 6em;height:1.6em">${signature(12, 4)}</div>
    <div class="c" style="font-size:.6em;margin-left:10em">หัวหน้างานห้องปฏิบัติการ</div>
  </div>`, "", `<div class="full" style="background:linear-gradient(rgba(214,178,96,.34),rgba(228,205,150,.12) 60%,rgba(214,178,96,.28));mix-blend-mode:multiply"></div>
  ${stamp(["ใช้บังคับ", "1 ส.ค. 2561"], "left:2.4em;bottom:2.6em;font-size:.74em;transform:rotate(6deg)", "#a02b27")}${folds(0.33, 0.66)}`, "background:#efe8d4"));

const power = sheet("notice-11", page(`
  <div style="background:#1b1b1c;color:#f6f5f1;text-align:center;font-weight:700;font-size:2.35em;line-height:1.5;margin:0 -.2em">แจ้งดับไฟฟ้า</div>
  <div class="toner">
    <div class="c b" style="font-size:1.45em;line-height:1.5;margin-top:.55em">คืนวันอาทิตย์ที่ 27 ธ.ค. 2569</div>
    <div class="c b" style="font-size:1.75em;line-height:1.35">22.00 - 05.00 น.</div>
    <div style="font-size:.93em;line-height:1.55;margin-top:.75em">
      <p>เพื่อเปลี่ยนตู้ควบคุมไฟฟ้าหลักของอาคาร ระหว่างนั้น</p>
      <div style="margin:.35em 0 0 .8em">- มีไฟสำรองเฉพาะบางดวง<br>- ลิฟต์และประตูอัตโนมัติใช้ไม่ได้<br>- ระบบเครือข่ายหยุดให้บริการ</div>
      <p style="margin-top:.45em">ขอให้ทุกคนออกจากอาคารก่อนเวลาดังกล่าว</p></div>
    <div class="r" style="font-size:.75em;margin-top:1.5em">งานอาคารสถานที่ โทร. ภายใน 2140</div>
  </div>`, "padding:1.4em 1.7em", folds(0.5)));

const blood = sheet("notice-12", `<div class="full sheet" style="background:#f7f3ec">
    <div style="position:absolute;left:0;right:0;top:0;height:10.6em;background:#b3261f"></div>
    <svg viewBox="0 0 100 130" style="position:absolute;left:1.3em;top:1.5em;width:5.7em;height:7.5em"><path d="M50 4 C62 34 92 60 92 86 A42 42 0 0 1 8 86 C8 60 38 34 50 4 Z" fill="#f7f3ec"/><path d="M27 84 A23 23 0 0 0 46 107" fill="none" stroke="#b3261f" stroke-width="6" stroke-linecap="round"/></svg>
    <div style="position:absolute;left:7.9em;top:1.25em;color:#fff"><div style="font-size:1.45em">ขอเชิญร่วม</div><div class="b" style="font-size:2.65em;line-height:1.25">บริจาค</div><div class="b" style="font-size:2.65em;line-height:1.25">โลหิต</div></div>
    <div style="position:absolute;left:1.6em;right:1.4em;top:11.7em">
      <div class="b" style="font-size:1.55em;line-height:1.4;color:#8c1c17">พุธที่ 16 ธันวาคม 2569</div>
      <div style="font-size:1.2em;line-height:1.55">09.00 - 15.00 น. โถงกระจก ชั้น 1</div>
      <div style="font-size:.86em;line-height:1.6;margin-top:.7em;color:#333"><b>เตรียมตัวก่อนบริจาค</b><br>นอนอย่างน้อย 6 ชั่วโมง กินอาหารให้เรียบร้อย<br>ดื่มน้ำ 3 - 4 แก้ว นำบัตรประชาชนมาด้วย<br>น้ำหนัก 45 กิโลกรัมขึ้นไป</div>
      <div style="font-size:.8em;margin-top:1.1em;color:#555">จัดโดยสโมสรนักศึกษา มีของว่างและเสื้อที่ระลึก</div>
    </div></div>`, { rough: 0.55 });

const lift: Item = sheet("lift-notice", `<div class="full" style="background:#f4f4f2">
    <div style="background:#c21f1b;color:#fff;text-align:center;font-weight:700;font-size:3.1em;line-height:1.5">งดใช้ลิฟต์</div>
    <div class="c b" style="font-size:1.75em;line-height:1.4;margin-top:.45em">หลังเวลา</div>
    <div class="c b" style="font-size:3.75em;line-height:1.2">22.00 น.</div>
    <svg viewBox="0 0 160 70" style="display:block;width:10.6em;height:4.6em;margin:.7em auto 0"><path d="M6 64 H40 V46 H74 V28 H108 V10 H154" fill="none" stroke="#1b1c1e" stroke-width="7"/><path d="M58 20 L92 4 M80 3 L93 3.6 L86 15" fill="none" stroke="#1b1c1e" stroke-width="5"/></svg>
    <div class="c b" style="font-size:1.6em;line-height:1.4;margin-top:.3em">กรุณาใช้บันได</div>
    <div class="c" style="font-size:.75em;margin-top:.15em;color:#444">งานอาคารสถานที่</div>
    <div class="pen" style="left:1.2em;bottom:1.95em;font-size:1.16em;transform:rotate(-2deg)">เปิดเองอีกแล้ว</div>
    <div class="pen" style="left:1.5em;bottom:.5em;font-size:1.16em;transform:rotate(-2deg)">แจ้งช่างไป 3 รอบ ไม่เจออะไร</div>
  </div>`, { rough: 0.32, relief: undefined, density: 1400 });

/** Lies on the floor. Somebody walked over it. */
const stepped = sheet("paper-blank", `<div class="full sheet" style="background:#eeebdf">
    ${ruled(3.4, 0.8, 28)}
    <svg viewBox="0 0 210 297" class="full" style="width:100%;height:100%;filter:url(#stain);opacity:.5;mix-blend-mode:multiply">
      <defs><clipPath id="sole"><path d="M0 -118 C26 -120 41 -96 41 -66 C41 -38 27 -20 24 2 C22 20 30 34 30 54 C30 78 18 92 1 92 C-17 92 -28 78 -28 54 C-28 32 -20 18 -22 0 C-25 -24 -38 -40 -38 -66 C-38 -98 -24 -117 0 -118 Z"/></clipPath></defs>
      <g transform="translate(128 160) rotate(24)" clip-path="url(#sole)"><rect x="-60" y="-130" width="120" height="240" fill="#a99c86" opacity=".4"/>
        <path d="${Array.from({ length: 15 }, (_, i) => `M-50 ${-108 + i * 9} L-14 ${-116 + i * 9} L14 ${-104 + i * 9} L50 ${-112 + i * 9}`).join(" ")} ${Array.from({ length: 6 }, (_, i) => `M-40 ${36 + i * 9} H40`).join(" ")}" fill="none" stroke="#5d5140" stroke-width="4.6"/></g></svg>
    <div class="full" style="background:radial-gradient(ellipse at 88% 12%,rgba(96,80,54,.42),rgba(96,80,54,0) 30%),radial-gradient(ellipse at 10% 92%,rgba(96,80,54,.36),rgba(96,80,54,0) 38%);mix-blend-mode:multiply"></div>
    <svg viewBox="0 0 210 297" class="full" style="width:100%;height:100%" fill="none"><path d="M0 74 L92 108 L210 88 M92 108 L70 297 M92 108 L128 0 M150 98 L210 190 M76 240 L0 214" stroke="rgba(60,50,34,.3)" stroke-width="1.1"/><path transform="translate(1 1.2)" d="M0 74 L92 108 L210 88 M92 108 L70 297 M92 108 L128 0 M150 98 L210 190 M76 240 L0 214" stroke="rgba(255,255,255,.7)" stroke-width=".9"/></svg></div>`, { density: 760 });

export const NOTICES: readonly Item[] = [exams, roster, missing, stand, club, report, seats, closed, found, labRules, power, blood, lift, stepped];
