// Runs in a worker: compresses one picture of a figure.
import { encodeToKTX2 } from "ktx2-encoder";

export interface Picture {
  width: number;
  height: number;
  pixels: Uint8Array;
  isColor: boolean;
  /** For trying things out, where the wait matters more than small faults. */
  quick: boolean;
}

declare const self: Worker;
// The encoder reports every step.
console.log = () => {};

self.onmessage = async ({ data: { width, height, pixels, isColor, quick } }: MessageEvent<Picture>) => {
  const file = await encodeToKTX2(pixels, {
    isUASTC: false,
    qualityLevel: quick ? 140 : 210,
    compressionLevel: quick ? 0 : 2,
    isPerceptual: isColor,
    isSetKTX2SRGBTransferFunc: isColor,
    generateMipmap: true,
    imageDecoder: async (data) => ({ width, height, data }),
  });
  self.postMessage(file);
};
