// Printed and written things on a figure, such as labels: drawn in a browser without a window, because
// only a browser sets Thai vowels and tone marks where they belong.
import { chromium } from "@playwright/test";
import { decodePng, toLinear } from "../image";
import { ARGS, fontFaces, loosenHands } from "../signs/browser";
import { FILTERS, STYLE } from "../signs/kit";

export interface Print {
  /** What is drawn, in a box of its size where 1em is a centimetre. The styles of the signs work here as well. */
  html: string;
  /** In metres. */
  size: readonly [wide: number, high: number];
  /** Pixels per metre. */
  density?: number;
}
/** Rows of pixels from the top, four bytes each. Where nothing is drawn it is transparent. */
export interface Printed {
  width: number;
  height: number;
  data: Uint8Array;
}

export async function drawPrints(prints: Readonly<Record<string, Print>>): Promise<Record<string, Printed>> {
  const style = `${await fontFaces()}\n${STYLE}\nhtml,body{background:transparent!important}`;
  const browser = await chromium.launch({ channel: "msedge", args: ARGS });
  try {
    const page = await browser.newPage();
    const drawn: Record<string, Printed> = {};
    for (const [name, { html, size: [w, h], density = 2400 }] of Object.entries(prints)) {
      const [width, height] = [Math.round(w * density), Math.round(h * density)];
      await page.setViewportSize({ width, height });
      await page.setContent(
        `<!doctype html><meta charset="utf-8"><style>${style}</style>${FILTERS}<div class="item" style="left:0;top:0;width:${width}px;height:${height}px;font-size:${density / 100}px">${html}</div>`,
        { waitUntil: "load" },
      );
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(loosenHands);
      drawn[name] = decodePng(await page.screenshot({ omitBackground: true }));
    }
    return drawn;
  } finally {
    await browser.close();
  }
}

/** Colour in linear light at a place from 0 to 1, and how much it covers of what is below. */
export function readPrint({ width, height, data }: Printed, u: number, v: number): [r: number, g: number, b: number, covers: number] {
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return [0, 0, 0, 0];
  const [x, y] = [u * width - 0.5, v * height - 0.5];
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const [i, j] = [x0 + (k & 1), y0 + (k >> 1)];
    const share = (k & 1 ? x - x0 : 1 - x + x0) * (k >> 1 ? y - y0 : 1 - y + y0);
    const at = (Math.min(height - 1, Math.max(0, j)) * width + Math.min(width - 1, Math.max(0, i))) * 4;
    const covers = (data[at + 3]! / 255) * share;
    for (let c = 0; c < 3; c++) out[c] = out[c]! + toLinear(data[at + c]!) * covers;
    out[3] += covers;
  }
  for (let c = 0; c < 3 && out[3] > 0; c++) out[c] = out[c]! / out[3];
  return out;
}
