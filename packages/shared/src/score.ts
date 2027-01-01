import type { Life } from "./fight";
import type { Role } from "./role";

/** Why a match is over. After `ghost-left` it was cancelled, and counts for nobody. */
export const MATCH_ENDS = ["ghost-left", "ghost-beaten", "escaped", "all-dead", "time-up"] as const;
export type MatchEnd = (typeof MATCH_ENDS)[number];

/** Getting out is worth a little, and it is certain. Defeating the ghost is worth a lot. The ghost gets something for everybody whom it has killed, also if a friend brings them back. */
export const SCORES = { escape: 200, victory: 1000, kill: 300 } as const;

/** Somebody at the end of a match, before everybody gets up again. */
export interface Fate {
  role: Role;
  life: Life;
  /** They have died once before, and were brought back. */
  returned?: boolean;
}

/** What somebody has earned in a match, with `all` who were in it. Whoever fled before the ghost was beaten had no part in that. */
export function scoreOf({ role, life }: Fate, end: MatchEnd, all: readonly Fate[]): number {
  if (end === "ghost-left") return 0;
  if (role === "ghost") return SCORES.kill * all.filter((other) => other.role === "survivor").reduce((sum, other) => sum + Number(other.life === "dead") + Number(other.returned ?? false), 0);
  if (life === "escaped") return SCORES.escape;
  return end === "ghost-beaten" && life !== "dead" ? SCORES.victory : 0;
}

/** How a match was, as the game server tells the api. Pages get a `MatchResult`, which has names and sessions instead of player ids. */
export interface MatchRecord {
  /** Every match has its own, so the api counts it once, however often it hears of it. */
  matchId: string;
  end: MatchEnd;
  /** Milliseconds since the epoch. */
  beganAt: number;
  endedAt: number;
  /** Everybody who was in it when it began, also those who have left. */
  players: readonly (Fate & { playerId: string; score: number })[];
}
