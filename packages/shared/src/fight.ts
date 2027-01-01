import type { Role } from "./role";

// How the ghost sees, hurts and kills survivors. The server judges all of it. The page only shows
// at once what it can know. Every number is a first guess until enough matches were played.

/** `dead` and `escaped`: out of this match, and only watching, unless a friend brings them back from the dead. */
export const LIVES = ["up", "dead", "escaped"] as const;
export type Life = (typeof LIVES)[number];
/** What matches that are over can tell of somebody. Before the last blow killed at once, one could end while they lay on the floor. */
export const KEPT_LIVES = [...LIVES, "down"] as const;
export type KeptLife = (typeof KEPT_LIVES)[number];

export const FULL_HEALTH: Readonly<Record<Role, number>> = { survivor: 100, ghost: 300 };

export const ATTACK = {
  /** Four blows kill a survivor. */
  damage: 25,
  /** Milliseconds from the key to the moment when the blade hits, and to the next attack. */
  hits: 470,
  pause: 1800,
  /** Metres between the middles of both, and how much higher or lower the other one may stand. */
  reach: 2,
  height: 1.2,
  /** How far beside the way that the ghost faces, in radians. */
  aside: 0.95,
  /** Seconds for which the ghost is slower afterwards. After a hit it is longer, so that nobody is hit twice in a row. */
  slowAfterHit: 1.8,
  slowAfterMiss: 0.7,
  /**
   * After a blow that hits, the ghost wipes its blade for so many milliseconds, unless it kills them. It
   * can go wherever it wants meanwhile, but its hands are not free: no blow, no trick, no closet.
   */
  wipes: 2500,
} as const;
/** Whom a blow hits and does not kill gets a fright: seconds for which they run as fast as after a coffee, and breath for it, from 0 to 1. */
export const FRIGHT = { hastens: 2, stamina: 0.4 } as const;
/** Milliseconds that the ghost needs to fall and to be gone once it has no health left. The match is over after that, and nothing else counts any more. */
export const GHOST_FALLS_MS = 2600;

/** How much somebody bleeds, from 0 to 1, once so much of their health is `lost`. Two blows draw no blood, and the third one does. */
export const bloodOf = (lost: number): number => (lost > 0.5 ? lost : 0);

/** The ghost aims at what its screen shows, which is late. So many milliseconds of that are believed. */
export const MOST_ATTACK_DELAY_MS = 350;

/**
 * With its last blow the ghost kills whoever it hits, and nothing stops that any more: it pulls them in front of it, so many metres
 * away, and has them there after `takes` milliseconds. The last stab is `hits` milliseconds after that, and leaves their card behind.
 * The ghost has its hands free after `ms`, counted from the blow.
 */
export const KILL = { far: 0.75, takes: 600, hits: 1900, ms: 3800 } as const;

/** Milliseconds after a stun is over in which the ghost cannot be stunned again. */
export const STUN_REST_MS = 8000;

interface Place {
  x: number;
  y: number;
  z: number;
}

/** Whether a blow lands, apart from walls. `yaw` is where whoever strikes faces: 0 is towards -z. */
export function isInBlow(from: Place & { yaw: number }, other: Place, { reach, height, aside }: Record<"reach" | "height" | "aside", number> = ATTACK): boolean {
  const [x, z] = [other.x - from.x, other.z - from.z];
  const far = Math.hypot(x, z);
  if (far > reach || Math.abs(other.y - from.y) > height) return false;
  // Whoever is that close cannot be missed.
  if (far < 0.5) return true;
  return (-x * Math.sin(from.yaw) - z * Math.cos(from.yaw)) / far > Math.cos(aside);
}

/** The ghost sees whoever is so near in metres and so little beside the way that it looks, in radians. Next to it everybody is on its screen. */
export const SIGHT = { far: 30, height: 3, aside: 0.8, near: 2 } as const;

/** Whether somebody is where the ghost looks, apart from what is in between. */
export function isInSight({ yaw, ...ghost }: Place & { yaw: number }, other: Place): boolean {
  const [x, z] = [other.x - ghost.x, other.z - ghost.z];
  const far = Math.hypot(x, z);
  if (far > SIGHT.far || Math.abs(other.y - ghost.y) > SIGHT.height) return false;
  return far < SIGHT.near || (-x * Math.sin(yaw) - z * Math.cos(yaw)) / far > Math.cos(SIGHT.aside);
}
