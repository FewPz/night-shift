import { type Instrument, KEYS } from "../pieces";
import { add, by, chances, dies, echo, filter, finish, noise, type Pitch, pitches, RATE, tone, type Wave, wave } from "./kit";

const { PI, abs, exp, max, min, sin, sqrt, tanh } = Math;

const random = chances(4711);
const some = (from: number, to: number) => from + (to - from) * random();
/** From 0 to 1 between two moments, and slow at both of them. */
const between = (from: number, to: number, t: number) => {
  const share = max(0, min(1, (t - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

/** The pitch of a key, counted as MIDI does: 69 is the A at 440 Hz. */
export const pitchOf = (key: number) => 440 * 2 ** ((key - 69) / 12);

const made = (on: Instrument, seconds: { from?: number; to: number }, make: (hz: number) => Wave) => () => KEYS[on].map((key) => finish(make(pitchOf(key)), seconds));

export const INSTRUMENTS: Record<Instrument, () => Wave[]> = {
  felt: made("felt", { to: 1 }, felt),
  /** Bows on a few strings that are not quite in tune, behind a wall. It swells, and goes again. */
  pad: made("pad", { from: 0.05, to: 0.5 }, (hz) => {
    const long = 11;
    const strings = [-0.0032, 0, 0.0027].flatMap((off) => partialsOf(hz * (1 + off), 9, 520, 0.6).map((one) => ({ ...one, hz: one.hz + some(-0.12, 0.12) })));
    const breathed = by(pitches(long, strings), (t) => between(0, 4, t) * between(long, 5.5, t));
    return add(long + 2.5, [breathed], [echo(breathed, 3.5, 1100), 0.35]);
  }),
  /** One note from the other end of the building. */
  far: made("far", { from: 0.01, to: 1 }, (hz) => {
    const rung = by(wave(1.6, (t) => sin(2 * PI * hz * t) + 0.28 * sin(2 * PI * hz * 2.003 * t) * exp(-t / 0.2) + 0.1 * sin(2 * PI * hz * 3.01 * t) * exp(-t / 0.09)), (t) => between(0, 0.03, t) * exp(-t / 0.4) * between(1.6, 1.1, t));
    return add(6.5, [rung, 0.12], [echo(filter(rung, "low", 1500), 6, 1400)]);
  }),
  /** So low that it is felt more than heard. */
  deep: made("deep", { from: 0.1, to: 0.5 }, (hz) => {
    const long = 17;
    const breath = filter(filter(noise(long, random), "low", 170), "band", (t) => hz * 2.5 * (1 + 0.3 * sin(0.7 * t)), 2);
    const both = add(long, [wave(long, (t) => tanh(1.4 * (sin(2 * PI * hz * t) + 0.55 * sin(2 * PI * hz * 2.004 * t) + 0.25 * sin(2 * PI * hz * 2.996 * t) * (0.5 + 0.5 * sin(0.9 * t))))), 0.4], [breath, 1.1]);
    return by(both, (t) => between(0, 7, t) * between(long, 8, t));
  }),
  /** Metal that something is drawn over, very slowly. */
  scrape: made("scrape", { from: 0.1, to: 0.6 }, (hz) => {
    const long = 9;
    const partials = [1, 1.48, 2.09, 2.71, 3.36].map((ratio) => ({ ratio, sways: some(0.11, 0.3), phase: some(0, 6) }));
    const drawn = by(
      partials.map(({ ratio, sways, phase }) => by(tone(long, (t) => hz * 2 * ratio * (1 + 0.012 * sin(2 * PI * sways * t + phase))), (t) => (0.5 + 0.5 * sin(2 * PI * sways * 1.7 * t + phase)) / ratio)).reduce((sum, one) => add(long, [sum], [one])),
      (t) => between(0, 4, t) * between(long, 5, t),
    );
    return add(long + 3, [drawn, 0.35], [echo(drawn, 4.5, 1700), 0.6]);
  }),
  /** A string that is plucked and stopped at once. */
  pulse: made("pulse", { to: 0.05 }, (hz) => {
    const teeth = pitches(0.42, [1, 1.004].flatMap((off) => Array.from({ length: 24 }, (_, i) => ({ hz: hz * off * (i + 1), loud: 1 / (i + 1) }))));
    return filter(by(teeth, (t) => min(1, t / 0.004) * (0.65 * exp(-t / 0.07) + 0.35 * exp(-t / 0.2))), "low", (t) => 140 + 750 * exp(-t / 0.05), 1.1);
  }),
  drum: made("drum", { to: 0.1 }, (hz) => add(0.8, [by(tone(0.8, (t) => hz * (1 + 1.6 * exp(-t / 0.025))), dies(0.17, 0.003))], [filter(by(noise(0.2, random), dies(0.02, 0.001)), "low", 600), 0.35])),
  /** Its three keys are three ways to strike the same small thing. */
  tick: () => KEYS.tick.map((_, n) => finish(filter(by(noise(0.1, random), dies(0.006 + 0.004 * n, 0.0006)), "band", 1700 + 500 * n, 3))),
  /** Many bows that tremble, and get louder until something else begins. */
  rise: made("rise", { from: 0.1, to: 0.25 }, (hz) => {
    const long = 8.2;
    const trembles = Array.from({ length: Math.ceil(long * 13) + 2 }, () => some(0.45, 1));
    const bows = by(pitches(long, [0.997, 1.003, 1.0595].flatMap((off) => partialsOf(hz * off, 7, 900, 1))), (t) => {
      const [stroke, share] = [Math.floor(t * 13), (t * 13) % 1];
      return trembles[stroke]! + (trembles[stroke + 1]! - trembles[stroke]!) * share;
    });
    return by(filter(bows, "low", (t) => 300 + 1300 * (t / long) ** 2), (t) => (t / 7.7) ** 2.2 * between(long, 7.7, t));
  }),
};

/** The pitches of a string: `dull` is the one above which hardly anything is left. */
const partialsOf = (hz: number, count: number, dull: number, falls: number): Pitch[] =>
  Array.from({ length: count }, (_, i) => ({ hz: hz * (i + 1), loud: exp(-(hz * (i + 1)) / dull) / (i + 1) ** falls, from: random() }));

/** A piano with felt over its strings, in the next room. */
export function felt(hz: number): Wave {
  const [stiff, long] = [0.00025 * sqrt(hz / 262), 6];
  const strings = partialsOf(hz, 14, 850, 0.7).flatMap(({ loud, from }, i): Pitch[] => {
    const n = i + 1;
    const at = hz * n * sqrt(1 + stiff * n * n);
    const lasts = (3.2 / (1 + 0.32 * n)) * sqrt(220 / hz);
    // The hammer strikes at an eighth of the string. It dies away fast at first, and then slowly, because its strings are not quite in tune.
    const struck = loud * abs(sin((PI * n) / 8.3));
    return [{ hz: at, loud: 0.72 * struck, from: from!, lasts: lasts * 0.35 }, { hz: at + some(0.12, 0.3), loud: 0.28 * struck, from: from!, lasts: lasts * 1.6 }];
  });
  const knocks = filter(by(noise(0.12, random), dies(0.018, 0.003)), "low", 320);
  const played = add(long, [by(pitches(long, strings), (t) => min(1, t / 0.007) * between(long, 2.5, t))], [knocks, 0.5]);
  return add(long + 1.5, [played, 0.8], [echo(played, 3.2, 1500), 0.28]);
}

/** Half as many samples, for what has nothing above 9 kHz. */
export function halved(of: Wave): Wave {
  const low = filter(filter(of, "low", 9000), "low", 9000);
  return wave(of.length / 2 / RATE, (t) => low[Math.round(t * RATE) * 2]!);
}

