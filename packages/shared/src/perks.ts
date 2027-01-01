import { type Doing, DOING_MS } from "./items";
import { RECOVERY } from "./recovery";
import { COMMAND_LOSS } from "./repair";

// What a survivor is good at. Everybody chooses one before a match, and several can choose the same. It works by itself. The server
// keeps it and judges by it, and the page only shows it. The breath of whoever runs is part of the movement, see `gaitOf`. Every
// number is a first guess.

/** Quick hands at a box, lungs of iron, first aid, and an administrator at the servers. */
export const PERKS = ["hands", "lungs", "aid", "admin"] as const;
export type Perk = (typeof PERKS)[number];

export function isPerk(value: unknown): value is Perk {
  return PERKS.some((perk) => perk === value);
}

export const PERK = {
  /** How many times faster a box opens. The checks on the way are as long as for everybody. */
  hands: { searches: 1.2 },
  /** Seconds that they can run at a stretch. */
  lungs: { runs: 10 },
  /** Milliseconds until a friend is back at a screen, and the health that they have then. */
  aid: { ms: 6000, health: 65 },
  /** How many times faster a server is repaired, apart from plugging in, and which share of the usual loss a missed command costs. */
  admin: { repairs: 1.15, loses: 0.5 },
} as const;

/** Nothing stands for whoever has not chosen. */
export type Chosen = Perk | "";

/** How many milliseconds of work somebody does in one, at a box and at a server. */
export const searchPace = (perk: Chosen): number => (perk === "hands" ? PERK.hands.searches : 1);
export const repairPace = (perk: Chosen): number => (perk === "admin" ? PERK.admin.repairs : 1);
/** The share of a repair that a missed command costs them. */
export const lossOf = (perk: Chosen): number => COMMAND_LOSS * (perk === "admin" ? PERK.admin.loses : 1);
/** How somebody brings a friend back. */
export const recoveryOf = (perk: Chosen): { ms: number; health: number } => (perk === "aid" ? PERK.aid : { ms: DOING_MS.recovers, health: RECOVERY.health });
/** Milliseconds for which somebody stands still for something. */
export const msOf = (doing: Exclude<Doing, "">, perk: Chosen): number => (doing === "recovers" ? recoveryOf(perk).ms : DOING_MS[doing]);
