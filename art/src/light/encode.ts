// Runs in a worker: compresses one picture without losing much, for light maps.
import { encodeToKTX2 } from "ktx2-encoder";

export interface Picture {
  width: number;
  height: number;
  pixels: Uint8Array;
  /** For trying things out, where the wait matters more than small faults. */
  quick: boolean;
}

declare const self: Worker;
// The encoder reports every step.
console.log = () => {};

self.onmessage = async ({ data: { width, height, pixels, quick } }: MessageEvent<Picture>) => {
  const file = await encodeToKTX2(pixels, {
    isUASTC: true, uastcLDRQualityLevel: quick ? 0 : 2, needSupercompression: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, generateMipmap: false,
    imageDecoder: async (data) => ({ width, height, data }),
  });
  self.postMessage(file);
};
