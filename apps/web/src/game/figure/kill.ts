import { KILL } from "@night-shift/shared";

// How the ghost holds somebody in front of it, and kills them. Both bodies and the camera go by the same clock.

/** Somebody in the hands of the ghost: seconds since it has got hold of them, and since it kills them, or less than 0 until then. */
export interface Held {
  readonly since: number;
  readonly kills: number;
}

/** The seconds in which its blade goes in. The server lets them die with the last stab. */
export const STABS = [0.65, 1.25, KILL.hits / 1000] as const;
/** Seconds after which it lets go of them. */
export const DROPS = 2.2;

/** How many stabs have gone in after so many seconds. */
export const stabsAt = (kills: number): number => STABS.filter((at) => at <= kills).length;
