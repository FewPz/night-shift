// Makes the people of the game: bun run figures [quick]
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { ATLAS, type FigureInfo, MATERIALS, type Part, VERTEX_BYTES } from "../../apps/web/src/game/figure/format";
import { BONES, boneNumber } from "./figure/bones";
import { clothes, sewn } from "./figure/clothes";
import type { Picture } from "./figure/encode";
import { grow } from "./figure/grow";
import { hair } from "./figure/hair";
import { type Canvas, canvasFor, PIECES } from "./figure/paint";
import type { Patch } from "./figure/patch";
import { type Piece, Sheet } from "./figure/sheet";
import { solids } from "./figure/solids";

const OUTPUT = join(import.meta.dir, "../../apps/web/src/assets/figures");
const quick = process.argv.includes("quick");
const started = performance.now();
const say = (text: string) => console.log(`[figures] ${text}, after ${((performance.now() - started) / 1000).toFixed(0)} s`);

await mkdir(OUTPUT, { recursive: true });
const raw = sewn(await grow(quick));
const patches = [...clothes(raw), ...solids(raw.head, raw.hand, raw.shoe), ...hair()];
const whole = new Sheet();
for (const piece of await Promise.all(PIECES.map((name) => inWorker<Canvas, Piece>("paint.worker", canvasFor(name, raw, patches))))) whole.add(piece);
const sheet = whole.bytes();
say("painted");
const { file, triangles } = pack(patches, sheet.relief);
const [color, slope] = await Promise.all([compress(sheet.color, true), compress(sheet.slope, false)]);
await Promise.all([
  Bun.write(join(OUTPUT, "student.bin"), file),
  Bun.write(join(OUTPUT, "student.color.ktx2"), color),
  Bun.write(join(OUTPUT, "student.slope.ktx2"), slope),
]);
say(`student with ${triangles} triangles, ${[file, color, slope].map(({ length }) => `${(length / 1000).toFixed(0)} KB`).join(" + ")}`);

/** Puts all patches into one file. Mirrored ones count twice, because the game draws them twice. */
function pack(list: readonly Patch[], relief: number): { file: Uint8Array; triangles: number } {
  const reach = Math.max(...list.flatMap(({ at }) => at.flatMap((point) => point.map(Math.abs))));
  const cloth = Math.max(...list.flatMap(({ metres }) => metres.flatMap((point) => point.map(Math.abs))));
  const corners = list.reduce((sum, { at }) => sum + at.length, 0);
  const vertices = new DataView(new ArrayBuffer(corners * VERTEX_BYTES));
  const index: number[] = [];
  const parts: Part[] = [];
  let first = 0;
  let triangles = 0;
  for (const patch of list) {
    parts.push({ material: patch.material, mirrored: patch.mirrored, vertices: [first, patch.at.length], corners: [index.length, patch.index.length] });
    triangles += (patch.index.length / 3) * (patch.mirrored ? 2 : 1);
    patch.at.forEach((at, i) => {
      const to = (first + i) * VERTEX_BYTES;
      at.forEach((value, k) => vertices.setInt16(to + k * 2, Math.round((value / reach) * 32767), true));
      vertices.setInt16(to + 6, MATERIALS.indexOf(patch.material), true);
      patch.facing[i]!.forEach((value, k) => vertices.setInt8(to + 8 + k, Math.round(Math.max(-1, Math.min(1, value)) * 127)));
      patch.spot[i]!.forEach((value, k) => vertices.setUint16(to + 12 + k * 2, Math.round((Math.max(0, Math.min(ATLAS[k]!, value)) / ATLAS[k]!) * 65535), true));
      patch.metres[i]!.forEach((value, k) => vertices.setInt16(to + 16 + k * 2, Math.round((value / cloth) * 32767), true));
      const hold = patch.hold[i]!.filter(([, share]) => share > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = hold.reduce((sum, [, share]) => sum + share, 0);
      const shares = hold.map(([, share]) => Math.round((share / total) * 255));
      // Whatever rounding took away goes to the strongest one.
      shares[0]! += 255 - shares.reduce((sum, share) => sum + share, 0);
      hold.forEach(([bone], k) => {
        vertices.setUint8(to + 20 + k, boneNumber(bone));
        vertices.setUint8(to + 24 + k, shares[k]!);
      });
    });
    index.push(...patch.index);
    first += patch.at.length;
  }
  const info: FigureInfo = { bones: BONES, parts, reach, cloth, relief };
  let head = JSON.stringify(info);
  head = head.padEnd(Math.ceil(head.length / 4) * 4);
  const out = new Uint8Array(4 + head.length + vertices.byteLength + index.length * 2);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(new TextEncoder().encode(head), 4);
  out.set(new Uint8Array(vertices.buffer), 4 + head.length);
  out.set(new Uint8Array(Uint16Array.from(index).buffer), 4 + head.length + vertices.byteLength);
  return { file: out, triangles };
}

function compress(pixels: Uint8Array, isColor: boolean): Promise<Uint8Array> {
  return inWorker<Picture, Uint8Array>("encode", { width: ATLAS[0], height: ATLAS[1], pixels, isColor, quick });
}

async function inWorker<Work, Made>(file: string, work: Work): Promise<Made> {
  const worker = new Worker(new URL(`./figure/${file}.ts`, import.meta.url).href);
  const made = await new Promise<Made>((resolve, reject) => {
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (event) => reject(new Error(`${file}: ${event.message}`));
    worker.postMessage(work);
  });
  worker.terminate();
  return made;
}
