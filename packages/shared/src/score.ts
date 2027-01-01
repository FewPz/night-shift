import type { Life } from "./fight";
import type { Role } from "./role";

// What a match is worth. Each side has four kinds of score, and nobody gets more than 100 in one of them, so that doing one thing
// all night is worth less than doing a little of everything. Whoever loses keeps what they have done. Every number is a first guess.

/** Why a match is over. After `ghost-left` it was cancelled, and counts for nobody. */
export const MATCH_ENDS = ["ghost-left", "ghost-beaten", "escaped", "all-dead", "time-up"] as const;
export type MatchEnd = (typeof MATCH_ENDS)[number];

/** The kinds of each side, in the order in which they are kept. */
export const KINDS = {
  survivor: ["work", "delay", "items", "team"],
  ghost: ["hunt", "punish", "rampage", "hinder"],
} as const satisfies Record<Role, readonly string[]>;
export type Kind = (typeof KINDS)[Role][number];
/** The most that one kind can be worth. */
export const MOST_OF_A_KIND = 100;
/** How much somebody has of each kind of their side. */
export type Parts = readonly [number, number, number, number];
export const NO_PARTS: Parts = [0, 0, 0, 0];

/** What earns something, how much, and of which kind. Nothing of it can be had again and again without a risk or a wait. */
export const SCORES = {
  /** A USB drive or a LAN cable is in a rack. Every rack takes one of each. */
  plugs: { kind: "work", points: 10 },
  /** A whole repair. Everybody gets the share that they have done themselves, and never more than this for one rack. What they lose with a missed command is gone here as well, and what the ghost undoes is not. */
  repairs: { kind: "work", points: 40 },
  escapes: { kind: "work", points: 30 },
  /** The ghost is beaten, for everybody who is still in the building and alive. */
  wins: { kind: "work", points: 50 },
  /** A second in which the ghost chases them. It chases one at a time: the nearest of those whom it sees, as far as its blood seek reaches. */
  delays: { kind: "delay", points: 1 },
  /** A box is open. A red one counts again once it was filled again. */
  opens: { kind: "items", points: 5 },
  /** Something that they have sprayed, thrown or struck with has hit the ghost. */
  strikes: { kind: "items", points: 10 },
  /** The ghost has walked into their cable. */
  traps: { kind: "items", points: 30 },
  /** The ghost stands before their wall of fire, see `FIRE_STOPS`. Once for every fire. */
  fires: { kind: "items", points: 15 },
  recovers: { kind: "team", points: 50 },
  /** They are the first who has picked up this card. */
  cards: { kind: "team", points: 10 },
  /** They have repaired a rack at the same time as a friend, for `TOGETHER_MS` in all. Once for every rack. */
  together: { kind: "team", points: 15 },
  /** They have hit the ghost while it chased a friend, or up to `GUARDS_MS` after that, because whoever comes near is soon the nearest one themselves. */
  guards: { kind: "team", points: 15 },

  // A good night of the ghost is about 60 to 80 of each kind: it sees somebody for 120 s and hits 14 times, kills three, catches
  // somebody three times with its cables and pulls one out of a closet, with one blackout and one dive that find somebody, and undoes
  // three or four repairs.
  /** A second in which it chases somebody, see `delays`. That is worth little, because every blow takes a chase. */
  chases: { kind: "hunt", points: 1 / 6 },
  /** A blow that hits somebody, also the last one. */
  blows: { kind: "hunt", points: 4 },
  /** Somebody is dead, also if a friend brings them back. Whoever leaves the match alive has given up, and counts as well. */
  kills: { kind: "punish", points: 25 },
  pullOuts: { kind: "rampage", points: 20 },
  /** Its cables have caught somebody. */
  catches: { kind: "rampage", points: 12 },
  /** It has cut the power of a room with somebody in it. */
  darkens: { kind: "rampage", points: 8 },
  /** It has come out of the floor near somebody, see `DIVE_FINDS`. */
  dives: { kind: "rampage", points: 8 },
  /** It has undone some of a repair. `canSpoil` says how often that works. */
  spoils: { kind: "hinder", points: 20 },
} as const satisfies Record<string, { kind: Kind; points: number }>;
export type Deed = keyof typeof SCORES;

/** Milliseconds for which two people have to work side by side on a rack until it counts as done together. */
export const TOGETHER_MS = 5000;
export const GUARDS_MS = 3000;
/** Metres between the ghost and a wall of fire at which it is held up by that. */
export const FIRE_STOPS = 1;
/** Metres from a screen, on its floor, within which somebody is who has to run when the ghost comes out there. */
export const DIVE_FINDS = 12;

/** What somebody gets for all that they have done: how often, or how much of it. */
export function partsOf(role: Role, done: ReadonlyMap<Deed, number>): Parts {
  const [a, b, c, d] = KINDS[role].map((kind) => {
    const sum = [...done].reduce((all, [deed, times]) => all + (SCORES[deed].kind === kind ? SCORES[deed].points * times : 0), 0);
    return Math.max(0, Math.min(MOST_OF_A_KIND, Math.round(sum)));
  });
  return [a!, b!, c!, d!];
}

export const sumOf = (parts: Parts): number => parts.reduce((sum, part) => sum + part, 0);

/** Somebody at the end of a match, before everybody gets up again. */
export interface Fate {
  role: Role;
  life: Life;
}

/** Whether the match has ended well for somebody. Whoever fled before the ghost was beaten had no part in that, but is free. The ghost is content with anybody whom it has killed. */
export function hasWon({ role, life, parts }: Fate & { parts: Parts }, end: MatchEnd): boolean {
  if (end === "ghost-left") return false;
  if (role === "ghost") return parts[KINDS.ghost.indexOf("punish")]! > 0;
  return life === "escaped" || (end === "ghost-beaten" && life === "up");
}

/** How a match was, as the game server tells the api. Pages get a `MatchResult`, which has names and sessions instead of player ids. */
export interface MatchRecord {
  /** Every match has its own, so the api counts it once, however often it hears of it. */
  matchId: string;
  end: MatchEnd;
  /** Milliseconds since the epoch. */
  beganAt: number;
  endedAt: number;
  /** Everybody who was in it when it began, also those who have left. `score` is the sum of the `parts`, and only a ghost has `kills`. */
  players: readonly (Fate & { playerId: string; score: number; parts: Parts; kills?: number })[];
}
