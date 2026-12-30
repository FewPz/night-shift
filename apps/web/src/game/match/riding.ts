import { type Doing, DOING_MS, LIFT } from "@night-shift/shared";
import { IT_BUILDING, liftAt, toVec3 } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { MathUtils, Vector3 } from "three";
import { liftDoorsOf } from "../building/lifts";
import { cue } from "../sound/cues";
import { wrapAngle } from "./facing";
import type { MatchSession, Pose } from "./match-session";

const { lerp, smoothstep } = MathUtils;

/** The doors behind which a lift stops, in the order of the lifts and their stops: their thresholds. */
const DOORS = new Map<string, readonly [Vec3, Vec3]>(
  IT_BUILDING.data.lifts.map(({ id }, i) => {
    const doorAt = (stop: 0 | 1) => toVec3(liftDoorsOf(IT_BUILDING.data).find(({ opens }) => opens?.lift === i && opens.stop === stop)!.at);
    return [id, [doorAt(0), doorAt(1)]];
  }),
);
/** Metres above the floor where a door is heard. */
const HEARD = 1.2;
/** All doors look south, and so does whoever stands in a cabin. */
export const LOOKS_OUT = Math.PI;

/** Where everybody stands in a cabin, seen from the middle of its threshold: to the right of whoever looks in, and behind it. The first ones go to the back. */
const PLACES = [[0, 1.08], [-0.52, 1.24], [0.52, 1.24], [-0.44, 0.58], [0.44, 0.58]] as const;
/** Everybody comes through the middle of the door: so far in front of it, and with so much of the way aside that they have in the cabin. */
const [GATE, SQUEEZE] = [0.3, 0.45];

/** What happens when, in shares of the time that it takes: somebody goes in and turns around, or comes out as soon as there is room between the leaves. */
const STEPS = { in: [0.02, 0.66], turns: [0.52, 0.84], out: [0.2, 0.9] } as const;
/** How much later, in the same shares, the next one goes in, and the others come out who do not stand at the door or in the middle. */
const [LATER_IN, LATER_OUT] = [0.03, 0.08];
/** Milliseconds from the moment in which a lift is about to leave until its door begins to shut. It is shut when everybody is taken away. */
export const SHUTS_MS = LIFT.leaves - 350;
/** For how many milliseconds a door stays open when the lift has come, and how much of it opens or shuts in a second. */
const [STAYS, SPEED] = [2600, 3];
/** Whoever does not get in after all is back in front of the door in so many seconds. */
const FALLS_BACK = 0.35;

interface Doors {
  /** How far the door is open at each of its stops, from 0 to 1. */
  open: [lower: number, upper: number];
  does: string | undefined;
  since: number;
  staysUntil: number;
  heard: readonly [Vector3, Vector3];
}

/** Everybody who gets into a lift or out of it, and what its doors do meanwhile. The server only says who does what, and takes them to the other floor in between. */
export class Riding {
  private readonly stages = new Map<string, { doing: Doing; since: number }>();
  /** Everybody who can be seen in a lift or on their way: how far they are inside, from 0 to 1, and whether they are on their way out of it. */
  private readonly seen = new Map<string, { inside: number; leaves: boolean }>();
  private readonly doors = new Map<string, Doors>(
    [...DOORS].map(([id, stops]) => {
      const [lower, upper] = stops.map(({ x, y, z }) => new Vector3(x, y + HEARD, z)) as [Vector3, Vector3];
      return [id, { open: [0, 0], does: undefined, since: 0, staysUntil: 0, heard: [lower, upper] }];
    }),
  );
  private readonly spot: Pose = { x: 0, y: 0, z: 0, yaw: 0 };
  private now = 0;

  constructor(private readonly session: Pick<MatchSession, "bodyOf" | "readPose" | "placeOf" | "lifts">) {}

  /** Called in every frame before anybody asks. `now` is in milliseconds, and `delta` in seconds. */
  update(ids: Iterable<string>, now: number, delta: number): void {
    this.now = now;
    for (const id of ids) this.follow(id, delta);
    for (const [id, doors] of this.doors) this.moveDoors(id, doors, delta);
  }

  /** How far a door is open, from 0 to 1. */
  openOf(lift: string, stop: 0 | 1): number {
    return this.doors.get(lift)!.open[stop];
  }

  /** Takes somebody from the place in front of a lift, where the server has them, to where they are seen. */
  place(id: string, pose: Pose): void {
    const seen = this.seen.get(id);
    const near = seen && liftAt(IT_BUILDING.data, pose);
    if (!near) return;
    const door = DOORS.get(near.lift.id)![near.stop];
    const [aside, behind] = PLACES[this.session.placeOf(id) % PLACES.length]!;
    const gate = { x: door.x + aside * SQUEEZE, z: door.z + GATE };
    const inside = { x: door.x + aside, z: door.z - behind };
    const [toGate, on] = [Math.hypot(gate.x - pose.x, gate.z - pose.z), Math.hypot(inside.x - gate.x, inside.z - gate.z)];
    const gone = seen.inside * (toGate + on);
    const [from, to, share] = gone < toGate ? [{ x: pose.x, z: pose.z }, gate, gone / toGate] : [gate, inside, (gone - toGate) / on];
    [pose.x, pose.z] = [lerp(from.x, to.x, share), lerp(from.z, to.z, share)];

    if (seen.leaves) return void (pose.yaw = LOOKS_OUT);
    const boarded = this.shareOf(id, "boards");
    if (boarded === 0) return;
    // They look where they go, and turn around in the cabin.
    const ahead = Math.atan2(from.x - to.x, from.z - to.z);
    pose.yaw += wrapAngle(ahead - pose.yaw) * smoothstep(boarded, 0, 0.14);
    pose.yaw += wrapAngle(LOOKS_OUT - pose.yaw) * smoothstep(boarded, ...STEPS.turns);
  }

  private follow(id: string, delta: number): void {
    const doing = this.session.bodyOf(id)?.doing ?? "";
    if (this.stages.get(id)?.doing !== doing) this.stages.set(id, { doing, since: this.now });
    const place = this.session.placeOf(id) % PLACES.length;
    if (doing === "boards") this.seen.set(id, { inside: evenly(this.shareOf(id, doing), STEPS.in, place * LATER_IN), leaves: false });
    else if (doing === "alights") this.seen.set(id, { inside: 1 - evenly(this.shareOf(id, doing), STEPS.out, Number(place === 1 || place === 2) * LATER_OUT), leaves: true });
    else {
      const seen = this.seen.get(id);
      if (seen && (seen.inside -= delta / FALLS_BACK) <= 0) this.seen.delete(id);
    }
  }

  /** How much of the time is over that somebody needs for that, from 0 to 1. */
  private shareOf(id: string, doing: "boards" | "alights"): number {
    const stage = this.stages.get(id);
    return stage?.doing === doing ? Math.min(1, (this.now - stage.since) / DOING_MS[doing]) : 0;
  }

  private moveDoors(id: string, doors: Doors, delta: number): void {
    const lift = this.session.lifts.get(id);
    if (!lift) return;
    const { does, at } = lift;
    if (doors.does !== does) {
      // It has just come, with somebody or because somebody called it.
      if ((doors.does === "leaves" || doors.does === "comes") && does === "waits") doors.staysUntil = this.now + STAYS;
      [doors.does, doors.since] = [does, this.now];
    }
    for (const stop of [0, 1] as const) {
      const isHere = stop === at && (does === "leaves" ? this.now - doors.since < SHUTS_MS : does === "waits" && this.now < doors.staysUntil);
      const goal = isHere || this.isInTheWay(id, stop) ? 1 : 0;
      const { [stop]: open } = doors.open;
      if (goal === open) continue;
      if (goal === 1 && open === 0) cue("lift-opens", doors.heard[stop]);
      if (goal === 0 && open === 1) cue("lift-closes", doors.heard[stop]);
      doors.open[stop] = goal > open ? Math.min(1, open + SPEED * delta) : Math.max(0, open - SPEED * delta);
    }
  }

  /** Whether somebody is on their way back or out through a door. It cannot shut then. */
  private isInTheWay(lift: string, stop: number): boolean {
    for (const [id, { inside, leaves }] of this.seen) {
      if (inside < 0.05 || (!leaves && this.stages.get(id)?.doing === "boards") || !this.session.readPose(id, this.spot)) continue;
      const near = liftAt(IT_BUILDING.data, this.spot);
      if (near?.lift.id === lift && near.stop === stop) return true;
    }
    return false;
  }
}

/** Nearly the same speed all the way, but not at once. */
function evenly(share: number, [from, to]: readonly [number, number], later: number): number {
  return lerp(MathUtils.clamp((share - later - from) / (to - from), 0, 1), smoothstep(share - later, from, to), 0.5);
}
