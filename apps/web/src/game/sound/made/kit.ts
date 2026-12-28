/** What sounds are made of, sample by sample. Times are in seconds and pitches in hertz. */
export type Wave = Float32Array<ArrayBuffer>;
type Over = number | ((t: number) => number);

/** Samples a second. */
export const RATE = 44100;
/** How loud everything is stored, so that only one table says how loud it is in the game, and how high its peaks may be. */
const [LOUD, PEAK] = [-23, 0.7];
/** The ear adds up what it hears for about so long. */
const HEARS = 0.125;
/** Below this there is only noise from a constant offset, which nobody hears. */
const DEEPEST = 28;

const { PI, abs, cos, exp, max, min, sin, tan } = Math;

/** Numbers that look random but are always the same. */
export function chances(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export function wave(seconds: number, at: (t: number) => number): Wave {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = at(i / RATE);
  return out;
}

export const noise = (seconds: number, random: () => number): Wave => wave(seconds, () => random() * 2 - 1);

const sine = (turns: number) => sin(turns * 2 * PI);

/** A pitch that may move. `shape` is given in whole turns. */
export function tone(seconds: number, hz: Over, shape: (turns: number) => number = sine): Wave {
  let turns = 0;
  return wave(seconds, (t) => shape((turns += valueAt(hz, t) / RATE)));
}

export interface Pitch {
  hz: number;
  loud: number;
  /** Where it begins, in whole turns. */
  from?: number;
  /** Seconds in which it dies away, if it does. */
  lasts?: number;
}

/** Many steady pitches at once. Each of them is a pointer that turns, because that is much faster than to ask for a sine every time. */
export function pitches(seconds: number, of: readonly Pitch[]): Wave {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (const { hz, loud, from = 0, lasts = Number.POSITIVE_INFINITY } of of) {
    const [turn, left] = [(2 * PI * hz) / RATE, exp(-1 / (lasts * RATE))];
    const [across, along] = [sin(turn) * left, cos(turn) * left];
    let [x, y] = [loud * cos(2 * PI * from), loud * sin(2 * PI * from)];
    for (let i = 0; i < out.length; i++) {
      out[i]! += y;
      const next = x * along - y * across;
      y = x * across + y * along;
      x = next;
    }
  }
  return out;
}

/** The same, louder and quieter over time. */
export const by = (of: Wave, loud: (t: number) => number): Wave => of.map((x, i) => x * loud(i / RATE));

/** Comes at once, and dies away. */
export const dies = (seconds: number, comes = 0.002) => (t: number) => min(1, t / comes) * exp(-max(0, t - comes) / seconds);

/** Swells up to a moment and down again. */
export const swells = (at: number, wide: number) => (t: number) => exp(-(((t - at) / wide) ** 2));

/** Only what is below, around or above a pitch, which may move. The higher `q`, the more that pitch rings. */
export function filter(of: Wave, kind: "low" | "band" | "high", hz: Over, q = 0.7): Wave {
  const steep = (now: number) => tan((PI * min(now, RATE * 0.45)) / RATE);
  const out = new Float32Array(of.length);
  let [a, b, g] = [0, 0, steep(valueAt(hz, 0))];
  for (let i = 0; i < of.length; i++) {
    if (typeof hz !== "number") g = steep(hz(i / RATE));
    const x = of[i]!;
    const band = (a + g * (x - b)) / (1 + g * (g + 1 / q));
    const low = b + g * band;
    a = 2 * band - a;
    b = 2 * low - b;
    out[i] = kind === "low" ? low : kind === "band" ? band / q : x - band / q - low;
  }
  return out;
}

type Layer = readonly [of: Wave, loud?: number, at?: number, faster?: number];

/** Several of them together, each so loud, from a moment on, and so many times faster and higher. */
export function add(seconds: number, ...layers: readonly Layer[]): Wave {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (const [of, loud = 1, at = 0, faster = 1] of layers) {
    const from = Math.round(at * RATE);
    const last = min(out.length - from, Math.ceil(of.length / faster));
    for (let i = max(0, -from); i < last; i++) {
      const place = i * faster;
      const before = Math.floor(place);
      out[from + i]! += loud * (of[before]! + ((of[before + 1] ?? 0) - of[before]!) * (place - before));
    }
  }
  return out;
}

/** The echo of a hard room that is so many seconds long. `dark` is the pitch above which its walls swallow the sound. */
export function echo(of: Wave, seconds: number, dark: number): Wave {
  // Eight ways through the room, and what comes back on one of them goes on on all others.
  const ways = [1433, 1601, 1867, 2053, 2251, 2399, 2647, 2903].map((length) => ({ air: new Float32Array(length), left: 10 ** ((-3 * length) / (seconds * RATE)), soft: 0 }));
  const swallows = exp((-2 * PI * dark) / RATE);
  const out = new Float32Array(of.length + Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (const way of ways) {
      const heard = way.air[i % way.air.length]!;
      way.soft = heard + (way.soft - heard) * swallows;
      sum += way.soft;
    }
    const fresh = i < of.length ? of[i]! : 0;
    for (const way of ways) way.air[i % way.air.length] = fresh + way.left * (way.soft - sum / 4);
    out[i] = sum / 4;
  }
  return out;
}

/** Noise that can be repeated without anybody hearing where: its end goes over into its beginning. */
export function seamless(of: Wave, seconds: number): Wave {
  const over = Math.round(seconds * RATE);
  const clean = filter(of, "high", DEEPEST);
  const length = of.length - over;
  return clean.slice(0, length).map((x, i) => (i < over ? x * sin((i / over) * (PI / 2)) + clean[length + i]! * cos((i / over) * (PI / 2)) : x));
}

/** The second half of what does the same twice. By then every filter and echo has settled, so that it can be repeated as well. */
export const settled = (of: Wave): Wave => of.slice(of.length / 2);

/** Brings a sound to the loudness of all others. */
export function level(of: Wave): Wave {
  const highest = of.reduce((most, x) => max(most, abs(x)), 0);
  const louder = min(10 ** ((LOUD - loudnessOf(of)) / 20), PEAK / highest);
  return of.map((x) => x * louder);
}

/** The same without an offset, and without a click where it begins and ends. It comes and goes in so many seconds. */
export function finish(of: Wave, { from = 0.002, to = 0.03 } = {}): Wave {
  return level(filter(of, "high", DEEPEST).map((x, i) => x * min(1, i / (from * RATE), (of.length - 1 - i) / (to * RATE))));
}

/** How loud the loudest moment is, in decibels, as ITU-R BS.1770 weighs pitches. */
export function loudnessOf(of: Wave): number {
  const heard = filter(of, "high", 38, 0.5);
  const [middle, bright] = [filter(heard, "band", 1682), filter(heard, "high", 1682)];
  const window = Math.round(HEARS * RATE);
  let [sum, most] = [0, 0];
  const powers = heard.map((x, i) => (x + 0.26 * middle[i]! + 0.585 * bright[i]!) ** 2);
  for (let i = 0; i < powers.length; i++) {
    sum += powers[i]! - (powers[i - window] ?? 0);
    most = max(most, sum / window);
  }
  return 10 * Math.log10(most + 1e-12) - 0.7;
}

const valueAt = (over: Over, t: number) => (typeof over === "number" ? over : over(t));
