import type { Life } from "../fight";
import type { Item } from "../items";
import type { Look } from "../look";
import type { Perk } from "../perks";
import type { Role } from "../role";
import type { MatchEnd, Parts } from "../score";
import type { SearchKey } from "../search";
import type { Trick } from "../tricks";

export const MATCH_ROOM = "match";

/** Reasons for refusing a join. Kept clear of Colyseus' own codes, which are 520-526. */
export const JoinError = {
  InvalidToken: 4401,
  AlreadyInRoom: 4409,
  /** Only in a public room: all places are taken or kept for somebody, or its match has begun. */
  NoPlace: 4410,
} as const;

/** Why the server ends the connection of somebody who was in a room. */
export const LeaveCode = {
  /** They were not ready when the time of a public room was up. */
  NotReady: 4420,
} as const;

/** Wishes, not credentials: the server validates them and decides who gets the ghost slot. */
export interface JoinOptions {
  preferredRole?: Role;
  look?: Look;
  perk?: Perk;
}

/** Client-to-server messages other than movement input. */
export const ClientMessage = {
  SetRole: "set-role",
  /** Chooses the `Perk` for the next match. */
  SetPerk: "set-perk",
  /** Kneels down at the box with this id. */
  Search: "search",
  SearchPress: "search-press",
  /** With `true` if a check is on the screen of the player. */
  StopSearch: "stop-search",
  /** Picks up the thing with this id. */
  Take: "take",
  /** Picks up the card of the player with this session id, who has died. */
  TakeCard: "take-card",
  /** Brings the one whose card they carry back, at the screen that they stand at. */
  Recover: "recover",
  /** Lays down the card, the item that they carry, or one of the parts. */
  Drop: "drop",
  /** A `UseWish`: uses the item that they carry. */
  Use: "use",
  /** Pushes the way out open that they stand at. */
  Escape: "escape",
  /** Gets into the closet with this id, or opens it as the ghost. */
  UseCloset: "use-closet",
  /** Undoes some of the repair at the rack with this id, from the ghost. */
  Spoil: "spoil",
  /** Does not want to eat, to push, to bring somebody back or to get into something any more, or comes out of a closet. */
  StopDoing: "stop-doing",
  /** A `RepairWish`. */
  Repair: "repair",
  RepairPress: "repair-press",
  /** With `true` if a command is on the screen of the player. */
  StopRepair: "stop-repair",
  /** With `true` if the player is ready for the next match. It begins when everybody is. */
  Ready: "ready",
  /** The page shows the line-up, and nothing in front of it. In a public room the time to get ready begins then. */
  Arrived: "arrived",
  /** An `AttackWish`, from the ghost. */
  Attack: "attack",
  /** Calls the lift that the player stands in front of, or leaves with it if it is there. */
  UseLift: "use-lift",
  /** A `TrickWish`, from the ghost. */
  Trick: "trick",
  /** A `PinWish`, from a survivor. */
  Pin: "pin",
  /** How many milliseconds a message of this page needs to the server and back, for `signalOf`. */
  Ping: "ping",
  /** A number that comes back as an `Answer` after the next state, in which everything can be seen that was sent before. */
  Ask: "ask",
} as const;

/** How well somebody is connected, from 1 to 3. Everybody sees it next to their picture. */
export const signalOf = (ping: number): number => (ping < 80 ? 3 : ping < 160 ? 2 : 1);

export interface AttackWish {
  /** By how many milliseconds the others were late on the screen of the ghost. Only so much of it is believed. */
  delay: number;
}

export interface UseWish {
  /** Where they look, in radians, and by how many milliseconds the ghost was late on their screen. */
  yaw: number;
  delay: number;
}

export interface TrickWish {
  trick: Trick;
  /** Where the ghost looks, for the cables, and by how many milliseconds the others were late on its screen. */
  yaw?: number;
  delay?: number;
  /** The id of the screen that it wants to come out of. */
  screen?: string;
}

/** Pins what the player looks at for their friends, or takes the pin away from it. */
export interface PinWish {
  /** Where their camera is, and which way it looks, in radians. The server does not believe that it is far away from them. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** By how many milliseconds the ghost was late on their screen. */
  delay: number;
}

/** Tells the ghost in how many milliseconds a trick can be used again. */
export interface TrickPause {
  trick: Trick;
  left: number;
  /** Nothing was there that it could be used on. */
  failed?: boolean;
}

/** Where the cables of the ghost fly to, in metres on the map, and the session id of whom they caught, or nothing. */
export interface CableThrow {
  x: number;
  y: number;
  z: number;
  caught: string;
}

/** Somebody uses an item, and which way they look. Whether it hits is seen on the ghost. */
export interface ItemUse {
  by: string;
  item: Item;
  yaw: number;
}

/** How a match was for everybody who was in it until the end. */
export interface MatchResult {
  end: MatchEnd;
  /** `score` is the sum of the `parts`. */
  players: readonly { id: string; name: string; role: Role; life: Life; score: number; parts: Parts }[];
  /** The clothes of whoever got out last, or of whom the ghost killed last if nobody did. The scene after the match shows them. */
  last?: Look;
}

export interface SearchPress {
  key: SearchKey;
  /** Milliseconds since the check began on the screen of the player. The server only allows for some delay. */
  at: number;
}

/** Begins to work on a rack, with whatever it needs next. */
export interface RepairWish {
  rack: string;
  /** Which of the places at it, counted from 0 on as in `placesAtRack`. */
  place: number;
  /** Arrows instead of letters. */
  easy: boolean;
}

export interface RepairPress {
  /** A letter from a to z, or an arrow. */
  key: string;
  /** Milliseconds since the command appeared on the screen of the player. The server only allows for some delay. */
  at: number;
}

/** Somebody missed a command, or the ghost has undone some of a repair: at which rack, and the session id of whoever it was. */
export interface RackSpark {
  rack: string;
  by: string;
}

export const ServerMessage = {
  /** A `SearchCheck`, for the player who searches. */
  SearchCheck: "search-check",
  /** The id of a box whose lid has slipped out of somebody's hands. Everybody hears it, and the ghost knows where it was. */
  BoxSlammed: "box-slammed",
  /** The id of a closet that somebody has been in for a long time. Everybody hears it, and the ghost knows where it was. */
  ClosetCreaked: "closet-creaked",
  /** The id of a screen where somebody begins to bring a friend back. Everybody hears it, and the ghost knows where it was. */
  RecoveryBegun: "recovery-begun",
  /** A `RepairCommand`, for the player who repairs. */
  RepairCommand: "repair-command",
  /** A `RackSpark`. Everybody hears it, and the ghost knows where it was. */
  RackSparked: "rack-sparked",
  /** A `TrickPause`, for the ghost. */
  TrickPause: "trick-pause",
  /** A `CableThrow`, for everybody. */
  Cables: "cables",
  /** Every `Pin` that there is, whenever something about them changes. Only survivors get it, and the ghost does not even get to know that there are any. */
  Pins: "pins",
  /** An `ItemUse`, for everybody. */
  ItemUsed: "item-used",
  /** The number of an `Ask`, for whoever has asked. */
  Answer: "answer",
  /** The ids of the ways out that are open for the last survivor, and nothing once they are not. Only survivors get it, so the page of the ghost cannot know them. */
  WaysOut: "ways-out",
  /** A `MatchResult`, for everybody. */
  MatchOver: "match-over",
} as const;
