import type { Role } from "./role";

// How the ghost sees and hurts survivors, and how they help each other up again. The server judges all of it. The page only shows
// at once what it can know. Every number is a first guess until enough matches were played.

/** `down`: on the floor until somebody helps. `dead` and `escaped`: out of this match, and only watching. */
export const LIVES = ["up", "down", "dead", "escaped"] as const;
export type Life = (typeof LIVES)[number];

export const FULL_HEALTH: Readonly<Record<Role, number>> = { survivor: 100, ghost: 300 };

export const ATTACK = {
  /** Four blows bring a survivor down. */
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
   * After a blow that hits, the ghost wipes its blade for so many milliseconds, unless it gets hold of whom it has brought down. It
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

/** Milliseconds after which somebody on the floor dies. It stands still while somebody helps. */
export const BLEED_OUT_MS = 45_000;
/** They have at most so many once nobody is left who could help. In these the ghost can still come to them. */
export const LAST_BREATH_MS = 10_000;
export const REVIVE = { ms: 5000, reach: 1.4, height: 1, health: 50 } as const;
/**
 * Whoever its last blow brings down, the ghost holds on their knees in front of it, so many metres away. It has them after `takes`
 * milliseconds, and lets go by itself after `lasts`. Then they fall so many metres further away. Whoever lies there already it lifts
 * up again, from as far away as a friend could help them.
 */
export const GRIP = { far: 0.75, takes: 600, lasts: 3500, falls: 0.55 } as const;
/** Whom it holds it can kill: milliseconds until the last stab, and until it has its hands free. */
export const KILL = { hits: 1900, ms: 3800 } as const;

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

export function canReach(helper: Place, other: Place): boolean {
  return Math.hypot(other.x - helper.x, other.z - helper.z) < REVIVE.reach && Math.abs(other.y - helper.y) < REVIVE.height;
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
