import type { Role } from "../role";

export const MATCH_ROOM = "match";

/** Reasons for refusing a join. Kept clear of Colyseus' own codes, which are 520-526. */
export const JoinError = {
  InvalidToken: 4401,
  AlreadyInRoom: 4409,
} as const;

/** Not a credential, only a wish: the server decides who gets the ghost slot. */
export interface JoinOptions {
  preferredRole?: Role;
}

/** Client-to-server messages other than movement input. */
export const ClientMessage = { SetRole: "set-role" } as const;
