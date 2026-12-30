import type { MatchResult } from "@night-shift/shared/net";
import { MathUtils, type PerspectiveCamera, type SpotLight, Vector3 } from "three";
import type { Point } from "../figure/hand";
import { DROPS, type Held } from "../figure/kill";
import type { Shot } from "./film";

const { clamp, lerp, smootherstep, smoothstep } = MathUtils;

/** What everybody sees after a match: the ghost kills the last one, or burns to ashes, somebody gets out into the morning, or the lamps go out. */
export type SceneName = "caught" | "burnt" | "fled" | "dark";

/** The scene that tells how a match ended, if there is one. If nobody was killed there is nothing to show of that. */
export function sceneOf({ end, last }: Pick<MatchResult, "end" | "last">): SceneName | undefined {
  if (end === "all-dead") return last && "caught";
  if (end === "escaped") return last && "fled";
  return end === "ghost-beaten" ? "burnt" : end === "time-up" ? "dark" : undefined;
}

interface Place {
  at: Point;
  /** In radians. */
  yaw: number;
}
/** In the hall of glass. The ghost stands there, and everything else is seen from its feet. Ahead of it is -z. */
const HALL: Place = { at: [22.4, 0, 22.6], yaw: 0.35 };
/**
 * Where the scenes are played, and what is ahead there. Whoever gets out runs to the main door, seen from the middle of its
 * inner side. The lamps go out in the long corridor on floor 3, seen from below the camera, and all of it is behind that.
 */
export const SETS: Readonly<Record<SceneName, Place>> = { caught: HALL, burnt: HALL, fled: { at: [21.2, 0, 12.5], yaw: 0 }, dark: { at: [23.5, 8.7, 38.5], yaw: Math.PI } };

/** How high the lamps of the corridor hang. */
export const CEILING = 3.12;

/** Where the only lamp is, and what it shines on. */
interface Lamp {
  at: Point;
  to: Point;
}
interface Take {
  /** When it is over, in seconds from the beginning of the scene. */
  until: number;
  /** What the camera shows when so much of it is over, from 0 to 1. */
  shot(share: number): Shot;
  lamp: Lamp;
  /** How much of it is over all the time for whom a moving camera makes ill. */
  calm?: number;
}

const between = (from: Shot, to: Shot) => (share: number): Shot => {
  const mix = (part: "eye" | "aim") => from[part].map((at, i) => lerp(at, to[part][i]!, share)) as unknown as Point;
  return { eye: mix("eye"), aim: mix("aim"), fov: lerp(from.fov, to.fov, share) };
};

/** Seconds after which it kills whom it holds, after which it has let go of them and turns to whoever looks on, and after which it looks at them. */
export const CAUGHT = { kills: 2.7, turns: 5.6, looks: 7.1 } as const;
/** How far it turns then, in radians. */
const TURNS = -0.62;
/** Seconds for which it stays on its knees before it catches fire, and after which nothing is left of it. */
export const BURNS = { from: 2.4, to: 7.2 } as const;

/**
 * Seconds from when until when the main door opens, and shuts, after which the runner is seen from behind, and after which nobody
 * sees them any more. They run so many metres a second, from so far away, and again from there for the second take.
 */
export const FLED = { opens: [0.35, 1.7], shuts: [5.5, 7.7], turns: 2.4, out: 5.05, speed: 4.5, from: [14.6, 11.6] } as const;
/** How far away from the door the runner still is. */
export const runnerAt = (seconds: number): number => (seconds < FLED.turns ? FLED.from[0] - FLED.speed * seconds : FLED.from[1] - FLED.speed * (seconds - FLED.turns));
/** How far the door is open, from 0 to 1. */
export const doorAt = (seconds: number): number => smoothstep(seconds, ...FLED.opens) * (1 - smootherstep(seconds, ...FLED.shuts));

/** Where the lamps of the corridor hang, so many metres away, when each of them goes out, and when the eyes of the ghost begin to burn. */
export const DARK = { lamps: [18.8, 12.6, 7.4, 4.2], outs: [1.4, 2.5, 3.4, 4.1], eyes: 5, comes: 1.35 } as const;
/** Seconds for which nothing is seen between two lamps. The ghost comes nearer then. */
const BLINKS = 0.3;
/** How many lamps have gone out. */
export const outAt = (seconds: number): number => DARK.outs.filter((at) => seconds >= at).length;
/** How far away the ghost stands: always under the next lamp that goes out, and right in front of whoever looks on at last. */
export const standsAt = (seconds: number): number => DARK.lamps[outAt(seconds)] ?? DARK.comes;
/** How bright the lamp is that it stands under, from 0 to 1. It stutters once before it goes out. */
export function litAt(seconds: number): number {
  const out = outAt(seconds);
  const next = DARK.outs[out];
  if (next === undefined || (out > 0 && seconds < DARK.outs[out - 1]! + BLINKS)) return 0;
  return next - seconds > 0.12 && next - seconds < 0.2 ? 0.35 : 1;
}

/** What is left of the light of the rooms and of the sky in a scene, and how much of the morning has come. */
export interface Tonight {
  rooms: number;
  sky: number;
  dawn: number;
}
export function tonightAt(name: SceneName, seconds: number): Tonight {
  if (name === "fled") return { rooms: 0.5, sky: 0.8, dawn: 0.3 };
  if (name !== "dark") return { rooms: 1, sky: 1, dawn: 0 };
  const left = 1 - outAt(seconds) / DARK.outs.length;
  return { rooms: left, sky: left, dawn: 0 };
}

/** Behind the main door, low above the street. */
const MORNING: Lamp = { at: [0.5, 2.1, -4.6], to: [0, 0.75, 4] };

const TAKES: Readonly<Record<SceneName, readonly Take[]>> = {
  caught: [
    // From far away: two of them, and only one stands.
    {
      until: 2,
      shot: between({ eye: [2.7, 0.62, -3], aim: [0.05, 0.92, -0.35], fov: 38 }, { eye: [2.25, 0.68, -2.6], aim: [0.05, 0.94, -0.35], fov: 36 }),
      lamp: { at: [-0.9, 3, 2.1], to: [0.1, 0.9, -0.5] },
    },
    // What the last one sees.
    {
      until: 2.85,
      shot: between({ eye: [0.46, 0.96, -1.36], aim: [-0.02, 1.2, -0.12], fov: 48 }, { eye: [0.43, 0.97, -1.24], aim: [-0.02, 1.22, -0.12], fov: 44 }),
      lamp: { at: [1.5, 2.2, -1.9], to: [0, 1.2, -0.2] },
    },
    // The blade.
    {
      until: 5.05,
      shot: between({ eye: [1.75, 1.05, -1.3], aim: [0, 1.13, -0.38], fov: 48 }, { eye: [1.55, 1.02, -1.15], aim: [0, 1.1, -0.4], fov: 46 }),
      lamp: { at: [2, 2.3, 0.7], to: [0, 0.95, -0.45] },
    },
    // From the floor, over whom it has let go of. Then it has seen who looks on.
    {
      until: 8.4,
      shot: between({ eye: [1.3, 0.42, -3.05], aim: [0.1, 0.78, -0.3], fov: 42 }, { eye: [1.05, 0.5, -2.6], aim: [0.08, 0.92, -0.1], fov: 40 }),
      lamp: { at: [2.1, 2.6, -1.8], to: [0, 1.05, -0.2] },
    },
  ],
  burnt: [
    // Slowly around it, and up at last, where its ashes go.
    {
      until: 8.4,
      shot: (share) => {
        const [around, far] = [4.35 - 2.9 * share, lerp(2.35, 2, smoothstep(share, 0, 0.6))];
        const rises = smootherstep(share, 0.62, 1);
        return { eye: [Math.sin(around) * far, lerp(0.5, 0.8, share), Math.cos(around) * far], aim: [0, lerp(0.68, 1.75, rises), 0], fov: lerp(42, 46, share) };
      },
      lamp: { at: [1.5, 3.4, 1.9], to: [0, 0.7, 0] },
    },
  ],
  fled: [
    // They come out of the dark, and the light of the morning falls on them.
    {
      until: FLED.turns,
      shot: (share) => ({ eye: [1.7, 0.42, lerp(2.9, 2.2, share)], aim: [0.05, 1.02, runnerAt(share * FLED.turns)], fov: lerp(34, 44, share) }),
      lamp: MORNING,
      calm: 0.85,
    },
    // After them, close to the floor. The camera stays, and the door shuts.
    {
      until: 9,
      shot: (share) => ({ eye: [0.8, 0.42, lerp(14.4, 5, 1 - (1 - Math.min(1, share / 0.56)) ** 1.8)], aim: [0, lerp(1.05, 1.2, share), 0], fov: 46 }),
      lamp: MORNING,
      calm: 1,
    },
  ],
  dark: [{ until: 6.9, shot: (share) => ({ eye: [0.3, 1.5, lerp(-0.7, 0, share)], aim: [lerp(0.02, -1.5, smootherstep(share, 0.6, 0.72)), lerp(1.55, 0.6, smootherstep(share, 0.6, 0.72)), 9], fov: 44 }), lamp: MORNING }],
};

/** Seconds that a scene lasts. */
export const lastsFor = (name: SceneName): number => TAKES[name].at(-1)!.until;

/** What is seen of a scene after so many seconds. For people whom it makes ill when the camera moves, it only jumps from one take to the next. */
export function takeAt(name: SceneName, seconds: number, isCalm: boolean): Shot & { lamp: Lamp } {
  const takes = TAKES[name];
  const found = takes.findIndex(({ until }) => seconds < until);
  const i = found < 0 ? takes.length - 1 : found;
  const { until, shot, lamp, calm = 0.5 } = takes[i]!;
  const from = takes[i - 1]?.until ?? 0;
  const shown = shot(isCalm ? calm : clamp((seconds - from) / (until - from), 0, 1));
  // The lamp of the corridor is always the one that the ghost stands under.
  if (name !== "dark") return { ...shown, lamp };
  const far = standsAt(seconds);
  return { ...shown, lamp: { at: [0, CEILING, far - 0.25], to: [0, 0, far] } };
}

/** What the ghost does with the last one. It has held them for a while when the scene begins. */
export function heldAt(seconds: number): Held | undefined {
  return seconds < CAUGHT.kills + DROPS + 0.4 ? { since: seconds + 1, kills: seconds < CAUGHT.kills ? -1 : seconds - CAUGHT.kills } : undefined;
}

/** How far it has turned to whoever looks on, in radians. */
export const turnAt = (seconds: number): number => TURNS * smootherstep(seconds, CAUGHT.turns, CAUGHT.looks);

/** How much of it is ashes, from 0 to 1. */
export const burntAt = (seconds: number): number => clamp((seconds - BURNS.from) / (BURNS.to - BURNS.from), 0, 1);

/** Moves a place that is seen from the set of a scene to where it is in the building. */
export function toSet(name: SceneName, [x, y, z]: Point, out: Vector3): Vector3 {
  const { at, yaw } = SETS[name];
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return out.set(at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos);
}

/** Thick enough to show the light of the lamp. */
const NIGHT = { color: "#122123", density: 0.06 } as const;
export const ENDING_HAZE = { caught: NIGHT, burnt: NIGHT, fled: { color: "#1c211f", density: 0.04 }, dark: { color: "#050909", density: 0.045 } } as const satisfies Record<SceneName, object>;
const LAMP = { color: "#e4efe9", brightness: 78, angle: 0.62 } as const;
export const ENDING_LAMP = { caught: LAMP, burnt: LAMP, fled: { color: "#ffd9a0", brightness: 420, angle: 0.5 }, dark: { color: "#dfeee2", brightness: 60, angle: 0.62 } } as const satisfies Record<SceneName, object>;
/** How much of its light the lamp gives right now. */
export const shareAt = (name: SceneName, seconds: number): number => (name === "dark" ? litAt(seconds) : 1);

const aim = new Vector3();
/** Films a scene. */
export function film(name: SceneName, seconds: number, isCalm: boolean, camera: PerspectiveCamera, light: SpotLight | null): void {
  const { eye, aim: to, fov, lamp } = takeAt(name, seconds, isCalm);
  toSet(name, eye, camera.position);
  camera.lookAt(toSet(name, to, aim));
  // Upright pages see more above and below, instead of cutting off somebody at the side.
  camera.fov = (Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, 1.5 / camera.aspect)) * 360) / Math.PI;
  camera.updateProjectionMatrix();
  if (!light) return;
  toSet(name, lamp.at, light.position);
  toSet(name, lamp.to, light.target.position);
  light.target.updateMatrixWorld();
}
