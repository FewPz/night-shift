import { BREATHES } from "./table";

/** The instruments, and the keys that they are made for, as MIDI counts them. A note in between is one of these, a little faster or slower. */
export const KEYS = {
  felt: [36, 41, 46, 51, 56, 61, 66, 71, 76, 81],
  pad: [36, 41, 46, 51, 56, 61, 66],
  far: [57, 63, 69, 75, 81],
  deep: [26, 31],
  scrape: [50],
  pulse: [33, 38, 43, 48, 53],
  drum: [31],
  tick: [60, 62, 64],
  rise: [50, 56, 62],
} as const;
export type Instrument = keyof typeof KEYS;

export interface Note {
  on: Instrument;
  /** Seconds after its part has begun. */
  at: number;
  /** Counted as MIDI does: 62 is the D above the middle C. */
  key: number;
  decibels: number;
  /** From -1 on the left to 1 on the right. */
  side: number;
}
export interface Part {
  seconds: number;
  notes: Note[];
}
/** It never ends. Every call says what comes next. */
export type Piece = () => Part;
type Random = () => number;

/**
 * The moments that have music: the launch page, a match, the time when most of its servers run, when the ghost is after somebody, the finale, and
 * the four scenes after a match. All of it is in D minor, so that one can go over into the other.
 */
export const PIECES = { launch, match, late, chase, finale, caught, burnt, fled, dark } satisfies Record<string, (random: Random) => Piece>;
export type Mood = keyof typeof PIECES;

const some = (random: Random, from: number, to: number) => from + (to - from) * random();
const oneOf = <T>(random: Random, of: readonly T[]): T => of[Math.floor(random() * of.length)]!;

/** D minor. Its steps are counted from the D above the middle C, and 7 is the next D. */
const SCALE = [0, 2, 3, 5, 7, 8, 10] as const;
const keyOf = (step: number) => 62 + 12 * Math.floor(step / 7) + SCALE[((step % 7) + 7) % 7]!;

interface Chord {
  bass: number;
  pads: readonly number[];
  /** The steps that belong to it, whatever the octave. */
  tones: readonly number[];
}
const [Dm, Bb, Gm, Am, F, C]: Chord[] = [
  { bass: 38, pads: [45, 53, 57], tones: [0, 2, 4] },
  { bass: 34, pads: [41, 50, 57], tones: [5, 0, 2, 4] },
  { bass: 43, pads: [46, 50, 57], tones: [3, 5, 0] },
  { bass: 45, pads: [40, 52, 57], tones: [4, 6, 1] },
  { bass: 41, pads: [48, 52, 57], tones: [2, 4, 6] },
  { bass: 36, pads: [43, 52, 55], tones: [6, 1, 3] },
] as const satisfies Chord[] as [Chord, Chord, Chord, Chord, Chord, Chord];
const TURNS: readonly (readonly Chord[])[] = [[Dm, Bb, Gm, Am], [Dm, F, Gm, Dm], [Bb, C, Dm, Dm], [Gm, Bb, Dm, Am], [Dm, Am, Bb, Gm]];

/** Short lines, as beats and steps away from where they begin. Most of them fall, like a sigh. */
const LINES: readonly (readonly (readonly [beat: number, step: number])[])[] = [
  [[0, 0], [1, -1], [2.5, -3]],
  [[0, 0], [1.5, 1], [2, 0], [3.5, -2]],
  [[0, 0], [2, 0], [3, -4]],
  [[0, 0], [0.5, 2], [2, 1], [4, -1]],
  [[0, 0], [1, 2], [2, 4], [4.5, 3]],
  [[0, 0], [3, -1]],
  [[0, 0], [0.75, -2], [1.5, -1], [3.5, -3], [5, -4]],
];

/** Slow and lonely: a piano somewhere in the empty building, which says a few words, and waits. */
function launch(random: Random): Piece {
  let count = 0;
  let turn: readonly Chord[] = TURNS[0]!;
  let line = LINES[0]!;
  let last = 5;
  return () => {
    const at = count % 10;
    // After eight chords nobody plays for a while.
    const rests = at >= 8;
    if (at === 0 || at === 4) turn = count === 0 ? turn : oneOf(random, TURNS.filter((other) => other !== turn));
    if (at === 0) line = oneOf(random, LINES.filter((other) => other !== line));
    const chord = turn[at % 4]!;
    const beat = 60 / some(random, 47, 52);
    const notes: Note[] = [];
    const late = () => some(random, 0, 0.045);
    chord.pads.forEach((key, i) => {
      if (!rests || i > 0) notes.push({ on: "pad", at: 0.4 * i, key, decibels: (rests ? -13 : -9) - 1.5 * i, side: [-0.5, 0.45, 0][i]! });
    });
    if (rests) {
      if (at === 8) notes.push({ on: "far", at: beat * some(random, 2, 4), key: oneOf(random, [69, 74, 77]), decibels: -9, side: some(random, -0.8, 0.8) });
    } else {
      notes.push({ on: "felt", at: late(), key: chord.bass, decibels: -7, side: -0.2 });
      if (random() < 0.6) notes.push({ on: "felt", at: beat * 1.5 + late(), key: chord.bass + 12, decibels: -13, side: -0.12 });
      // It answers itself: the line of this turn, now and then another one, and sometimes nothing.
      const says = at === 3 ? 0.35 : at % 2 === 0 ? 1 : 0.6;
      if (random() < says) {
        const words = random() < 0.65 ? line : oneOf(random, LINES);
        const from = nearest(chord, last + oneOf(random, [-2, 0, 0, 2]));
        const begins = oneOf(random, [1, 2, 2, 3]);
        words.forEach(([after, step], i) => {
          const isEnd = i === words.length - 1;
          const to = isEnd ? nearest(chord, from + step) : from + step;
          last = to;
          notes.push({ on: "felt", at: beat * (begins + after) + late(), key: keyOf(to), decibels: -4 - 3 * random() - (isEnd ? 3 : 0), side: 0.16 });
        });
      }
    }
    count++;
    return { seconds: beat * 8, notes };
  };
}

/** The step of a chord that is closest to another one, neither shrill nor too low. */
function nearest({ tones }: Chord, step: number): number {
  const all = [-7, 0, 7].flatMap((octave) => tones.map((tone) => tone + octave)).filter((one) => one >= 0 && one <= 10);
  return all.reduce((best, one) => (Math.abs(one - step) < Math.abs(best - step) ? one : best));
}

/** Hardly there: for most of the time nothing, and then something low, or one note from the other end of the building. */
function match(random: Random): Piece {
  let last = "";
  let isFirst = true;
  const kinds = {
    deep: () => [{ on: "deep", at: 0, key: oneOf(random, [26, 26, 27, 31]), decibels: -9, side: 0 }],
    notes: () => {
      const first = oneOf(random, [62, 65, 69, 74]);
      const side = some(random, -0.9, 0.9);
      const other: Note[] = random() < 0.6 ? [{ on: "far", at: some(random, 2.2, 5), key: first + oneOf(random, [-1, 1, 6, -6]), decibels: -20, side: -side }] : [];
      return [{ on: "far", at: 0, key: first, decibels: -17, side }, ...other];
    },
    scrape: () => [{ on: "scrape", at: 0, key: oneOf(random, [48, 50, 51]), decibels: -20, side: some(random, -0.8, 0.8) }],
    strings: () => [{ on: "pad", at: 0, key: 38, decibels: -18, side: -0.4 }, { on: "pad", at: 1.5, key: 44, decibels: -21, side: 0.4 }],
  } satisfies Record<string, () => Note[]>;
  return () => {
    const kind = oneOf(random, (Object.keys(kinds) as (keyof typeof kinds)[]).filter((other) => other !== last));
    last = kind;
    const waits = isFirst ? 7 : 0;
    isFirst = false;
    return { seconds: waits + some(random, 24, 52), notes: kinds[kind]().map((note) => ({ ...note, at: note.at + waits })) };
  };
}

const BEAT = BREATHES / 6;
/** How hard each sixteenth of a bar is struck. */
const PULSE = [1, 0, 0.3, 0.55, 0, 0.3, 0.85, 0, 0.3, 0.5, 0, 0.3, 0.8, 0, 0.45, 0.3] as const;

/** A pulse that drives on. More and more joins in, and no four bars are the same. */
function finale(random: Random): Piece {
  let bar = 0;
  let root = 38;
  let pulse: readonly number[] = PULSE;
  let cell: readonly number[] = [];
  return () => {
    const sixteenth = BEAT / 4;
    const notes: Note[] = [];
    const strike = (on: Instrument, step: number, key: number, loud: number, most: number, side = 0) => {
      if (loud > 0.05) notes.push({ on, at: step * sixteenth + some(random, 0, 0.006), key, decibels: most + 20 * Math.log10(loud), side });
    };
    // In the first minute everything gets a little louder.
    const grows = -5 + 5 * Math.min(1, bar / 28);
    if (bar % 4 === 0) root = bar % 8 === 0 ? 38 : oneOf(random, [38, 41, 39, 34]);
    if (bar % 4 === 0) cell = bar < 8 || random() < 0.3 ? [] : oneOf(random, [[74, 75, 74, 69], [77, 74, 76, 74], [81, 77, 74, 77], [74, 74, 82, 81]]);
    if (bar % 2 === 1) pulse = PULSE.map((loud, step) => (step % 4 !== 0 && random() < 0.3 ? oneOf(random, [0, 0.3, 0.6]) : loud));
    pulse.forEach((loud, step) => {
      const leaves = step >= 14 && bar % 4 === 3;
      const jumps = step % 4 !== 0 && random() < 0.12 ? 12 : 0;
      strike("pulse", step, root + (leaves ? 1 : jumps), loud, -1 + grows, step % 2 ? 0.12 : -0.12);
    });
    if (bar >= 2) for (const step of [2, 6, 10, 14, 7, 15]) strike("tick", step, oneOf(random, [60, 62, 64]), step % 2 ? (random() < 0.4 ? 0.35 : 0) : some(random, 0.6, 1), -13 + grows, step % 4 === 2 ? 0.55 : -0.55);
    if (bar >= 4) for (const step of bar % 4 === 3 ? [0, 6, 10, 13] : [0, 6]) strike("drum", step, 31, step === 0 ? 1 : 0.7, -1 + grows);
    cell.forEach((key, i) => {
      for (const half of [0, 8]) strike("felt", half + i * 2, key + root - 38, some(random, 0.5, 1), -13 + grows, 0.3);
    });
    if (bar % 8 === 0) notes.push({ on: "deep", at: 0, key: 26, decibels: -6, side: 0 });
    if (bar % 8 === 4) notes.push({ on: "rise", at: 0, key: oneOf(random, [50, 53, 57]), decibels: -9 + grows, side: some(random, -0.4, 0.4) });
    bar++;
    return { seconds: 16 * sixteenth, notes };
  };
}

/** Like a match, but it does not leave anybody alone for long: something beats twice, far below, and the notes come closer. */
function late(random: Random): Piece {
  let count = 0;
  return () => {
    const low = oneOf(random, [38, 38, 39, 34]);
    const notes: Note[] = [];
    for (const at of [0, 0.42, 4, 4.42]) notes.push({ on: "drum", at, key: 31, decibels: at % 4 === 0 ? -9 : -13, side: 0 });
    if (count % 2 === 0) notes.push({ on: "pad", at: 0, key: low, decibels: -10, side: -0.4 }, { on: "pad", at: 1.2, key: low + oneOf(random, [6, 7, 13]), decibels: -14, side: 0.4 });
    if (count % 3 === 1) notes.push({ ...oneOf(random, [{ on: "scrape", key: 50 }, { on: "deep", key: 31 }] as const), at: 0.5, decibels: -17, side: some(random, -0.7, 0.7) });
    if (random() < 0.5) notes.push({ on: "far", at: some(random, 2, 6), key: oneOf(random, [62, 63, 69, 74]), decibels: -15, side: some(random, -0.9, 0.9) });
    count++;
    return { seconds: 8, notes };
  };
}

/** Seconds of a sixteenth while the ghost is after somebody. */
const RUNS = 0.108;
/** Nothing but running: a low string that never stops, drums that stumble, and bows that cry out. It is there at once, and gives nobody a bar to get ready. */
function chase(random: Random): Piece {
  let bar = 0;
  return () => {
    const notes: Note[] = [];
    const root = [38, 38, 39, 38, 41, 39, 38, 37][bar % 8]!;
    const strike = (on: Instrument, step: number, key: number, decibels: number, side = 0) => notes.push({ on, at: step * RUNS + some(random, 0, 0.006), key, decibels, side });
    for (let step = 0; step < 16; step++) if (step % 2 === 0 || random() < 0.45) strike("pulse", step, root + (step % 8 === 6 ? 1 : random() < 0.1 ? 12 : 0), step % 4 === 0 ? -1 : -6, step % 2 ? 0.2 : -0.1);
    for (const step of oneOf(random, [[0, 3, 8, 11], [0, 6, 8, 14], [0, 3, 6, 10, 12]])) strike("drum", step, 31, step === 0 ? 0 : -4);
    for (const step of [4, 12, 14]) strike("tick", step, oneOf(random, [60, 62, 64]), -13, step === 12 ? 0.5 : -0.5);
    if (bar % 2 === 1) for (const [i, key] of oneOf(random, [[74, 75, 74, 75], [81, 80, 77, 75], [75, 74, 69, 68]]).entries()) strike("felt", 8 + 2 * i, key, -11, 0.35);
    if (bar % 4 === 0) notes.push({ on: "scrape", at: 0, key: oneOf(random, [50, 51]), decibels: -10, side: some(random, -0.5, 0.5) });
    if (bar % 8 === 4) notes.push({ on: "rise", at: 0, key: oneOf(random, [51, 57]), decibels: -9, side: 0 });
    bar++;
    return { seconds: 16 * RUNS, notes };
  };
}

/** The scenes last so many seconds, see `lastsFor`, and their pieces go on while everybody looks at what they have earned. Then nobody plays any more. */
export const SCENE_LASTS = { caught: 8.4, burnt: 8.4, fled: 9, dark: 6.9 } as const;
export const THEME_LASTS = 26;
function once(lasts: number, first: readonly Note[], then: readonly Note[]): Piece {
  let part = 0;
  return () => {
    const now = [first, then][part++] ?? [];
    return { seconds: part === 1 ? lasts : THEME_LASTS - lasts, notes: [...now] };
  };
}
const note = (on: Instrument, at: number, key: number, decibels: number, side = 0): Note => ({ on, at, key, decibels, side });
/** A blow of everything that is low. */
const blow = (at: number, key: number, loud = 0): Note[] => [note("drum", at, 31, loud + 2), note("felt", at, key, loud), note("felt", at, key + 1, loud - 7), note("pulse", at, key, loud)];

/** Nobody has got away. Its blows fall with the stabs, its bows climb until the ghost looks at whoever looks on, and then a piano says what there is to say. */
function caught(): Piece {
  const steps = [0.5, 1.25, 1.95, 2.55, 2.95];
  return once(
    SCENE_LASTS.caught,
    [
      ...blow(0, 38, -1), note("pad", 0, 38, -3, -0.4), note("pad", 0.2, 44, -8, 0.4), note("scrape", 0, 50, -9, 0.6),
      ...steps.map((at, i) => note("pulse", at, 38 + (i > 2 ? 1 : 0), -5 + i, 0)),
      ...blow(3.35, 38, -2), ...blow(3.95, 39, -1), ...blow(4.6, 37, 1),
      note("pad", 4.7, 37, -5, -0.3), note("far", 4.9, 69, -9, 0.5), note("far", 6.1, 68, -10, -0.5),
      // It is loudest 7.1 seconds after it has begun.
      note("rise", 0, 51.4, -5, 0.2), note("rise", 0, 57.4, -9, -0.2),
      ...blow(7.1, 38, 0), note("felt", 7.1, 74, -5, 0.3), note("felt", 7.1, 75, -5, -0.3),
    ],
    [
      ...blow(0.1, 38, 0), note("pad", 0.2, 38, -4, -0.4), note("pad", 0.4, 45, -7, 0.4),
      ...([[2.4, 69], [3.4, 67], [4.9, 62], [7.4, 69], [8.4, 70], [9.9, 63], [12.2, 62]] as const).map(([at, key]) => note("felt", at, key, -4, 0.15)),
      note("felt", 4.9, 38, -6, -0.2), note("felt", 9.9, 39, -6, -0.2), note("felt", 12.2, 38, -5, -0.2), note("pad", 7, 39, -9, 0.3), note("deep", 5, 26, -8),
    ],
  );
}

/** It is over. It begins as if the ghost would stand up again, the fire lifts it, and what is left is a chord that has no sorrow in it. */
function burnt(): Piece {
  return once(
    SCENE_LASTS.burnt,
    [
      ...blow(0, 38, -3), note("pad", 0, 38, -4, -0.4), note("far", 0.9, 63, -9, 0.6), note("felt", 1.75, 39, -3, -0.2),
      ...blow(2.4, 38, 1), note("pad", 2.4, 46, -4, 0.4), note("pad", 2.4, 53, -7, -0.4),
      ...Array.from({ length: 12 }, (_, i) => note("pulse", 2.4 + 0.4 * i, [38, 38, 38, 34, 34, 34, 41, 41, 41, 43, 43, 45][i]!, -7 + 0.35 * i, i % 2 ? 0.2 : -0.2)),
      ...Array.from({ length: 6 }, (_, i) => note("drum", 2.4 + 0.8 * i, 31, -7 + 0.8 * i)),
      ...([[3.2, 62], [4, 65], [4.8, 69], [5.6, 72], [6.4, 74]] as const).map(([at, key]) => note("felt", at, key, -3, 0.2)),
      note("rise", 0, 50.9, -9, 0), ...blow(7.2, 38, 1), note("felt", 7.2, 69, -3, 0.2), note("felt", 7.2, 76, -5, -0.2),
    ],
    [
      note("felt", 0.1, 38, -1, -0.2), note("pad", 0, 38, -3, -0.4), note("pad", 0.3, 45, -5, 0.4), note("pad", 0.6, 57, -8, 0),
      ...([[3, 69], [3.9, 74], [4.8, 76], [6.6, 69], [8.6, 71], [9.5, 74], [10.4, 69], [12.4, 62]] as const).map(([at, key]) => note("felt", at, key, -4, 0.15)),
      note("felt", 6.6, 43, -6, -0.2), note("felt", 12.4, 38, -5, -0.2), note("pad", 6.6, 43, -6, 0.3), note("pad", 6.9, 50, -8, -0.3),
    ],
  );
}

/** Somebody has got out. It runs with them, opens up with the door, and only the last chord is bright: it is morning. */
function fled(): Piece {
  return once(
    SCENE_LASTS.fled,
    [
      ...blow(0, 38, -4), note("pad", 0, 38, -6, -0.4), note("rise", 0, 49.6, -11, 0.2),
      ...Array.from({ length: 23 }, (_, i) => note("pulse", 0.22 * i, i % 8 > 5 ? 41 : 38, -8 + 0.25 * i - (i % 2 ? 4 : 0), i % 2 ? 0.2 : -0.2)),
      ...Array.from({ length: 12 }, (_, i) => note("drum", 0.44 * i, 31, -9 + 0.5 * i)),
      note("pad", 0.4, 50, -9, 0.4), note("pad", 1.7, 57, -8, -0.4), note("pad", 2.4, 46, -6, 0.4), note("pad", 3.7, 48, -6, -0.4),
      ...([[2.4, 62], [3.06, 65], [3.72, 67], [4.38, 69], [4.82, 72]] as const).map(([at, key]) => note("felt", at, key, -3, 0.2)),
      note("felt", 5.05, 38, 2, -0.1), note("drum", 5.05, 31, 2), note("pad", 5, 50, -2, -0.4), note("pad", 5.05, 57, -3, 0.4), note("pad", 5.1, 54, -5, 0),
      note("felt", 5.05, 74, -2, 0.2), note("felt", 5.05, 66, -4, -0.2), note("felt", 6.2, 73, -5, 0.2), note("felt", 6.9, 69, -5, 0.2), note("felt", 7.7, 38, -3, -0.2),
    ],
    [
      note("felt", 0.1, 38, -2, -0.2), note("pad", 0, 50, -5, -0.4), note("pad", 0.2, 57, -7, 0.4), note("pad", 0.4, 54, -9, 0),
      ...([[3, 66], [3.9, 69], [4.8, 74], [6.6, 71], [8.4, 67], [9.3, 69], [10.2, 66], [12.4, 62]] as const).map(([at, key]) => note("felt", at, key, -5, 0.15)),
      note("felt", 6.6, 43, -7, -0.2), note("pad", 6.6, 43, -8, 0.3), note("felt", 9.3, 45, -7, -0.2), note("felt", 12.4, 38, -6, -0.2), note("pad", 12, 50, -9, -0.3),
    ],
  );
}

/** Time is up. A step down for every lamp, then nothing at all, and then it is there. */
function dark(): Piece {
  return once(
    SCENE_LASTS.dark,
    [
      note("pad", 0, 38, -5, -0.4), note("pad", 0.1, 45, -9, 0.4), note("far", 0.5, 69, -9, 0.5), note("felt", 0, 50, -6, -0.2),
      ...([[1.4, 46], [2.5, 44], [3.4, 41], [4.1, 39]] as const).flatMap(([at, key], i) => [note("felt", at, key, -4 + i, 0), note("drum", at, 31, -4 + i, 0)]),
      note("far", 2.7, 68, -9, -0.5), note("scrape", 2.6, 50, -12, 0.4),
      ...blow(5, 38, 2), note("felt", 5, 74, -2, 0.3), note("felt", 5, 75, -2, -0.3), note("scrape", 5, 51, -3, 0.5), note("pad", 5, 39, -3, -0.4),
    ],
    [
      ...blow(0.1, 38, -2), note("pad", 0.2, 38, -5, -0.4), note("pad", 0.4, 44, -9, 0.4),
      ...([[2.6, 62], [4.1, 63], [6.6, 62], [8.1, 58], [10.6, 57], [13, 50]] as const).map(([at, key]) => note("felt", at, key, -5, 0.15)),
      note("felt", 6.6, 34, -7, -0.2), note("felt", 13, 38, -6, -0.2), note("far", 9, 69, -13, 0.6), note("deep", 5, 26, -8),
    ],
  );
}
