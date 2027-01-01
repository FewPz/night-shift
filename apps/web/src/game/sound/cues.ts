import type { Item } from "@night-shift/shared";
import type { Vector3 } from "three";

/** What can be heard where somebody does something. */
export type Cue =
  /** A foot comes down on the floor. */
  | "step"
  /** The left foot of the ghost comes down, and its right one is dragged along. It begins to strike, its blade comes down, and goes into somebody. */
  | "stomp"
  | "drag"
  | "growl"
  | "swing"
  | "stab"
  /** It draws its blade through its hand after a blow that has hit, and shakes it off. */
  | "wipe"
  | "flick"
  /** Nothing is left of the ghost: its knees and then all of it hit the floor, and the floor takes it. */
  | "collapse"
  /** At a box: its padlock or a latch comes off, its lid creaks under a pull, knocks against its stop, falls shut or is slammed, and hands go through what lies in it. */
  | "padlock"
  | "latch"
  | "strain"
  | "lid-open"
  | "lid-shut"
  | "slam"
  | "rummage"
  /** The leaves of a closet open or fall shut, the ghost shakes at them, and they fly open. */
  | "closet-opens"
  | "closet-shuts"
  | "closet-rattles"
  | "closet-bursts"
  /** The door of a lift opens or shuts. */
  | "lift-opens"
  | "lift-closes"
  /** Somebody eats noodles, drinks through a straw, or swallows. */
  | "slurp"
  | "sip"
  | "swallow"
  /** At a rack: somebody types or presses a drive in, and sparks fly. */
  | "key"
  | "drive"
  | "spark"
  /** Somebody who has died falls apart into pixels. */
  | "shatters"
  /** Somebody uses an item. */
  | Item;

type Listener = (cue: Cue, at: Vector3, strength: number) => void;

let listener: Listener | undefined;

/**
 * Something can be heard at a place in the world. Whoever moves a thing says so at the right moment, so that animations
 * know nothing about sounds, and nobody works out the same moment twice. `strength` goes from 0 to 1.
 */
export const cue = (what: Cue, at: Vector3, strength = 1): void => listener?.(what, at, strength);

/** Hears every cue until the returned function is called. Only one can listen at a time. `at` changes afterwards, so copy it. */
export function listen(next: Listener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = undefined;
  };
}
