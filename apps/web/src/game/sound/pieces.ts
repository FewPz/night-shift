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

/** The three moments that have music: the launch page, a match, and its finale. All of it is in D minor, so that one can go over into the other. */
export const PIECES = { launch, match, finale } satisfies Record<string, (random: Random) => Piece>;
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
