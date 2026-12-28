import { expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";
import type { FigureInfo } from "../src/game/figure/format";

/** What the game reads about a figure before its triangles. */
async function infoOf(name: string): Promise<FigureInfo> {
  const file = gunzipSync(await Bun.file(new URL(`../src/assets/figures/${name}.bin`, import.meta.url)).bytes());
  const long = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  return JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + long))) as FigureInfo;
}

test("every finger of the student bends at three joints", async () => {
  const { bones } = await infoOf("student");
  const parentOf = (name: string) => bones[bones.find((bone) => bone.name === name)?.parent ?? -1]?.name;
  for (const side of ["L", "R"]) {
    for (const finger of ["thumb", "index", "middle", "ring", "little"]) {
      expect([1, 2, 3].map((joint) => parentOf(`${finger}${joint}${side}`))).toEqual([`hand${side}`, `${finger}1${side}`, `${finger}2${side}`]);
    }
  }
});
