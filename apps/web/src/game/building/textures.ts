import basisUrl from "three/addons/libs/basis/basis_transcoder.js?url";
import basisWasmUrl from "three/addons/libs/basis/basis_transcoder.wasm?url";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import {
  CompressedArrayTexture,
  type CompressedTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  LoadingManager,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type WebGLRenderer,
} from "three";
import { again } from "../../lib/again";
import { counted } from "../../lib/files-loaded";
import { LAYERS } from "./finishes";
import { BLOCK, REFLECTION_SIZE, REFLECTION_STEPS, stepOnSheet } from "./light-map";

const files = import.meta.glob<string>("../../assets/textures/*.ktx2", { query: "?url", import: "default", eager: true });
const urlOf = (name: string) => {
  const url = files[`../../assets/textures/${name}.ktx2`];
  if (!url) throw new Error(`missing texture ${name}`);
  return url;
};

let decoder: KTX2Loader | undefined;
let waiting = 0;

/** Loads a texture. What is loaded at the same time shares a decoder, which goes when nobody waits for anything. */
export async function loadTexture(url: string, renderer: WebGLRenderer): Promise<CompressedTexture> {
  const shared = (decoder ??= newDecoder(renderer));
  waiting++;
  try {
    return await counted(again(() => shared.loadAsync(url)));
  } finally {
    if (--waiting === 0) {
      decoder.dispose();
      decoder = undefined;
    }
  }
}

function newDecoder(renderer: WebGLRenderer): KTX2Loader {
  const manager = new LoadingManager();
  // The loader looks for its decoder in a folder, but Vite gives every file a name of its own.
  const parts: Record<string, string> = { "basis/basis_transcoder.js": basisUrl, "basis/basis_transcoder.wasm": basisWasmUrl };
  manager.setURLModifier((url) => parts[url] ?? url);
  return new KTX2Loader(manager).setTranscoderPath("basis/").setWorkerLimit(4).detectSupport(renderer);
}

export interface Stacks {
  color: CompressedArrayTexture;
  slope: CompressedArrayTexture;
}

/** Loads all materials of the building into two stacks: colour with roughness, and relief. */
export async function loadStacks(renderer: WebGLRenderer): Promise<Stacks> {
  const [color, slope] = await Promise.all(
    ["color", "slope"].map(async (kind) => {
      const stack = join(await Promise.all(LAYERS.map(({ name }) => loadTexture(urlOf(`${name}.${kind}`), renderer))));
      stack.colorSpace = kind === "color" ? SRGBColorSpace : NoColorSpace;
      stack.wrapS = stack.wrapT = RepeatWrapping;
      stack.minFilter = LinearMipmapLinearFilter;
      stack.magFilter = LinearFilter;
      stack.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      return stack;
    }),
  );
  return { color: color!, slope: slope! };
}

/** Puts textures of the same size on top of each other. */
export function join(layers: CompressedTexture[]): CompressedArrayTexture {
  const [first] = layers;
  if (!first) throw new Error("nothing to stack");
  const mipmaps = first.mipmaps!.map(({ width, height }, level) => {
    const parts = layers.map(({ mipmaps: levels }) => levels![level]!.data as Uint8Array);
    const data = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
      data.set(part, at);
      at += part.length;
    }
    return { data, width, height };
  });
  const stack = new CompressedArrayTexture(mipmaps, first.image.width, first.image.height, layers.length, first.format);
  stack.generateMipmaps = false;
  stack.needsUpdate = true;
  for (const layer of layers) layer.dispose();
  return stack;
}

/** Cuts the sheet with the views of the rooms into a stack, with the blurred steps below each. */
export function cutViews(sheet: CompressedTexture, count: number): CompressedArrayTexture {
  const { width: across, height: down, data } = sheet.mipmaps![0]!;
  const blockBytes = data.byteLength / ((across / BLOCK) * (down / BLOCK));
  const source = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const mipmaps = Array.from({ length: REFLECTION_STEPS }, (_, step) => {
    const side = REFLECTION_SIZE >> step;
    const row = (side / BLOCK) * blockBytes;
    const stack = new Uint8Array(row * (side / BLOCK) * count);
    for (let view = 0; view < count; view++) {
      const { x, y } = stepOnSheet(view, step);
      for (let line = 0; line < side / BLOCK; line++) {
        const from = ((y / BLOCK + line) * (across / BLOCK) + x / BLOCK) * blockBytes;
        stack.set(source.subarray(from, from + row), (view * (side / BLOCK) + line) * row);
      }
    }
    return { data: stack, width: side, height: side };
  });
  const views = new CompressedArrayTexture(mipmaps, REFLECTION_SIZE, REFLECTION_SIZE, count, sheet.format);
  views.minFilter = LinearMipmapLinearFilter;
  views.magFilter = LinearFilter;
  views.generateMipmaps = false;
  views.needsUpdate = true;
  sheet.dispose();
  return views;
}
