import { type Doing, DOING_MS } from "@night-shift/shared";
import { IT_BUILDING, placeAtCloset, toVec3, yawOf } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { MathUtils, Object3D, Vector3 } from "three";
import { INSIDE_AT } from "../building/leaves";
import { AtCloset } from "../figure/at-closet";
import type { Workable } from "../figure/at-work";
import { cue } from "../sound/cues";
import { wrapAngle } from "./facing";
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
 * What happens when, in shares of the time that it takes. Somebody pulls one leaf open and then the other one, steps in and turns
 * around on the way, still near enough to the leaves to reach them, pulls them shut and goes back with them. On the way out they
 * push the leaves open and step out. The ghost shakes at them before it bursts them open.
 */
const STEPS = { opens: [0.27, 0.32], in: [0.37, 0.68], turns: [0.34, 0.79], back: [0.7, 0.88], pulls: 0.75, out: [0.22, 0.85], bursts: 0.6 } as const;
/** How far they are inside, from 0 to 1, when they turn to the leaves, and from where to where they step up to the floor of the closet. */
const [REACHES, STEPS_UP] = [0.72, [0.3, 0.62]] as const;
/** Until when they need their hands for the leaves, in the same shares. */
const HANDS = { hides: 0.94, leaves: 0.24 } as const;
/** Whoever is torn away from that gets back in front of the closet in so many seconds. */
const FALLS_BACK = 0.22;
/** Milliseconds from the moment in which the ghost gets to a closet until its leaves fly open. */
export const BURSTS_MS = STEPS.bursts * DOING_MS.opens;
/** How many times a second the leaves could open or shut: by a hand, when the ghost bursts them, and when they fall shut by themselves. */
const SPEEDS = { hand: 4.5, burst: 11, falls: 1.1 } as const;
/** Nobody is seen in a closet who is further away from its front than so many metres. */
const NEAR = 2;
/** Milliseconds for which they stay open after somebody has come out or was looked for. */
const STAYS = 1200;
/** How far the ghost shakes them, and how often a second. */
const SHAKES = { far: 0.045, often: 4.5 } as const;

interface Leaves {
  /** How far each of them is open, from 0 to 1, and what the ghost adds to that. */
  open: [left: number, right: number];
  shaken: number;
  goal: [left: 0 | 1, right: 0 | 1];
  speed: number;
  staysUntil: number;
  heard: Vector3;
}

/** Everybody who gets into a closet, is in one or comes out of it, and what its leaves do meanwhile. The server only says who does what. */
export class Hiding {
  private readonly stages = new Map<string, { doing: Doing; since: number; closet: string }>();
  /** Everybody who can be seen at a closet: which one, how far they are inside and turned around, from 0 to 1, and their hands. */
  private readonly seen = new Map<string, { closet: string; inside: number; turned: number; hands: AtCloset }>();
  private readonly leaves = new Map<string, Leaves>(
    [...CLOSETS].map(([id, { at }]) => [id, { open: [0, 0], shaken: 0, goal: [0, 0], speed: SPEEDS.falls, staysUntil: 0, heard: new Vector3(at.x, at.y + HEARD, at.z) }]),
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
      [leaves.goal, leaves.speed, leaves.shaken] = [stays ? [1, 1] : [0, 0], SPEEDS.falls, 0];
    }
    // The ghost comes last, because it is stronger than whoever holds the leaves shut.
    for (const id of [...ids].sort((a, b) => Number(this.opens(a)) - Number(this.opens(b)))) this.follow(id);
    for (const leaves of this.leaves.values()) move(leaves, delta);
    for (const [id, seen] of this.seen) {
      const isThere = Boolean(this.session.bodyOf(id)?.closet);
      if (!this.handsOf(id)) seen.hands.letGo(delta);
      if (isThere) [seen.inside, seen.turned] = [this.insideOf(id), this.turnedOf(id)];
      else if ((seen.inside -= delta / FALLS_BACK) <= 0) this.seen.delete(id);
    }
  }

  /** How far somebody is in their closet, from 0 to 1. */
  insideOf(id: string): number {
    const body = this.session.bodyOf(id);
    if (!body?.closet) return 0;
    if (body.hidden) return 1;
    const share = this.shareOf(id);
    if (body.doing === "hides") return REACHES * smoothstep(share, ...STEPS.in) + (1 - REACHES) * smoothstep(share, ...STEPS.back);
    return body.doing === "leaves" ? 1 - smoothstep(share, ...STEPS.out) : 0;
  }

  /** How far they have turned around in there, from 0 to 1. Whoever comes out is, and looks where they want. */
  private turnedOf(id: string): number {
    const body = this.session.bodyOf(id);
    return body?.hidden ? 1 : body?.doing === "hides" ? smoothstep(this.shareOf(id), ...STEPS.turns) : 0;
  }

  /** Takes somebody from the place in front of their closet, where the server has them, to where they are seen. */
  place(id: string, pose: Pose): void {
    const seen = this.seen.get(id);
    if (!seen) return;
    const { inside, turned, hands: { body } } = seen;
    const closet = CLOSETS.get(seen.closet)!;
    this.bring(id, closet, inside, turned, pose);
    body.position.set(pose.x, pose.y, pose.z);
    body.rotation.y = pose.yaw;
  }

  private bring(id: string, closet: ClosetSpot, inside: number, turned: number, pose: Pose): void {
    // The server may have taken them somewhere else.
    if (inside <= 0 || Math.hypot(pose.x - closet.place.x, pose.z - closet.place.z) > NEAR) return;
    pose.x = lerp(pose.x, closet.at.x, inside);
    pose.y += INSIDE_AT * smoothstep(inside, ...STEPS_UP);
    pose.z = lerp(pose.z, closet.at.z, inside);
    if (this.session.bodyOf(id)?.closet) {
      if (turned > 0) pose.yaw = closet.out - Math.PI * (1 - turned);
    } else pose.yaw += wrapAngle(closet.out - Math.PI * (1 - turned) - pose.yaw) * Math.min(1, inside / 0.5) * Number(turned > 0);
  }

  /** What somebody has their hands on who gets into a closet or out of it. */
  handsOf(id: string): Workable | undefined {
    const doing = this.stages.get(id)?.doing;
    const share = this.shareOf(id);
    if ((doing !== "hides" && doing !== "leaves") || share >= HANDS[doing]) return undefined;
    return this.seen.get(id)?.hands.update(doing, share);
  }

  /** How far one of the leaves of a closet is open, from 0 to 1. The left one is the first, and has the handle. */
  openOf(closetId: string, leaf: 0 | 1 = 0): number {
    const { open, shaken } = this.leaves.get(closetId)!;
    return open[leaf] + shaken;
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
      if (closet && doing !== "opens" && this.seen.get(id)?.closet !== closet) {
        this.seen.set(id, { closet, inside: 0, turned: 0, hands: new AtCloset(frontOf(CLOSETS.get(closet)!), (leaf) => this.openOf(closet, leaf)) });
      }
      if (doing === "opens" && closet) cue("closet-rattles", this.leaves.get(closet)!.heard);
    }
    const leaves = this.leaves.get(closet);
    if (!leaves) return;
    const share = this.shareOf(id);
    if (doing === "opens" && share < STEPS.bursts) {
      leaves.shaken = SHAKES.far * Math.abs(Math.sin((this.now / 1000) * SHAKES.often * Math.PI));
    } else if (doing === "opens" || doing === "leaves") {
      [leaves.goal, leaves.speed, leaves.staysUntil] = [[1, 1], doing === "opens" ? SPEEDS.burst : SPEEDS.hand, this.now + STAYS];
    } else if (doing === "hides" || hidden) {
      const isPulled = (from: number) => (doing === "hides" && share >= from && share < STEPS.pulls ? 1 : 0);
      [leaves.goal, leaves.speed, leaves.staysUntil] = [[isPulled(STEPS.opens[0]), isPulled(STEPS.opens[1])], SPEEDS.hand, 0];
    }
  }
}

/** The same place as a thing whose front looks to +z. */
function frontOf({ at, out }: ClosetSpot): Object3D {
  const front = new Object3D();
  front.position.copy(at);
  front.rotation.y = out + Math.PI;
  front.updateMatrixWorld(true);
  return front;
}

/** The leaves can be heard when they begin to open, and when they are shut. */
function move(leaves: Leaves, delta: number): void {
  const { open, goal, speed, heard } = leaves;
  if (open[0] === goal[0] && open[1] === goal[1]) return;
  const wasShut = open[0] + open[1] === 0;
  for (const k of [0, 1] as const) open[k] = goal[k] > open[k] ? Math.min(goal[k], open[k] + speed * delta) : Math.max(goal[k], open[k] - speed * delta);
  if (wasShut) cue(speed === SPEEDS.burst ? "closet-bursts" : "closet-opens", heard);
  if (open[0] + open[1] === 0) cue("closet-shuts", heard, speed === SPEEDS.hand ? 0.7 : 0.4);
}
