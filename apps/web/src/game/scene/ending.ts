import type { MatchResult } from "@night-shift/shared/net";
import { MathUtils, type PerspectiveCamera, type SpotLight, Vector3 } from "three";
import type { Point } from "../figure/hand";
import { DROPS, type Held } from "../figure/kill";
import type { Shot } from "./film";

const { clamp, lerp, smootherstep, smoothstep } = MathUtils;

/** What everybody sees after a match: the ghost kills the last one, or burns to ashes. */
export type SceneName = "caught" | "burnt";

/** The scene that tells how a match ended, if there is one. If nobody was killed there is nothing to show of that. */
export function sceneOf({ end, last }: Pick<MatchResult, "end" | "last">): SceneName | undefined {
  if (end === "all-dead") return last && "caught";
  return end === "ghost-beaten" ? "burnt" : undefined;
}

/** Where the scenes are played, in the hall of glass, and where the ghost looks there, in radians. All else is seen from its feet, and ahead of it is -z. */
export const SET = { at: [22.4, 0, 22.6], yaw: 0.35 } satisfies { at: Point; yaw: number };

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
};

/** Seconds that a scene lasts. */
export const lastsFor = (name: SceneName): number => TAKES[name].at(-1)!.until;

/** What is seen of a scene after so many seconds. For people whom it makes ill when the camera moves, it only jumps from one take to the next. */
export function takeAt(name: SceneName, seconds: number, isCalm: boolean): Shot & { lamp: Lamp } {
  const takes = TAKES[name];
  const found = takes.findIndex(({ until }) => seconds < until);
  const i = found < 0 ? takes.length - 1 : found;
  const { until, shot, lamp } = takes[i]!;
  const from = takes[i - 1]?.until ?? 0;
  return { ...shot(isCalm ? 0.5 : clamp((seconds - from) / (until - from), 0, 1)), lamp };
}

/** What the ghost does with the last one. It has held them for a while when the scene begins. */
export function heldAt(seconds: number): Held | undefined {
  return seconds < CAUGHT.kills + DROPS + 0.4 ? { since: seconds + 1, kills: seconds < CAUGHT.kills ? -1 : seconds - CAUGHT.kills } : undefined;
}

/** How far it has turned to whoever looks on, in radians. */
export const turnAt = (seconds: number): number => TURNS * smootherstep(seconds, CAUGHT.turns, CAUGHT.looks);

/** How much of it is ashes, from 0 to 1. */
export const burntAt = (seconds: number): number => clamp((seconds - BURNS.from) / (BURNS.to - BURNS.from), 0, 1);

/** Moves a place that is seen from the feet of the ghost to where it is in the building. */
export function toSet([x, y, z]: Point, out: Vector3): Vector3 {
  const [sin, cos] = [Math.sin(SET.yaw), Math.cos(SET.yaw)];
  return out.set(SET.at[0] + x * cos + z * sin, SET.at[1] + y, SET.at[2] - x * sin + z * cos);
}

/** Thick enough to show the light of the lamp. */
export const ENDING_HAZE = { color: "#122123", density: 0.06 } as const;
export const ENDING_LAMP = { color: "#e4efe9", brightness: 78, angle: 0.62 } as const;

const aim = new Vector3();
/** Films a scene. */
export function film(name: SceneName, seconds: number, isCalm: boolean, camera: PerspectiveCamera, light: SpotLight | null): void {
  const { eye, aim: to, fov, lamp } = takeAt(name, seconds, isCalm);
  toSet(eye, camera.position);
  camera.lookAt(toSet(to, aim));
  // Upright pages see more above and below, instead of cutting off somebody at the side.
  camera.fov = (Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, 1.5 / camera.aspect)) * 360) / Math.PI;
  camera.updateProjectionMatrix();
  if (!light) return;
  toSet(lamp.at, light.position);
  toSet(lamp.to, light.target.position);
  light.target.updateMatrixWorld();
}
