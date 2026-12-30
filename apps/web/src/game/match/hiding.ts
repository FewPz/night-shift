import { type Doing, DOING_MS } from "@night-shift/shared";
import { IT_BUILDING, placeAtCloset, toVec3, yawOf } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { MathUtils, Object3D, Vector3 } from "three";
import { cue } from "../sound/cues";
import type { MatchSession, Pose } from "./match-session";

const { lerp, smoothstep } = MathUtils;

/** A closet that survivors can hide in, as the page needs it. */
export interface ClosetSpot {
  /** Its number in the building, see `BuildingView.openCloset`. */
  readonly index: number;
  /** Its middle on the floor, and where somebody stands who gets in or opens it. */
  readonly at: Vec3;
  readonly place: Vec3;
  /** Which way somebody looks who is in it. */
  readonly out: number;
  /** Where it is for `inReach`. Nothing of this is drawn. */
  readonly group: Object3D;
}

export const CLOSETS: ReadonlyMap<string, ClosetSpot> = new Map(
  IT_BUILDING.data.closets.map((closet, index) => {
    const [at, out, group] = [toVec3(closet.at), yawOf(closet), new Object3D()];
    group.position.copy(at);
    group.rotation.y = out;
    return [closet.id, { index, at, place: placeAtCloset(closet), out, group }];
  }),
);
/** Metres above the floor where a closet is heard. */
const HEARD = 1.2;

/**
 * What happens when, in shares of the time that it takes. Somebody steps in, turns around on the way, and pulls the leaves shut, or
 * steps out again. The ghost shakes at them before it bursts them open.
 */
const STEPS = { in: [0.28, 0.78], turns: [0.4, 0.86], pulls: 0.7, out: [0.22, 0.85], bursts: 0.6 } as const;
/** Milliseconds from the moment in which the ghost gets to a closet until its leaves fly open. */
export const BURSTS_MS = STEPS.bursts * DOING_MS.opens;
/** How many times a second the leaves could open or shut: by a hand, when the ghost bursts them, and when they fall shut by themselves. */
const SPEEDS = { hand: 5, burst: 11, falls: 1.1 } as const;
/** Milliseconds for which they stay open after somebody has come out or was looked for. */
const STAYS = 1200;
/** How far the ghost shakes them, and how often a second. */
const SHAKES = { far: 0.045, often: 4.5 } as const;

interface Leaves {
  /** How far they are open, from 0 to 1, and what the ghost adds to that. */
  open: number;
  shaken: number;
  goal: 0 | 1;
  speed: number;
  staysUntil: number;
  heard: Vector3;
}

/** Everybody who gets into a closet, is in one or comes out of it, and what its leaves do meanwhile. The server only says who does what. */
export class Hiding {
  private readonly stages = new Map<string, { doing: Doing; since: number; closet: string }>();
  private readonly leaves = new Map<string, Leaves>(
    [...CLOSETS].map(([id, { at }]) => [id, { open: 0, shaken: 0, goal: 0, speed: SPEEDS.falls, staysUntil: 0, heard: new Vector3(at.x, at.y + HEARD, at.z) }]),
  );
  /** When somebody has left a closet the last time, in milliseconds. */
  private readonly left = new Map<string, number>();
  private now = 0;

  constructor(private readonly session: Pick<MatchSession, "bodyOf">) {}

  /** Called in every frame before anybody asks. `now` is in milliseconds, and `delta` in seconds. */
  update(ids: Iterable<string>, now: number, delta: number): void {
    this.now = now;
    for (const leaves of this.leaves.values()) {
      const stays = now < leaves.staysUntil;
      [leaves.goal, leaves.speed, leaves.shaken] = [stays ? 1 : 0, SPEEDS.falls, 0];
    }
    // The ghost comes last, because it is stronger than whoever holds the leaves shut.
    for (const id of [...ids].sort((a, b) => Number(this.opens(a)) - Number(this.opens(b)))) this.follow(id);
    for (const leaves of this.leaves.values()) move(leaves, delta);
  }

  /** How far somebody is in their closet, from 0 to 1. */
  insideOf(id: string): number {
    const body = this.session.bodyOf(id);
    if (!body?.closet) return 0;
    if (body.hidden) return 1;
    if (body.doing === "hides") return smoothstep(this.shareOf(id), ...STEPS.in);
    return body.doing === "leaves" ? 1 - smoothstep(this.shareOf(id), ...STEPS.out) : 0;
  }

  /** Takes somebody from the place in front of their closet, where the server has them, to where they are seen. */
  place(id: string, pose: Pose): void {
    const body = this.session.bodyOf(id);
    const [closet, inside] = [CLOSETS.get(body?.closet ?? ""), this.insideOf(id)];
    if (!closet || inside === 0) return;
    pose.x = lerp(pose.x, closet.at.x, inside);
    pose.z = lerp(pose.z, closet.at.z, inside);
    if (body!.doing !== "leaves") pose.yaw = closet.out - Math.PI * (1 - (body!.hidden ? 1 : smoothstep(this.shareOf(id), ...STEPS.turns)));
  }

  /** How far the leaves of a closet are open, from 0 to 1. */
  openOf(closetId: string): number {
    const { open, shaken } = this.leaves.get(closetId)!;
    return open + shaken;
  }

  /** Whether somebody has been in a closet within so many milliseconds. */
  wasLeft(closetId: string, within: number): boolean {
    return this.now - (this.left.get(closetId) ?? Number.NEGATIVE_INFINITY) < within;
  }

  private opens(id: string): boolean {
    return this.session.bodyOf(id)?.doing === "opens";
  }

  /** How much of the time is over that somebody needs for what they do, from 0 to 1. */
  private shareOf(id: string): number {
    const stage = this.stages.get(id);
    return stage?.doing ? Math.min(1, (this.now - stage.since) / DOING_MS[stage.doing]) : 0;
  }

  private follow(id: string): void {
    const { doing = "", closet = "", hidden = false } = this.session.bodyOf(id) ?? {};
    const before = this.stages.get(id);
    if (before?.doing !== doing || before.closet !== closet) {
      this.stages.set(id, { doing, since: this.now, closet });
      if (before?.closet && !closet && before.doing !== "opens") this.left.set(before.closet, this.now);
      if (doing === "opens" && closet) cue("closet-rattles", this.leaves.get(closet)!.heard);
    }
    const leaves = this.leaves.get(closet);
    if (!leaves) return;
    const share = this.shareOf(id);
    if (doing === "opens" && share < STEPS.bursts) {
      leaves.shaken = SHAKES.far * Math.abs(Math.sin((this.now / 1000) * SHAKES.often * Math.PI));
    } else if (doing === "opens" || doing === "leaves") {
      [leaves.goal, leaves.speed, leaves.staysUntil] = [1, doing === "opens" ? SPEEDS.burst : SPEEDS.hand, this.now + STAYS];
    } else if (doing === "hides" || hidden) {
      [leaves.goal, leaves.speed, leaves.staysUntil] = [doing === "hides" && share < STEPS.pulls ? 1 : 0, SPEEDS.hand, 0];
    }
  }
}

/** The leaves can be heard when they begin to open, and when they are shut. */
function move(leaves: Leaves, delta: number): void {
  const { open, goal, speed, heard } = leaves;
  if (open === goal) return;
  if (open === 0) cue(speed === SPEEDS.burst ? "closet-bursts" : "closet-opens", heard);
  leaves.open = goal > open ? Math.min(goal, open + speed * delta) : Math.max(goal, open - speed * delta);
  if (leaves.open === 0) cue("closet-shuts", heard, speed === SPEEDS.hand ? 0.7 : 0.4);
}
