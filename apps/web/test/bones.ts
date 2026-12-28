import { Bone, Group, Vector3 } from "three";
import type { FigureInfo } from "../src/game/figure/format";

export const SIDES = ["L", "R"] as const;
export const FINGERS = ["thumb", "index", "middle", "ring", "little"] as const;
export const FRAME = 1 / 60;
/** Metres that a hand moves in one frame at most, even when it jerks back because it hurts. */
export const FASTEST = 0.09;

/** Watches the tips of all fingers. It says how many metres one of them has moved at most in one frame until now. */
export function watchTips(): (bones: Record<string, Bone>) => number {
  const before = new Map<string, Vector3>();
  let most = 0;
  return (bones) => {
    for (const name of SIDES.flatMap((side) => FINGERS.map((finger) => `${finger}3${side}`))) {
      const now = new Vector3().setFromMatrixPosition(bones[name]!.matrixWorld);
      most = Math.max(most, before.get(name)?.distanceTo(now) ?? 0);
      before.set(name, now);
    }
    return most;
  };
}

/** Reads the bones of a figure. Each call of the result makes new ones. */
export async function bonesOf(name: string) {
  const file = Bun.gunzipSync(await Bun.file(new URL(`../src/assets/figures/${name}.bin`, import.meta.url)).arrayBuffer()).buffer;
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, new DataView(file).getUint32(0, true)))) as FigureInfo;
  return () => {
    const group = new Group();
    const bones = info.bones.map(({ name }) => Object.assign(new Bone(), { name }));
    info.bones.forEach(({ parent, at }, i) => {
      const from = info.bones[parent]?.at ?? [0, 0, 0];
      bones[i]!.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      (bones[parent] ?? group).add(bones[i]!);
    });
    return { group, bones: Object.fromEntries(bones.map((bone) => [bone.name, bone])) as Record<string, Bone> };
  };
}
