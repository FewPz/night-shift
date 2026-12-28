import type { Vec3 } from "@night-shift/shared/movement";
import type { PlayerState } from "@night-shift/shared/net";

// How much of what a page says about a game of skill is believed.

/** So much delay is believed. It covers slow connections, and is too little to make a game of skill easy. */
export const MOST_DELAY_MS = 350;
/** Two clocks never run quite the same. */
const EARLY_MS = 40;
/** Metres from the place in front of a box or a rack. The page leads the player much closer, and behind a wall nobody gets so close. */
const REACH = 1.1;
const HEIGHT = 1;

/** When a key was really pressed at most. Both times are milliseconds since the game began, as the page says it and as it is here. */
export const believedTime = (claimed: number, passed: number): number =>
  Math.max(passed - MOST_DELAY_MS, Math.min(passed + EARLY_MS, claimed));

export const isAt = ({ x, y, z }: PlayerState, place: Vec3): boolean =>
  Math.hypot(x - place.x, z - place.z) < REACH && Math.abs(y - place.y) < HEIGHT;
