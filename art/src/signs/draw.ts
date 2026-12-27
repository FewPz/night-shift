// Draws the pages with every sign, notice and screen of the building in a browser without a window.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { SIZE } from "../surface";
import { ARGS, embedded, fontFaces, loosenHands } from "./browser";
import { ITEMS } from "./items";
import { FILTERS, type Item, STYLE } from "./kit";
import { BLEED, type Drawn, FOLDER, LAYOUT, OVERSIZE, pageFile, PAGES } from "./layout";
import { packBoxes, type Placed } from "./pack";

/** The blocks that the compressed format works in. No two drawings share one. */
const BLOCK = 4;
const SPOTS = join(import.meta.dir, "../../../apps/web/src/assets/textures/signs.json");

/** The largest scale at which everything fits. */
function arrange(): { scale: number; pages: Drawn[][] } {
  for (let scale = 1.4; scale > 0.4; scale -= 0.01) {
    const sizes = ITEMS.map(({ size: [w, h], density }) => ({ w: Math.round(w * density * scale), h: Math.round(h * density * scale) }));
    if (sizes.some(({ w, h }) => Math.max(w, h) + 2 * BLEED > SIZE)) continue;
    const whole = (length: number) => Math.ceil((length + 2 * BLEED) / BLOCK) * BLOCK;
    const placed = packBoxes(sizes.map(({ w, h }) => ({ w: whole(w), h: whole(h) })), SIZE, PAGES);
    if (!placed) continue;
    const pages: Drawn[][] = Array.from({ length: PAGES }, () => []);
    ITEMS.forEach(({ name, rough, relief }, i) => {
      const { page, x, y } = placed[i] as Placed;
      pages[page]!.push({ name, x: x + BLEED, y: y + BLEED, ...sizes[i]!, rough, relief });
    });
    return { scale, pages };
  }
  throw new Error("the signs do not fit on their pages");
}

export async function drawSigns(): Promise<void> {
  const names = new Set(ITEMS.map(({ name }) => name));
  if (names.size !== ITEMS.length) throw new Error("two signs have the same name");
  const { scale, pages } = arrange();
  const items = new Map(ITEMS.map((item) => [item.name, item]));
  const head = [
    await fontFaces(),
    `:root{--paper:url(${await embedded("Paper003/Color.jpg", "image/jpeg")});--cloth:url(${await embedded("rough_linen/color.jpg", "image/jpeg")})}`, STYLE,
  ].join("\n");
  const html = pages.map((drawn) => {
    const body = drawn.map(({ name, x, y, w, h }, i) => {
      const { html: content, size, unit = 0.01 } = items.get(name) as Item;
      const em = (w / size[0]) * unit;
      return `<div class="item" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;font-size:${em}px;--shift:${(i * 37) % 100}% ${(i * 61) % 100}%">${content}</div>`;
    });
    return `<!doctype html><meta charset="utf-8"><style>${head}</style>${FILTERS}${body.join("\n")}`;
  });

  await mkdir(FOLDER, { recursive: true });
  const browser = await chromium.launch({ channel: "msedge", args: ARGS });
  try {
    await Promise.all(html.map(async (content, i) => {
      const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: OVERSIZE });
      await page.setContent(content, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(loosenHands);
      await page.screenshot({ path: pageFile(i) });
    }));
  } finally {
    await browser.close();
  }
  await Bun.write(LAYOUT, JSON.stringify(pages));
  const share = (value: number) => Number((value / SIZE).toFixed(6));
  const spots = pages.flatMap((drawn, page) => drawn.map(({ name, x, y, w, h }) => [name, { page, x: share(x), y: share(y), w: share(w), h: share(h) }] as const));
  await Bun.write(SPOTS, `${JSON.stringify(Object.fromEntries(spots.sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);
  console.log(`[signs] ${ITEMS.length} drawings at ${(scale * 100).toFixed(0)} % of the size they ask for`);
}

if (import.meta.main) await drawSigns();
