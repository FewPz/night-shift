import { type Picture, readPicture, toLinear } from "../image";
import { sourcePath } from "../sources";
import { randomFrom, SIZE, Surface } from "../surface";
import { BLEED, type Drawn, LAYOUT, OVERSIZE, pageFile, type Relief } from "./layout";

/** Scans with the slopes of real sheets, the pixels of the scan per pixel of a page, and how strong they are. */
const RELIEF: Record<Relief, { file: string; step: number; strength: number }> = {
  paper: { file: "Paper003/NormalGL.jpg", step: 2.4, strength: 0.55 },
  cloth: { file: "rough_linen/normal.jpg", step: 1.4, strength: 0.9 },
};

/** Turns a page that the browser has drawn into a texture. */
export async function signPage(page: number): Promise<Surface> {
  const large = SIZE * OVERSIZE;
  const picture = await readPicture(pageFile(page), large);
  const drawings = ((await Bun.file(LAYOUT).json()) as Drawn[][])[page] ?? [];
  const scans = Object.fromEntries(
    await Promise.all(Object.entries(RELIEF).map(async ([kind, { file }]) => [kind, await readPicture(sourcePath(file), SIZE)] as const)),
  ) as Record<Relief, Picture>;

  // Around a drawing its last pixels go on, until the next one begins.
  const owner = new Int16Array(SIZE * SIZE).fill(-1);
  drawings.forEach(({ x, y, w, h }, i) => {
    for (let py = Math.max(0, y - BLEED); py < Math.min(SIZE, y + h + BLEED); py++) owner.fill(i, py * SIZE + Math.max(0, x - BLEED), py * SIZE + Math.min(SIZE, x + w + BLEED));
  });
  const random = randomFrom(page + 1);
  const shifts = drawings.map(() => [Math.floor(random() * SIZE), Math.floor(random() * SIZE)] as const);

  return Surface.paint((u, v, texel) => {
    const [px, py] = [Math.floor(u * SIZE), Math.floor(v * SIZE)];
    const mine = owner[py * SIZE + px]!;
    if (mine < 0) {
      texel.fill(0.2, 0, 3);
      texel[5] = 0.8;
      return;
    }
    const { x, y, w, h, rough, relief } = drawings[mine]!;
    const [cx, cy] = [Math.max(x, Math.min(x + w - 1, px)), Math.max(y, Math.min(y + h - 1, py))];
    for (let k = 0; k < 3; k++) {
      let light = 0;
      for (let i = 0; i < OVERSIZE * OVERSIZE; i++) {
        light += toLinear(picture.data[((cy * OVERSIZE + Math.floor(i / OVERSIZE)) * large + cx * OVERSIZE + (i % OVERSIZE)) * 4 + k]!);
      }
      texel[k] = light / (OVERSIZE * OVERSIZE);
    }
    texel[5] = rough;
    if (!relief) return;
    const { step, strength } = RELIEF[relief];
    const [shiftX, shiftY] = shifts[mine]!;
    const at = (((Math.floor((cy - y) * step) + shiftY) % SIZE) * SIZE + ((Math.floor((cx - x) * step) + shiftX) % SIZE)) * 4;
    const { data } = scans[relief];
    const up = Math.max(0.2, data[at + 2]! / 127.5 - 1);
    texel[3] = ((data[at]! / 127.5 - 1) / up) * strength;
    texel[4] = (-(data[at + 1]! / 127.5 - 1) / up) * strength;
  });
}
