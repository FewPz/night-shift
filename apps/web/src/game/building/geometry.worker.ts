import { IT_BUILDING } from "@night-shift/shared/map";
import { prepare, readLight } from "./prepare";

// Makes the geometry away from the page, which stays responsive while it loads.
self.onmessage = async ({ data: lightUrl }: MessageEvent<string | undefined>) => {
  const light = lightUrl ? readLight(await (await fetch(lightUrl)).arrayBuffer()) : undefined;
  const prepared = prepare(IT_BUILDING, light);
  const buffers = [...prepared.meshes, prepared.glass].flatMap((part) =>
    Object.values(part).flatMap((value) => (ArrayBuffer.isView(value) ? [value.buffer as ArrayBuffer] : [])),
  );
  self.postMessage(prepared, { transfer: [...new Set(buffers)] });
};
