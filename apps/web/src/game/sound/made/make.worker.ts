import { EFFECTS } from "./effects";
import type { Instrument } from "../pieces";
import type { Sound } from "../table";
import { halved, INSTRUMENTS } from "./instruments";
import { RATE, type Wave } from "./kit";

export interface Made {
  name: Sound | Instrument;
  takes: Wave[];
  rate: number;
  isLast: boolean;
}

// Works sounds out away from the page, which has a building to draw.
self.onmessage = ({ data: names }: MessageEvent<readonly (Sound | Instrument)[]>) => {
  names.forEach((name, i) => {
    const isLast = i === names.length - 1;
    const made: Made =
      name in INSTRUMENTS
        ? { name, takes: INSTRUMENTS[name as Instrument]().map(halved), rate: RATE / 2, isLast }
        : { name, takes: EFFECTS[name as keyof typeof EFFECTS]?.() ?? [], rate: RATE, isLast };
    self.postMessage(made, { transfer: made.takes.map(({ buffer }) => buffer) });
  });
};
