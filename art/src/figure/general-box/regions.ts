import type { Region } from "../patch";

/** Where everything lies on the pictures of the trunk. */
export const REGIONS = {
  // The outside of its body and of its lid.
  front: { x: 0, y: 0, w: 952, h: 356 },
  back: { x: 890, y: 881, w: 276, h: 111 },
  right: { x: 1381, y: 0, w: 274, h: 205 },
  left: { x: 1743, y: 241, w: 274, h: 205 },
  lidTop: { x: 0, y: 356, w: 676, h: 349 },
  lidFront: { x: 952, y: 223, w: 791, h: 112 },
  lidBack: { x: 420, y: 948, w: 280, h: 49 },
  lidRight: { x: 1387, y: 448, w: 283, h: 81 },
  lidLeft: { x: 1387, y: 529, w: 283, h: 81 },
  // The inside.
  roof: { x: 420, y: 705, w: 470, h: 243 },
  lidWall: { x: 1494, y: 809, w: 278, h: 46 },
  backIn: { x: 1203, y: 335, w: 410, h: 113 },
  rightIn: { x: 1670, y: 446, w: 193, h: 105 },
  leftIn: { x: 1670, y: 551, w: 193, h: 105 },
  floorIn: { x: 1494, y: 855, w: 111, h: 63 },
  rim: { x: 420, y: 997, w: 449, h: 26 },
  // Paper.
  list: { x: 0, y: 705, w: 420, h: 302 },
  // Metal parts.
  hasp: { x: 1494, y: 610, w: 101, h: 199 },
  padlock: { x: 1613, y: 335, w: 115, h: 101 },
  rods: { x: 1595, y: 746, w: 216, h: 38 },
  plate: { x: 1494, y: 918, w: 110, h: 61 },
  hinge: { x: 1811, y: 746, w: 52, h: 78 },
  // What was found.
  keys: { x: 676, y: 356, w: 527, h: 189 },
  keySides: { x: 1595, y: 712, w: 283, h: 34 },
  mouse: { x: 1106, y: 689, w: 246, h: 154 },
  cloth: { x: 952, y: 0, w: 429, h: 223 },
  umbrella: { x: 676, y: 545, w: 512, h: 144 },
  crook: { x: 1772, y: 656, w: 192, h: 56 },
  shoe: { x: 1743, y: 0, w: 234, h: 241 },
  cap: { x: 1203, y: 448, w: 184, h: 184 },
  brim: { x: 1863, y: 446, w: 176, h: 96 },
  bottle: { x: 890, y: 689, w: 216, h: 192 },
  bookA: { x: 1352, y: 632, w: 142, h: 195 },
  bookB: { x: 1352, y: 827, w: 142, h: 195 },
  pages: { x: 1494, y: 979, w: 195, h: 33 },
  ribbon: { x: 869, y: 992, w: 376, h: 24 },
  card: { x: 1166, y: 843, w: 100, h: 149 },
  cable: { x: 1595, y: 656, w: 176, h: 32 },
  small: { x: 1863, y: 542, w: 151, h: 106 },
  staple: { x: 1188, y: 632, w: 60, h: 54 },
  flap: { x: 1878, y: 712, w: 132, h: 62 },
} satisfies Record<string, Region>;
