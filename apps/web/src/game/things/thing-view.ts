import type { Item, Part } from "@night-shift/shared";
import { BufferGeometry, type Color, Euler, type Group, MathUtils, Sphere, Vector3 } from "three";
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
  /** Metres from its middle down to the floor that it lies on. The items stand on theirs. */
  low?: number;
}
export const THINGS: Readonly<Record<ThingKind, Model>> = {
  usb: { figure: "equipment-box", bone: "usb1", low: 0.008 },
  lan: { figure: "equipment-box", bone: "lan", low: 0.007 },
  keyboard: { figure: "general-box", bone: "keyboard", tilt: [6, -9, -5], low: 0.02 },
  mouse: { figure: "general-box", bone: "mouse", tilt: [32, 9, -11], low: 0.0185 },
  duster: { figure: "items", bone: "duster" },
  keycaps: { figure: "items", bone: "keycaps" },
  trap: { figure: "items", bone: "trap" },
  snare: { figure: "items", bone: "snare" },
  firewall: { figure: "items", bone: "firewall" },
  noodles: { figure: "items", bone: "noodles" },
  coffee: { figure: "items", bone: "coffee" },
};

const REACH = new Sphere(new Vector3(), 0.6);
/** What every kind of them is made of, so that ten of one kind need no more memory than one. */
const pieces = new Map<string, BufferGeometry>();
const degrees = MathUtils.degToRad;

/** One thing that is taken out of the model of a box, or of all the items. Its front looks to -z. A drive has its plug to +z, and without its tag nothing hangs on it. */
export class ThingView {
  readonly group: Group;
  private readonly puppet: Puppet;

  constructor(readonly kind: ThingKind, figure: Figure, building: BuildingUniforms, light: LightAround, tagged = true) {
    const { bone: name, tilt: [turn, pitch, roll] = [0, 0, 0] } = THINGS[kind];
    const number = figure.bones.findIndex((bone) => bone.name === name);
    const key = `${kind} ${tagged}`;
    let body = pieces.get(key);
    if (!body) {
      const [skin, material] = [figure.body.getAttribute("skinIndex"), figure.body.getAttribute("aMaterial")];
      const isPart = (corner: number) => skin.getX(corner) === number && (tagged || material.getX(corner) !== MATERIALS.indexOf("paper"));
      pieces.set(key, (body = only(figure.body, isPart)));
    }
    this.puppet = new Puppet({ ...figure, body }, building, light, REACH);
    this.group = this.puppet.group;
    const bone = this.puppet.bones[name]!;
    bone.position.set(0, 0, 0);
    bone.quaternion.setFromEuler(new Euler(degrees(pitch), degrees(turn), degrees(roll), "YXZ")).invert();
  }

  /** `from` is where its light is measured, and `more` is added to that. */
  shine(from?: Vector3, more?: Color): void {
    this.puppet.shine(from, more);
  }
}

/** Some of the triangles of a body. They share their corners with it. */
function only(body: BufferGeometry, isWanted: (corner: number) => boolean): BufferGeometry {
  const piece = new BufferGeometry();
  for (const [name, attribute] of Object.entries(body.attributes)) piece.setAttribute(name, attribute);
  return piece.setIndex(Array.from(body.index!.array).filter(isWanted));
}
