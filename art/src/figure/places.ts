// Finds places for the pictures of a figure.
import { ATLAS } from "../../../apps/web/src/game/figure/format";
import type { Region } from "./patch";

export type Size = readonly [w: number, h: number];

/** Finds a place for everything, the largest first, always where the least room is left beside it. */
export function placed<Name extends string>(sizes: Readonly<Record<Name, Size>>): Record<Name, Region> {
  let free: Region[] = [{ x: 0, y: 0, w: ATLAS[0], h: ATLAS[1] }];
  const places: Partial<Record<Name, Region>> = {};
  const longest = ([w, h]: Size) => Math.max(w, h) * 1e4 + Math.min(w, h);
  for (const name of (Object.keys(sizes) as Name[]).sort((a, b) => longest(sizes[b]) - longest(sizes[a]))) {
    const [w, h] = sizes[name];
    const left = (room: Region) => Math.min(room.w - w, room.h - h);
    const room = free.filter((one) => one.w >= w && one.h >= h).sort((a, b) => left(a) - left(b))[0];
    if (!room) throw new Error(`there is no room left for ${name}`);
    const taken = { x: room.x, y: room.y, w, h };
    places[name] = taken;
    // What is free around it: up to four pieces of every room that it reaches into, which overlap each other.
    free = free.flatMap((one) => {
      const [right, bottom] = [one.x + one.w, one.y + one.h];
      if (taken.x >= right || taken.y >= bottom || taken.x + w <= one.x || taken.y + h <= one.y) return [one];
      return [
        { ...one, w: taken.x - one.x }, { ...one, x: taken.x + w, w: right - taken.x - w },
        { ...one, h: taken.y - one.y }, { ...one, y: taken.y + h, h: bottom - taken.y - h },
      ].filter((piece) => piece.w > 0 && piece.h > 0);
    });
    const holds = (a: Region, b: Region) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;
    free = free.filter((one, i) => !free.some((other, k) => k !== i && holds(other, one) && (k < i || !holds(one, other))));
  }
  return places as Record<Name, Region>;
}
