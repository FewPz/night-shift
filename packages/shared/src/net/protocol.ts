import type { Look } from "../look";
import type { Role } from "../role";
import type { SearchKey } from "../search";

export const MATCH_ROOM = "match";

/** Reasons for refusing a join. Kept clear of Colyseus' own codes, which are 520-526. */
export const JoinError = {
  InvalidToken: 4401,
  AlreadyInRoom: 4409,
} as const;

/** Wishes, not credentials: the server validates them and decides who gets the ghost slot. */
export interface JoinOptions {
  preferredRole?: Role;
  look?: Look;
}

/** Client-to-server messages other than movement input. */
export const ClientMessage = {
  SetRole: "set-role",
  /** Kneels down at the box with this id. */
  Search: "search",
  SearchPress: "search-press",
  /** With `true` if a check is on the screen of the player. */
  StopSearch: "stop-search",
} as const;

export interface SearchPress {
  key: SearchKey;
  /** Milliseconds since the check began on the screen of the player. The server only allows for some delay. */
  at: number;
}

export const ServerMessage = {
  /** A `SearchCheck`, for the player who searches. */
  SearchCheck: "search-check",
  /** The id of a box whose lid has slipped out of somebody's hands. Everybody hears it, and the ghost knows where it was. */
  BoxSlammed: "box-slammed",
} as const;
