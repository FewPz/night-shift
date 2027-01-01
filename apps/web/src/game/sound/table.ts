import type { Mood } from "./pieces";

/** How something can be heard. Every sound is stored equally loud, and this says how loud it is in the game. */
interface Heard {
  /** Metres from which nothing of it is left. Without it, it is heard everywhere, and comes from nowhere. */
  reach?: number;
  /** Decibels beside it. */
  loud: number;
  /** So many decibels less for whoever does it, because they hear it all the time. */
  own?: number;
  /** How many of it can be heard at the same time. */
  most?: number;
  /** It always has the same pitch. The others vary a little, so that nobody hears the same sound twice. */
  steady?: true;
  /** It sounds far away already, and no wall changes that. */
  through?: true;
}

// Whoever sneaks has a strength of 0.2, whoever walks one of 0.5, and whoever runs one of 1. It shortens the reach as well: 14 m at a run
// are 7 m at a walk, and less than 3 m for whoever sneaks.
const STEP: Heard = { reach: 14, loud: -5, own: -9, most: 8 };
const VOICE: Heard = { reach: 16, loud: -3 };

/** What can be heard, from how far away, and how loud. All of it is a first guess. */
export const SOUNDS = {
  "walk-tile": STEP, "walk-stone": STEP, "walk-wood": STEP, "run-tile": STEP, "run-stone": STEP, "run-wood": STEP,
  "hurt-man": VOICE, "hurt-woman": VOICE, "groan-man": VOICE, "groan-woman": VOICE, "dies-man": VOICE, "dies-woman": VOICE,
  "effort-man": { reach: 9, loud: -7 },
  "effort-woman": { reach: 9, loud: -9 },
  /** Of whoever is out of breath. */
  "breath-man": { reach: 5, loud: -13, own: -4 },
  "breath-woman": { reach: 5, loud: -13, own: -4 },
  cloth: { reach: 5, loud: -15 },
  hit: { reach: 16, loud: 1 },
  fall: { reach: 14, loud: -2 },
  heart: { loud: -5, steady: true },
  /** Only for a survivor who has the ghost in front of them all of a sudden. */
  meets: { loud: -3, steady: true },

  /** What is left of whom the ghost was: it hums and moans while it sees nobody, cries out when it does, and laughs when it has killed somebody. */
  hums: { reach: 24, loud: -8, own: -10 },
  moans: { reach: 22, loud: -8, own: -10 },
  shrieks: { reach: 34, loud: 0, own: -9 },
  laughs: { reach: 30, loud: -4, own: -8 },

  stomp: { reach: 14, loud: -2, own: -10 },
  drag: { reach: 12, loud: -8, own: -10 },
  "breath-ghost": { reach: 6, loud: -9, own: -14 },
  /** Somebody who has died falls apart into pixels, a friend brings them back at a screen, and they come out of it. The ghost hears the last two from far away. */
  shatters: { reach: 18, loud: -4 },
  recovers: { reach: 45, loud: -3 },
  returns: { reach: 45, loud: 2 },
  growl: { reach: 14, loud: -3, own: -6 },
  swing: { reach: 10, loud: -7 },
  wipe: { reach: 7, loud: -13 },
  flick: { reach: 8, loud: -11 },
  collapse: { reach: 22, loud: -2 },
  cables: { reach: 16, loud: -3 },
  caught: { reach: 16, loud: -1 },
  shock: { reach: 16, loud: -1 },
  /** Through a screen: it goes into the floor, the screen flickers, and it comes out in front of it. */
  dives: { reach: 14, loud: -3 },
  static: { reach: 10, loud: -12 },
  emerges: { reach: 18, loud: 1 },
  /** The lights of a room go out and come back, cables shut a door and let go of it. */
  "lamps-out": { reach: 24, loud: 0 },
  "lamps-on": { reach: 14, loud: -9 },
  "door-shuts": { reach: 20, loud: 1 },
  "cables-grow": { reach: 12, loud: -6 },
  "lift-moves": { reach: 12, loud: -11 },
  "lift-opens": { reach: 12, loud: -9 },
  "lift-closes": { reach: 12, loud: -9 },
  "lift-rings": { reach: 16, loud: -13, steady: true },

  padlock: { reach: 6, loud: -12 },
  latch: { reach: 8, loud: -9 },
  strain: { reach: 8, loud: -11 },
  "lid-open": { reach: 10, loud: -6 },
  "lid-shut": { reach: 12, loud: -3 },
  rummage: { reach: 5, loud: -15 },
  /** Everybody hears these two, and the ghost knows where they were. */
  slam: { reach: 45, loud: 4 },
  spark: { reach: 45, loud: 2 },

  "closet-opens": { reach: 8, loud: -13 },
  "closet-shuts": { reach: 10, loud: -10 },
  "closet-rattles": { reach: 15, loud: -5 },
  "closet-bursts": { reach: 24, loud: 1 },
  /** Everybody hears this one as well. */
  "closet-creaks": { reach: 45, loud: 0 },

  take: { reach: 5, loud: -13 },
  drop: { reach: 8, loud: -9 },
  duster: { reach: 10, loud: -8 },
  keycaps: { reach: 12, loud: -6 },
  keyboard: { reach: 14, loud: -1 },
  mouse: { reach: 14, loud: -1 },
  trap: { reach: 5, loud: -13 },
  snare: { reach: 20, loud: 1 },
  fire: { reach: 14, loud: -3 },
  slurp: { reach: 8, loud: -9 },
  sip: { reach: 6, loud: -13 },
  swallow: { reach: 4, loud: -15 },

  key: { reach: 8, loud: -18, most: 5 },
  drive: { reach: 8, loud: -15 },
  "part-in": { reach: 7, loud: -9 },
  /** Only for whoever gets a command. */
  asks: { loud: -15, steady: true },
  right: { loud: -14, steady: true },
  wrong: { loud: -11, steady: true },
  refused: { loud: -15, steady: true },
  "server-starts": { reach: 30, loud: -6, steady: true },
  "server-runs": { reach: 9, loud: -15 },

  /** The building: its empty rooms, the wind at the windows, lamps that flicker, water in the toilets, and metal somewhere. */
  room: { loud: -29 },
  wind: { reach: 13, loud: -18 },
  lamp: { reach: 6, loud: -24 },
  drip: { reach: 13, loud: -15 },
  metal: { reach: 60, loud: -9, through: true },
  /** Now and then, from somewhere. */
  thunder: { reach: 60, loud: -7, through: true },
  gecko: { reach: 60, loud: -13, through: true },
  timber: { reach: 60, loud: -10, through: true },
  chants: { reach: 60, loud: -14, through: true },
  phone: { reach: 60, loud: -13, through: true },
  overhead: { reach: 60, loud: -9, through: true },
  gloom: { loud: -17, most: 1 },
  /** For everybody: one more server runs, the last seconds, and somebody is ready for a match. */
  progress: { loud: -8, steady: true },
  hurries: { loud: -13 },
  ready: { loud: -13, steady: true },
  "exit-opens": { reach: 40, loud: -1 },
  "chain-falls": { reach: 26, loud: -7 },
  alarm: { reach: 45, loud: -4, steady: true },

  /** The scenes after a match: something low that comes nearer, bows that climb, a blade in somebody, a blow, a fire that breaks out and goes on, the ghost that burns, and what is left of it. */
  dread: { loud: -6, steady: true },
  climbs: { loud: -7, steady: true },
  gore: { reach: 16, loud: 0 },
  boom: { loud: 1, steady: true },
  flares: { reach: 24, loud: 1 },
  burns: { reach: 20, loud: -5 },
  wails: { reach: 40, loud: 4, steady: true },
  ashes: { loud: -8, steady: true },
  leers: { loud: -2, steady: true },
  /** It is morning. */
  birds: { reach: 30, loud: -8 },

  won: { loud: -7, steady: true },
  lost: { loud: -7, steady: true },
  /** Somebody has pinned something for everybody who survives. */
  pin: { loud: -16, steady: true },
  button: { loud: -20 },
  paper: { loud: -21 },
} satisfies Record<string, Heard>;

/** A survivor's heart beats while they see the ghost so many metres away or nearer, and from further away while it sees them. The ghost hears its own while it sees somebody. */
export const AFRAID = 7;
/** So many metres away or nearer a survivor is startled when they see the ghost, if they have not seen it for so many seconds. */
export const STARTLED = { far: 14, after: 15 } as const;

/** How loud the music is, in decibels beside how it is written. */
export const MUSIC: Readonly<Record<Mood, number>> = { launch: 3, match: -8, late: -5, chase: -4, finale: -2, caught: -5, burnt: -5, fled: -5, dark: -4 };

export type Sound = keyof typeof SOUNDS;
export const heardOf = (sound: Sound): Heard => SOUNDS[sound];

/** What is left of a sound behind so many walls or floors: only what is below that pitch, and that share of its loudness. */
export const WALLS = [
  { below: 20_000, left: 1 },
  { below: 1000, left: 0.6 },
  { below: 480, left: 0.4 },
  { below: 280, left: 0.25 },
] as const;

/** Seconds in which the red lights of the finale get brighter and darker once. The alarm wails in the same time, and six beats of the music are as long. */
export const BREATHES = (2 * Math.PI) / 2.1;

/** So many sounds at the same time, besides what goes on for longer. */
export const VOICES = 24;
