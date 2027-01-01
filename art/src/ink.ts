// Draws the pictures of the HUD and of the comic before a match with ink, most of them after our own models: bun run ink [name …]
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { ITEM_PICTURES } from "./ink/items";
import { PANELS } from "./ink/panels";
import { PICTURES } from "./ink/pictures";
import { PIECES } from "./ink/pieces";
import { PINS } from "./ink/pins";

const WEB = join(import.meta.dir, "../../apps/web");
const OUTPUT = join(WEB, "src/assets");
const NAMES = [PICTURES, PIECES, PINS, PANELS, ITEM_PICTURES].flatMap(Object.keys);

const words = process.argv.slice(2);
const unknown = words.filter((name) => !NAMES.includes(name));
if (unknown.length > 0) throw new Error(`there is no ${unknown.join(", ")}, only ${NAMES.join(", ")}`);
const wanted = words.length > 0 ? words : NAMES;

const folder = await mkdtemp(join(tmpdir(), "ink-"));
try {
  // The page that shows our models, and what draws in it.
  const studio = Bun.spawnSync(["bunx", "vite", "build", "--config", "preview/studio.config.ts", "--outDir", folder, "--logLevel", "warn"], { cwd: WEB, stdout: "inherit", stderr: "inherit" });
  if (!studio.success) throw new Error("the studio could not be built");
  const painter = await Bun.build({ entrypoints: [join(import.meta.dir, "ink/page.ts")], target: "browser" });
  if (!painter.success) throw new AggregateError(painter.logs);
  await draw(await painter.outputs[0]!.text());
} finally {
  await rm(folder, { recursive: true, force: true });
}

async function draw(painter: string): Promise<void> {
  const server = Bun.serve({ port: 0, fetch: ({ url }) => new Response(Bun.file(join(folder, new URL(url).pathname))) });
  const browser = await chromium.launch({ channel: "msedge", args: ["--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    page.on("pageerror", (error) => console.error(`[ink] ${error.message}`));
    await page.goto(`${server.url.href}studio.html`);
    await page.waitForFunction(() => "studio" in window, undefined, { timeout: 90_000 });
    // Switches the lamp on.
    await page.keyboard.press("KeyF");
    await page.addScriptTag({ content: painter, type: "module" });
    await page.waitForFunction(() => "draw" in window);
    for (const name of wanted) {
      const pictures = await page.evaluate((name) => (window as unknown as { draw: (name: string) => Promise<Record<string, string>> }).draw(name), name);
      for (const [layer, picture] of Object.entries(pictures)) {
        const file = Buffer.from(picture.split(",")[1]!, "base64");
        // Bun makes the folder if there is none.
        await Bun.write(join(OUTPUT, name in PANELS ? "intro" : "hud", `${name}${layer}.webp`), file);
        console.log(`[ink] ${name}${layer}, ${(file.length / 1000).toFixed(0)} KB`);
      }
    }
  } finally {
    await browser.close();
    server.stop(true);
  }
}
