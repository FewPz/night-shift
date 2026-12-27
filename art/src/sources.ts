// Downloads the scans and photos that the textures are made from. They stay in art/.cache,
// outside git, and are checked against the sizes and checksums written down here.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import polyHaven from "../poly-haven.json";

export const CACHE = join(import.meta.dir, "../.cache");
const SOURCES = join(CACHE, "sources");
const LOCK = join(import.meta.dir, "../sources.lock.json");

/** Photographed or scanned sets only: many others on ambientCG are computer generated. */
const AMBIENT_CG = [
  "SurfaceImperfections004", "SurfaceImperfections005", "SurfaceImperfections009",
  "SurfaceImperfections012", "SurfaceImperfections013", "SurfaceImperfections017",
  "Smear001", "Smear002", "Paper003", "Paper005", "Tape005", "LeafSet024",
];

const FONTS = ["sarabun/Sarabun-Regular", "sarabun/Sarabun-Bold", "mali/Mali-Regular"];

interface Download {
  /** Where the file is kept, below the sources folder. */
  to: string;
  url: string;
  md5?: string;
}

const downloads: Download[] = [
  ...polyHaven,
  ...AMBIENT_CG.map((id) => ({
    to: `${id}/set.zip`,
    url: `https://ambientcg.com/get?file=${id}_1K-JPG.zip`,
  })),
  ...FONTS.map((name) => ({
    to: `fonts/${name.split("/")[1]}.ttf`,
    url: `https://raw.githubusercontent.com/google/fonts/main/ofl/${name}.ttf`,
  })),
];

export const sourcePath = (file: string): string => join(SOURCES, file);

export async function fetchSources(): Promise<void> {
  const known: Record<string, string> = existsSync(LOCK) ? await Bun.file(LOCK).json() : {};
  const missing = downloads.filter(({ to }) => !existsSync(sourcePath(to)));
  if (missing.length > 0) console.log(`[textures] downloading ${missing.length} files`);

  let bytes = 0;
  const queue = [...missing];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { to, url, md5 } = next;
      const response = await fetch(url, { headers: { "User-Agent": "texture-build/1.0" } });
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      const data = new Uint8Array(await response.arrayBuffer());
      const sum = createHash("sha256").update(data).digest("hex");
      if (md5 && createHash("md5").update(data).digest("hex") !== md5) throw new Error(`${to} arrived damaged`);
      if (known[to] && known[to] !== sum) throw new Error(`${to} is not the file it used to be`);
      known[to] = sum;
      bytes += data.length;
      await mkdir(join(sourcePath(to), ".."), { recursive: true });
      await Bun.write(sourcePath(to), data);
      if (to.endsWith(".zip")) await unpack(data, join(sourcePath(to), ".."));
    }
  };
  // Few at a time, because these sites are run by very small teams.
  await Promise.all(Array.from({ length: 4 }, worker));
  if (missing.length === 0) return;
  const sorted = Object.fromEntries(Object.entries(known).sort(([a], [b]) => a.localeCompare(b)));
  await Bun.write(LOCK, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`[textures] got ${(bytes / 1e6).toFixed(1)} MB`);
}

/** Takes only the pictures out of a zip file, under names that cannot leave the folder. */
async function unpack(zip: Uint8Array, folder: string): Promise<void> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error(`no zip directory in ${folder}`);
  let entry = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const [method, packed, nameLength, extraLength, noteLength, start] = [
      view.getUint16(entry + 10, true),
      view.getUint32(entry + 20, true),
      view.getUint16(entry + 28, true),
      view.getUint16(entry + 30, true),
      view.getUint16(entry + 32, true),
      view.getUint32(entry + 42, true),
    ];
    const name = new TextDecoder().decode(zip.subarray(entry + 46, entry + 46 + nameLength));
    const map = /^[A-Za-z0-9]+_1K-JPG_([A-Za-z]+)\.jpg$/.exec(name)?.[1];
    if (map) {
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const body = zip.subarray(from, from + packed);
      await Bun.write(join(folder, `${map}.jpg`), method === 0 ? body : inflateRawSync(body));
    }
    entry += 46 + nameLength + extraLength + noteLength;
  }
}

if (import.meta.main) await fetchSources();
