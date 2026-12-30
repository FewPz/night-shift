import { CLOSET_SIZE } from "@night-shift/shared/map";
import type { Vec3 } from "./mesh";

// The leaves of the cupboards that people hide in. Their models are made elsewhere, but whoever opens them during a match
// has to know where they hang.

const { width, depth } = CLOSET_SIZE;

/** How thick the sheets of a closet and its leaves are. */
export const [SHEET, THICK] = [0.014, 0.02];
/** The leaves lie a little behind its front. */
const FRONT = depth / 2 - 0.004 - THICK;

/** Width of a leaf, and where each of the two hangs on a closet that stands on the origin with its front to the south. */
export const LEAF = {
  width: width / 2 - SHEET - 0.002,
  hinges: [[-width / 2 + SHEET, 0, FRONT], [width / 2 - SHEET, 0, FRONT]] as readonly [Vec3, Vec3],
} as const;
