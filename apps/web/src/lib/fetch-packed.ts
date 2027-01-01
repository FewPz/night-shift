import { again } from "./again";
import { counted } from "./files-loaded";

/** Fetches a file that the tools in `art` packed with gzip, because not every host packs files by itself. */
export const fetchPacked = (url: string): Promise<ArrayBuffer> => counted(again(() => unpacked(url)));

async function unpacked(url: string): Promise<ArrayBuffer> {
  const { ok, status, body } = await fetch(url);
  if (!ok || !body) throw new Error(`${status} for ${url}`);
  return new Response(body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
