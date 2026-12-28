import type { Life } from "./fight";
import type { Role } from "./role";

/** Why a match is over. */
export type MatchEnd = "ghost-left" | "ghost-beaten" | "escaped" | "all-dead" | "time-up";

/** Getting out is worth a little, and it is certain. Defeating the ghost is worth a lot. The ghost gets something for everybody who died. */
export const SCORES = { escape: 200, victory: 1000, kill: 300 } as const;

/** Somebody at the end of a match, before everybody gets up again. */
export interface Fate {
  role: Role;
  life: Life;
}

/** What somebody has earned in a match, with `all` who were in it. Whoever fled before the ghost was beaten had no part in that. */
export function scoreOf({ role, life }: Fate, end: MatchEnd, all: readonly Fate[]): number {
  if (end === "ghost-left") return 0;
  if (role === "ghost") return SCORES.kill * all.filter((other) => other.role === "survivor" && other.life === "dead").length;
  if (life === "escaped") return SCORES.escape;
  return end === "ghost-beaten" && life !== "dead" ? SCORES.victory : 0;
}
