// Writes a figure as the game reads it.
import { ATLAS, BEND_BYTES, type Bone, type FigureInfo, MATERIALS, type Part, VERTEX_BYTES } from "../../../apps/web/src/game/figure/format";
import type { Patch } from "./patch";
import type { Size } from "./places";

/** Puts all patches into one file. Mirrored ones count twice, because the game draws them twice. */
export function packFigure(list: readonly Patch[], relief: number, bones: readonly Bone[], size: Size = ATLAS): { file: Uint8Array; triangles: number } {
  const largest = (sizes: readonly (readonly number[])[]) => sizes.reduce((most, size) => size.reduce((a, b) => Math.max(a, Math.abs(b)), most), 1e-6);
  const reach = largest(list.flatMap(({ at }) => at));
  const cloth = largest(list.flatMap(({ metres }) => metres));
  const numbers = new Map(bones.map(({ name }, i) => [name, i]));
  const corners = list.reduce((sum, { at }) => sum + at.length, 0);
  const vertices = new DataView(new ArrayBuffer(corners * VERTEX_BYTES));
  const index: number[] = [];
  const parts: Part[] = [];
  const bends = new DataView(new ArrayBuffer(list.reduce((sum, { bend }) => sum + (bend?.at.length ?? 0), 0) * BEND_BYTES));
  let bent = 0;
  let first = 0;
  let triangles = 0;
  for (const patch of list) {
    if (patch.at.length > 65535) throw new Error(`${patch.name} has too many corners: ${patch.at.length}`);
    parts.push({
      material: patch.material, mirrored: patch.mirrored, vertices: [first, patch.at.length], corners: [index.length, patch.index.length],
      ...(patch.look && { look: patch.look }),
      ...(patch.bend && { bend: { joint: patch.bend.joint, angle: patch.bend.angle, first: bent } }),
    });
    patch.bend?.at.forEach((by, i) => {
      by.forEach((value, k) => bends.setInt16(bent + k * 2, Math.round((value / reach) * 32767), true));
      patch.bend!.facing[i]!.forEach((value, k) => bends.setInt8(bent + 6 + k, Math.round(Math.max(-1, Math.min(1, value / 2)) * 127)));
      bent += BEND_BYTES;
    });
    triangles += (patch.index.length / 3) * (patch.mirrored ? 2 : 1);
    patch.at.forEach((at, i) => {
      const to = (first + i) * VERTEX_BYTES;
      at.forEach((value, k) => vertices.setInt16(to + k * 2, Math.round((value / reach) * 32767), true));
      vertices.setInt16(to + 6, MATERIALS.indexOf(patch.material), true);
      patch.facing[i]!.forEach((value, k) => vertices.setInt8(to + 8 + k, Math.round(Math.max(-1, Math.min(1, value)) * 127)));
      patch.spot[i]!.forEach((value, k) => vertices.setUint16(to + 12 + k * 2, Math.round((Math.max(0, Math.min(size[k]!, value)) / size[k]!) * 65535), true));
      patch.metres[i]!.forEach((value, k) => vertices.setInt16(to + 16 + k * 2, Math.round((value / cloth) * 32767), true));
      const hold = patch.hold[i]!.filter(([, share]) => share > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = hold.reduce((sum, [, share]) => sum + share, 0);
      const shares = hold.map(([, share]) => Math.round((share / total) * 255));
      // Whatever rounding took away goes to the strongest one.
      shares[0]! += 255 - shares.reduce((sum, share) => sum + share, 0);
      hold.forEach(([bone], k) => {
        const number = numbers.get(bone);
        if (number === undefined) throw new Error(`${patch.name} hangs on ${bone}, which is not a bone`);
        vertices.setUint8(to + 20 + k, number);
        vertices.setUint8(to + 24 + k, shares[k]!);
      });
    });
    for (const corner of patch.index) index.push(corner);
    first += patch.at.length;
  }
  const info: FigureInfo = { bones: [...bones], parts, reach, cloth, relief };
  let head = JSON.stringify(info);
  head = head.padEnd(Math.ceil(head.length / 4) * 4);
  const out = new Uint8Array(4 + head.length + vertices.byteLength + index.length * 2 + bends.byteLength);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(new TextEncoder().encode(head), 4);
  out.set(new Uint8Array(vertices.buffer), 4 + head.length);
  out.set(new Uint8Array(Uint16Array.from(index).buffer), 4 + head.length + vertices.byteLength);
  out.set(new Uint8Array(bends.buffer), out.length - bends.byteLength);
  return { file: out, triangles };
}
