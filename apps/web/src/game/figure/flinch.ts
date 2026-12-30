import { type Bone, type Group, Vector3 } from "three";
import { Sway } from "../scene/sway";

/** How far it is bent as long as it cannot move, in radians. */
const BENT = 0.95;
/** Seconds for which a blow pushes its upper body, and how far, in radians: along the way of the blow, over to the side, and around itself. */
const [PUSHES, ALONG, OVER, AROUND] = [0.12, 0.78, 0.62, 0.45];
/** Which bones share that. */
const SHARES = [["spine", 0.36], ["chest", 0.36], ["neck", 0.1], ["head", 0.18]] as const;
/** How far neck and head stay behind when the rest of it is thrown, as a share of that. */
const LAGS = 0.75;
const UP = new Vector3(0, 1, 0);

/**
 * What a blow does to the ghost. Its upper body is thrown away from whoever has hit it: back when that comes from ahead, and
 * ahead when it comes from behind. The head comes last. It changes a body that already walks or stands. For looks only.
 */
export class Flinch {
  /** How far it is bent because it cannot move, from 0 to 1. */
  bent = 0;
  private left = 0;
  /** Which way it is thrown, as its body sees it, one metre long. */
  private readonly push = new Vector3(0, 0, 1);
  private readonly along = new Sway(150, 13, -0.7, 0.7);
  private readonly over = new Sway(150, 13, -0.5, 0.5);
  /** The same again for the head, which follows more slowly. */
  private readonly late = [new Sway(70, 11, -0.7, 0.7), new Sway(70, 11, -0.5, 0.5)] as const;

  constructor(private readonly bones: Readonly<Record<string, Bone>>) {}

  /** Something hits it that comes from a place in the world, or from ahead if nobody knows from where. */
  hit(from: Vector3 | undefined, { position, rotation }: Group): void {
    this.left = PUSHES;
    this.push.set(0, 0, 1);
    if (!from) return;
    away.subVectors(position, from).setY(0);
    if (away.length() > 0.01) this.push.copy(away.normalize().applyAxisAngle(UP, -rotation.y));
  }

  update(stunned: boolean, seconds: number, delta: number): void {
    const { push, bones, late } = this;
    this.bent += (Number(stunned) - this.bent) * (1 - Math.exp(-9 * delta));
    const pushes = this.left > 0;
    this.left = Math.max(0, this.left - delta);
    const along = this.along.update(pushes ? push.z * ALONG : 0, delta);
    const over = this.over.update(pushes ? -push.x * OVER : 0, delta);
    const [behind, beside] = [along - late[0].update(along, delta), over - late[1].update(over, delta)];
    const back = along - this.bent * BENT;
    if (Math.abs(back) + Math.abs(over) + Math.abs(behind) + Math.abs(beside) < 0.001) return;
    const shakes = Math.sin(seconds * 37) * 0.018 * this.bent;
    for (const [name, share] of SHARES) {
      const { rotation } = bones[name]!;
      rotation.x += back * share;
      rotation.y += name === "spine" || name === "chest" ? (over * AROUND) / 2 : 0;
      rotation.z += over * share + shakes;
    }
    for (const name of ["neck", "head"] as const) {
      bones[name]!.rotation.x -= behind * LAGS * 0.5;
      bones[name]!.rotation.z -= beside * LAGS * 0.5;
    }
  }
}

const away = new Vector3();
