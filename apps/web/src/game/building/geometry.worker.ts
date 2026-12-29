import { IT_BUILDING } from "@night-shift/shared/map";
import views from "../../assets/light/views.json";
import { fetchPacked } from "../../lib/fetch-packed";
import type { Cell } from "./light-map";
import { prepare, readLight } from "./prepare";

// Makes the geometry away from the page, which stays responsive while it loads.
self.onmessage = async ({ data: lightUrl }: MessageEvent<string>) => {
  const light = readLight(await fetchPacked(lightUrl));
  const prepared = prepare(IT_BUILDING, light, views as unknown as Cell[]);
  const buffers = [...prepared.meshes, ...prepared.stains, prepared.glass].flatMap((part) =>
    Object.values(part).flatMap((value) => (ArrayBuffer.isView(value) ? [value.buffer as ArrayBuffer] : [])),
  );
  self.postMessage(prepared, { transfer: [...new Set(buffers)] });
};
