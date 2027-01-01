import { add, by, chances, dies, echo, filter, finish, level, noise, pitches, seamless, settled, swells, tone, type Wave, wave } from "./kit";
import { BREATHES } from "../table";
import { felt, pitchOf } from "./instruments";

const { PI, exp, max, min, sin, tanh } = Math;

const random = chances(1977);
const some = (from: number, to: number) => from + (to - from) * random();
/** Several takes of one sound, so that nobody hears the same one twice in a row. */
const takes = (count: number, make: (n: number) => Wave): Wave[] => Array.from({ length: count }, (_, n) => make(n));
const hiss = (seconds: number) => noise(seconds, random);
/** From 0 to 1 between two moments. */
const between = (from: number, to: number, t: number) => max(0, min(1, (t - from) / (to - from)));
/** Goes up and down without a pattern, about so many times a second, from 0 to 1. */
function wavers(seconds: number, often: number): (t: number) => number {
  const points = Array.from({ length: Math.ceil(seconds * often) + 2 }, random);
  return (t) => {
    const place = min(max(t, 0) * often, points.length - 2);
    const share = place - Math.floor(place);
    return points[Math.floor(place)]! + (points[Math.floor(place) + 1]! - points[Math.floor(place)]!) * share * share * (3 - 2 * share);
  };
}

/** Something small and hard is struck: a few pitches that do not belong together and are gone at once. */
const knock = (hz: number, rings: number, partials: readonly number[] = [1, 1.71, 2.83]): Wave =>
  wave(rings * 9, (t) => min(1, t / 0.0004) * partials.reduce((sum, ratio) => sum + sin(2 * PI * hz * ratio * t) * exp((-t * ratio) / rings) / ratio, 0));
/** Something heavy is struck: a low pitch that falls. */
const thump = (hz: number, rings: number, falls = 1.4): Wave => by(tone(rings * 7, (t) => hz * (1 + falls * exp(-t / 0.02))), dies(rings, 0.003));
const burst = (kind: "low" | "band" | "high", hz: number, rings: number, q?: number): Wave => filter(by(hiss(rings * 8), dies(rings, 0.0008)), kind, hz, q);
/** Many small ones, one after another. */
const scatter = (seconds: number, count: number, at: (n: number) => number, make: (n: number) => Wave, loud: (t: number) => number = () => 1): Wave =>
  add(seconds, ...Array.from({ length: count }, (_, n) => at(n)).map((t, n) => [make(n), loud(t) * some(0.3, 1), t] as const));

/** The hum of the mains and of what hangs on it. It does the same every second. */
const mains = (seconds: number, falls: number, most: number) =>
  pitches(seconds, Array.from({ length: most }, (_, i) => i + 1).flatMap((n) => [[0, 1], [n, 0.07], [-n, 0.07]].map(([off, loud]) => ({ hz: 100 * n + off!, loud: loud! / n ** falls, from: (n * n) / 6 }))));

/** Air that a fan moves, and the beat of its blades. At full speed that does the same every second. */
const air = (seconds: number, speed: (t: number) => number): Wave => by(filter(filter(hiss(seconds), "low", (t) => 250 + 900 * speed(t)), "high", 120), (t) => speed(t) ** 2);
const blades = (seconds: number, speed: (t: number) => number): Wave =>
  add(
    seconds,
    [filter(by(tone(seconds, (t) => 118 * speed(t), (turns) => tanh(1.6 * sin(2 * PI * turns))), speed), "low", 700), 0.075],
    [by(tone(seconds, (t) => 353 * speed(t)), (t) => speed(t) ** 3), 0.012],
  );

/** A thin sheet of steel is struck: it rings with pitches that do not belong together, and moves air. */
const sheet = (hz: number, rings: number): Wave =>
  add(rings * 9, [knock(hz, rings, [1, 1.59, 2.14, 2.65, 3.6, 4.9])], [thump(hz * 0.36, rings * 0.6), 0.8], [burst("low", hz * 7, rings * 0.16), 1.1]);
/** Hinges that nobody has oiled for years stick and slip. */
function squeaks(seconds: number, hz: number, loud: (t: number) => number): Wave {
  const [sticks, turns] = [wavers(seconds, 55), wavers(seconds, 6)];
  const cry = tone(seconds, (t) => hz * (1 + 0.24 * turns(t) + (0.25 * t) / seconds), (n) => tanh(3 * sin(2 * PI * n)));
  return filter(by(cry, (t) => loud(t) * (0.1 + 0.9 * between(0.25, 0.6, sticks(t)))), "band", hz * 2.3, 1.6);
}

const beep = (hz: number, seconds: number) => by(tone(seconds, hz, (turns) => tanh(1.3 * sin(2 * PI * turns))), (t) => min(1, t / 0.006, (seconds - t) / 0.02));

/** Everything that code can make as well as a microphone. `static`, `lift-moves`, `server-runs`, `wind`, `room`, `lamp` and `alarm` can be repeated without a seam. */
export const EFFECTS = {
  // Bodies.
  heart: () => {
    const beat = (hz: number, rings: number) => thump(hz, rings, 0.6).map((x) => tanh(6 * x));
    // Small loudspeakers cannot play anything so low. They have the skin of the drum above it.
    const skin = (hz: number) => burst("low", hz, 0.016);
    return [finish(filter(add(0.75, [beat(50, 0.055)], [skin(420), 6], [beat(62, 0.04), 0.55, 0.27], [skin(520), 3.6, 0.27]), "low", 620))];
  },
  meets: () => {
    // Bows that tear at notes which do not belong together, over a blow that is felt more than heard.
    const tears = wavers(2.6, 17);
    const bows = [62, 63, 68, 74.4, 75].map((key, i) => {
      const hz = pitchOf(key);
      return [by(tone(2.6, (t) => hz * (1 + 0.05 * exp(-t / 0.07) + 0.006 * sin(2 * PI * (5.3 + 0.7 * i) * t)), (turns) => tanh(2.2 * sin(2 * PI * turns))), (t) => min(1, t / 0.02) * exp(-t / 0.55) * (0.6 + 0.4 * tears(t))), 0.2] as const;
    });
    const cry = filter(add(2.6, ...bows), "low", (t) => 700 + 3200 * exp(-t / 0.35));
    const breath = filter(by(hiss(1), (t) => min(1, t / 0.01) * exp(-t / 0.16)), "band", (t) => 700 + 1900 * exp(-t / 0.12), 1.2);
    return [finish(add(3, [thump(41, 0.2, 1.2), 1.1], [burst("low", 900, 0.03), 0.7], [cry], [breath, 0.5], [echo(cry, 1.6, 1500), 0.3]), { to: 0.6 })];
  },
  hit: () => takes(3, (n) => finish(add(0.4, [thump(62 + 6 * n, 0.05)], [burst("low", 1100 + 250 * n, 0.018), 1.1], [burst("band", 2400, 0.007, 1.2), 0.5], [burst("low", 500, 0.05), 0.4, 0.035]))),
  slurp: () =>
    takes(3, (n) => {
      const long = 0.62 + 0.14 * n;
      const [wet, moves] = [wavers(long, 38), wavers(long, 9)];
      const air = by(hiss(long), (t) => (0.12 + wet(t) ** 3) * between(0, 0.07, t) * between(long, long - 0.05, t) * (0.6 + 0.4 * (t / long)));
      const mouth = add(long, [filter(air, "band", (t) => 650 + 750 * (t / long) + 260 * moves(t), 2.6)], [filter(air, "band", (t) => 2100 + 900 * (t / long) + 500 * moves(t), 3), 0.5], [filter(air, "high", 4200), 0.05]);
      return finish(add(long + 0.1, [mouth], [lips(), 0.35, long - 0.03]), { from: 0.02 });
    }),
  sip: () =>
    takes(3, (n) => {
      const long = 0.55 + 0.12 * n;
      const gurgles = scatter(long, 22, () => some(0.02, long - 0.06), () => bubble(some(320, 780), some(0.012, 0.03)), (t) => 0.4 + 0.6 * (t / long));
      const wet = wavers(long, 26);
      const air = filter(by(hiss(long), (t) => (0.25 + wet(t) ** 2) * between(0, 0.09, t) * between(long, long - 0.08, t)), "band", (t) => 1250 + 420 * (t / long), 3.4);
      return finish(add(long, [air], [gurgles, 0.5]), { from: 0.02 });
    }),
  swallow: () => takes(3, (n) => finish(add(0.4, [bubble(150 + 14 * n, 0.03, 1.2)], [burst("low", 420, 0.02), 0.5], [bubble(210 + 20 * n, 0.024, 2.4), 0.8, 0.13 + 0.02 * n], [burst("band", 900, 0.006), 0.25, 0.14 + 0.02 * n]))),
  cloth: () => takes(3, (n) => finish(filter(by(hiss(0.5), swells(0.13, 0.07)), "band", (t) => 700 + 1500 * swells(0.14 + 0.03 * n, 0.09)(t), 0.8), { from: 0.02, to: 0.1 })),

  // The ghost.
  stomp: () => takes(3, (n) => finish(add(0.5, [thump(44 + 4 * n, 0.07, 0.9)], [burst("low", 520 + 90 * n, 0.03), 0.8, 0.004], [burst("band", 1500, 0.008), 0.18, 0.002]))),
  drag: () =>
    takes(3, (n) => {
      const [rough, slow] = [wavers(0.6, 55), wavers(0.6, 8)];
      // It comes in two tugs, as the foot does.
      const tugs = (t: number) => swells(0.12, 0.09)(t) + 0.8 * swells(0.38 + 0.03 * n, 0.1)(t);
      const scrape = by(hiss(0.6), (t) => (0.3 + rough(t) ** 2) * tugs(t));
      const plugs = scatter(0.6, 5, () => some(0.05, 0.5), () => knock(some(1700, 3100), 0.003));
      return finish(add(0.6, [filter(scrape, "band", (t) => 480 + 500 * slow(t), 0.9)], [filter(scrape, "high", 2600), 0.1], [plugs, 0.05]), { from: 0.03, to: 0.08 });
    }),
  swing: () => takes(2, (n) => finish(filter(by(hiss(0.36), (t) => swells(0.12, 0.055)(t)), "band", (t) => 480 + (1300 + 200 * n) * swells(0.11, 0.06)(t), 1.5), { from: 0.02, to: 0.06 })),
  // A wet hand along steel, which rings the higher the shorter it gets.
  wipe: () =>
    takes(2, (n) => {
      const [wet, rough] = [wavers(0.65, 32), wavers(0.65, 90)];
      const slides = by(hiss(0.65), (t) => between(0, 0.1, t) * between(0.63, 0.5, t) * (0.35 + 0.65 * wet(t)) * (0.6 + 0.4 * rough(t)));
      const rings = tone(0.65, (t) => 1900 + 160 * n + 1300 * (t / 0.65) ** 1.5);
      return finish(add(0.65, [filter(slides, "band", (t) => 700 + 1100 * (t / 0.65), 1.4)], [filter(slides, "high", 3600), 0.16], [by(rings, (t) => between(0.05, 0.3, t) * between(0.64, 0.55, t) * rough(t) ** 2), 0.05]), { from: 0.02, to: 0.06 });
    }),
  flick: () =>
    takes(2, (n) => {
      const whips = filter(by(hiss(0.5), swells(0.13, 0.035)), "band", (t) => 700 + (1700 + 250 * n) * swells(0.13, 0.05)(t), 1.4);
      const drops = scatter(0.5, 9, () => some(0.2, 0.44), () => bubble(some(700, 1500), some(0.004, 0.009)), () => some(0.3, 1));
      return finish(add(0.5, [whips], [drops, 0.3]), { from: 0.02, to: 0.05 });
    }),
  // Knees and body hit the floor at 0.88 and 1.5 seconds, as `figure/defeat.ts` lets them, and its screen dies meanwhile.
  collapse: () => {
    const long = 2.7;
    const [rough, slow, breaks] = [wavers(long, 60), wavers(long, 7), wavers(long, 15)];
    const dies = filter(by(tone(long, (t) => 120 * exp(-t / 1.6) + 6 * breaks(t), (turns) => tanh(4 * sin(2 * PI * turns))), (t) => between(0, 0.05, t) * between(2.1, 0.9, t) * (0.35 + 0.65 * breaks(t))), "low", (t) => 1500 * exp(-t / 1.1) + 160);
    const sinks = filter(by(hiss(long), (t) => between(1.55, 1.9, t) * between(2.65, 2.2, t) * (0.3 + rough(t) ** 2)), "band", (t) => 320 + 260 * slow(t), 1);
    const rattles = scatter(long, 24, () => some(1.45, 1.95), () => knock(some(900, 2700), 0.004), (t) => exp(-(t - 1.45) / 0.18));
    return [finish(add(long, [dies, 0.3], [thump(58, 0.07), 0.8, 0.86], [burst("low", 700, 0.03), 0.5, 0.86], [thump(43, 0.13, 1.1), 1.2, 1.48], [burst("low", 950, 0.045), 0.9, 1.48], [rattles, 0.25], [sinks, 0.7]), { to: 0.3 })];
  },
  cables: () =>
    takes(2, (n) => {
      const flutter = wavers(0.8, 48);
      const flies = filter(by(hiss(0.45), (t) => swells(0.08, 0.07)(t) * (0.35 + 0.65 * flutter(t))), "band", (t) => 700 + 2300 * between(0, 0.13, t), 1.3);
      const rattles = scatter(0.8, 26, () => 0.1 + 0.5 * random() ** 1.6, () => knock(some(900, 2600), 0.004), (t) => exp(-(t - 0.1) / 0.18));
      return finish(add(0.8, [flies, 1.6], [rattles, 0.3], [burst("band", 1500 + 200 * n, 0.01), 0.5, 0.13]));
    }),
  caught: () => {
    const [creaks, rough] = [wavers(0.7, 30), wavers(0.7, 5)];
    const tight = filter(by(hiss(0.7), (t) => creaks(t) ** 4 * between(0.05, 0.14, t) * between(0.68, 0.45, t)), "band", (t) => 620 + 500 * rough(t), 7);
    return [finish(add(0.75, [burst("band", 1300, 0.012), 0.9], [thump(75, 0.04), 0.8], [tight, 2.2]))];
  },
  shock: () =>
    takes(3, (n) => {
      const [torn, breaks] = [wavers(0.5, 70), wavers(0.5, 24)];
      const buzz = tone(0.5, (t) => 100 + 70 * breaks(t), (turns) => tanh(5 * sin(2 * PI * turns)));
      const broken = by(buzz, (t) => (breaks(t) > 0.45 ? torn(t) : 0) * exp(-t / 0.16));
      return finish(filter(add(0.5, [thump(80 + 8 * n, 0.05)], [burst("low", 1500, 0.02), 0.8], [broken, 0.5], [by(hiss(0.5), (t) => (breaks(t) > 0.5 ? 0.35 : 0) * exp(-t / 0.13)), 0.6]), "low", 4200));
    }),
  // The screens.
  static: () => {
    const torn = wavers(3.7, 14);
    const snow = by(hiss(3.7), (t) => 0.5 + 0.5 * torn(t));
    return [level(add(3, [seamless(filter(filter(snow, "low", 3800), "high", 500), 0.7), 0.5], [settled(filter(mains(6, 1.1, 14), "low", 1300)), 0.035]))];
  },
  // Somebody falls apart into pixels: many small beeps that fall, over glass that is crushed to dust.
  shatters: () => {
    const long = 2.4;
    const steps = [0, 3, 7, 10, 12, 15, 19];
    const beeps = scatter(long, 70, (n) => (n / 70) ** 1.4 * (long - 0.25), (n) => by(tone(0.09, 440 * 2 ** ((steps[n % 7]! + 24 - n * 0.36) / 12), (turns) => tanh(4 * sin(2 * PI * turns))), dies(0.022)), (t) => 1 - (0.8 * t) / long);
    const dust = scatter(long, 160, () => some(0, long - 0.2), () => burst("band", some(3200, 8200), some(0.0012, 0.006), 3), (t) => exp(-t * 1.3));
    const sinks = by(tone(long, (t) => 190 * 2 ** (-1.4 * t)), (t) => between(0, 0.15, t) * between(long, 0.6, t));
    const all = add(long, [filter(beeps, "low", 4200), 0.6], [dust, 0.7], [sinks, 0.4]);
    return [finish(add(3.4, [all], [echo(all, 1.6, 3000), 0.35]), { to: 0.6 })];
  },
  // A machine works on somebody: a hum that climbs for as long as it takes, a heart in it, and drives that write.
  recovers: () => {
    const long = 8.4;
    const climbs = (t: number) => 2 ** (min(t, 8) / 8);
    const hum = filter(add(long, [tone(long, (t) => 55 * climbs(t), (turns) => tanh(2 * sin(2 * PI * turns)))], [tone(long, (t) => 82.6 * climbs(t), (turns) => tanh(2 * sin(2 * PI * turns))), 0.6]), "low", (t) => 220 + 190 * t);
    const choir = add(long, ...[1, 1.5, 2.01, 3.02].map((ratio, n) => [by(tone(long, (t) => 220 * ratio * climbs(t) * (1 + 0.004 * sin(2 * PI * (4.6 + n * 0.4) * t))), (t) => (t / long) ** 1.6), 0.12 / (n + 1)] as const));
    const writes = scatter(long, 120, (n) => (long - 0.1) * (n / 120) ** 0.72, () => burst("band", some(1500, 3400), some(0.001, 0.005), 3), (t) => 0.35 + (0.65 * t) / long);
    const beats = add(long, ...Array.from({ length: 10 }, (_, n) => [thump(52, 0.07), 0.9, n * 0.82] as const), ...Array.from({ length: 10 }, (_, n) => [thump(60, 0.05), 0.55, n * 0.82 + 0.25] as const));
    return [finish(add(long, [by(hum, (t) => min(1, t / 0.5)), 0.55], [choir], [writes, 0.4], [beats, 0.8]), { from: 0.05, to: 0.2 })];
  },
  // They are there: what was held back lets go, bells that open upwards, and something wet that gets through glass.
  returns: () => {
    const long = 3;
    const rush = filter(by(hiss(long), (t) => (t < 0.35 ? (t / 0.35) ** 2 : exp(-(t - 0.35) * 2.4))), "band", (t) => 500 + 2400 * exp(-((t - 0.35) ** 2) / 0.05), 0.8);
    const bells = [50, 57, 62, 66, 69].map((key, n) => [knock(pitchOf(key + 12), 0.5, [1, 2.003, 3.01]), 0.24, 0.3 + n * 0.07] as const);
    const wet = scatter(long, 26, () => some(0.35, 1.5), () => bubble(some(240, 700), some(0.01, 0.03), some(3, 9)));
    const all = add(long, [rush, 0.9], ...bells, [thump(44, 0.28), 1.1, 0.33], [wet, 0.3]);
    return [finish(add(4.2, [all], [echo(all, 2.2, 3400), 0.4]), { from: 0.01, to: 0.9 })];
  },
  dives: () => [
    finish(add(1.5, [filter(by(hiss(1.2), (t) => between(0, 0.1, t) * between(1.2, 0.7, t)), "band", (t) => 90 + 2400 * exp(-t / 0.28), 1.6), 1.3], [by(tone(1.4, (t) => 30 + 85 * exp(-t / 0.35)), (t) => between(0, 0.12, t) * between(1.4, 0.6, t)), 0.7]), { from: 0.03, to: 0.2 }),
  ],
  emerges: () => {
    const crackles = scatter(1.7, 70, () => 1.15 * random() ** 0.5, () => burst("band", some(900, 4200), some(0.001, 0.005)), (t) => 0.1 + 0.9 * (t / 1.15) ** 2);
    const rises = filter(by(hiss(1.3), (t) => (t / 1.15) ** 2 * between(1.28, 1.15, t)), "band", (t) => 140 + 1500 * between(0, 1.15, t) ** 2, 1.4);
    return [finish(add(2, [rises], [crackles, 0.5], [thump(38, 0.16, 1), 0.9, 1.13], [burst("low", 900, 0.05), 0.8, 1.13]), { from: 0.05, to: 0.25 })];
  },
  // What it does to the building.
  "lamps-out": () => {
    const falls = filter(by(tone(1.1, (t) => 100 * (0.35 + 0.65 * exp(-t / 0.35)), (turns) => tanh(3 * sin(2 * PI * turns))), (t) => 0.4 * exp(-t / 0.3) * between(1.1, 0.8, t)), "low", 750);
    return [finish(add(1.6, [thump(68, 0.06)], [burst("low", 1600, 0.012), 0.8], [knock(430, 0.02, [1, 1.6, 2.3]), 0.3], [falls, 0.8, 0.02], [knock(2350, 0.05, [1, 1.33]), 0.035, 0.42], [knock(2080, 0.05, [1, 1.33]), 0.025, 0.71]), { to: 0.2 })];
  },
  "lamps-on": () => {
    const tries = [0, 0.34, 0.95].map((at) => [add(0.3, [knock(2200, 0.018, [1, 1.4]), 0.25], [by(mains(0.16, 0.9, 12), dies(0.04)), 0.12]), 1, at] as const);
    return [finish(filter(add(1.7, ...tries, [by(mains(0.7, 1, 10), (t) => between(0, 0.05, t) * between(0.7, 0.1, t)), 0.09, 1]), "low", 4500), { to: 0.2 })];
  },
  "cables-grow": () => {
    const crawls = scatter(1.5, 60, (n) => 0.02 + (n / 60) ** 0.8 * 1.15 + some(0, 0.03), () => filter(by(hiss(0.09), swells(0.03, some(0.008, 0.02))), "band", some(500, 2100), 2.5), (t) => 0.4 + 0.6 * t);
    return [finish(add(1.5, [crawls], [thump(70, 0.05), 0.3, 1.2], [burst("band", 900, 0.02), 0.4, 1.2]), { to: 0.1 })];
  },
  "lift-moves": () => {
    const shakes = wavers(5, 6);
    const motor = wave(4, (t) => (0.85 + 0.15 * sin(PI * t) * sin(5 * PI * t)) * (sin(2 * PI * 48 * t) + 0.5 * sin(2 * PI * 96.5 * t + 1) + 0.3 * sin(2 * PI * 145 * t) + 0.12 * sin(2 * PI * 289 * t)));
    const rumbles = add(5, [filter(filter(hiss(5), "low", 240), "low", 240), 1.6], [filter(by(hiss(5), (t) => shakes(t) ** 3), "band", 760, 5), 0.25]);
    return [level(add(4, [motor, 0.3], [seamless(rumbles, 1)]))];
  },
  "lift-rings": () => [finish(by(add(2, [knock(612, 0.42, [1, 2.41, 3.9])], [knock(608.6, 0.36, [1, 2.4]), 0.6]), (t) => between(0, 0.004, t)), { to: 0.4 })],

  // Items. Each begins when somebody clicks, and hits when the server says so.
  duster: () => {
    const shakes = wavers(0.8, 60);
    const mist = by(hiss(0.8), (t) => between(0.15, 0.17, t) * (t < 0.52 ? 1 - 0.35 * between(0.17, 0.52, t) : 0.65 * exp(-(t - 0.52) / 0.03)) * (0.85 + 0.15 * shakes(t)));
    return [finish(add(0.8, [filter(filter(mist, "band", 4300, 0.6), "low", 7500), 0.5], [filter(mist, "band", 850, 1), 0.35], [knock(1500, 0.004), 0.12, 0.14], [knock(1150, 0.004), 0.08, 0.53]))];
  },
  keycaps: () => {
    const falls = Array.from({ length: 17 }, () => ({ at: some(0.27, 0.62), hz: some(1500, 3300) }));
    // Each of them jumps a few times, and every time less.
    const jumps = falls.flatMap(({ at, hz }) => [0, 1, 2, 3].map((n) => ({ at: at + 0.16 * (1 - 0.55 ** n), hz, loud: 0.55 ** n })));
    return [finish(add(1.2, [filter(by(hiss(0.3), swells(0.16, 0.05)), "band", 900, 1.2), 0.3], ...jumps.map(({ at, hz, loud }) => [knock(hz * some(0.97, 1.03), some(0.0025, 0.005)), loud * some(0.12, 0.4), at] as const)))];
  },
  keyboard: () => {
    const plate = add(0.4, [knock(390, 0.02, [1, 1.87, 3.1, 4.6])], [burst("low", 2600, 0.01), 1.3], [thump(110, 0.03), 0.9]);
    const loose = scatter(0.7, 14, () => 0.05 + 0.45 * random() ** 1.5, () => knock(some(1600, 3100), 0.004), (t) => exp(-t / 0.2));
    return [finish(add(1, [filter(by(hiss(0.4), swells(0.2, 0.06)), "band", (t) => 400 + 1800 * between(0.05, 0.25, t), 1.4), 0.7], [plate, 1, 0.3], [loose, 0.22, 0.31]))];
  },
  mouse: () => {
    const whirls = filter(by(hiss(0.4), (t) => 0.6 * swells(0.09, 0.035)(t) + swells(0.25, 0.04)(t)), "band", (t) => 700 + 1100 * (swells(0.09, 0.05)(t) + 1.3 * swells(0.25, 0.05)(t)), 1.8);
    return [finish(add(0.8, [whirls, 0.8], [knock(820, 0.008, [1, 1.9, 2.7]), 0.8, 0.33], [burst("low", 2100, 0.012), 1.2, 0.33], [thump(95, 0.035), 0.8, 0.33], [knock(1700, 0.004), 0.12, 0.47], [knock(1900, 0.004), 0.06, 0.55]))];
  },
  trap: () => [finish(add(0.9, [filter(by(hiss(0.4), swells(0.2, 0.09)), "band", 1100, 1), 0.12], [knock(760, 0.006), 0.6, 0.36], [burst("low", 900, 0.012), 0.6, 0.36], [knock(1750, 0.008, [1, 1.52, 2.2]), 0.5, 0.52], [knock(1420, 0.012, [1, 1.52]), 0.4, 0.6]))],
  snare: () => {
    const flutter = wavers(1, 34);
    const lashes = filter(by(hiss(0.9), (t) => exp(-t / 0.2) * (0.3 + 0.7 * flutter(t))), "band", (t) => 900 + 1500 * exp(-t / 0.1), 1.2);
    const current = filter(by(mains(0.9, 0.7, 24), (t) => (flutter(t) > 0.4 ? 1 : 0.15) * exp(-t / 0.25)), "low", 2200);
    return [finish(add(1, [burst("low", 3200, 0.008), 1.4], [knock(980, 0.02, [1, 1.47, 2.1, 2.9]), 0.9], [thump(70, 0.06), 0.9], [lashes, 0.9, 0.01], [current, 0.16, 0.04]))];
  },
  fire: () => {
    const [licks, roars] = [wavers(2.5, 9), wavers(2.5, 3)];
    const lasts = (t: number) => between(0, 0.12, t) * between(2.35, 1.75, t);
    const roar = filter(by(hiss(2.5), (t) => lasts(t) * (0.45 + 0.35 * licks(t) + 0.5 * roars(t) + 0.8 * exp(-t / 0.2))), "low", (t) => 330 + 700 * exp(-t / 0.18) + 160 * licks(t));
    const crackles = scatter(2.5, 58, () => some(0.1, 2.1), () => add(0.05, [burst("band", some(1100, 3600), some(0.0008, 0.003))]), lasts);
    return [finish(add(2.5, [roar, 1.5], [crackles, 0.55]), { from: 0.02, to: 0.15 })];
  },

  // The closets that people hide in.
  "closet-opens": () => takes(2, (n) => finish(add(0.75, [knock(1350 + 130 * n, 0.005), 0.45], [sheet(205 + 15 * n, 0.02), 0.4, 0.015], [squeaks(0.6, 560 + 70 * n, swells(0.2, 0.12)), 0.3, 0.03]), { to: 0.1 })),
  "closet-shuts": () => takes(2, (n) => finish(add(0.7, [squeaks(0.2, 690, swells(0.07, 0.05)), 0.14], [sheet(172 + 12 * n, 0.045), 1, 0.12], [knock(1180 + 90 * n, 0.006), 0.4, 0.2]), { to: 0.12 })),
  "closet-rattles": () => {
    const blows = [0, 0.13, 0.2, 0.34, 0.45, 0.52, 0.64].map((at) => [sheet(some(165, 215), some(0.018, 0.03)), some(0.45, 1), at] as const);
    return [finish(add(1, ...blows, [scatter(0.8, 18, () => some(0, 0.72), () => knock(some(1100, 2400), 0.004)), 0.2]), { to: 0.1 })];
  },
  "closet-bursts": () => {
    const loose = scatter(1, 20, () => 0.03 + 0.7 * random() ** 1.7, () => knock(some(900, 2600), some(0.003, 0.007)), (t) => exp(-t / 0.25));
    // They fly open, and hit the wall beside them.
    return [finish(add(1.3, [burst("low", 3000, 0.012), 1.2], [thump(58, 0.07), 1.1], [sheet(148, 0.085)], [sheet(186, 0.06), 0.8, 0.11], [sheet(163, 0.05), 0.4, 0.27], [loose, 0.3]), { to: 0.25 })];
  },
  "closet-creaks": () => {
    // Steel gives way under somebody's weight, with a crack, and swings back.
    const groans = squeaks(1.9, 215, (t) => swells(0.55, 0.3)(t) + 0.6 * swells(1.35, 0.2)(t));
    const cracks = add(2.4, [sheet(118, 0.12), 0.9, 0.2], [sheet(131, 0.09), 0.6, 1.15]);
    return [finish(add(2.6, [groans, 0.6], [cracks], [echo(cracks, 1.8, 1700), 0.3]), { from: 0.02, to: 0.4 })];
  },

  // Servers.
  spark: () =>
    takes(2, () => {
      const [arcs, burns] = [wavers(0.9, 28), wavers(0.9, 9)];
      // The mains break through a hundred times a second.
      const arc = by(hiss(0.9), (t) => (arcs(t) * burns(t) > 0.22 ? 1 : 0.02) * max(0, sin(2 * PI * 50 * t) ** 2 - 0.35) * exp(-t / 0.24));
      const late = scatter(1.2, 9, () => some(0.5, 1.1), () => burst("band", some(1800, 4200), 0.002), (t) => exp(-(t - 0.5) / 0.3));
      return finish(filter(add(1.25, [burst("low", 4200, 0.007), 1.3], [thump(90, 0.03), 0.6], [filter(arc, "high", 900), 1.1], [late, 0.4]), "low", 6000));
    }),
  "server-starts": () => {
    const speed = (t: number) => (t < 0.12 ? 0 : (1 - exp(-(t - 0.12) / 0.75)) * (1 + 0.16 * swells(1.5, 0.5)(t)));
    return [finish(add(4, [knock(900, 0.006), 0.3], [burst("low", 1400, 0.01), 0.3], [by(add(4, [air(4, speed)], [blades(4, speed)]), (t) => between(4, 2.7, t))], [beep(784, 0.09), 0.05, 1.75], [beep(1046, 0.12), 0.05, 1.88]), { to: 0.4 })];
  },
  "server-runs": () => [level(add(4, [seamless(air(5, () => 1), 1)], [settled(blades(8, () => 1))]))],
  asks: () => [finish(filter(add(0.3, [beep(587, 0.05)], [beep(587, 0.07), 1, 0.11]), "low", 1600))],
  right: () => [finish(filter(add(0.35, [beep(587, 0.06)], [beep(880, 0.12), 0.9, 0.08]), "low", 1900), { to: 0.05 })],
  wrong: () => [finish(filter(add(0.45, [beep(147, 0.16)], [beep(139, 0.22), 1, 0.17]).map((x) => tanh(3 * x)), "low", 900), { to: 0.05 })],
  refused: () => [finish(add(0.15, [knock(310, 0.012, [1, 1.5])], [burst("low", 700, 0.01), 0.7]))],

  // The building.
  "chain-falls": () =>
    takes(2, () => {
      const link = () => knock(some(1900, 4400), some(0.006, 0.018), [1, 1.43, 2.17]);
      // The padlock springs open, the links run over the bar, and all of it comes down in a heap.
      const runs = scatter(0.5, 15, () => some(0.02, 0.4), link, (t) => 0.25 + 1.2 * t);
      const lands = scatter(1.1, 34, () => 0.39 + 0.42 * random() ** 2.4, link, (t) => exp(-(t - 0.39) / 0.16));
      return finish(add(1.3, [knock(1240, 0.014, [1, 1.6, 2.4]), 0.7], [runs, 0.4], [lands], [thump(135, 0.03), 0.7, 0.39], [knock(870, 0.02, [1, 1.52, 2.6]), 0.8, 0.41]), { to: 0.2 });
    }),
  wind: () => {
    const [blows, whistles, turns] = [wavers(17, 0.45), wavers(17, 0.6), wavers(17, 0.9)];
    const gusts = filter(filter(by(hiss(17), (t) => 0.25 + 0.75 * blows(t) ** 1.5), "low", (t) => 180 + 420 * blows(t)), "high", 70);
    const cracks = filter(by(hiss(17), (t) => whistles(t) ** 3), "band", (t) => 480 + 330 * turns(t), 11);
    return [level(seamless(add(17, [gusts], [cracks, 0.5]), 3))];
  },
  room: () => {
    const moves = wavers(12, 0.5);
    return [level(add(10, [seamless(add(12, [filter(filter(hiss(12), "low", 140), "low", 210)], [filter(by(hiss(12), (t) => 0.5 + 0.5 * moves(t)), "band", 310, 1.5), 0.05]), 2)], [tone(10, 50), 0.01]))];
  },
  lamp: () => {
    const buzz = filter(by(hiss(5), (t) => max(0, sin(2 * PI * 50 * t) ** 2 - 0.6)), "band", 2600, 1);
    return [level(add(4, [settled(filter(mains(8, 0.9, 30), "low", 1900)), 0.4], [seamless(buzz, 1), 0.35]))];
  },
  drip: () =>
    takes(5, (n) => {
      const drop = add(0.4, [bubble(760 + 170 * n, some(0.018, 0.035), 5)], [burst("high", 2500, 0.0015), 0.12], [bubble(1050 + 140 * n, 0.012, 7), 0.3, some(0.05, 0.1)]);
      return finish(add(1.6, [drop], [echo(drop, 1.2, 2600), 0.35]), { to: 0.3 });
    }),
  alarm: () => {
    // Two old sirens that are not quite in tune, far down a corridor.
    const [both, turns] = [2 * BREATHES, (2 * PI) / BREATHES];
    const wails = (hz: number, late: number) => tone(both, (t) => hz * (1 + 0.24 * sin(turns * (t - late))), (n) => tanh(1.5 * sin(2 * PI * n)));
    const heard = filter(by(add(both, [wails(935 / BREATHES, 0)], [wails(942 / BREATHES, 0.05), 0.8]), (t) => 0.68 + 0.32 * sin(turns * t)), "low", 950);
    return [level(settled(add(both, [heard, 0.5], [echo(heard, 2, 1100), 0.6])))];
  },

  // From somewhere in the building: an old telephone that stops when nobody comes, and somebody who walks upstairs, where nobody is.
  phone: () => {
    const ring = (long: number) => {
      const strikes = Array.from({ length: Math.floor(long * 22) }, (_, n) => [knock(n % 2 ? 1180 : 1490, 0.05, [1, 2.02, 2.97]), some(0.7, 1), n / 22] as const);
      return add(long + 0.4, ...strikes);
    };
    const rings = add(7.4, [ring(1.1)], [ring(1.1), 1, 2.6], [ring(0.45), 1, 5.2]);
    return [finish(filter(add(9, [rings, 0.25], [echo(filter(rings, "low", 2100), 3, 1200)]), "low", 1500), { to: 1 })];
  },
  overhead: () =>
    takes(2, (n) => {
      const steps = Array.from({ length: 6 + 2 * n }, (_, i) => [add(0.5, [thump(some(62, 74), 0.05), 0.5], [burst("low", 900, 0.03), 1.3], [knock(some(300, 380), 0.03, [1, 1.7, 2.6]), 0.5]), some(0.6, 1), i * (0.62 + 0.1 * n) + some(0, 0.05)] as const);
      const walks = add(6.5, ...steps);
      return finish(filter(add(8, [walks], [echo(walks, 1.6, 700), 0.6]), "low", 800), { to: 0.8 });
    }),
  // What everybody hears: one more server runs, time runs out, and somebody is ready.
  progress: () => [finish(add(4.5, [felt(pitchOf(50)), 0.9], [felt(pitchOf(57)), 0.7, 0.16], [felt(pitchOf(64)), 0.55, 0.32], [thump(49, 0.14), 0.5]), { to: 1.5 })],
  hurries: () => takes(2, (n) => finish(add(0.5, [knock(1750 - 420 * n, 0.012, [1, 1.62, 2.4])], [thump(92 - 8 * n, 0.035), 0.8], [burst("low", 1400, 0.006), 0.6]))),
  ready: () => [finish(add(1.6, [felt(pitchOf(62)), 0.8], [felt(pitchOf(69)), 0.7, 0.11]), { to: 0.6 })],
  // The point of a pin goes into a board, and the board answers.
  pin: () => [finish(add(0.35, [knock(1320, 0.008, [1, 1.48]), 0.7], [thump(210, 0.03), 0.8, 0.012], [felt(pitchOf(67)), 0.5, 0.02]), { to: 0.2 })],

  // Two birds in front of the building, who do not know of anything.
  birds: () => {
    const sings = (hz: number, notes: number) =>
      add(notes * 0.13 + 0.2, ...Array.from({ length: notes }, (_, n) => [by(tone(0.1, (t) => hz * (1 + 0.16 * sin(2 * PI * (9 * t + n / 3)) - 1.4 * t)), swells(0.045, 0.022)), some(0.5, 1), n * 0.13 + some(0, 0.02)] as const));
    const song = add(3.6, [sings(3900, 5)], [sings(3100, 3), 0.6, 0.9], [sings(4200, 6), 0.8, 1.7], [sings(3200, 4), 0.5, 2.8]);
    return [finish(add(4.4, [song], [echo(song, 1.2, 3000), 0.4]), { to: 0.8 })];
  },

  // Pages.
  button: () => takes(2, (n) => finish(add(0.12, [knock(1250 + 180 * n, 0.003)], [burst("low", 900, 0.006), 0.8], [knock(900, 0.003), 0.25, 0.055]))),
  paper: () =>
    takes(3, (n) => {
      const slides = (t: number) => swells(0.09, 0.05)(t) + 0.7 * swells(0.25 + 0.04 * n, 0.06)(t);
      const crackles = scatter(0.5, 80, () => some(0.02, 0.42), () => burst("band", some(1400, 5200), some(0.0008, 0.004), 1.2), slides);
      return finish(filter(add(0.5, [crackles], [filter(by(hiss(0.5), slides), "band", 3000, 0.6), 0.2]), "low", 7000), { from: 0.01, to: 0.08 });
    }),
  // The scenes after a match.
  // Two low notes that rub against each other, and a room that breathes. It comes nearer for as long as it lasts.
  dread: () => {
    const long = 10;
    const [slow, moves] = [wavers(long, 0.7), wavers(long, 2)];
    const strings = pitches(long, [[36.7, 1], [38.9, 0.55], [73.4, 0.8], [77.8, 0.6], [146.8, 0.3], [155.6, 0.3], [220, 0.09], [233, 0.11], [311, 0.05]].map(([hz, loud]) => ({ hz: hz!, loud: loud!, from: random() })));
    // Small speakers do not play the lowest of it, only what it adds above.
    const low = filter(strings.map((x) => tanh(3 * x)), "low", (t) => 500 + 110 * t);
    const breath = filter(by(hiss(long), (t) => 0.2 + 0.8 * moves(t)), "band", (t) => 260 + 260 * slow(t), 3);
    return [finish(by(add(long, [filter(filter(low, "high", 110), "high", 110), 0.7], [breath, 0.7]), (t) => (0.45 + 0.55 * between(0, 6, t)) * (0.75 + 0.25 * slow(t)) * between(long, 8.4, t)), { from: 0.5, to: 1 })];
  },
  // It lasts as long as `CLIMBS` in `score.ts`, and stops at once.
  climbs: () => {
    const long = 2.4;
    const shakes = wavers(long, 19);
    const bows = [50, 51, 57, 62.4, 63].map((key, i) => {
      const hz = pitchOf(key);
      return [by(tone(long, (t) => hz * 2 ** (1.1 * (t / long) ** 1.6) * (1 + 0.008 * sin(2 * PI * (5 + 0.6 * i) * t)), (turns) => tanh(2.4 * sin(2 * PI * turns))), (t) => 0.5 + 0.5 * shakes(t + 0.013 * i)), 0.2] as const;
    });
    const air = filter(hiss(long), "band", (t) => 400 + 2800 * (t / long) ** 2, 1.4);
    return [finish(by(filter(add(long, ...bows, [air, 0.35]), "low", (t) => 500 + 4200 * (t / long) ** 2), (t) => (t / long) ** 2.2), { from: 0.1, to: 0.03 })];
  },
  gore: () =>
    takes(3, (n) => {
      const wet = wavers(0.5, 45);
      const tears = filter(by(hiss(0.5), (t) => between(0, 0.012, t) * exp(-t / 0.09) * (0.3 + 0.7 * wet(t))), "band", (t) => 900 + 200 * n + 1500 * exp(-t / 0.05), 1.3);
      const drops = scatter(0.6, 14, () => 0.03 + 0.45 * random() ** 1.6, () => bubble(some(280, 900), some(0.006, 0.02), 4), (t) => exp(-t / 0.25));
      return finish(add(0.65, [thump(52 + 5 * n, 0.09), 1], [burst("low", 1700, 0.014), 0.9], [tears, 1.3], [drops, 0.5], [knock(2100 + 240 * n, 0.03, [1, 1.52]), 0.05]), { to: 0.1 });
    }),
  burns: () => {
    const long = 7;
    const [licks, gusts] = [wavers(long, 10), wavers(long, 2.5)];
    const roar = filter(by(hiss(long), (t) => 0.3 + 0.35 * licks(t) + 0.5 * gusts(t)), "low", (t) => 330 + 420 * gusts(t) + 200 * licks(t));
    const crackles = scatter(long, 190, () => some(0, long - 0.06), () => burst("band", some(1100, 4600), some(0.0007, 0.004)));
    const cracks = scatter(long, 14, () => some(0, long - 0.2), () => add(0.15, [burst("low", some(1200, 2600), 0.006)], [knock(some(380, 800), 0.008), 0.4]));
    return [level(seamless(add(long, [roar, 1.5], [crackles, 0.7], [cracks, 0.9]), 1))];
  },
  // Flakes in the air, and three notes that let go.
  ashes: () => {
    const long = 3.6;
    const flakes = scatter(long, 90, () => some(0, long - 0.3), () => burst("band", some(2600, 6500), some(0.001, 0.006), 2), (t) => 1 - t / long);
    const air = filter(by(hiss(long), (t) => between(0, 0.6, t) * between(long, 1.2, t)), "band", (t) => 2600 - 420 * t, 1.1);
    const bells = [74, 69, 65].map((key, n) => [knock(pitchOf(key), 0.35, [1, 2.003]), 0.16, 0.25 + 0.75 * n] as const);
    const all = add(long, [flakes, 0.35], [air, 0.35], ...bells);
    return [finish(add(6, [all], [echo(all, 3, 2400), 0.45]), { from: 0.1, to: 1 })];
  },

  // The last sound of a match, for whoever has won, and for whoever has not.
  won: () => [finish(add(7, [felt(pitchOf(50)), 0.8], [felt(pitchOf(57)), 0.6, 0.35], [felt(pitchOf(62)), 0.55, 0.7], [felt(pitchOf(66)), 0.5, 1.25], [felt(pitchOf(69)), 0.4, 1.9]), { to: 1.5 })],
  lost: () => [finish(add(7, [felt(pitchOf(38)), 1], [felt(pitchOf(39)), 0.45, 0.03], [felt(pitchOf(50)), 0.35, 1.1], [felt(pitchOf(56)), 0.3, 1.9], [thump(34, 0.5, 0.4), 0.5]), { to: 1.5 })],
} satisfies Record<string, () => Wave[]>;

/** A bubble bursts: its pitch rises, the faster the more `rises`. */
function bubble(hz: number, rings: number, rises = 3): Wave {
  return by(tone(rings * 7, (t) => hz * (1 + rises * t)), dies(rings, 0.0015));
}

/** Lips part. */
function lips(): Wave {
  return add(0.08, [bubble(560, 0.012, 9)], [burst("band", 1900, 0.004), 0.6]);
}

