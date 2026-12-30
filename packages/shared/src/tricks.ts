// What only this ghost can do, apart from its blade and from getting faster the longer it sees somebody (`SEEK`). Every trick has
// a pause of its own, which begins when it is used. Every number is a first guess.

/** `cables` catch somebody or close a door, `power` cuts the lights and both lifts, and to a `screen` it dives through the floor. */
export const TRICKS = ["cables", "power", "screen"] as const;
export type Trick = (typeof TRICKS)[number];

export function isTrick(value: unknown): value is Trick {
  return TRICKS.some((trick) => trick === value);
}

/** Milliseconds until it can be used again. Longer than it lasts, so there is never more than one of a kind. */
export const TRICK_PAUSE_MS: Readonly<Record<Trick, number>> = { cables: 20_000, power: 35_000, screen: 60_000 };
/** Milliseconds for which a room stays dark and the lifts dead, and for which cables keep a door shut. */
export const TRICK_LASTS_MS = { power: 20_000, door: 12_000 } as const;
/** Milliseconds for which a screen flickers before the ghost is free in front of it. For the last of them it comes out of the floor there. */
export const SCREEN_WARNS_MS = 2500;
export const SCREEN_RISES_MS = 1200;
/** Seconds for which the ghost is slower when it has come out. */
export const SLOW_AFTER_SCREEN = 1;

/** The cables fly straight ahead, and pull whoever they hit first to the ghost. */
export const CABLES = {
  /** Metres that they reach, and how much higher or lower the other one may stand. */
  reach: 9,
  height: 1.5,
  /** So many metres beside their way somebody is still hit, and so many more for every metre further away. */
  aside: 0.5,
  spread: 0.1,
  /** Metres by which they pull at most, and which they leave between both. */
  pulls: 4,
  leaves: 2.2,
  /** Seconds for which whoever they caught cannot move, and cannot run after that. */
  holds: 0.7,
  slow: 1.5,
  /** Seconds for which the ghost is slower when it has thrown them. */
  slowsGhost: 0.7,
  /** Milliseconds until the next throw if they hit nobody and no door. */
  missPause: 5000,
} as const;

/** How far away a door can be closed, in metres, and how far beside the way that the ghost looks, in radians. */
export const DOOR_REACH = 16;
export const DOOR_ASIDE = 0.9;

/**
 * A lift needs so many milliseconds to come, and so many until it leaves with everybody who stands in front of it, so many metres from
 * its door. They get in at the end of that, see `boards` in `DOING_MS`. Until then, they can still walk away.
 */
export const LIFT = { comes: 5000, leaves: 3000, reach: 1.6 } as const;

interface Place {
  x: number;
  y: number;
  z: number;
}

/** Whether cables that the ghost throws hit somebody, apart from walls and others on their way. A `yaw` of 0 is towards -z. */
export function isInCables({ yaw, ...ghost }: Place & { yaw: number }, other: Place): boolean {
  const [x, z] = [other.x - ghost.x, other.z - ghost.z];
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const along = -x * sin - z * cos;
  if (along < 0 || along > CABLES.reach || Math.abs(other.y - ghost.y) > CABLES.height) return false;
  return Math.abs(x * cos - z * sin) < CABLES.aside + along * CABLES.spread;
}
