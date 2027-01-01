import { type Fire, isBehindFire, isOfUse, isWeapon } from "../items";
import { isAtGate } from "../map/gates";
import { isAtScreen, type Screen } from "../map/screens";
import { FINALE_GAIT, GHOST_GAIT, type Gait, LUNGS_GAIT, type MovementWorld, SURVIVOR_GAIT, type Vec3 } from "../movement";
import { type Part, RACKS_NEEDED } from "../repair";
import type { MatchState, PlayerState, RackState } from "./schema";

// What the state of a match means for the people in it, and how it changes the way they move. The server and the page both ask
// here, so that they agree.

/** Where a blow starts, and where it hits, in metres above the feet. */
export const [SHOULDER, CHEST] = [1.35, 0.95];

export const gaitOf = (state: MatchState, { role, perk }: PlayerState): Gait => (role !== "ghost" ? (perk === "lungs" ? LUNGS_GAIT : SURVIVOR_GAIT) : isFinale(state) ? FINALE_GAIT : GHOST_GAIT);

/** The fires that a player cannot walk through. */
export const firesFor = ({ fires }: MatchState, { role }: PlayerState): Iterable<Fire> => (role === "ghost" ? fires.values() : []);

/** Whether something keeps a player where they are, apart from what they do with their own hands. */
export const isHeld = (state: MatchState, { role, life, hidden, health }: PlayerState): boolean =>
  state.phase !== "playing" || life !== "up" || hidden || (role === "ghost" && (state.screen !== "" || health === 0));

/** Whether somebody has their hands full with a box, a rack, a meal, a door or a closet, or as the ghost with a victim. They cannot walk or do anything else then. */
export const isBusy = ({ searching, victim, repairing, doing }: PlayerState): boolean => searching !== "" || victim !== "" || repairing !== "" || doing !== "";

/** Whether nothing solid is between a player and somebody who is there. The ghost does not reach through a fire either. */
export const isOpenTo = ({ fires }: MatchState, world: Pick<MovementWorld, "isOpen">, from: Vec3 & Pick<PlayerState, "role">, at: Vec3): boolean =>
  !(from.role === "ghost" && [...fires.values()].some((fire) => isBehindFire(fire, from, at))) &&
  world.isOpen({ x: from.x, y: from.y + SHOULDER, z: from.z }, { x: at.x, y: at.y + CHEST, z: at.z });

/** Whether somebody can use what they carry. After a blow their arm has to rest, whatever they carry by then. Whoever holds a card has no hand for it. */
export const canUse = (state: MatchState, player: PlayerState): boolean =>
  player.role === "survivor" && player.item !== "" && player.card === "" && !isHeld(state, player) && !isBusy(player) && player.stun === 0 && isOfUse(player.item, player.health) &&
  (player.rest === 0 || !isWeapon(player.item));

/** Everybody who pushes a player aside. Those who are dead, under the floor or in a closet neither push nor are pushed, and nobody is pushed away from what they work on. */
export const inTheWayOf = (state: MatchState, player: PlayerState): PlayerState[] =>
  isBusy(player) || isHeld(state, player) ? [] : [...state.players.values()].filter((other) => other !== player && !isHeld(state, other));

/** How many racks run again. */
export const runningRacks = ({ racks }: MatchState): number => [...racks.values()].filter(({ needs }) => needs === "nothing").length;

/** Enough of them run: the lights are red, the ways out are open, and the ghost is faster. */
export const isFinale = (state: MatchState): boolean => state.phase === "playing" && runningRacks(state) >= RACKS_NEEDED;

/**
 * Only one survivor is left of several, without a card that could bring somebody back, and too few servers run. Some of the ways out
 * open for them. Whether there were several when the match began only the server knows.
 */
export const isLastStand = (state: MatchState): boolean => {
  const people = [...state.players.values()];
  return state.phase === "playing" && !isFinale(state) && state.cards.size === 0 && !people.some(({ victim }) => victim !== "") && people.filter(({ role, life }) => role === "survivor" && life === "up").length === 1;
};

/** Whether nobody is in a closet, or about to get into it or out of it, or opens it. */
export const isClosetFree = ({ players }: MatchState, closetId: string): boolean => ![...players.values()].some(({ closet }) => closet === closetId);

/** Whether nothing is up at a gate, and nobody else is about to put something up there than whoever asks. */
export const isGateFree = ({ players, traps, fires }: MatchState, gate: Vec3 & { id: string }, asks: string): boolean =>
  !traps.has(gate.id) && !fires.has(gate.id) && ![...players].some(([id, other]) => id !== asks && (other.doing === "ties" || other.doing === "lights") && isAtGate(gate, other));

/** The session id of whoever carries the card of somebody, or nothing. */
export const carrierOf = ({ players }: MatchState, ownerId: string): string => [...players].find(([, { card }]) => card === ownerId)?.[0] ?? "";

/** Whether nobody else than whoever asks brings a friend back at a screen. */
export const isScreenFree = ({ players }: MatchState, screen: Screen, asks: string): boolean =>
  ![...players].some(([id, other]) => id !== asks && other.doing === "recovers" && isAtScreen(screen, other));

/** Whether nobody else has this place at a rack, see `placesAtRack`, than whoever asks. Parts only go in from the first one. */
export const isPlaceFree = ({ players, racks }: MatchState, rackId: string, place: number, asks: string): boolean =>
  (place === 0 || racks.get(rackId)?.needs === "repair") && ![...players].some(([id, other]) => id !== asks && other.repairing === rackId && other.place === place);

/** Whether the ghost can undo some of the repair at a rack: it has begun, nobody is there, and somebody has gone on with it since the last time. */
export const canSpoil = (state: MatchState, rackId: string): boolean => {
  const rack = state.racks.get(rackId);
  return rack?.needs === "repair" && rack.done > 0 && !rack.spoiled && runningRacks(state) < RACKS_NEEDED && ![...state.players.values()].some(({ repairing }) => repairing === rackId);
};

/** The part that somebody has to bring before they can go on with a rack, or nothing. */
export const missingPart = ({ needs }: RackState, player: PlayerState): Part | undefined =>
  needs !== "repair" && needs !== "nothing" && !player[needs] ? needs : undefined;
