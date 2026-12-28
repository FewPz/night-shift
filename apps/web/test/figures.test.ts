import { expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";
import { Bone, Quaternion, Vector3 } from "three";
import type { FigureInfo } from "../src/game/figure/format";
import { Joints } from "../src/game/figure/joints";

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

test("a sleeve goes half of the way with a bent elbow, and does not turn around with the forearm", () => {
  const [arm, elbow, half, swing, hand] = ["armR", "elbowR", "elbowHalfR", "elbowSwingR", "handR"].map((name) => Object.assign(new Bone(), { name })) as [Bone, Bone, Bone, Bone, Bone];
  arm.add(elbow.add(hand), half, swing);
  elbow.position.y = hand.position.y = -0.27;
  const joints = new Joints([arm, elbow, half, swing, hand], [{ joint: "elbowR", angle: 1.6 }]);
  const bent = (angle: number) => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), angle);
  elbow.quaternion.copy(bent(0.8)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1));
  joints.update();
  expect(half.quaternion.angleTo(bent(0.4))).toBeCloseTo(0, 5);
  expect(swing.quaternion.angleTo(bent(0.8))).toBeCloseTo(0, 5);
  expect(joints.folds[0]).toBeCloseTo(0.5, 5);
});
