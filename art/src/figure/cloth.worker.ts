// Lets one piece of clothing fall, beside the others.
import { letFall, type Tube } from "./cloth";
import * as garments from "./garments";

declare const self: Worker;
export interface Job {
  name: "shirt" | "sleeve" | "leg" | "skirt" | "bentSleeve";
  quick: boolean;
  /** The sleeve that was there before the elbow bent. */
  from?: Tube;
}
self.onmessage = ({ data: { name, quick, from } }: MessageEvent<Job>) => {
  const cloth = garments[name];
  const tube = letFall({ ...cloth, levels: quick ? cloth.levels.slice(0, 2) : cloth.levels }, from && garments.bendElbow(from));
  self.postMessage(tube, [tube.at.buffer]);
};
