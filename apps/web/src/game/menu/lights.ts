import type { Role } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { Group, type Object3D, PointLight, SpotLight, type Vector3 } from "three";
import type { BuildingView } from "../building/building-view";
import type { Vec3 } from "../building/mesh";
import { zonesOf } from "../building/spaces";
import type { Beam } from "./beams";
import type { Levels } from "./cues";
import { HangingLamp } from "./lamp";

interface Aim {
  at: Vec3;
  to: Vec3;
  /** Both places are measured from the head of the ghost. */
  onHead?: true;
  color: string;
  power: number;
  angle: number;
  decay: number;
  /** Where its shadows begin. */
  near: number;
  reach: number;
  back: number;
  haze: number;
}
/** What the two spotlights are: the hanging lamp and the moon for the one, the clock on the wall and the screen in place of a face for the other. */
const AIMS: Record<Role, readonly [Aim, Aim]> = {
  survivor: [
    { at: [12, 7.2, 28.5], to: [13.55, 5.2, 27], color: "#fdf3dc", power: 13, angle: 0.92, decay: 1.6, near: 0.1, reach: 4.6, back: 0.5, haze: 0.02 },
    { at: [17, 7.2, 25.8], to: [13.05, 5.8, 27.4], color: "#9db8dc", power: 75, angle: 0.3, decay: 1.2, near: 0.5, reach: 1, back: 0, haze: 0 },
  ],
  ghost: [
    { at: [14.35, 6.95, 25.25], to: [13.05, 6.6, 27.4], color: "#b9d6ff", power: 75, angle: 0.34, decay: 1.5, near: 0.08, reach: 3, back: 0.15, haze: 0 },
    { at: [0, 0, -0.2], to: [0, 0, -1.2], onHead: true, color: "#d8e6ff", power: 9, angle: 0.85, decay: 1.8, near: 0.05, reach: 3.4, back: 0.08, haze: 0.014 },
  ],
};
/** The numbers above the lifts shine on the doors below. */
const RED = { color: "#ff2410", power: 3.4 };
const NUMBERS: readonly [Vec3, Vec3] = [[13.3, 6.75, 26.5], [15.9, 6.9, 26.9]];

/** How far the light of the screen goes down on one metre. */
const DOWN = 1.25;

/** How much of the light that was painted into the building is left. */
const NIGHT = 0.04;
const MOON = 1.8;
const CORRIDOR = 0.1;
const LAMP = 0.025;
/** What the walls send back of the screen. */
const SCREEN: Vec3 = [0.014, 0.021, 0.029];

/** Every light of the launch page. There are always four, because three.js would build all shaders again for another number. */
export class Lights {
  readonly group = new Group();
  readonly beams: readonly [Beam, Beam] = [newBeam(), newBeam()];
  private readonly numbers = NUMBERS.map((at) => {
    const light = new PointLight(RED.color, 0, 5, 1.6);
    light.position.set(...at);
    return light;
  });
  private readonly lamp = new HangingLamp();
  private readonly zones: Record<"room" | "corridor" | "lamp", { now: Vector3; full: Vector3 }>;
  private role: Role = "survivor";

  constructor({ uniforms }: BuildingView) {
    for (const { light } of this.beams) this.group.add(light, light.target);
    this.group.add(...this.numbers, this.lamp.group);
    const { zoneLight, skyLight } = uniforms;
    const { rooms } = IT_BUILDING.data;
    const zone = (id: string) => {
      const now = zoneLight.value[rooms.findIndex((room) => room.id === id) + 1]!;
      return { now, full: now.clone() };
    };
    this.zones = { room: zone("209"), corridor: zone("corridors-2"), lamp: zone("lift-hall") };
    const { screens, candles, exits } = zonesOf(IT_BUILDING.data);
    zoneLight.value.forEach((light, i) => light.multiplyScalar(i === screens || i === candles ? 1 : i === exits ? 0 : NIGHT));
    skyLight.value.multiplyScalar(MOON);
    this.turnTo("survivor");
  }

  /** Has to happen in the dark, because the lights jump to other places. */
  turnTo(role: Role): void {
    this.role = role;
    this.beams.forEach((beam, i) => {
      const { light } = beam;
      const { at, to, color, angle, decay, near, reach, back, haze } = AIMS[role][i]!;
      light.position.set(...at);
      light.target.position.set(...to);
      light.color.set(color);
      Object.assign(light, { angle, decay });
      light.shadow.camera.near = near;
      light.shadow.camera.updateProjectionMatrix();
      Object.assign(beam, { reach, back, haze });
    });
  }

  /** `head` is the one of the ghost. */
  update(levels: Levels, head: Object3D): void {
    const { zones, role, beams } = this;
    beams.forEach(({ light }, i) => {
      const { at, to, onHead, power } = AIMS[role][i]!;
      light.intensity = power * (role === "ghost" ? levels.screen : levels.lamp);
      light.shadow.autoUpdate = light.intensity > 0;
      if (onHead) {
        head.localToWorld(light.position.set(...at));
        head.localToWorld(light.target.position.set(...to));
        // However it holds its head, the light falls on its own gown and on the floor in front of it.
        light.target.position.y = light.position.y - DOWN;
      }
      light.target.updateMatrixWorld();
    });
    for (const light of this.numbers) light.intensity = RED.power * levels.numbers;
    this.lamp.level = levels.lamp;
    zones.room.now.copy(zones.room.full).multiplyScalar(CORRIDOR * levels.room);
    zones.corridor.now.copy(zones.corridor.full).multiplyScalar(CORRIDOR * levels.corridor);
    if (role === "ghost") zones.lamp.now.set(...SCREEN).multiplyScalar(levels.screen);
    else zones.lamp.now.copy(zones.lamp.full).multiplyScalar(LAMP * levels.lamp);
  }
}

function newBeam(): Beam {
  const light = new SpotLight("#ffffff", 0, 38, 1.7, 1, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.02;
  light.shadow.radius = 3;
  return { light, reach: 1, back: 0, haze: 0 };
}
