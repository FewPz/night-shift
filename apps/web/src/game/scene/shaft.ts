import { SpotLight } from "three";

const [COLOR, BRIGHTNESS, ANGLE] = ["#a9d6cf", 2100, 0.36];
/** How high above the floor it begins, and how far to the south of whom it falls on, in metres. */
const [HIGH, ASIDE] = [5.3, 0.7];

/** Light that comes down on somebody. It only shows in the haze and is not in the scene, because three.js would build every shader again for one more lamp. */
export class Shaft extends SpotLight {
  constructor() {
    super(COLOR, 0, 0, ANGLE);
  }

  /** `share` is how much of it there is, from 0 to 1. */
  fallOn(x: number, y: number, z: number, share: number): void {
    this.intensity = BRIGHTNESS * share;
    this.position.set(x, y + HIGH, z + ASIDE);
    this.target.position.set(x, y, z);
    this.updateMatrixWorld();
    this.target.updateMatrixWorld();
  }
}
