import { BOX_SIZES, type BoxKind } from "@night-shift/shared/map";
import { Sphere, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { Puppet } from "../figure/puppet";
import { floorShadow } from "./floor-shadow";
import { addLampGlow } from "./lamp-glow";
import { Opening } from "./opening";

/** What can be taken out of a box, by the names of the bones. */
export const CONTENTS: Record<BoxKind, readonly string[]> = {
  general: ["keyboard", "mouse"],
  equipment: ["usb1", "usb2", "usb3", "lan"],
};
/** How high the edge of an open box is, in metres. */
const EDGES: Record<BoxKind, number> = { general: 0.32, equipment: 0.47 };
/** Also with its lid up. */
const REACH = new Sphere(new Vector3(0, 0.45, 0), 0.85);
/** How bright the two link lamps are. Any brighter, and they would look white. */
const LAMPS = 1.1;
/** Metres in front of the box where its light is measured. */
const AHEAD = 0.6;

/** A box that can be searched. Move the `group` to put it somewhere: its front looks to -z. */
export class SearchBox extends Opening {
  private readonly puppet: Puppet;

  constructor(kind: BoxKind, figure: Figure, building: BuildingUniforms, light: LightAround) {
    const puppet = new Puppet(figure, building, light, REACH);
    super(kind, puppet.group, puppet.bones, CONTENTS[kind]);
    this.puppet = puppet;
    puppet.glow = LAMPS;
    this.group.add(floorShadow(BOX_SIZES[kind]));
    addLampGlow(figure, puppet.bones);
  }

  get edge(): number {
    return EDGES[this.kind];
  }

  update(seconds: number, delta: number): void {
    this.move(delta);
    if (!this.group.visible) return;
    this.blink(seconds);
    this.shine();
  }

  /** The amber lamp goes on and off like a line on which little is said: never more than once in a second. */
  private blink(seconds: number): void {
    const { x, z } = this.group.position;
    const t = seconds + x * 1.7 + z * 2.3;
    this.puppet.bones["amber"]?.scale.setScalar(Math.sin(t * 2.3) + Math.sin(t * 3.9) > -0.35 ? 1 : 0);
  }

  /** The nearest place where the light is known may be in the room behind the wall. */
  private shine(): void {
    const { position: { x, y, z }, rotation } = this.group;
    this.puppet.shine(ahead.set(x - Math.sin(rotation.y) * AHEAD, y, z - Math.cos(rotation.y) * AHEAD));
  }
}

const ahead = new Vector3();
