import type { Life } from "@night-shift/shared";
import { type Bone, Euler, MathUtils, Quaternion, Vector3 } from "three";
import { type Side, SIDES } from "./feet";
import type { Point } from "./hand";
import { DROPS, type Held } from "./kill";
import { Limb, newPlace, placeOf } from "./limb";

const { clamp, smootherstep } = MathUtils;

/**
 * On their feet, on the floor, on their knees in front of the ghost, lifted by it, dropped again, and tipped over to the side. Or held
 * up in the air, or pressed onto the floor, where they stay. Or they crawl, when they come out of a screen.
 */
type Stage = "up" | "lies" | "crawls" | "kneels" | "hangs" | "sinks" | "rests" | "lifted" | "pinned" | "limp";
/** What the ghost does with them while it kills them, for every way to do so. */
const KILLED = ["hangs", "lifted", "pinned"] as const satisfies readonly Stage[];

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
  /** Where the wrist is on the right side, seen from the neck as the chest sees it, and on which side the elbow is: at the hand that holds them. */
  hands?: { wrist: Point; elbow: Point };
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
  // The same with both arms ahead of them, and their eyes on where they want to go.
  crawls: {
    takes: 0.3, falls: false, hips: [0, 0.13, 0.12],
    turns: {
      hips: [-1.5, 0.06, 0.03], spine: [0.08, 0, 0], chest: [0.14, 0, 0], neck: [0.42, 0.06, 0], head: [0.4, 0.05, 0],
      armR: [2.75, 0, 0.3], elbowR: [0.35, 0, 0], handR: [-0.2, 0, 0], armL: [2.6, 0, -0.34], elbowL: [0.6, 0, 0], handL: [-0.2, 0, 0],
      legL: [0.02, 0, -0.1], legR: [0.08, 0, 0.12], kneeR: [-0.3, 0, 0], footL: [-1.1, 0, 0.2], footR: [-0.9, 0, -0.2],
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
  // High up at the end of its arm, with nothing under their feet and both hands at its wrist.
  lifted: {
    takes: 0.95, falls: false, hips: [0, 1.13, -0.13],
    turns: {
      hips: [-0.1, 0.03, 0], spine: [0.02, 0, 0], chest: [0.1, 0.03, 0], neck: [0.14, 0, 0.03], head: [0.28, -0.05, 0.08],
      legR: [0.2, 0, 0.05], kneeR: [-0.5, 0, 0], footR: [-0.75, 0, 0], legL: [0.02, 0, -0.05], kneeL: [-0.28, 0, 0], footL: [-0.8, 0, 0],
    },
    hands: { wrist: [0.1, -0.1, -0.16], elbow: [0.7, -1, -0.1] },
  },
  // On their back, across in front of it, with their head to its left.
  pinned: {
    takes: 0.9, falls: true, hips: [-0.32, 0.12, -0.04],
    turns: {
      hips: [1.57, 0, -1.57], spine: [-0.05, 0, 0], chest: [0.02, 0.04, 0], neck: [0.1, 0, 0], head: [0.05, 0.3, 0],
      // Stretched out, so that a skirt stays over the knees.
      legR: [0.16, 0, -0.03], kneeR: [-0.34, 0, 0], footR: [-0.5, 0, 0], legL: [0.1, 0, 0.02], kneeL: [-0.22, 0, 0], footL: [-0.6, 0, 0],
    },
    hands: { wrist: [0.12, -0.12, -0.17], elbow: [1, -0.5, -0.2] },
  },
  // The same with nothing left in them.
  limp: {
    takes: 0.6, falls: true, hips: [-0.32, 0.11, -0.04],
    turns: {
      hips: [1.57, 0, -1.57], spine: [-0.03, 0, 0], chest: [0, 0.02, 0], neck: [-0.02, 0.15, 0], head: [-0.02, 0.8, 0],
      armR: [-0.02, 0, 0.14], elbowR: [0.12, 0, 0], armL: [-0.04, 0, -0.95], elbowL: [0.18, 0, 0],
      legR: [0.1, 0, 0.03], kneeR: [-0.24, 0, 0], footR: [-0.7, 0, 0.15], legL: [0.04, 0, -0.03], kneeL: [-0.1, 0, 0], footL: [-0.8, 0, -0.15],
    },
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

/** Seconds after the stab until they do not kick any more. */
const KICKS = 0.25;

interface Place {
  readonly hips: Vector3;
  readonly turns: readonly Quaternion[];
}

/**
 * Lays somebody on the floor, or holds them on their knees. Like kneeling it changes a body that already stands or walks, so that
 * it can fall from wherever it was. For looks only.
 */
export class Fall {
  /** They crawl as long as they are on the floor. */
  crawls = false;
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
    if (held && held.kills < DROPS) return held.kills < 0 ? "kneels" : KILLED[held.way ?? 0];
    if (this.crawls) return "crawls";
    const wasKilled = this.stage === "sinks" || this.stage === "rests" || this.stage === "limp";
    if (!held && !(life === "dead" && wasKilled)) return "lies";
    if (this.stage === "limp" || held?.way === 2) return "limp";
    return this.stage === "rests" || (this.stage === "sinks" && this.since > TIPS) ? "rests" : "sinks";
  }

  /** What still moves in them. */
  private stir(life: Life, share: number, seconds: number, delta: number): void {
    const { stage } = this;
    // As long as somebody could still help.
    if (stage === "lies" && life === "down") this.turn("chest", [Math.sin(seconds * 2.4) * 0.025, 0, 0], share);
    if (stage === "crawls") {
      // One arm pulls after the other.
      const pull = Math.sin(seconds * 6.6);
      this.turn("chest", [0, 0, 0.09 * pull], share);
      this.turn("hips", [0, 0, -0.05 * pull], share);
      this.turn("armR", [0.12 * pull, 0, 0.14 * pull], share);
      this.turn("elbowR", [0.35 * Math.max(0, pull), 0, 0], share);
      this.turn("armL", [-0.12 * pull, 0, 0.14 * pull], share);
      this.turn("elbowL", [0.35 * Math.max(0, -pull), 0, 0], share);
      this.turn("kneeL", [-0.3 * Math.max(0, pull), 0, 0], share);
      this.turn("kneeR", [-0.3 * Math.max(0, -pull), 0, 0], share);
    }
    if (stage === "kneels" || KILLED.some((one) => one === stage)) {
      // They shiver, and gasp for air.
      const [shiver, gasp] = [Math.sin(seconds * 47) * 0.6 + Math.sin(seconds * 31 + 1) * 0.4, Math.sin(seconds * 5.3)];
      const slow = Math.sin(seconds * 1.3);
      // On the floor their body does not swing any more, but their legs try to find a hold.
      const hangs = stage === "pinned" ? 0 : share;
      // Until the blade goes in.
      const kicks = stage === "lifted" || stage === "pinned" ? share * (stage === "pinned" ? 0.3 : 1) * (this.stabbed > this.since ? 1 : Math.max(0, 1 - this.stabbed / KICKS)) : 0;
      this.turn("legR", [0.16 * Math.sin(seconds * 7.1) * kicks, 0, 0], 1);
      this.turn("kneeR", [-0.22 * (1 + Math.sin(seconds * 7.1 - 1)) * kicks, 0, 0], 1);
      this.turn("legL", [0.16 * Math.sin(seconds * 6.3 + 2) * kicks, 0, 0], 1);
      this.turn("kneeL", [-0.22 * (1 + Math.sin(seconds * 6.3 + 1)) * kicks, 0, 0], 1);
      this.turn("hips", [0.006 * shiver, 0.03 * slow, 0.025 * Math.sin(seconds * 1.9)], hangs);
      this.turn("spine", [0.012 * gasp, 0, 0.008 * shiver], share);
      this.turn("chest", [0.035 * gasp, 0, 0.006 * shiver], share);
      this.turn("head", [0.03 * gasp + 0.012 * shiver, 0.09 * slow, 0.05 * Math.sin(seconds * 0.9 + 2)], share);
      this.turn("armR", [0.05 * Math.sin(seconds * 2.3), 0, 0.03 * gasp], hangs);
      this.turn("armL", [0.05 * Math.sin(seconds * 2.1 + 1), 0, -0.03 * gasp], hangs);
    }
    this.stabbed += delta;
    const jolt = (1 - Math.exp(-45 * this.stabbed)) * Math.exp(-6 * this.stabbed) * 1.3;
    if (jolt < 0.01) return;
    if (stage === "pinned" || stage === "limp") {
      // The floor and the hand of the ghost hold the rest of them.
      for (const name of ["armR", "armL", "elbowR", "elbowL", "head"]) this.turn(name, JOLTS[name]!, jolt * 0.35);
      return;
    }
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

  private take({ hips, turns, feet, hands }: Pose): void {
    const { named } = this;
    this.hips.position.set(...hips);
    for (const bone of this.bones) bone.quaternion.setFromEuler(angles.set(...(turns[bone.name] ?? NO_TURN)));
    if (hands) for (const side of SIDES) this.grasp(side, hands);
    if (feet) for (const side of SIDES) this.fold(side, feet, new Limb(named[`leg${side}`]!, named[`knee${side}`]!, named[`foot${side}`]!));
  }

  private grasp(side: Side, { wrist, elbow }: Required<Pose>["hands"]): void {
    const { named } = this;
    const out = side === "R" ? 1 : -1;
    const { turn } = placeOf(named["chest"]!, newPlace());
    const { at } = placeOf(named["neck"]!, newPlace());
    const arm = new Limb(named[`arm${side}`]!, named[`elbow${side}`]!, named[`hand${side}`]!);
    arm.reach(new Vector3(wrist[0] * out, wrist[1], wrist[2]).applyQuaternion(turn).add(at), new Vector3(elbow[0] * out, elbow[1], elbow[2]).applyQuaternion(turn));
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
