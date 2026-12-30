import { type Camera, Color, Group, type IUniform, Vector3 } from "three";
import type { BuildingView } from "../building/building-view";
import { type LightAround, SIDES } from "../figure/light-around";
import { afloatUniforms, type AfloatUniforms } from "./afloat";
import { ash } from "./ash";
import { drops } from "./drops";
import { dust } from "./dust";
import { flies } from "./flies";
import { LampSparks } from "./lamp-sparks";
import { leaves, papers } from "./sheets";

/** Seconds in which ash fills the building when the finale begins, and in which it is gone again. */
const [ASH_COMES, ASH_GOES] = [7, 2];

/** Everything small that moves in the building while nobody does anything. For looks only: nobody else sees the same. */
export class Particles {
  readonly group = new Group();
  private readonly uniforms: AfloatUniforms;
  private readonly share: IUniform<number> = { value: 0 };
  private readonly ash;
  private readonly sparks: LampSparks;
  private readonly sides = Array.from({ length: SIDES }, () => new Color());
  private readonly eye = new Vector3();
  private last = 0;

  constructor(building: BuildingView, private readonly light: LightAround) {
    this.uniforms = afloatUniforms(building.uniforms.air);
    this.ash = ash(this.uniforms, this.share);
    this.sparks = new LampSparks(building);
    this.group.add(dust(this.uniforms), this.ash, drops(this.uniforms), flies(this.uniforms), papers(this.uniforms), leaves(this.uniforms), this.sparks.group);
  }

  /** Called for every picture, with the same clock as the building. */
  update(seconds: number, camera: Camera, finale: boolean): void {
    const passed = Math.max(0, Math.min(0.1, seconds - this.last));
    this.last = seconds;
    this.uniforms.seconds.value = seconds;
    this.share.value = Math.max(0, Math.min(1, this.share.value + (finale ? passed / ASH_COMES : -passed / ASH_GOES)));
    this.ash.visible = this.share.value > 0;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.light.read(this.eye, this.sides);
    const around = this.uniforms.around.value.setRGB(0, 0, 0);
    for (const side of this.sides) around.add(side);
    around.multiplyScalar(1 / SIDES);
    this.sparks.update(seconds, this.eye);
  }
}
