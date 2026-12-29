import type { Item, Part } from "@night-shift/shared";
import { type Bone, Box3, BufferGeometry, type Color, Euler, Group, MathUtils, Matrix4, Quaternion, Sphere, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import { MATERIALS } from "../figure/format";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { Puppet } from "../figure/puppet";

/** Everything that somebody can carry, and the trap once it waits on the floor. */
export type ThingKind = Part | Item | "snare";

interface Model {
  /** The figure that it is taken out of, and the bone that it hangs on there. */
  figure: "general-box" | "equipment-box" | "items";
  bone: string;
  /** How it lies there, in degrees around y, x and z. It is put straight again. */
  tilt?: readonly [turn: number, pitch: number, roll: number];
  /** How far it is tipped up to show its best side, in degrees. Whatever stands upright does so already. */
  shows?: number;
}
export const THINGS: Readonly<Record<ThingKind, Model>> = {
  usb: { figure: "equipment-box", bone: "usb1", shows: -90 },
  lan: { figure: "equipment-box", bone: "lan", shows: -90 },
  keyboard: { figure: "general-box", bone: "keyboard", tilt: [6, -9, -5], shows: -70 },
  mouse: { figure: "general-box", bone: "mouse", tilt: [32, 9, -11], shows: -50 },
  duster: { figure: "items", bone: "duster" },
  keycaps: { figure: "items", bone: "keycaps", shows: -60 },
  trap: { figure: "items", bone: "trap", shows: -90 },
  snare: { figure: "items", bone: "snare" },
  firewall: { figure: "items", bone: "firewall" },
  noodles: { figure: "items", bone: "noodles" },
  coffee: { figure: "items", bone: "coffee" },
};

const REACH = new Sphere(new Vector3(), 0.6);
/** Metres that the longest side of everything has at least where it floats or hangs on a back, or it could not be seen from afar. */
const LARGE = 0.42;
/** How far the lid of a cup folds back, in radians. */
const FOLDS = 2.2;
/** What every kind of them is made of and how much room it takes, so that ten of one kind need no more memory than one. */
const pieces = new Map<string, { body: BufferGeometry; room: Box3 }>();
const degrees = MathUtils.degToRad;

/** One thing that is taken out of the model of a box, or of all the items. Its front looks to -z. A drive has its plug to +z, and without its tag nothing hangs on it. */
export class ThingView {
  readonly group: Group;
  /** Metres from its middle to the side that it shows, when it is large. */
  readonly deep: number;
  /**
   * The fork of a cup of noodles. It leans in the cup until somebody hangs this on a hand. Fingers hold it at its origin, its prongs
   * point to -z and end 10 cm away, and its hollow side looks to +y.
   */
  readonly fork: Group | undefined;
  /** Undoes how the noodles on it are turned in the cup. */
  private readonly hung = new Quaternion();
  private readonly puppet: Puppet;
  private readonly middle: Vector3;
  private readonly large: number;

  constructor(readonly kind: ThingKind, figure: Figure, building: BuildingUniforms, light: LightAround, tagged = true) {
    const { bone: name, tilt: [turn, pitch, roll] = [0, 0, 0] } = THINGS[kind];
    const number = figure.bones.findIndex((bone) => bone.name === name);
    const straight = new Quaternion().setFromEuler(new Euler(degrees(pitch), degrees(turn), degrees(roll), "YXZ")).invert();
    const key = `${kind} ${tagged}`;
    let piece = pieces.get(key);
    if (!piece) {
      const [skin, material] = [figure.body.getAttribute("skinIndex"), figure.body.getAttribute("aMaterial")];
      // With everything that hangs on it.
      const own = new Set([number]);
      figure.bones.forEach(({ parent }, i) => own.has(parent) && own.add(i));
      const isPart = (corner: number) => own.has(skin.getX(corner)) && (tagged || material.getX(corner) !== MATERIALS.indexOf("paper"));
      const body = only(figure.body, isPart);
      const [at, hangs, room] = [body.getAttribute("position"), new Vector3(...figure.bones[number]!.at), new Box3()];
      const bite = figure.bones.findIndex((bone) => bone.name === "bite");
      for (const corner of new Set(body.index!.array)) if (skin.getX(corner) !== bite) room.expandByPoint(new Vector3().fromBufferAttribute(at, corner).sub(hangs).applyQuaternion(straight));
      pieces.set(key, (piece = { body, room }));
    }
    this.middle = piece.room.getCenter(new Vector3());
    const [size, tip] = [piece.room.getSize(new Vector3()), degrees(THINGS[kind].shows ?? 0)];
    this.large = Math.max(1, LARGE / Math.max(...size));
    this.deep = (this.large / 2) * (Math.abs(Math.sin(tip)) * size.y + Math.abs(Math.cos(tip)) * size.z);
    this.puppet = new Puppet({ ...figure, body: piece.body }, building, light, REACH);
    this.group = this.puppet.group;
    const bone = this.puppet.bones[name]!;
    bone.position.set(0, 0, 0);
    bone.quaternion.copy(straight);
    if (kind !== "noodles") return;
    const { fork, bite } = this.puppet.bones as Record<"fork" | "bite", Bone>;
    this.fork = new Group();
    this.fork.position.copy(fork.position);
    // Its sides are level in the cup.
    const back = bite.position.clone().normalize().negate();
    const right = new Vector3().crossVectors(UP, back).normalize();
    this.fork.quaternion.setFromRotationMatrix(basis.makeBasis(right, new Vector3().crossVectors(back, right), back));
    fork.position.set(0, 0, 0);
    fork.quaternion.copy(this.fork.quaternion).invert();
    bone.add(this.fork.add(fork));
    upright(right, this.hung).invert();
    this.bite(0);
  }

  /** What hangs on the fork: nothing at 0, and a bite of noodles at 1. It hangs straight down from where the prongs are now. */
  bite(share: number): void {
    const { fork, hung, puppet: { bones: { bite } } } = this;
    if (!fork || !bite) return;
    bite.scale.setScalar(share);
    if (share === 0) return;
    upright(sideways.set(1, 0, 0).applyQuaternion(fork.getWorldQuaternion(turned)), bite.quaternion).multiply(hung);
    bite.quaternion.premultiply(bite.parent!.getWorldQuaternion(turned).invert());
  }

  /** Folds the lid of a cup of noodles back, from how it looks while it is carried at 0 to out of everybody's way at 1. */
  open(share: number): void {
    this.puppet.bones["lid"]!.rotation.x = share * FOLDS;
  }

  /** Puts its middle somewhere and shows its best side to where `turn` turns the way ahead. It is large, or a `share` of that. */
  show(at: Vector3, turn: Quaternion, share = 1): void {
    const { group, kind, middle, large } = this;
    group.quaternion.copy(turn).multiply(tipped.setFromAxisAngle(ACROSS, degrees(THINGS[kind].shows ?? 0)));
    group.scale.setScalar(large * share);
    group.position.copy(middle).multiplyScalar(-large * share).applyQuaternion(group.quaternion).add(at);
  }

  /** Puts it down somewhere, as large as it is. */
  lay(x: number, y: number, z: number, turn: number): void {
    const { group } = this;
    group.position.set(x, y, z);
    group.rotation.set(0, turn, 0);
    group.scale.setScalar(1);
  }

  /** A white line around it, for whoever could take it. */
  outline(): Group {
    return this.puppet.outline();
  }

  /** `from` is where its light is measured, and `more` is added to that. */
  shine(from?: Vector3, more?: Color): void {
    this.puppet.shine(from, more);
  }
}

const [ACROSS, UP, tipped] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Quaternion()];
const [basis, sideways, turned] = [new Matrix4(), new Vector3(), new Quaternion()];
/** Turns something that stands upright until `right` is to its right, as far as that goes. */
const upright = (right: Vector3, out: Quaternion): Quaternion => {
  const side = right.setY(0).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(side, UP, new Vector3().crossVectors(side, UP)));
};

/** Some of the triangles of a body. They share their corners with it. */
function only(body: BufferGeometry, isWanted: (corner: number) => boolean): BufferGeometry {
  const piece = new BufferGeometry();
  for (const [name, attribute] of Object.entries(body.attributes)) piece.setAttribute(name, attribute);
  return piece.setIndex(Array.from(body.index!.array).filter(isWanted));
}
