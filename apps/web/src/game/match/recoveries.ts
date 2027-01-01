import { type Chosen, type Doing, msOf } from "@night-shift/shared";
import { type Screen, screenAt, SCREENS } from "@night-shift/shared/map";
import { MathUtils } from "three";
import type { MatchSession, Pose } from "./match-session";

const { clamp, lerp, smoothstep } = MathUtils;

/**
 * Seconds of the way of somebody who comes back, who has died: they slide out of the picture with their head first, tip over its
 * edge onto the floor, crawl on, and get up. By the time the server lets them walk they stand.
 */
const COMES = { out: [0.35, 1.3], falls: [1.15, 1.65], crawls: [1.6, 2.1], up: 2.1 } as const;
/** Metres from the middle of somebody who lies to their hands ahead of them. All of them are behind the picture at first. */
const REACHES = 1.15;
/** So far they come out until they tip over, so much further that takes them, and so high over the lower edge of the picture their middle is, in metres. */
const [HANGS, TIPS, OVER] = [0.3, 0.75, 0.16];
/** How far they lean down over the edge, in radians. */
const LEANS = 0.75;
/** Metres from the side of the picture where the middle of somebody can come out. */
const EDGE = 0.36;
/** Milliseconds for which a screen still says that it is over, when somebody was hit or has walked away. */
const FAILS = 1600;

/** What a screen shows on which somebody brings a friend back: that it goes on, that they come, or that it has stopped. */
export interface Recovery {
  readonly screen: Screen;
  readonly state: "recovers" | "returns" | "fails";
  /** How much of its time is over, from 0 to 1. Of what has stopped it is how far that had come. */
  readonly share: number;
  /** Seconds since that began. */
  readonly since: number;
}

/** Where a screen has its place, as whoever looks out of it sees that: metres ahead, to the left, and from there up to the lower edge of the picture. */
function wayOf({ middle, place, size, turn }: Screen) {
  const angle = (turn * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const [x, z] = [place.x - middle.x, place.z - middle.z];
  return { sin, cos, ahead: x * sin + z * cos, aside: x * cos - z * sin, edge: middle.y - size[1] / 2 - place.y };
}

/** Which way somebody looks who comes out of a screen, in radians. */
export const outOf = ({ turn }: Screen): number => (turn * Math.PI) / 180 + Math.PI;

/** Where somebody is so many seconds after they began to come out of a screen, how far their head hangs down, in radians, and whether they are on their feet. */
export function comesAt(screen: Screen, seconds: number): { at: Pose; tilt: number; lies: boolean } {
  const { sin, cos, ahead, aside, edge } = wayOf(screen);
  const [out, falls, crawls] = [COMES.out, COMES.falls, COMES.crawls].map(([from, to]) => clamp((seconds - from) / (to - from), 0, 1)) as [number, number, number];
  // It takes one pull with each arm to get out.
  const pulls = out - Math.sin(out * 4 * Math.PI) / (4 * Math.PI);
  const lands = HANGS + TIPS;
  const far = lerp(-REACHES, HANGS, pulls) + (lands - HANGS) * falls + (ahead - lands) * smoothstep(crawls, 0, 1);
  const from = clamp(aside, -(screen.size[0] / 2 - EDGE), screen.size[0] / 2 - EDGE);
  const beside = lerp(from, aside, smoothstep(seconds, COMES.falls[0], COMES.crawls[1]));
  const high = (edge + OVER) * (1 - falls ** 2);
  return {
    at: { x: screen.middle.x + sin * far + cos * beside, y: screen.place.y + high, z: screen.middle.z + cos * far - sin * beside, yaw: outOf(screen) },
    // Their head goes down as soon as most of them is over the edge, and their legs come after it.
    tilt: -LEANS * smoothstep(seconds, COMES.out[0] + 0.55, COMES.falls[0] + 0.2) * (1 - smoothstep(falls, 0.45, 1)),
    lies: seconds < COMES.up,
  };
}

/** Everybody who brings a friend back at a screen, and whoever comes out of one. The server only says who does what. */
export class Recoveries {
  private readonly stages = new Map<string, { doing: Doing; perk: Chosen; since: number; screen: Screen | undefined }>();
  private readonly failed = new Map<string, { screen: Screen; share: number; since: number }>();
  private readonly spot: Pose = { x: 0, y: 0, z: 0, yaw: 0 };
  private now = 0;

  constructor(private readonly session: Pick<MatchSession, "bodyOf" | "readPose">) {}

  /** Called in every frame before anybody asks. `now` is in milliseconds. */
  update(ids: readonly string[], now: number): void {
    this.now = now;
    for (const id of [...this.stages.keys()]) if (!ids.includes(id)) this.stages.delete(id);
    for (const id of ids) {
      const { doing = "", perk = "" } = this.session.bodyOf(id) ?? {};
      const before = this.stages.get(id);
      if (before?.doing === doing) continue;
      const screen = (doing === "recovers" || doing === "returns") && this.session.readPose(id, this.spot) ? screenAt(SCREENS, this.spot) : undefined;
      this.stages.set(id, { doing, perk, since: now, screen });
      if (before?.doing !== "recovers" || !before.screen) continue;
      const share = this.shareOf(before);
      // Whoever was there until the end has not stopped.
      if (share < 0.95) this.failed.set(before.screen.id, { screen: before.screen, share, since: now });
    }
    for (const [id, { since }] of this.failed) if (now - since > FAILS) this.failed.delete(id);
  }

  /** Seconds since somebody began to come out of a screen, and which one that is, or nothing. */
  returning(id: string): { screen: Screen; seconds: number } | undefined {
    const stage = this.stages.get(id);
    return stage?.doing === "returns" && stage.screen ? { screen: stage.screen, seconds: (this.now - stage.since) / 1000 } : undefined;
  }

  /** What the screens show. A new try comes before one that has failed there, and somebody who comes out before both. */
  shown(): Recovery[] {
    const all = new Map<string, Recovery>();
    for (const [id, { screen, share, since }] of this.failed) all.set(id, { screen, state: "fails", share, since: (this.now - since) / 1000 });
    for (const state of ["recovers", "returns"] as const) {
      for (const stage of this.stages.values()) {
        if (stage.doing === state && stage.screen) all.set(stage.screen.id, { screen: stage.screen, state, share: this.shareOf(stage), since: (this.now - stage.since) / 1000 });
      }
    }
    return [...all.values()];
  }

  private shareOf({ doing, perk, since }: { doing: Doing; perk: Chosen; since: number }): number {
    return doing === "" ? 0 : Math.min(1, (this.now - since) / msOf(doing, perk));
  }
}
