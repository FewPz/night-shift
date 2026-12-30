import { DOING_MS } from "@night-shift/shared";
import { type Gate, gateAt, GATES } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { MathUtils, Vector3 } from "three";
import { type Hold, newEffort, type Workable } from "../figure/at-work";
import { OUT, type Side } from "../figure/feet";
import { pointing } from "../figure/hand";
import type { MatchSession, Pose } from "./match-session";

const { lerp, smoothstep } = MathUtils;

/** Metres between a gate and whoever puts something up there. */
const OFF = 0.5;
/** How high over the floor each line of the cable is tied, in metres and in this order. */
export const LINES = [1.28, 0.98, 0.68] as const;
/** Metres from the middle of the doorway that hands get to at most, and in which part of the time for one line they pull it there. The rest is for the way to the next one. */
const [WIDE, PULLS] = [0.46, [0.25, 0.85]] as const;

/** On which side of a gate somebody is: 1 is towards +z, or +x. */
const sideOf = ({ alongX, x, z }: Gate, at: Omit<Vec3, "y">): 1 | -1 => ((alongX ? at.z - z : at.x - x) < 0 ? -1 : 1);

/** Where somebody who comes from there stands to put something up at a gate, and which way they look then. */
export function placeAtGate(gate: Gate, from: Omit<Vec3, "y">): { place: Vec3; facing: number } {
  const side = sideOf(gate, from);
  const [x, z] = gate.alongX ? [0, side] : [side, 0];
  return { place: { x: gate.x + x * OFF, y: gate.y, z: gate.z + z * OFF }, facing: Math.atan2(x, z) };
}

/** How far the line with this number is pulled from the middle to the posts, from 0 to 1, when so much of the time is over. */
export const pulledAt = (share: number, line: number): number => smoothstep(share * LINES.length - line, ...PULLS);

/** Both hands of somebody who pulls the cable from the middle of a doorway to its posts, line by line. */
class AtPosts implements Workable {
  readonly isSlammed = false;
  readonly effort = newEffort();
  share = 0;

  constructor(readonly gate: Gate, private readonly side: 1 | -1) {
    this.effort.sees.set(gate.x, gate.y + LINES[1], gate.z);
  }

  hold(side: Side, out: Hold): void {
    const { gate, share } = this;
    const at = Math.min(share * LINES.length, LINES.length - 0.001);
    const line = Math.floor(at);
    const comes = smoothstep(at - line, 0, PULLS[0]);
    const before = line > 0 ? 1 : 0;
    const far = lerp(before * (1 - comes), 1, pulledAt(share, line)) * Math.min(WIDE, gate.half - 0.06) + 0.05;
    // Towards the doorway, and to their right.
    ahead.set(gate.alongX ? 0 : -this.side, 0, gate.alongX ? -this.side : 0);
    right.set(-ahead.z, 0, ahead.x).multiplyScalar(OUT[side]);
    out.at.set(gate.x, gate.y + lerp(LINES[line - 1] ?? LINES[line]!, LINES[line]!, comes), gate.z).addScaledVector(right, far).addScaledVector(ahead, -0.02);
    pointing(ahead.addScaledVector(right, 0.35), UP, out.turn);
    [out.shape, out.closes] = ["grips", 0.95];
  }
}

/** Everybody who ties a cable to the posts of a gate, and how far they are. The server only says who does it. */
export class GateWork {
  private readonly all = new Map<string, { since: number; hands: AtPosts }>();
  private readonly pose: Pose = { x: 0, y: 0, z: 0, yaw: 0 };

  constructor(private readonly session: Pick<MatchSession, "bodyOf" | "readPose">) {}

  /** Called in every frame, with milliseconds. */
  update(ids: Iterable<string>, now: number): void {
    const gone = new Set(this.all.keys());
    for (const id of ids) {
      if (this.session.bodyOf(id)?.doing !== "ties") continue;
      let one = this.all.get(id);
      if (!one) {
        const gate = this.session.readPose(id, this.pose) && gateAt(GATES, this.pose);
        if (!gate) continue;
        this.all.set(id, (one = { since: now, hands: new AtPosts(gate, sideOf(gate, this.pose)) }));
      }
      gone.delete(id);
      one.hands.share = Math.min(1, (now - one.since) / DOING_MS.ties);
    }
    for (const id of gone) this.all.delete(id);
  }

  /** What somebody has their hands on who does that. */
  handsOf(id: string): Workable | undefined {
    return this.all.get(id)?.hands;
  }

  /** How much of the time is over at every gate where somebody does it, from 0 to 1. */
  *begun(): Iterable<[gateId: string, share: number]> {
    for (const { hands } of this.all.values()) yield [hands.gate.id, hands.share];
  }
}

const [ahead, right, UP] = [new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
