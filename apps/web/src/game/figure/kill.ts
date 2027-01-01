import { KILL } from "@night-shift/shared";

// How the ghost strikes, holds somebody in front of it, and kills them. Both bodies and the camera go by the same clock.

/**
 * One of the three ways in which the ghost strikes: down across its body, back again, and straight down. It also kills in one of
 * three ways: three stabs, one stab for whom it lifts off the floor, and one for whom it presses onto it.
 */
export type Way = 0 | 1 | 2;
const wayOf = (count: number): Way => (count % 3) as Way;
/** The server counts so many blows, and begins again. */
const COUNTS = 256;
/**
 * Everybody gets the number of its blows, so that all of them see the same without being told more. It takes turns, beginning with
 * the first blow. The number stands still as long as it holds somebody, and is known to whoever only comes then.
 */
export const strikeOf = (blows: number): Way => wayOf((blows % COUNTS) + 2);
/** How it kills whom it has got hold of after so many blows. The last blow does not give it away. */
export const killOf = (blows: number): Way => wayOf(blows + Math.floor(blows / 3));

/** Somebody in the hands of the ghost: seconds since its last blow, and since it has them in front of it and kills them, or less than 0 until then. */
export interface Held {
  readonly since: number;
  readonly kills: number;
  /** How it kills them, or the first way if nobody says so. */
  readonly way?: Way;
}

/** The seconds in which its blade goes in, for every way to kill. They leave their card behind with the last stab, which always comes at the same moment. */
export const STABS = [0.65, 1.25, KILL.hits / 1000] as const;
const ONE_STAB = [KILL.hits / 1000] as const;
export const stabsOf = (way: Way = 0): readonly number[] => (way === 0 ? STABS : ONE_STAB);
/** Seconds after which it lets go of them. */
export const DROPS = 2.2;

/** How many stabs have gone in. */
export const stabsAt = ({ kills, way }: Held): number => stabsOf(way).filter((at) => at <= kills).length;
