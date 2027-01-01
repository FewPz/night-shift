import { FULL_HEALTH } from "./fight";

// What comes out of the red boxes. Everybody can carry one of it at a time, apart from the parts for the servers. A weapon can be used
// three times, and everything else once. The server judges what comes of it. The page only shows at once what it can know. Every number is a first guess.

/** The first four hit the ghost, the next two are left on the floor, and the last two are for whoever has them. */
export const ITEMS = ["duster", "keycaps", "keyboard", "mouse", "trap", "firewall", "noodles", "coffee"] as const;
export type Item = (typeof ITEMS)[number];

/** Milliseconds after which a red box is shut again and has something new in it, once it was emptied. Without that, nobody could ever defeat the ghost. */
export const REFILL_MS = 60_000;

export interface Weapon {
  damage: number;
  /** Metres that it reaches, how much higher or lower the ghost may stand, and how far beside the way that they look, in radians. */
  reach: number;
  height: number;
  aside: number;
  /** Milliseconds from the click to the moment when it hits. */
  hits: number;
  /** Seconds after which whoever has used it can strike again, with this weapon or any other one. */
  rests: number;
  /** Whether it is only used up a little by hitting the ghost, and not by missing it. */
  lasts?: boolean;
  /** Seconds for which the ghost cannot move, sees everything blurred, and cannot use its tricks. */
  stuns?: number;
  blurs?: number;
  blocks?: number;
}
export type Thrown = "duster" | "keycaps" | "keyboard" | "mouse";
export const WEAPONS: Readonly<Record<Thrown, Weapon>> = {
  duster: { damage: 15, reach: 3, height: 1.2, aside: 0.6, hits: 200, rests: 10, blurs: 3 },
  keycaps: { damage: 5, reach: 6.5, height: 1.8, aside: 0.35, hits: 330, rests: 12, blocks: 5 },
  keyboard: { damage: 10, reach: 2.3, height: 1.2, aside: 0.95, hits: 300, rests: 8, lasts: true, stuns: 1.5 },
  mouse: { damage: 20, reach: 3, height: 1.2, aside: 0.85, hits: 330, rests: 6, lasts: true },
};
export const isWeapon = (item: Item): item is Thrown => item in WEAPONS;
/** How often a weapon can be used that comes out of a box. */
export const WEAPON_USES = 3;
/** The same of any item. */
export const usesOf = (item: Item): number => (isWeapon(item) ? WEAPON_USES : 1);

/** What somebody puts up in a doorway against the ghost. It only goes up at a gate, see `Gate`, and survivors walk through it. */
export type Barrier = "trap" | "firewall";
export const isBarrier = (item: Item): item is Barrier => item === "trap" || item === "firewall";
/** A cable with white thread around it, from post to post. The ghost breaks it when it walks into it. */
export const TRAP = {
  damage: 100, stuns: 2,
  /** Milliseconds for which it waits, metres from it at which it catches the ghost, and seconds for which everybody sees where that is afterwards. */
  lasts: 120_000, reach: 0.35, shows: 8,
} as const;
/** A wall of fire that fills a doorway for so many milliseconds. Only the ghost cannot pass. */
export const FIREWALL = {
  lasts: 3000,
  /** Metres. */
  thick: 0.3, high: 2.4,
} as const;
export const NOODLES = { health: 50 } as const;
/** Breath for running, from 0 to 1, and seconds for which somebody runs faster and loses none of it. */
export const COFFEE = { stamina: 0.8, hastens: 2 } as const;

/** What somebody stands still for: they eat, tie a cable to the posts of a gate or light a fire there, push a way out of the building open, get into a closet or out of it, open one as the ghost, undo some of a repair as the ghost, get into a lift or out of it, bring a friend back at a screen, or come out of one like that. */
export type Doing = "" | "eats" | "ties" | "lights" | "escapes" | "hides" | "leaves" | "opens" | "spoils" | "boards" | "alights" | "recovers" | "returns";
export const DOING_MS: Readonly<Record<Exclude<Doing, "">, number>> = { eats: 3000, ties: 3000, lights: 1000, escapes: 3000, hides: 1000, leaves: 700, opens: 1200, spoils: 2000, boards: 1200, alights: 1000, recovers: 8000, returns: 3200 };

/** With none, one, two or three servers running, the ghost only takes so much of a damage. */
export const DAMAGE_SHARE = [0.01, 0.1, 0.5, 1] as const;
/** What is left of a damage. It is never nothing, so that everybody sees that they have hit. */
export function damageTo(damage: number, running: number): number {
  return Math.max(1, Math.round(damage * DAMAGE_SHARE[Math.min(running, DAMAGE_SHARE.length - 1)]!));
}

/** Whether it would do anything for somebody with so much health. */
export const isOfUse = (item: Item, health: number): boolean => item !== "noodles" || health < FULL_HEALTH.survivor;

/** What fills a doorway, such as a wall of fire: its middle on the floor, which way it goes, as a vector of length 1, and how far it goes to each side. */
export interface Fire {
  x: number;
  y: number;
  z: number;
  alongX: number;
  alongZ: number;
  half: number;
}

/** Whether a fire is between two places. */
export function isBehindFire({ x, y, z, alongX, alongZ, half }: Fire, from: Place, to: Place): boolean {
  const across = (at: Place) => (at.x - x) * -alongZ + (at.z - z) * alongX;
  const [a, b] = [across(from), across(to)];
  if (a * b > 0 || Math.abs(from.y - y) > FIREWALL.high) return false;
  const share = a === b ? 0 : a / (a - b);
  const [atX, atZ] = [from.x + (to.x - from.x) * share - x, from.z + (to.z - from.z) * share - z];
  return Math.abs(atX * alongX + atZ * alongZ) <= half;
}

interface Place {
  x: number;
  y: number;
  z: number;
}
