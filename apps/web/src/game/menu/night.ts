import type { Look, Role } from "@night-shift/shared";
import { Group, type Object3D, type SpotLight } from "three";
import type { BuildingView } from "../building/building-view";
import type { Vec3 } from "../building/mesh";
import type { Actor } from "../figure/cast";
import { NightShift } from "../figure/night-shift";
import type { Person } from "../figure/person";
import { AT_REST, type Change, CHANGES, flicker, lastFail, type Levels, levelsAt } from "./cues";
import { Lights } from "./lights";
import { STILL, Student } from "./student";

interface Guest {
  role: Role;
  look: Look;
}

/** In front of the lift on the left, below the lamp. */
const PLACE: Vec3 = [13.05, 4.8, 27.4];
/**
 * Far below the building. The ghost is never made invisible, because it carries a light, and three.js
 * builds all shaders again for another number of lights.
 */
const NOWHERE: Vec3 = [11.5, -100, 20];
/**
 * Where the ghost stands in the corridor as long as the student is here. Whenever the lamp has failed it is somewhere
 * else, or gone. The camera sees all these places in the same gap between the title of the page and the wall.
 */
const CORRIDOR: readonly Vec3[] = [[11.45, 4.8, 20], NOWHERE, [11.6, 4.8, 22.6], NOWHERE, [11.16, 4.8, 15.5]];
/** Which way it looks, in degrees, where 180 is south. */
const FACING = { here: 142, corridor: 183 } as const;

/** Whoever stands in front of the lifts at 02:14, and the light in which they do. */
export class Night {
  readonly group = new Group();
  readonly lights: Lights;
  seconds = 0;
  private shown: Guest = { role: "survivor", look: "trousers" };
  private change: { cues: Change; since: number; to: Guest } | undefined;
  private readonly students: Readonly<Record<Look, Student>>;
  private readonly head: Object3D;
  /** The light that the ghost itself has in front of its screen, and how bright it is at most. */
  private readonly screen: { light: SpotLight; full: number } | undefined;

  constructor(
    private readonly building: BuildingView,
    students: Readonly<Record<Look, Person>>,
    private readonly ghost: Actor,
  ) {
    this.lights = new Lights(building);
    this.students = { trousers: new Student(students.trousers, PLACE), skirt: new Student(students.skirt, PLACE) };
    this.head = ghost.group.getObjectByName("head")!;
    if (ghost instanceof NightShift) this.screen = { light: ghost.light, full: ghost.light.intensity };
    this.group.add(building.group, this.lights.group, ghost.group, ...Object.values(this.students).map(({ group }) => group));
    // Everything that hangs comes to rest before anybody sees it.
    for (let i = 0; i < 60; i++) for (const actor of [ghost, ...Object.values(students)]) actor.update(STILL, 0, 1 / 30);
    this.enter();
  }

  /** `wanted` is who should stand there. When nothing may move, they are simply there. */
  update(delta: number, wanted: Guest, calm: boolean): void {
    if (!calm) this.seconds += delta;
    const levels = this.pass(delta, wanted, calm);
    this.moveGhost(delta);
    if (this.shown.role === "survivor") this.students[this.shown.look].update(this.seconds, delta);
    // Everything that the screen shines on follows its flicker.
    if (this.screen) levels.screen *= this.screen.light.intensity / this.screen.full;
    this.lights.update(levels, this.head);
  }

  /** Goes on with the change that is under way, or begins one, and returns how bright everything is now. */
  private pass(delta: number, wanted: Guest, calm: boolean): Levels {
    const { shown } = this;
    const other = wanted.role !== shown.role;
    if (!this.change && (other || (wanted.role === "survivor" && wanted.look !== shown.look))) {
      this.change = { cues: CHANGES[other ? wanted.role : "clothes"], since: 0, to: wanted };
    }
    const { change } = this;
    if (!change) {
      const rest = AT_REST[shown.role];
      return { ...rest, lamp: rest.lamp * flicker(this.seconds) };
    }
    change.since = calm ? change.cues.end : change.since + delta;
    if (change.since >= change.cues.swap && shown !== change.to) {
      this.shown = change.to;
      this.enter();
    }
    if (change.since >= change.cues.end) this.change = undefined;
    return levelsAt(change.cues, change.since);
  }

  /** Lets in whoever is shown now. */
  private enter(): void {
    const { shown, students, building } = this;
    this.lights.turnTo(shown.role);
    for (const [look, { group }] of Object.entries(students)) group.visible = shown.role === "survivor" && look === shown.look;
    // Nobody leaves a shadow on the floor.
    building.uniforms.people.value[0]!.setY(-100);
  }

  private moveGhost(delta: number): void {
    const { ghost, shown, seconds } = this;
    const { count, since } = lastFail(seconds);
    const here = shown.role === "ghost";
    // It goes while the lamp is dark.
    ghost.group.position.set(...(here ? PLACE : CORRIDOR[(since < 0.1 ? count - 1 : count) % CORRIDOR.length]!));
    ghost.group.rotation.y = ((here ? FACING.here : FACING.corridor) * Math.PI) / 180;
    ghost.update(STILL, seconds, delta);
    ghost.group.updateMatrixWorld(true);
  }
}
