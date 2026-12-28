import { type Fire, isOfUse } from "../items";
import { FINALE_GAIT, GHOST_GAIT, type Gait, SURVIVOR_GAIT } from "../movement";
import { type Part, RACKS_NEEDED } from "../repair";
import type { MatchState, PlayerState, RackState } from "./schema";

// What the state of a match means for the people in it, and how it changes the way they move. The server and the page both ask
// here, so that they agree.

export const gaitOf = (state: MatchState, { role }: PlayerState): Gait => (role !== "ghost" ? SURVIVOR_GAIT : isFinale(state) ? FINALE_GAIT : GHOST_GAIT);

/** The fires that a player cannot walk through. */
export const firesFor = ({ fires }: MatchState, { role }: PlayerState): Iterable<Fire> => (role === "ghost" ? fires.values() : []);

/** Whether something keeps a player where they are, apart from what they do with their own hands. */
export const isHeld = (state: MatchState, { role, life }: PlayerState): boolean =>
  state.phase === "intro" || life !== "up" || (role === "ghost" && state.screen !== "");

/** Whether somebody has their hands full with a box, a rack, a friend, a meal or a door. They cannot walk or do anything else then. */
export const isBusy = ({ searching, helping, repairing, doing }: PlayerState): boolean => searching !== "" || helping !== "" || repairing !== "" || doing !== "";

/** Whether somebody can use what they carry. */
export const canUse = (state: MatchState, player: PlayerState): boolean =>
  player.role === "survivor" && player.item !== "" && !isHeld(state, player) && !isBusy(player) && player.stun === 0 && isOfUse(player.item, player.health);

/** Everybody who pushes a player aside. Those who lie on the floor or are under it do not, and nobody is pushed away from what they work on. */
export const inTheWayOf = (state: MatchState, player: PlayerState): PlayerState[] =>
  isBusy(player) ? [] : [...state.players.values()].filter((other) => other !== player && !isHeld(state, other));

/** How many racks run again. */
export const runningRacks = ({ racks }: MatchState): number => [...racks.values()].filter(({ needs }) => needs === "nothing").length;

/** Enough of them run: the lights are red, the ways out are open, and the ghost is faster. */
export const isFinale = (state: MatchState): boolean => state.phase === "playing" && runningRacks(state) >= RACKS_NEEDED;

/** Whether nobody has this place at a rack, see `placesAtRack`. Parts only go in from the first one. */
export const isPlaceFree = ({ players, racks }: MatchState, rackId: string, place: number): boolean =>
  (place === 0 || racks.get(rackId)?.needs === "repair") && ![...players.values()].some((other) => other.repairing === rackId && other.place === place);

/** The part that somebody has to bring before they can go on with a rack, or nothing. */
export const missingPart = ({ needs }: RackState, player: PlayerState): Part | undefined =>
  needs !== "repair" && needs !== "nothing" && !player[needs] ? needs : undefined;
