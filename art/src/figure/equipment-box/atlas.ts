import { ATLAS } from "../../../../apps/web/src/game/figure/format";
import type { Region } from "../patch";

type Size = readonly [w: number, h: number];

/** How many pixels everything gets on the pictures of the case. */
const SIZES = {
  front: [467, 581], lidFront: [467, 173], top: [467, 429],
  right: [305, 411], left: [305, 411], lidRight: [305, 126], lidLeft: [305, 126],
  back: [159, 195], lidBack: [148, 58], bottom: [114, 106], rim: [1076, 53], lidRim: [877, 46],
  foam: [453, 392], foamWall: [256, 40], lidFoam: [203, 177], card: [451, 323],
  tube: [64, 312], frame: [56, 560], grip: [110, 236], clamp: [160, 110], carry: [60, 130], tie: [30, 110],
  tyre: [226, 60], hub: [146, 146],
  clasp: [70, 184], claspInside: [70, 184], seat: [150, 87], hook: [101, 74],
  panel: [246, 106], lampOff: [30, 24], green: [30, 24], amber: [30, 24], pocket: [216, 160],
  drive: [330, 246], tag1: [71, 111], tag2: [71, 111], tag3: [71, 111], string: [24, 60],
  cable: [48, 300], plug: [184, 136], strap: [40, 60],
  tester: [237, 136], driver: [64, 220], pin: [28, 28],
} as const satisfies Record<string, Size>;

/** Finds a place for everything, the largest first, always where the least room is left beside it. */
function placed<Name extends string>(sizes: Readonly<Record<Name, Size>>): Record<Name, Region> {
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

/** Where everything lies on the pictures of the case. */
export const REGIONS = placed(SIZES);
