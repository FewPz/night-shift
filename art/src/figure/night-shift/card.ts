// The staff card of the operator. Where his face should be there is only the flash of the camera, as on the
// sheet in the corridor on which he is missed.
import { noise, rough, step } from "../../noise";
import { color, line, over, times } from "../brushes";
import { type Print, type Printed, readPrint } from "../print";
import type { Dab } from "../sheet";

/** Metres. */
export const CARD = { wide: 0.054, high: 0.086 } as const;
/** The sleeve of clear plastic around it. */
export const HOLDER = { wide: 0.06, high: 0.099 } as const;
const TOP = 0.009;

export const CARD_PRINT: Print = {
  size: [CARD.wide, CARD.high],
  html: `<div class="full" style="background:linear-gradient(#e8ebe8,#dfe4e3 60%,#d3dadb)"></div>
    <div style="position:absolute;left:0;right:0;top:0;height:1.42em;background:#1c3f5e;color:#f4f6f4;text-align:center"><div class="b" style="font-size:.74em;line-height:1.9">บัตรเจ้าหน้าที่</div></div>
    <div style="position:absolute;left:1.2em;top:1.72em;width:3em;height:3.7em;overflow:hidden;border:.06em solid #51606b">
      <div class="full" style="filter:url(#photo)">
        <div class="full" style="background:linear-gradient(#5f7488,#7f93a4 55%,#56697b)"></div>
        <div style="position:absolute;left:.25em;top:2.5em;width:2.5em;height:2em;border-radius:1.2em 1.2em 0 0;background:#d3d9da"></div>
        <div style="position:absolute;left:.72em;top:.55em;width:1.56em;height:2.3em;border-radius:50%;background:#1b1f26"></div>
      </div>
      <div style="position:absolute;left:.45em;top:.62em;width:2.1em;height:2.1em;border-radius:50%;background:radial-gradient(#ffffff 36%,#dcefff 50%,rgba(150,205,255,.75) 62%,rgba(140,190,240,0) 74%)"></div>
    </div>
    <div class="c b" style="position:absolute;left:0;right:0;top:5.42em;font-size:1em;color:#14181d"><div style="font-size:1.12em;line-height:1.3">อรุณ</div></div>
    <div class="c b" style="position:absolute;left:0;right:0;top:6.86em;color:#1b2126;white-space:nowrap"><div style="font-size:.5em;line-height:1.35">เจ้าหน้าที่ห้องเซิร์ฟเวอร์</div></div>
    <div style="position:absolute;left:1.55em;right:1.55em;top:7.66em;height:.72em;background:#7c1f1c;color:#f6efe9;text-align:center"><div class="b" style="font-size:.5em;line-height:1.42">เวรดึก</div></div>`,
};

const PLASTIC = color("#8f948c");
const DIRT = color("#2c261b");
const BLOOD = color("#3d0705");
const BROWN = color("#6d5128");

/** The front of the holder, to the right and down for somebody who reads it, from 0 to 1. */
export function cardFront(dab: Dab, across: number, along: number, print: Printed): void {
  const [x, y] = [(across - 0.5) * HOLDER.wide, along * HOLDER.high - TOP];
  const [r, g, b, covers] = readPrint(print, x / CARD.wide + 0.5, y / CARD.high);
  dab.color = [...PLASTIC];
  times(dab, 0.6);
  over(dab, [r, g, b], covers);
  // Water got in at the top and carried the ink away, and left its lines on the paper.
  const water = y - 0.021 - 0.016 * (rough(x * 60, 1, 91) - 0.5) - 0.12 * Math.max(0, x);
  over(dab, BROWN, covers * (0.55 * line(water, 0.0014) + 0.26 * step(0, -0.012, water)));
  over(dab, BROWN, 0.3 * covers * step(0.5, 0.75, rough(x * 45, y * 45, 92)));
  const edge = Math.min(HOLDER.wide / 2 - Math.abs(x), y + TOP, HOLDER.high - TOP - y);
  over(dab, DIRT, 0.75 * step(0.0035, 0.0002, edge) + 0.4 * line(edge - 0.0026, 0.0009));
  // The slot for the strap.
  over(dab, DIRT, step(0.0008, -0.0004, Math.max(Math.abs(x) - 0.0068, Math.abs(y + 0.0048) - 0.0016)));
  // A thumb with blood on it once held it.
  const thumb = Math.hypot((x - 0.013) / 0.0085, (y - 0.066) / 0.0125);
  const ridges = 0.5 + 0.5 * Math.sin((Math.hypot(x - 0.012, (y - 0.071) * 0.8) / 0.0011) * Math.PI + noise(x * 400, y * 400, 93));
  const print0 = step(1.1, 0.8, thumb + 0.5 * (rough(x * 240, y * 240, 94) - 0.5));
  over(dab, BLOOD, 0.85 * print0 * (0.35 + 0.65 * ridges));
  const smear = step(0.55, 0.72, noise(x * 210, y * 26, 95)) * step(0.06, 0.05, y) * step(0.028, 0.034, y) * step(-0.004, 0.006, x);
  over(dab, BLOOD, 0.45 * smear);
  dab.rough = 0.2 + 0.35 * step(0.45, 0.8, rough(x * 90, y * 90, 96)) + 0.2 * print0;
  dab.height -= 0.00012 * step(0.72, 0.8, noise(x * 160 + y * 500, y * 60 - x * 300, 97));
}

/** Nothing but a white back that has gone yellow, and a magnetic stripe. */
export function cardBack(dab: Dab, across: number, along: number): void {
  const [x, y] = [(across - 0.5) * HOLDER.wide, along * HOLDER.high - TOP];
  dab.color = [0.52, 0.51, 0.45];
  if (y > 0.006 && y < 0.018) over(dab, DIRT, 0.9);
  over(dab, BROWN, 0.6 * step(0.4, 0.7, rough(x * 40, y * 40, 98)));
  over(dab, DIRT, 0.7 * step(0.004, 0.0002, Math.min(HOLDER.wide / 2 - Math.abs(x), y + TOP, HOLDER.high - TOP - y)));
  dab.rough = 0.3 + 0.3 * rough(x * 70, y * 70, 99);
}
