// Named lists of numbers in one file, to pass them between the tool and its page.

const TYPES = { f32: Float32Array, u32: Uint32Array, u8: Uint8Array } as const;
export type Packed = Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer> | Uint8Array<ArrayBuffer>;

export function pack(lists: Record<string, Packed>): Uint8Array<ArrayBuffer> {
  let at = 0;
  const entries = Object.entries(lists).map(([name, list]) => {
    const entry = [name, list instanceof Float32Array ? "f32" : list instanceof Uint32Array ? "u32" : "u8", at, list.length] as const;
    at += Math.ceil(list.byteLength / 4) * 4;
    return entry;
  });
  let head = JSON.stringify(entries);
  head = head.padEnd(Math.ceil(head.length / 4) * 4);
  const file = new Uint8Array(4 + head.length + at);
  new Uint32Array(file.buffer, 0, 1)[0] = head.length;
  file.set(new TextEncoder().encode(head), 4);
  entries.forEach(([name, , offset]) => {
    const { buffer, byteOffset, byteLength } = lists[name]!;
    file.set(new Uint8Array(buffer, byteOffset, byteLength), 4 + head.length + offset);
  });
  return file;
}

export function unpack(file: ArrayBuffer): Record<string, Packed> {
  const length = new Uint32Array(file, 0, 1)[0]!;
  const entries = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length))) as [string, keyof typeof TYPES, number, number][];
  return Object.fromEntries(entries.map(([name, type, offset, count]) => [name, new TYPES[type](file, 4 + length + offset, count)]));
}
