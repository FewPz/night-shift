import { GHOST_GAIT, type Gait, SURVIVOR_GAIT } from "../movement";
import type { MatchState, PlayerState } from "./schema";

// How the state of a match changes the way people move. The server and the page both ask here, so that they agree.

export const gaitOf = ({ role }: PlayerState): Gait => (role === "ghost" ? GHOST_GAIT : SURVIVOR_GAIT);

/** Whether something keeps a player where they are, apart from what they do with their own hands. */
export const isHeld = (state: MatchState, { role, life }: PlayerState): boolean =>
  state.phase === "intro" || life !== "up" || (role === "ghost" && state.screen !== "");

/** Everybody who stands in the way of a player. Nobody stumbles over those who lie on the floor, or are under it. */
export const inTheWayOf = (state: MatchState, player: PlayerState): PlayerState[] =>
  [...state.players.values()].filter((other) => other !== player && !isHeld(state, other));
