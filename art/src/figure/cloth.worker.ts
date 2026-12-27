// Lets one piece of clothing fall, beside the others.
import { letFall } from "./cloth";
import * as garments from "./garments";

declare const self: Worker;
self.onmessage = ({ data: { name, quick } }: MessageEvent<{ name: "shirt" | "sleeve" | "leg"; quick: boolean }>) => {
  const cloth = garments[name];
  const tube = letFall({ ...cloth, levels: quick ? cloth.levels.slice(0, 2) : cloth.levels });
  self.postMessage(tube, [tube.at.buffer]);
};
