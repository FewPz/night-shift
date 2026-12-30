import type { Look } from "@night-shift/shared";
import { MathUtils, Vector3 } from "three";
import type { Point } from "../figure/hand";
import { STABS } from "../figure/kill";
import { BURNS, CAUGHT, lastsFor, type SceneName, toSet } from "../scene/ending";
import type { Mixer } from "./mixer";
import type { Sound } from "./table";

const { clamp, lerp, smoothstep } = MathUtils;

/** Where something is heard in a scene after a match, as it is seen from the feet of the ghost. Without a place it comes from nowhere. */
const [FACE, CHEST, LAST, FLOOR] = [[0, 1.5, -0.2], [0, 0.9, 0], [0, 1.05, -0.75], [0.3, 0.1, -0.8]] as const satisfies readonly Point[];

interface Moment {
  /** Seconds after the scene has begun. */
  at: number;
  sound: Sound;
  where?: Point;
  strength?: number;
  faster?: number;
}
interface Bed {
  sound: Sound;
  where: Point;
  /** How loud it is after so many seconds, from 0 to 1. */
  loud(seconds: number): number;
}
interface Score {
  moments: readonly Moment[];
  /** What goes on for longer. */
  beds: readonly Bed[];
}

/** What rises lasts so long, and ends all of a sudden. */
export const CLIMBS = 2.4;
/** The heart of the last one, faster and faster until the last stab. */
const BEATS = [0.5, 1.25, 1.95, 2.55, 3.05, 3.5, 3.9, 4.25];
/** The last one hits the floor so many seconds after the sound of that has begun. */
const LANDS = 0.35;

/** What is heard in a scene, besides what the bodies tell of themselves, see `cue`. */
export function scoreOf(name: SceneName, look: Look): Score {
  if (name === "burnt") {
    return {
      moments: [
        { at: 0.1, sound: "dread", strength: 0.5 },
        { at: 0.45, sound: "shock", where: FACE, strength: 0.8 },
        { at: 0.8, sound: "breath-ghost", where: FACE },
        { at: 1.35, sound: "shock", where: CHEST, strength: 0.6 },
        // It lifts its face, and catches fire.
        { at: 1.75, sound: "growl", where: FACE, faster: 0.7 },
        { at: BURNS.from - 0.15, sound: "flares", where: CHEST },
        { at: BURNS.from + 0.4, sound: "wails", where: FACE },
        { at: BURNS.from + 1.7, sound: "shock", where: CHEST, faster: 0.8 },
        { at: BURNS.from + 2.9, sound: "shock", where: FACE, strength: 0.7, faster: 0.65 },
        { at: BURNS.to - 1.1, sound: "ashes" },
      ],
      beds: [
        { sound: "burns", where: CHEST, loud: (now) => smoothstep(now, BURNS.from, BURNS.from + 1) * (1 - smoothstep(now, BURNS.to - 1, BURNS.to + 0.4)) },
        // Its screen dies with it.
        { sound: "static", where: FACE, loud: (now) => lerp(0.6, 1, smoothstep(now, 1.5, BURNS.from + 1.5)) * (1 - smoothstep(now, BURNS.to - 1.4, BURNS.to - 0.4)) },
      ],
    };
  }
  const voice = look === "skirt" ? "woman" : "man";
  const [first, second, last] = STABS.map((at) => CAUGHT.kills + at) as [number, number, number];
  return {
    moments: [
      { at: 0.1, sound: "dread", strength: 0.6 },
      { at: 0.3, sound: `breath-${voice}`, where: LAST },
      { at: 0.75, sound: "caught", where: LAST, strength: 0.5 },
      { at: 1.15, sound: "breath-ghost", where: FACE },
      { at: 1.4, sound: `breath-${voice}`, where: LAST },
      { at: 2.05, sound: `groan-${voice}`, where: LAST },
      ...BEATS.map((at, i) => ({ at, sound: "heart" as const, strength: lerp(0.45, 1, i / (BEATS.length - 1)) })),
      { at: first - CLIMBS, sound: "climbs" },
      ...[first, second, last].map((at) => ({ at, sound: "gore" as const, where: LAST })),
      { at: first + 0.05, sound: `hurt-${voice}`, where: LAST },
      { at: second + 0.05, sound: `hurt-${voice}`, where: LAST, faster: 0.95 },
      { at: last, sound: "boom", strength: 0.7 },
      { at: last + 0.1, sound: `dies-${voice}`, where: LAST },
      // On its knees, and then on its side.
      { at: 5.25 - LANDS, sound: "fall", where: FLOOR, strength: 0.7 },
      { at: 6.7 - LANDS, sound: "fall", where: FLOOR },
      { at: CAUGHT.turns, sound: "breath-ghost", where: FACE },
      // It has seen who looks on.
      { at: CAUGHT.looks - CLIMBS, sound: "climbs", strength: 0.8 },
      { at: CAUGHT.looks, sound: "meets", strength: 0.7 },
      { at: CAUGHT.looks, sound: "leers" },
      { at: CAUGHT.looks + 0.1, sound: "growl", where: FACE, faster: 0.8 },
    ],
    beds: [{ sound: "static", where: FACE, loud: (now) => lerp(0.35, 1, smoothstep(now, CAUGHT.turns, CAUGHT.looks)) * clamp(lastsFor(name) - now, 0, 1) }],
  };
}

/** Plays what is heard in one scene. */
export class ScorePlayer {
  private readonly score: Score;
  private last = Number.NEGATIVE_INFINITY;

  constructor(name: SceneName, look: Look) {
    this.score = scoreOf(name, look);
  }

  /** Called for every picture, so many seconds after the scene has begun. */
  hear(mixer: Pick<Mixer, "play" | "hold">, seconds: number): void {
    for (const { at, sound, where, strength, faster } of this.score.moments) {
      // Whoever was away for a while does not hear all of it at once.
      if (at > seconds || at <= this.last || seconds - at > LATE) continue;
      mixer.play(sound, { at: where && toSet(where, new Vector3()), strength, faster });
    }
    this.last = seconds;
    for (const { sound, where, loud } of this.score.beds) {
      const strength = loud(seconds);
      if (strength > 0) mixer.hold(`scene ${sound}`, sound, { at: toSet(where, new Vector3()), strength });
    }
  }
}
const LATE = 0.5;
