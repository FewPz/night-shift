/** "เล่นเลย": somebody presses one button and is sent to a room with others who did the same. */
export const QUICK_MATCH = {
  /** Milliseconds for which a place is kept for whoever was sent to a room, until their page is there. */
  holds: 15_000,
  /** If a room is full before they get there, the page looks for another one so many times by itself. */
  tries: 3,
  /** Nobody can ask more often than `most` times in `per` milliseconds. */
  most: 12,
  per: 60_000,
} as const;

/** The rooms for that. Nobody in them knows each other, so the match does not wait for whoever does not get ready. All times are milliseconds. */
export const PUBLIC_ROOM = {
  /** With fewer players who are ready, no match begins. */
  least: 3,
  /** How long everybody has to get ready once so many are there, and once the room is full. */
  waits: 45_000,
  waitsFull: 15_000,
  /** Whoever comes has `waitsFull` from when they see the others. A page that says nothing is taken to be loaded after this. */
  loads: 60_000,
} as const;
