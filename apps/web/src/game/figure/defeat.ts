import { GHOST_FALLS_MS } from "@night-shift/shared";
import { type Bone, Euler, MathUtils, Quaternion, Vector3 } from "three";
import { Limb, newPlace, placeOf } from "./limb";
import { BLADE, TIPS, turnOf } from "./wipe";

const { clamp, lerp, smootherstep, smoothstep } = MathUtils;
const SIDES = ["L", "R"] as const;

/** Seconds from the last hit on: until it is thrown back, on its knees, on its face, and gone. It sinks from a little later on. The server ends the match then. */
export const DEFEAT = { thrown: 0.35, kneels: 0.88, lies: 1.5, sinks: 1.6, gone: GHOST_FALLS_MS / 1000 - 0.1 } as const;
/** Seconds until it is on its knees, where it stays in the scene after the match, and shakes. */
const STAYS = DEFEAT.kneels + 0.05;
/** How far it sinks, so that nothing of it is left over the floor, in metres. */
const DEEP = 0.5;
/** How much of the first pose is left when the last hit came from behind. */
const FROM_BEHIND = 0.15;

type Point = readonly [x: number, y: number, z: number];
interface Pose {
  hips: Vector3;
  turns: readonly (readonly [string, Quaternion])[];
  /** Where ankles and wrists are, on which side knees and elbows are, and how far the toes point down, all as the figure sees it. */
  ankles: Record<"L" | "R", Vector3>;
  knees: Vector3;
  toes: number;
  wrists?: Record<"L" | "R", Vector3>;
  hands?: Record<"L" | "R", Quaternion>;
}
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
const turned = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x, y, z, "YXZ"));
const read = (turns: Readonly<Record<string, Point>>) => Object.entries(turns).map(([name, turn]) => [name, new Quaternion().setFromEuler(new Euler(...turn))] as const);

/** Thrown back with its arms left behind, on its knees with everything hanging, and flat on its face with the blade beside it. */
const [THROWN, KNEELS, LIES] = [
  {
    hips: at(0, 0.9, 0.2),
    turns: read({
      hips: [0.14, 0.12, 0.05], spine: [0.24, 0.06, 0.06], chest: [0.34, 0.12, 0.08], neck: [0.34, 0, 0.06], head: [0.46, -0.12, 0.14],
      armL: [0.55, 0, -0.5], elbowL: [0.75, 0, 0], handL: [0.4, 0, 0], armR: [-0.15, 0, 0.5], elbowR: [0.55, 0, 0], handR: [-0.45, 0, 0],
    }),
    ankles: { L: at(-0.13, 0.09, 0.34), R: at(0.14, 0.09, 0.1) }, knees: at(0, 0.1, -1), toes: 0,
  },
  {
    hips: at(0.01, 0.5, 0.1),
    turns: read({
      hips: [-0.12, 0.04, 0.03], spine: [-0.26, 0, 0.05], chest: [-0.3, 0.05, 0.05], neck: [-0.35, 0, 0.08], head: [-0.4, 0.1, 0.16],
      hemFront: [0.55, 0, 0], hemBack: [-0.1, 0, 0],
    }),
    ankles: { L: at(-0.13, 0.1, 0.5), R: at(0.15, 0.1, 0.46) }, knees: at(0, -0.45, -1), toes: 2.75,
    wrists: { L: at(-0.27, 0.3, -0.16), R: at(0.3, 0.27, -0.1) },
    hands: { L: turned(-0.1, 0, 0), R: turnOf(BLADE, [0.25, -0.12, -0.96], [0.3, -0.95, 0]) },
  },
  {
    hips: at(0.02, 0.15, -0.22),
    turns: read({
      hips: [-1.52, 0.06, 0.04], spine: [0.02, 0.04, 0.02], chest: [0.1, 0.06, 0.04], neck: [0.6, 0.4, 0], head: [0.2, 0.62, 0.05],
      hemFront: [0, 0, 0], hemBack: [0.06, 0, 0],
    }),
    ankles: { L: at(-0.17, 0.1, 0.62), R: at(0.2, 0.1, 0.55) }, knees: at(0, -1, -0.1), toes: 2.7,
    wrists: { L: at(-0.36, 0.09, -0.98), R: at(0.44, 0.1, -0.86) },
    hands: { L: turned(-1.45, 0.3, 0).multiply(turned(0, 1.4, 0)), R: turnOf(BLADE, [0.5, -0.02, -0.86], [0.8, -0.3, 0.45]) },
  },
] as const satisfies readonly Pose[];
/** On which side the elbows are, on its knees and on its face. */
const ELBOWS = { L: [at(-0.7, 0, 0.7), at(-1, 0.15, 0.2)], R: [at(0.7, 0, 0.7), at(1, 0.15, 0.2)] } as const;
const ACROSS = new Vector3(1, 0, 0);
/** How high over the floor the middle of a knee and the blade stay, in metres, and where knees go that would get lower. */
const [KNEE, EDGE] = [0.06, 0.02];
const ASIDE = { L: at(-1, 0.3, 0), R: at(1, 0.3, 0) } as const;

/**
 * What happens to the ghost when nothing is left of it: the last hit throws it back, its knees give way, it falls on its face, and
 * the floor takes it. Like its dive this changes a body that already stands. For looks only.
 */
export class Defeat {
  /** Seconds since the last hit, or -1. */
  since = -1;
  /** It stays on its knees for as long as this is set, and does not fall on its face. */
  kneels = false;
  /** Seconds for which it has done so. */
  private knelt = 0;
  /** The last hit came from behind it. */
  fromBehind = false;
  private readonly limbs: Record<"leg" | "arm", Record<"L" | "R", Limb>>;
  private readonly place = newPlace();
  private readonly end = newPlace();
  private readonly goal = new Vector3();
  private readonly pole = new Vector3();
  private readonly turn = new Quaternion();

  constructor(private readonly bones: Readonly<Record<string, Bone>>) {
    const limb = (first: string, second: string, end: string) => new Limb(bones[first]!, bones[second]!, bones[end]!);
    this.limbs = {
      leg: { L: limb("legL", "kneeL", "footL"), R: limb("legR", "kneeR", "footR") },
      arm: { L: limb("armL", "elbowL", "handL"), R: limb("armR", "elbowR", "handR") },
    };
  }

  /** How far it has sunk into the floor, in metres, and as a share of all of it. */
  get sunk(): number {
    return DEEP * this.gone;
  }
  get gone(): number {
    return clamp((this.since - DEFEAT.sinks) / (DEFEAT.gone - DEFEAT.sinks), 0, 1) ** 1.6;
  }

  update(falls: boolean, delta: number): void {
    this.since = !falls ? -1 : this.since < 0 ? 0 : this.since + delta;
    this.knelt = this.kneels && this.since > STAYS ? this.knelt + delta : 0;
    if (this.since < 0) return;
    if (this.kneels) this.since = Math.min(this.since, STAYS);
    const { bones, since, goal, pole, turn, place, end, limbs } = this;
    const back = smoothstep(since, 0, DEFEAT.thrown * 0.8) * (this.fromBehind ? FROM_BEHIND : 1);
    const drops = clamp((since - DEFEAT.thrown * 0.75) / (DEFEAT.kneels - DEFEAT.thrown * 0.75), 0, 1);
    // Knees give way slowly and then all at once. It tips over in the same way.
    const kneels = drops ** 1.8 * (1 - 0.25 * drops) / 0.75;
    const tips = clamp((since - DEFEAT.kneels - 0.06) / (DEFEAT.lies - DEFEAT.kneels - 0.06), 0, 1);
    const lies = lerp(tips ** 2.2, smootherstep(tips, 0, 1), 0.35);
    const steps = [[THROWN, back], [KNEELS, kneels], [LIES, lies]] as const;

    for (const side of SIDES) placeOf(bones[`foot${side}`]!, this.feet[side]);
    const hips = bones["hips"]!;
    for (const [pose, share] of steps) {
      hips.position.lerp(pose.hips, share);
      for (const [name, to] of pose.turns) bones[name]!.quaternion.slerp(to, share);
    }
    // What is dead shakes a little when it hits the floor.
    const shakes = (from: number) => (since > from ? Math.sin((since - from) * 34) * Math.exp(-(since - from) * 11) : 0);
    bones["chest"]!.rotation.x += 0.05 * shakes(DEFEAT.kneels) + 0.02 * shakes(DEFEAT.lies);
    bones["head"]!.rotation.x -= 0.16 * shakes(DEFEAT.kneels);
    if (this.knelt > 0) this.rise();

    for (const side of SIDES) {
      const foot = this.feet[side];
      pole.set(0, 0, -1);
      let toes = 0;
      goal.copy(foot.at);
      for (const [pose, share] of steps) {
        goal.lerp(pose.ankles[side], share);
        pole.lerp(pose.knees, share);
        toes = lerp(toes, pose.toes, share);
      }
      // It stumbles back over one foot.
      if (side === "L" && !this.fromBehind) goal.y += 0.09 * Math.sin(back * Math.PI);
      this.bendLeg(side, goal, pole);
      turn.setFromAxisAngle(ACROSS, -toes).multiply(foot.turn);
      bones[`foot${side}`]!.quaternion.copy(placeOf(bones[`knee${side}`]!, place).turn.invert()).multiply(turn);
    }
    if (kneels === 0) return;
    for (const side of SIDES) {
      placeOf(bones[`hand${side}`]!, end);
      const [bent, flat] = ELBOWS[side];
      goal.copy(end.at).lerp(KNEELS.wrists[side], kneels).lerp(LIES.wrists[side], lies);
      turn.copy(end.turn).slerp(KNEELS.hands[side], kneels).slerp(LIES.hands[side], lies);
      if (side === "R") goal.y += Math.max(0, EDGE - this.lowest(goal, turn));
      limbs.arm[side].reach(goal, pole.lerpVectors(bent, flat, lies));
      bones[`hand${side}`]!.quaternion.copy(placeOf(bones[`elbow${side}`]!, place).turn.invert()).multiply(turn);
    }
  }

  /** On its knees it lifts its face to the ceiling once more, and trembles the more, the longer it takes. */
  private rise(): void {
    const { bones, knelt } = this;
    const up = smootherstep(knelt, 0.5, 2.6);
    const trembles = (0.3 + 0.7 * smoothstep(knelt, 0.6, 3)) * (Math.sin(knelt * 31) * 0.6 + Math.sin(knelt * 47 + 1) * 0.4);
    bones["spine"]!.rotation.x += 0.2 * up;
    bones["chest"]!.rotation.x += 0.38 * up + 0.012 * trembles;
    bones["chest"]!.rotation.z += 0.01 * trembles;
    bones["neck"]!.rotation.x += 0.5 * up;
    bones["head"]!.rotation.x += 0.62 * up;
    bones["head"]!.rotation.z += 0.03 * trembles - 0.1 * up;
  }

  /** Brings an ankle to its place, with the knee as far to the front as the floor lets it. */
  private bendLeg(side: "L" | "R", ankle: Vector3, front: Vector3): void {
    const { bones, limbs, place, way } = this;
    const isOver = (share: number) => {
      limbs.leg[side].reach(ankle, way.copy(front).normalize().lerp(ASIDE[side], share));
      return placeOf(bones[`knee${side}`]!, place).at.y >= KNEE;
    };
    if (isOver(0)) return;
    let [under, over] = [0, 1];
    for (let step = 0; step < 9; step++) {
      const half = (under + over) / 2;
      if (isOver(half)) over = half;
      else under = half;
    }
    isOver(over);
  }

  /** How high the lowest end of the blade is when the right wrist is at a place and turned like this. */
  private lowest(wrist: Vector3, turn: Quaternion): number {
    const { way, bones } = this;
    return Math.min(...TIPS.map((tip) => way.copy(tip).add(bones["weapon"]!.position).applyQuaternion(turn).y)) + wrist.y;
  }

  private readonly feet = { L: newPlace(), R: newPlace() };
  private readonly way = new Vector3();
}

/** How much light its screen still gives, from 1 to 0. It drops twice, more than half a second apart, and then it fades. */
export function lightOf(since: number, calm: boolean): number {
  const drop = (at: number, deep: number) => (calm ? 0 : deep * Math.max(0, 1 - Math.abs(since - at) / 0.13));
  return since < 0 ? 1 : (1 - smoothstep(since, 0, DEFEAT.lies) * 0.45) * (1 - drop(0.45, 0.75)) * (1 - drop(1.05, 0.85)) * (1 - smoothstep(since, DEFEAT.lies, DEFEAT.lies + 0.5));
}
