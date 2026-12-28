import { expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";
import type { FigureInfo } from "../src/game/figure/format";

/** What the bones of a figure hang on, by name. */
async function parentsIn(name: string): Promise<(bone: string) => string | undefined> {
  const file = gunzipSync(await Bun.file(new URL(`../src/assets/figures/${name}.bin`, import.meta.url)).bytes());
  const long = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  const { bones } = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + long))) as FigureInfo;
  return (bone) => bones[bones.find(({ name }) => name === bone)?.parent ?? -1]?.name;
}

test("every finger of the student bends at three joints", async () => {
  const parentOf = await parentsIn("student");
  for (const side of ["L", "R"]) {
    for (const finger of ["thumb", "index", "middle", "ring", "little"]) {
      expect([1, 2, 3].map((joint) => parentOf(`${finger}${joint}${side}`))).toEqual([`hand${side}`, `${finger}1${side}`, `${finger}2${side}`]);
    }
  }
});

test("the fork leaves the cup of noodles with what hangs on it", async () => {
  const parentOf = await parentsIn("items");
  expect(["fork", "bite", "lid"].map(parentOf)).toEqual(["noodles", "fork", "noodles"]);
});
