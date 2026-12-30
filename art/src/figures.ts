// Makes the people of the game, and the things in it that move:
//   bun run figures [student|night-shift|general-box|equipment-box|items] [quick] [only=<module>,<module>] [out=<folder>]
// `quick` is coarser and for trying things out. `only` builds some modules of a figure that has them.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { assemble } from "./figure/assemble";
import { studentBones } from "./figure/bones";
import { clothes, sewn } from "./figure/clothes";
import type { Picture } from "./figure/encode";
import { packFigure } from "./figure/file";
import { glasses } from "./figure/glasses";
import { grow } from "./figure/grow";
import { type Canvas, canvasFor, PIECES } from "./figure/paint";
import { partedHair } from "./figure/parted-hair";
import { SHEET } from "./figure/regions";
import { type Piece, Sheet } from "./figure/sheet";
import { knots, skirted } from "./figure/skirt";
import { solids } from "./figure/solids";
import { TAIL, tiedHair } from "./figure/tied-hair";
import { inWorker } from "./figure/worker";

const FIGURES = ["student", "night-shift", "general-box", "equipment-box", "items"] as const;
const words = process.argv.slice(2);
const option = (name: string) => words.find((word) => word.startsWith(`${name}=`))?.slice(name.length + 1);
const quick = words.includes("quick");
const output = option("out") ?? join(import.meta.dir, "../../apps/web/src/assets/figures");
const started = performance.now();
const say = (text: string) => console.log(`[figures] ${text}, after ${((performance.now() - started) / 1000).toFixed(0)} s`);

await mkdir(output, { recursive: true });
const wanted = FIGURES.filter((name) => words.includes(name));
for (const name of wanted.length > 0 ? wanted : FIGURES) {
  const { file: loose, color, slope, triangles } = name === "student" ? await student() : await assemble(name, { quick, only: option("only")?.split(","), say });
  const file = gzipSync(loose, { level: 9 });
  await Promise.all([Bun.write(join(output, `${name}.bin`), file), Bun.write(join(output, `${name}.color.ktx2`), color), Bun.write(join(output, `${name}.slope.ktx2`), slope)]);
  say(`${name} with ${triangles} triangles, ${[file, color, slope].map(({ length }) => `${(length / 1000).toFixed(0)} KB`).join(" + ")}`);
}

async function student() {
  const raw = sewn(await grow(quick));
  const patches = [...clothes(raw), ...solids(raw.firstHead, raw.secondHead, raw.shoe), ...partedHair(), ...glasses(), ...skirted(raw.skirt), ...tiedHair()];
  const [width, height] = SHEET;
  const whole = new Sheet({ x: 0, y: 0, w: width, h: height });
  for (const piece of await Promise.all(PIECES.map((name) => inWorker<Canvas, Piece>("paint.worker", canvasFor(name, raw, patches))))) whole.add(piece);
  const sheet = whole.bytes();
  say("painted");
  const compress = (pixels: Uint8Array, isColor: boolean) => inWorker<Picture, Uint8Array>("encode", { width, height, pixels, isColor, quick });
  const [color, slope] = await Promise.all([compress(sheet.color, true), compress(sheet.slope, false)]);
  return { ...packFigure(patches, sheet.relief, studentBones([...TAIL, ...knots(raw.skirt)]), SHEET), color, slope };
}
