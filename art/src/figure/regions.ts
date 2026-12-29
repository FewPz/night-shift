import type { Region } from "./patch";

/** Size of the pictures of a student. The lower half is for what only one of them has. */
export const SHEET = [2048, 2048] as const;
/** Where everything lies on them. */
export const REGIONS = {
  leg: { x: 0, y: 0, w: 512, h: 1024 },
  shirt: { x: 512, y: 0, w: 1024, h: 560 },
  sleeve: { x: 1536, y: 0, w: 512, h: 640 },
  secondHead: { x: 512, y: 560, w: 576, h: 464 },
  hair: { x: 1088, y: 560, w: 448, h: 256 },
  tie: { x: 1088, y: 816, w: 128, h: 208 },
  belt: { x: 1216, y: 816, w: 320, h: 52 },
  collar: { x: 1216, y: 868, w: 320, h: 84 },
  cuff: { x: 1216, y: 952, w: 320, h: 72 },
  hand: { x: 1536, y: 640, w: 256, h: 384 },
  shoe: { x: 1792, y: 640, w: 256, h: 272 },
  eye: { x: 1792, y: 912, w: 112, h: 112 },
  metal: { x: 1904, y: 912, w: 72, h: 56 },
  button: { x: 1976, y: 912, w: 72, h: 56 },
  loop: { x: 1904, y: 968, w: 72, h: 56 },
  knot: { x: 1976, y: 968, w: 72, h: 56 },
  skirt: { x: 0, y: 1024, w: 1536, h: 672 },
  shin: { x: 1536, y: 1024, w: 352, h: 576 },
  firstHead: { x: 1536, y: 1600, w: 512, h: 448 },
  frame: { x: 1888, y: 1024, w: 64, h: 64 },
} satisfies Record<string, Region>;
export type RegionName = keyof typeof REGIONS;
