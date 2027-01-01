// How somebody comes back who has died. Their body falls apart, and only their student card is left, with all of them in it. A friend
// takes it to one of the screens that the ghost comes out of, and brings them back there like a deleted user: they crawl out of the
// picture. That works once for everybody in a match. The server judges all of it. Every number is a first guess.

export const RECOVERY = {
  /** Milliseconds after which a card goes out, and they are dead for good. They stand still while somebody brings them back. */
  lasts: 120_000,
  /** What they have of their health then. They carry nothing. */
  health: 50,
} as const;
