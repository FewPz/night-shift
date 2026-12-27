import type { Region } from "../patch";

/** The part of the pictures that belongs to each module. Inside of it the module divides it up as it likes. */
export const REGIONS = {
  gown: { x: 0, y: 0, w: 896, h: 640 },
  sleeveR: { x: 896, y: 0, w: 320, h: 448 },
  sleeveL: { x: 1216, y: 0, w: 320, h: 448 },
  /** Collar, pockets, buttons, lanyard and card. */
  gownSmall: { x: 896, y: 448, w: 640, h: 192 },
  screen: { x: 1536, y: 0, w: 512, h: 512 },
  head: { x: 0, y: 640, w: 384, h: 384 },
  handR: { x: 384, y: 640, w: 320, h: 384 },
  handL: { x: 704, y: 640, w: 320, h: 384 },
  leg: { x: 1024, y: 640, w: 256, h: 384 },
  hair: { x: 1280, y: 640, w: 384, h: 256 },
  cables: { x: 1280, y: 896, w: 384, h: 128 },
  plugs: { x: 1536, y: 512, w: 128, h: 128 },
  weapon: { x: 1664, y: 512, w: 384, h: 512 },
} satisfies Record<string, Region>;
