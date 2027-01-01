import { COMMAND_LOSS, PARTS, type RackNeed } from "@night-shift/shared";
import { RACK_GAP, type RackSpot, TURNS } from "@night-shift/shared/map";
import { Color, Group, MathUtils, Vector3 } from "three";
import { floorShadow, wallShadow } from "../boxes/floor-shadow";
import { RACK_COLORS } from "../building/spaces";
import type { BuildingUniforms } from "../building/uniforms";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { cue } from "../sound/cues";
import { AtDrives } from "./at-drives";
import { AtKeys } from "./at-keys";
import { Plugged } from "./parts";
import { RackFace } from "./rack-face";
import { Sparks } from "./sparks";

const [WAITS, RUNS] = [new Color(...RACK_COLORS.waits), new Color(...RACK_COLORS.runs)];
/** What sparks look like on the walls. */
const FLASH = new Color(2.2, 2.7, 3.6);
/** Seconds after a miss for which a rack has no light, and in which it comes back. */
const [DARK, RETURNS] = [1.3, 0.8];
/** Metres in front of the rack where the light on its parts is measured. */
const AHEAD = 0.9;
/** The cabinet, and where its middle and its back are, seen from its front. */
const [CABINET, MIDDLE, BACK] = [[0.8, 2.1, 0.75], -0.075, -0.45] as const;

/**
 * One of the server racks of a match. The building has a cabinet at every place where one can stand. This is what changes on
 * it, wherever that is: its lights, its screen, what is plugged in, and the light that it takes from the floor and the wall.
 */
export class RackView {
  /** It looks to -z, like the front of every figure. */
  readonly group = new Group();
  /** The parts in its sockets, which are in the world and not in the group. */
  readonly plugs = new Group();
  needs: RackNeed = "usb";
  /** How far the repair is, in percent. */
  done = 0;
  /** At which of its places somebody works, see `placesAtRack`. */
  readonly workers = [false, false, false];
  private readonly front = new Group();
  private readonly face = new RackFace();
  private readonly sparks = new Sparks();
  /** What those at its places have their hands on. */
  readonly hands = [new AtKeys(this.front, this), new AtDrives(this.front, -1, this), new AtDrives(this.front, 1, this)] as const;
  private readonly plugged: Plugged;
  private readonly ahead = new Vector3();
  /** The colour of its lamps in the building. */
  private lamp = new Vector3();
  private readonly color = WAITS.clone();
  private readonly goal = new Color();
  /** Seconds since sparks flew. */
  private sparked = Number.POSITIVE_INFINITY;
  private lost: number = COMMAND_LOSS;

  constructor(box: Figure, building: BuildingUniforms, light: LightAround) {
    this.front.rotation.y = Math.PI;
    const [floor, wall] = [floorShadow(CABINET), wallShadow(CABINET, RACK_GAP)];
    floor.position.z = MIDDLE;
    wall.position.z += BACK - RACK_GAP;
    this.front.add(this.face.mesh, this.sparks.mesh, floor, wall);
    this.group.add(this.front);
    this.plugged = new Plugged(this.front, box, building, light);
    this.plugs.add(...this.plugged.groups);
    this.group.visible = this.plugs.visible = false;
  }

  /** From now on it is the one at this place, as nobody has touched it yet. */
  moveTo({ at, facing }: RackSpot, lamp: Vector3): void {
    this.lamp = lamp;
    this.group.position.set(...at);
    this.group.rotation.y = (TURNS[facing] * Math.PI) / 180 + Math.PI;
    this.group.updateMatrixWorld();
    this.group.localToWorld(this.ahead.set(0, 0, -AHEAD));
    this.plugged.place();
    this.color.copy(WAITS);
    this.sparked = Number.POSITIVE_INFINITY;
    this.workers.fill(false);
    this.group.visible = this.plugs.visible = true;
  }

  /** A command was missed, or the ghost has undone some of the repair. `lost` is the share of it that is gone. */
  spark(lost: number = COMMAND_LOSS): void {
    this.lost = lost;
    this.sparked = 0;
    cue("spark", this.group.position);
  }

  get isSlammed(): boolean {
    return this.sparked < 0.1;
  }

  /** Somebody works on it. */
  get held(): boolean {
    return this.workers.includes(true);
  }

  /** Whoever has a place at it has typed something. */
  tap(place: number): void {
    this.hands[place]?.tap();
  }

  /** How far a part is in, from 0 to 1. The server says when it is. */
  get plugShare(): number {
    return this.hands[0].plugShare;
  }

  update(seconds: number, delta: number): void {
    const { needs, held, hands: [keys, ...drives] } = this;
    this.sparked += delta;
    keys.update(this.workers[0]!, needs, delta);
    drives.forEach((one, i) => one.update(this.workers[i + 1]!, delta));

    const { part } = keys;
    const isIn = { usb: needs !== "usb", lan: needs === "repair" || needs === "nothing" };
    for (const kind of PARTS) {
      if (isIn[kind]) this.plugged.show(kind, 1);
      else this.plugged.show(kind, part.kind === kind ? part.size : 0, part.off);
    }
    this.plugged.shine(this.ahead);

    const dark = 1 - MathUtils.smoothstep(this.sparked, DARK, DARK + RETURNS);
    this.shine(seconds, delta, dark);
    this.face.update({ needs, done: this.done, held, sparks: this.sparked < DARK, lost: this.lost }, seconds, this.sparked, dark);
    this.sparks.update(this.sparked);
  }

  /** Amber while it waits, and more and more green while it is repaired. It breathes as long as nobody is there. */
  private shine(seconds: number, delta: number, dark: number): void {
    const { needs, held, done, goal, color, lamp } = this;
    goal.lerpColors(WAITS, RUNS, needs === "nothing" ? 1 : needs === "repair" ? 0.12 + (0.55 * done) / 100 : 0);
    if (needs !== "nothing") goal.multiplyScalar(held ? 1.15 : 0.8 + 0.25 * Math.sin(seconds * 1.7 + this.group.position.x));
    color.lerp(goal, 1 - Math.exp(-3 * delta));
    const flash = Math.exp(-9 * this.sparked);
    this.face.light.copy(color).multiplyScalar(1 - 0.94 * dark).lerp(FLASH, flash);
    lamp.set(this.face.light.r, this.face.light.g, this.face.light.b);
  }
}
