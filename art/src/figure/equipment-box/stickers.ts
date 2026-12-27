// What people have stuck onto the case: its label, a strip of warning tape that holds a cracked corner together,
// and the rest of a sticker that somebody tore off.
import { clamp, noise, rough, step } from "../../noise";
import { color, layer, line, over, times } from "../brushes";
import { type Print, type Printed, readPrint } from "../print";
import type { Dab } from "../sheet";

const PAPER = color("#b9b29c");
const DIRT = color("#4a4234");
const YELLOW = color("#b98d1f");
const BLACK = color("#1a1a1b");

const LABEL = { size: [0.206, 0.086], middle: [0.002, 0.314], lean: -0.021 } as const;
export const LABEL_PRINT: Print = {
  size: LABEL.size, density: 1900,
  html: `<div class="full" style="background:#c8c1ab"></div>
    <div class="full" style="color:#0b0d10;text-align:center">
      <div class="toner" style="position:absolute;inset:.32em;border:.11em solid #0b0d10;border-radius:.12em"></div>
      <div style="font-weight:700;font-size:3em;line-height:1;margin-top:.62em;white-space:nowrap">ชุดกู้เซิร์ฟเวอร์</div>
      <div style="position:absolute;left:0;right:0;bottom:.92em;font-size:1.62em;line-height:1;letter-spacing:.02em">งานระบบเครือข่าย</div>
    </div>`,
};

/** The label in front. `x` runs to the right for somebody who stands before it. */
export function label(dab: Dab, x: number, y: number, print: Printed): void {
  const [dx, dy] = [x - LABEL.middle[0], LABEL.middle[1] - y];
  const [u, v] = [dx + dy * LABEL.lean, dy - dx * LABEL.lean];
  const [wide, high] = LABEL.size;
  // Its lower right corner was picked at until it tore.
  const torn = u * 0.6 + v * 0.8 - 0.084 + (rough(x * 130, y * 130, 401, 4) - 0.5) * 0.012;
  const inside = Math.min(wide / 2 - Math.abs(u), high / 2 - Math.abs(v), -torn);
  if (inside < -0.02) return;
  // Glue is left where it was, and holds dirt.
  if (torn > 0 && Math.min(wide / 2 - Math.abs(u), high / 2 - Math.abs(v)) > 0) {
    over(dab, PAPER, 0.75 * step(0.4, 0.62, rough(x * 210, y * 170, 403, 4) + step(0.01, 0, torn) * 0.4));
    over(dab, DIRT, 0.3 * rough(x * 60, y * 60, 405));
  }
  over(dab, DIRT, 0.35 * line(inside + 0.0008, 0.0016));
  const on = step(-0.0004, 0.0003, inside);
  if (on === 0) return;
  const [r, g, b, covers] = readPrint(print, u / wide + 0.5, v / high + 0.5);
  over(dab, covers > 0 ? [r, g, b] : PAPER, on);
  // The paper went yellow, more so at its edges, and dirty fingers went along it.
  times(dab, 1, 1 - 0.05 * on, 1 - on * (0.1 + 0.16 * step(0.016, 0, inside)));
  over(dab, DIRT, on * (0.24 * step(0.5, 0.8, rough(x * 24, y * 34, 407, 5)) + 0.2 * step(0.006, 0, inside) * noise(x * 300, y * 300, 409)));
  if (torn > -0.0035) over(dab, color("#c2bdae"), on * step(-0.0035, -0.001, torn) * 0.8);
  dab.rough += (0.94 - dab.rough) * on;
  dab.height += layer(inside, 0.0003);
}

/** Warning tape around a corner of the lid. `s` runs around the case and `y` is the height. */
export function warningTape(dab: Dab, s: number, y: number): number {
  const [from, to] = [0.704 + 0.004 * noise(y * 260, 1, 421) + 0.003 * noise(y * 900, 1, 422), 0.982 - 0.006 * noise(y * 190, 4, 423)];
  const middle = 0.5405 - 0.034 * (s - 0.7);
  const [along, across] = [s - 0.7, y - middle];
  const inside = Math.min(s - from, to - s, 0.0235 - Math.abs(across));
  if (inside < -0.006) return 0;
  over(dab, DIRT, 0.4 * line(inside, 0.0022));
  const on = step(-0.0003, 0.0003, inside);
  if (on === 0) return 0;
  const stripe = (((along + across) / 0.066) % 1 + 1) % 1;
  const black = step(0.0, 0.012, stripe) * (1 - step(0.5, 0.512, stripe));
  // The print is rubbed off where the tape stands out, which leaves dull yellow film.
  const rubbed = step(0.62, 0.8, rough(s * 70, y * 95, 425, 5) + 0.18 * step(0.004, 0, inside));
  const film: [number, number, number] = [YELLOW[0], YELLOW[1], YELLOW[2]];
  over(dab, film, on);
  over(dab, BLACK, on * black * (1 - 0.75 * rubbed));
  over(dab, PAPER, on * 0.25 * rubbed * (1 - black));
  times(dab, 0.86 + 0.2 * rough(s * 34, y * 34, 427, 4));
  over(dab, DIRT, on * 0.42 * step(0.48, 0.78, rough(s * 27 + 3, y * 41, 429, 5)));
  // Small folds, because nobody took the time to smooth it down.
  const fold = 1 - Math.abs(noise(s * 42 + across * 9, y * 7, 431) - 0.5) * 2;
  dab.height += layer(inside, 0.00025) + on * 0.0005 * step(0.9, 1, fold);
  dab.rough += (0.6 + 0.25 * rubbed - dab.rough) * on;
  return on;
}

/** What stays when a sticker is torn off: a skin of paper with ragged edges, and glue that caught dust. */
export function tornSticker(dab: Dab, x: number, y: number): void {
  const [dx, dy] = [x + 0.037, y - 0.539];
  const inside = Math.min(0.034 - Math.abs(dx), 0.0185 - Math.abs(dy));
  if (inside < -0.003) return;
  const on = step(-0.0006, 0.0006, inside + (rough(x * 200, y * 200, 441, 3) - 0.5) * 0.0025);
  over(dab, DIRT, on * 0.34);
  const paper = rough(x * 48 + dy * 60, y * 95 - dx * 30, 443, 5) + clamp(0.35 - (dx + 0.034) * 7, -0.3, 0.35);
  const left = on * step(0.5, 0.56, paper);
  over(dab, PAPER, left * (0.7 + 0.25 * noise(x * 420, y * 420, 445)));
  over(dab, color("#8f8a7c"), left * line(paper - 0.52, 0.03) * 0.6);
  dab.rough += (0.94 - dab.rough) * on * 0.8;
  dab.height += left * 0.00015;
}
