// The closets that survivors hide in. Nobody sees whoever is in one, and no blow or cable reaches them. The ghost has to open it.
// How long all of that takes is in `DOING_MS`. The server judges it. Every number is a first guess.

export const CLOSET = {
  /** Milliseconds for which nobody gets into one again after somebody was in it. */
  rests: 3000,
  /** What it costs whomever the ghost pulls out, and seconds for which they cannot move, and cannot run after that. */
  damage: 25,
  stuns: 1.2,
  slow: 0.6,
  /** Milliseconds after which a closet creaks with somebody in it, and then again and again. The ghost gets to know where that was. */
  creaks: 40_000,
  again: 8000,
} as const;
