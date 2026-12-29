import type { Life } from "@night-shift/shared";
import { type Bone, Euler, MathUtils, Quaternion, Vector3 } from "three";
import { type Side, SIDES } from "./feet";
import type { Point } from "./hand";
import { DROPS, type Held } from "./kill";
import { Limb, newPlace, placeOf } from "./limb";

const { clamp, smootherstep } = MathUtils;

/** On their feet, on the floor, on their knees in front of the ghost, lifted by it, dropped again, and tipped over to the side. */
type Stage = "up" | "lies" | "kneels" | "hangs" | "sinks" | "rests";

interface Pose {
  /** Seconds to get there. Some of it is a fall, which gets faster and faster. */
  takes: number;
  falls: boolean;
  /** Where the hips are. */
  hips: Point;
  /** How every bone is turned, against the one that it hangs on. Bones that are missing here lie straight. */
  turns: Readonly<Record<string, Point>>;
  /** Where the ankle is on the right side, on which side the knee is, and how far the toes point down and to the back. On the left side it is the same in a mirror. */
  feet?: { ankle: Point; knee: Point; toes: number };
}

const POSES: Readonly<Record<Exclude<Stage, "up">, Pose>> = {
  // Face down, just over the floor.
  lies: {
    takes: 0.55, falls: true, hips: [0, 0.13, 0.12],
    turns: {
      hips: [-1.5, 0.12, 0.06], spine: [-0.06, 0.05, 0], chest: [-0.03, 0.08, 0.05], neck: [0.12, 0.5, 0], head: [0.1, 0.75, 0],
      // One arm lies ahead, where they wanted to go. The other one is still beside them.
      armR: [2.75, 0, 0.4], elbowR: [0.45, 0, 0], handR: [-0.2, 0, 0], armL: [0.05, 0, -0.22], elbowL: [0.35, 0, 0],
      legL: [0.02, 0, -0.1], legR: [0.1, 0, 0.16], kneeR: [-0.35, 0, 0], footL: [-1.1, 0, 0.2], footR: [-0.9, 0, -0.2],
    },
  },
  // The ghost has them by the throat, so that they have to look up to it.
  kneels: {
    takes: 0.34, falls: true, hips: [0, 0.49, -0.1],
    turns: {
      hips: [0.05, 0.05, 0.03], spine: [-0.06, 0, -0.04], chest: [0.08, 0.04, -0.03], neck: [0.2, 0, 0.05], head: [0.27, -0.06, 0.09],
      armR: [0.12, 0, 0.13], elbowR: [0.3, 0, 0], handR: [0.1, 0, 0], armL: [-0.02, 0, -0.16], elbowL: [0.38, 0, 0], handL: [0.1, 0, 0],
    },
    feet: { ankle: [0.12, 0.1, 0.27], knee: [0.16, -0.45, -1], toes: 2.6 },
  },
  // Only their toes are still on the floor.
  hangs: {
    takes: 0.36, falls: false, hips: [0, 0.71, -0.05],
    turns: {
      hips: [-0.04, 0.04, 0], spine: [-0.08, 0, 0], chest: [0.06, 0.03, 0], neck: [0.16, 0, 0.03], head: [0.3, -0.05, 0.1],
      armR: [0.08, 0, 0.16], elbowR: [0.35, 0, 0], armL: [0.02, 0, -0.18], elbowL: [0.4, 0, 0],
    },
    feet: { ankle: [0.11, 0.17, 0.2], knee: [0.14, 0, -1], toes: 1.2 },
  },
  // On their heels, with nothing left that holds up the head.
  sinks: {
    takes: 0.45, falls: true, hips: [0, 0.295, 0.17],
    turns: {
      hips: [-0.4, 0.03, 0.05], spine: [-0.42, 0, 0.04], chest: [-0.36, 0.05, 0.05], neck: [-0.3, 0, 0.06], head: [-0.42, 0.1, 0.1],
      armR: [1.05, 0, 0.16], elbowR: [0.2, 0, 0], handR: [0.4, 0, 0], armL: [1, 0, -0.2], elbowL: [0.32, 0, 0], handL: [0.4, 0, 0],
    },
    feet: { ankle: [0.1, 0.09, 0.2], knee: [0.12, -0.3, -1], toes: 2.8 },
  },
  // On their side, still bent over.
  rests: {
    takes: 0.8, falls: true, hips: [0.12, 0.17, 0.14],
    turns: {
      hips: [0.05, 0, -1.4], spine: [-0.3, 0, -0.06], chest: [-0.34, 0, -0.1], neck: [-0.12, 0, -0.16], head: [-0.2, 0.05, -0.22],
      armR: [1.9, 0, -0.16], elbowR: [0.35, 0, 0], armL: [1.15, 0, 0.42], elbowL: [0.3, 0, 0],
      legR: [0.75, 0, -0.06], kneeR: [-1.5, 0, 0], footR: [-0.7, 0, 0], legL: [0.5, 0, 0.14], kneeL: [-1.05, 0, 0], footL: [-0.8, 0, 0],
    },
  },
};
/** Seconds to get up again with some help, to be lifted off the floor by the ghost, and until somebody who was dropped tips over. */
const [RISES, LIFTED, TIPS] = [1.1, 0.55, 1.05];
/** What a stab does to them. */
const JOLTS: Readonly<Record<string, Point>> = {
  hips: [-0.14, 0.1, 0], spine: [-0.26, 0.08, 0], chest: [-0.2, 0.06, 0], neck: [-0.16, 0, 0], head: [-0.42, 0, 0],
  armR: [0.6, 0, 0.2], elbowR: [0.5, 0, 0], armL: [0.55, 0, -0.25], elbowL: [0.45, 0, 0],
  legR: [0.3, 0, 0], kneeR: [-0.35, 0, 0], legL: [0.24, 0, 0], kneeL: [-0.3, 0, 0],
};
/** What would go through the floor while they fall over, and how thick it is there, in metres. */
const [TOUCHES, THICK] = [["kneeL", "kneeR", "footL", "footR", "handL", "handR", "head"], 0.03] as const;
/** How far it throws their hips back and up, in metres. */
const THROWN: Point = [0, 0.02, 0.07];

interface Place {
  readonly hips: Vector3;
  readonly turns: readonly Quaternion[];
}

/**
 * Lays somebody on the floor, or holds them on their knees. Like kneeling it changes a body that already stands or walks, so that
 * it can fall from wherever it was. For looks only.
 */
export class Fall {
  private stage: Stage = "up";
  /** Seconds since that began, in how many they get there, and whether they fall. */
  private since = RISES;
  private takes = RISES;
  private falls = false;
  /** Seconds since the last stab. */
  private stabbed = Number.POSITIVE_INFINITY;
  private readonly bones: readonly Bone[];
  private readonly hips: Bone;
  private readonly poses: Readonly<Record<Exclude<Stage, "up">, Place>>;
  /** How they were when this stage began, and how they were last. */
  private readonly from: Place;
  private readonly last: Place;

  constructor(private readonly named: Readonly<Record<string, Bone>>) {
    this.hips = named["hips"]!;
    this.bones = Object.values(named);
    const newBody = (): Place => ({ hips: new Vector3(), turns: this.bones.map(() => new Quaternion()) });
    [this.from, this.last] = [newBody(), newBody()];
    const stands = newBody();
    this.note(stands);
    this.poses = Object.fromEntries(Object.entries(POSES).map(([stage, pose]) => {
      this.take(pose);
      const place = newBody();
      this.note(place);
      return [stage, place];
    })) as Record<Exclude<Stage, "up">, Place>;
    this.hips.position.copy(stands.hips);
    this.bones.forEach((bone, i) => bone.quaternion.copy(stands.turns[i]!));
  }

  /** The blade of the ghost goes into somebody whom it holds. */
  stab(): void {
    this.stabbed = 0;
  }

  update(life: Life, held: Held | undefined, seconds: number, delta: number): void {
    const next = this.next(life, held);
    if (next !== this.stage) {
      const wasUp = this.stage === "up" && this.since >= this.takes;
      if (wasUp) this.note(this.from);
      else {
        this.from.hips.copy(this.last.hips);
        this.last.turns.forEach((turn, i) => this.from.turns[i]!.copy(turn));
      }
      const isLifted = next === "kneels" && !wasUp;
      const { takes, falls } = next === "up" ? { takes: RISES, falls: false } : isLifted ? { takes: LIFTED, falls: false } : POSES[next];
      Object.assign(this, { stage: next, since: 0, takes, falls });
    }
    this.since += delta;
    if (this.stage === "up" && this.since >= this.takes) return;

    const way = clamp(this.since / this.takes, 0, 1);
    const { stage, from, last, hips, bones } = this;
    const pose = stage === "up" ? undefined : this.poses[stage];
    const share = this.falls ? way ** 2 : smootherstep(way, 0, 1);
    hips.position.lerpVectors(from.hips, pose?.hips ?? hips.position, share);
    bones.forEach((bone, i) => bone.quaternion.slerpQuaternions(from.turns[i]!, pose?.turns[i] ?? stands.copy(bone.quaternion), share));
    this.stir(life, share, seconds, delta);
    if (stage !== "up") hips.position.y += Math.max(0, THICK - Math.min(...TOUCHES.map((name) => placeOf(this.named[name]!, spot).at.y)));
    this.note(last);
  }

  private next(life: Life, held: Held | undefined): Stage {
    if (life === "up") return "up";
    if (held && held.kills < DROPS) return held.kills < 0 ? "kneels" : "hangs";
    const wasKilled = this.stage === "sinks" || this.stage === "rests";
    if (!held && !(life === "dead" && wasKilled)) return "lies";
    return this.stage === "rests" || (this.stage === "sinks" && this.since > TIPS) ? "rests" : "sinks";
  }

  /** What still moves in them. */
  private stir(life: Life, share: number, seconds: number, delta: number): void {
    const { stage } = this;
    // As long as somebody could still help.
    if (stage === "lies" && life === "down") this.turn("chest", [Math.sin(seconds * 2.4) * 0.025, 0, 0], share);
    if (stage === "kneels" || stage === "hangs") {
      // They shiver, and gasp for air.
      const [shiver, gasp] = [Math.sin(seconds * 47) * 0.6 + Math.sin(seconds * 31 + 1) * 0.4, Math.sin(seconds * 5.3)];
      const slow = Math.sin(seconds * 1.3);
      this.turn("hips", [0.006 * shiver, 0.03 * slow, 0.025 * Math.sin(seconds * 1.9)], share);
      this.turn("spine", [0.012 * gasp, 0, 0.008 * shiver], share);
      this.turn("chest", [0.035 * gasp, 0, 0.006 * shiver], share);
      this.turn("head", [0.03 * gasp + 0.012 * shiver, 0.09 * slow, 0.05 * Math.sin(seconds * 0.9 + 2)], share);
      this.turn("armR", [0.05 * Math.sin(seconds * 2.3), 0, 0.03 * gasp], share);
      this.turn("armL", [0.05 * Math.sin(seconds * 2.1 + 1), 0, -0.03 * gasp], share);
    }
    this.stabbed += delta;
    const jolt = (1 - Math.exp(-45 * this.stabbed)) * Math.exp(-6 * this.stabbed) * 1.3;
    if (jolt < 0.01) return;
    for (const [name, turn] of Object.entries(JOLTS)) this.turn(name, turn, jolt);
    this.hips.position.x += THROWN[0] * jolt;
    this.hips.position.y += THROWN[1] * jolt;
    this.hips.position.z += THROWN[2] * jolt;
  }

  private turn(name: string, [x, y, z]: Point, share: number): void {
    const { rotation } = this.named[name]!;
    rotation.set(rotation.x + x * share, rotation.y + y * share, rotation.z + z * share);
  }

  private note({ hips, turns }: Place): void {
    hips.copy(this.hips.position);
    this.bones.forEach((bone, i) => turns[i]!.copy(bone.quaternion));
  }

  private take({ hips, turns, feet }: Pose): void {
    const { named } = this;
    this.hips.position.set(...hips);
    for (const bone of this.bones) bone.quaternion.setFromEuler(angles.set(...(turns[bone.name] ?? NO_TURN)));
    if (!feet) return;
    for (const side of SIDES) this.fold(side, feet, new Limb(named[`leg${side}`]!, named[`knee${side}`]!, named[`foot${side}`]!));
  }

  private fold(side: Side, { ankle, knee, toes }: Required<Pose>["feet"], leg: Limb): void {
    const out = side === "R" ? 1 : -1;
    leg.reach(new Vector3(ankle[0] * out, ankle[1], ankle[2]), new Vector3(knee[0] * out, knee[1], knee[2]));
    const shin = placeOf(this.named[`knee${side}`]!, newPlace());
    this.named[`foot${side}`]!.quaternion.copy(shin.turn.invert()).multiply(new Quaternion().setFromEuler(angles.set(-toes, 0, 0)));
  }
}

const NO_TURN: Point = [0, 0, 0];
const [angles, stands, spot] = [new Euler(), new Quaternion(), newPlace()];
