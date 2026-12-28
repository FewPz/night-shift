import { type Part, PLUG_MS, type RackNeed } from "@night-shift/shared";
import { RACK_GAP, type RackSpot, TURNS } from "@night-shift/shared/map";
import { Color, Group, MathUtils, Vector3 } from "three";
import { floorShadow, wallShadow } from "../boxes/floor-shadow";
import { RACK } from "../building/furniture/rack";
import { RACK_COLORS } from "../building/spaces";
import type { BuildingUniforms } from "../building/uniforms";
import type { Workable } from "../figure/at-work";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { cue } from "../sound/cues";
import { AtDrives } from "./at-drives";
import { Plugged } from "./parts";
import { RackFace } from "./rack-face";
import { Sparks } from "./sparks";

const [WAITS, RUNS] = [new Color(...RACK_COLORS.waits), new Color(...RACK_COLORS.runs)];
/** What sparks look like on the walls. */
const FLASH = new Color(2.2, 2.7, 3.6);
/** Seconds after a miss for which a rack has no light, and in which it comes back. */
const [DARK, RETURNS] = [1.3, 0.8];
/** Metres in front of its socket where somebody holds a part before they push it in, and when they do that, as a share of the time that it takes. */
const HELD = 0.14;
export const PUSHES = [0.5, 0.86] as const;
/** Metres in front of the rack where the light on its parts is measured. */
const AHEAD = 0.9;
/** How far from the middle of the keys the hands are, how high over them a finger is lifted, and how fast it comes down again. */
const [ASIDE, LIFTED, FALLS] = [0.085, 0.03, 9];
/** Whoever plugs something in has the hand on that side below and behind it, with the thumb up, and the other one on the tray of the keys. */
const PLUGS = { hand: { usb: "L", lan: "R" }, aside: -0.04, below: 0.105, behind: { usb: 0.022, lan: 0.055 }, turned: [-0.47, -1.62], tray: [0.215, 1.03, 0.44] } as const;
/** How fast hands go from one place to the next, in shares a second. */
const HANDS_FOLLOW = 9;
/** The cabinet, and where its middle and its back are, seen from its front. */
const [CABINET, MIDDLE, BACK] = [[0.8, 2.1, 0.75], -0.075, -0.45] as const;

/**
 * One of the server racks of a match. The building has a cabinet at every place where one can stand. This is what changes on
 * it, wherever that is: its lights, its screen, what is plugged in, and the light that it takes from the floor and the wall.
 */
export class RackView implements Workable {
  /** It looks to -z, like the front of every figure. */
  readonly group = new Group();
  /** The parts in its sockets, which are in the world and not in the group. */
  readonly plugs = new Group();
  needs: RackNeed = "usb";
  /** How far the repair is, in percent. */
  done = 0;
  /** At which of its places somebody works, see `placesAtRack`. */
  readonly workers = [false, false, false];
  /** What those at its places have their hands on. This is what it is itself for whoever stands at the keys. */
  readonly hands: readonly Workable[];
  /** How often a part went in. */
  pulls = 0;
  private readonly front = new Group();
  private readonly face = new RackFace();
  private readonly sparks = new Sparks();
  private readonly drives = [new AtDrives(this.front, -1, this), new AtDrives(this.front, 1, this)] as const;
  private readonly plugged: Plugged;
  private readonly ahead = new Vector3();
  /** The colour of its lamps in the building. */
  private lamp = new Vector3();
  private readonly color = WAITS.clone();
  private readonly goal = new Color();
  private readonly wanted = new Vector3();
  /** Seconds since sparks flew. */
  private sparked = Number.POSITIVE_INFINITY;
  /** The part that somebody plugs in right now, and for how many seconds they have done so. */
  private goesIn: Part | undefined;
  private pushed = 0;
  /** Where the hands are, as the front sees it, and how much each of them plugs something in, from 0 to 1. */
  private readonly fingers = { L: new Vector3(), R: new Vector3() };
  private readonly reaches = { L: 0, R: 0 };
  /** How high each hand is over the keys, which one comes next, and in how many seconds. */
  private readonly lifted = { L: 0, R: 0 };
  private hand: "L" | "R" = "L";
  private types = 0;

  constructor(box: Figure, building: BuildingUniforms, light: LightAround) {
    this.hands = [this, ...this.drives];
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

  /** A command was missed. */
  spark(): void {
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
    if (place > 0) this.drives[place - 1]?.tap();
    else this.press();
  }

  private press(): void {
    this.lifted[this.hand] = 1;
    this.hand = this.hand === "L" ? "R" : "L";
    cue("key", this.group.position);
  }

  /** How far a part is in, from 0 to 1. The server says when it is. */
  get plugShare(): number {
    return this.goesIn ? Math.min(1, (this.pushed * 1000) / PLUG_MS[this.goesIn]) : 0;
  }

  /** Where the hand of somebody who stands in front of it belongs. */
  grip(hand: "L" | "R", out: Vector3): Vector3 {
    out.copy(this.fingers[hand]).y += LIFTED * Math.sin(Math.PI * this.lifted[hand]);
    return this.front.localToWorld(out);
  }

  turns(hand: "L" | "R"): readonly [x: number, y: number] {
    return [PLUGS.turned[0] * this.reaches[hand], PLUGS.turned[1] * this.reaches[hand]];
  }

  /** How far the part that somebody plugs in is out of its socket, in metres. */
  private get outside(): number {
    return HELD * (1 - MathUtils.smootherstep(this.plugShare, ...PUSHES));
  }

  update(seconds: number, delta: number): void {
    const { needs, held } = this;
    this.sparked += delta;
    const goesIn = held && (needs === "usb" || needs === "lan") ? needs : undefined;
    const before = this.plugShare;
    this.pushed = goesIn && goesIn === this.goesIn ? this.pushed + delta : 0;
    this.goesIn = goesIn;
    if (before < PUSHES[1] && this.plugShare >= PUSHES[1]) this.pulls++;
    this.type(delta);
    this.reach(delta);
    this.drives.forEach((drives, i) => drives.update(this.workers[i + 1]!, delta));

    const isIn = { usb: needs !== "usb", lan: needs === "repair" || needs === "nothing" };
    const out = (part: Part) => (isIn[part] ? 0 : goesIn === part ? this.outside : undefined);
    this.plugged.update({ usb: out("usb"), lan: out("lan") }, this.ahead);

    const dark = 1 - MathUtils.smoothstep(this.sparked, DARK, DARK + RETURNS);
    this.shine(seconds, delta, dark);
    this.face.update({ needs, done: this.done, held, sparks: this.sparked < DARK }, seconds, this.sparked, dark);
    this.sparks.update(this.sparked);
  }

  private reach(delta: number): void {
    const { goesIn, wanted, workers: [works] } = this;
    // Hands that come from somewhere else have a way of their own.
    const share = works ? 1 - Math.exp(-HANDS_FOLLOW * delta) : 1;
    for (const [hand, side] of [["L", -1], ["R", 1]] as const) {
      const plugs = goesIn !== undefined && PLUGS.hand[goesIn] === hand;
      if (plugs) {
        const [x, y, z] = RACK.sockets[goesIn];
        wanted.set(x + side * PLUGS.aside, y - PLUGS.below, z + this.outside + PLUGS.behind[goesIn]);
      } else if (goesIn) wanted.set(side * PLUGS.tray[0], PLUGS.tray[1], PLUGS.tray[2]);
      else wanted.set(RACK.keys[0] + side * ASIDE, RACK.keys[1], RACK.keys[2] + 0.02);
      this.fingers[hand].lerp(wanted, share);
      this.reaches[hand] += (Number(plugs) - this.reaches[hand]) * share;
    }
  }

  /** Whoever repairs it types all the time, a few keys at once. What they type at a command comes on top of that. */
  private type(delta: number): void {
    for (const hand of ["L", "R"] as const) this.lifted[hand] = Math.max(0, this.lifted[hand] - FALLS * delta);
    if (!this.workers[0] || this.needs !== "repair") return;
    this.types -= delta;
    if (this.types > 0) return;
    this.press();
    this.types = Math.random() < 0.12 ? 0.5 + Math.random() * 0.8 : 0.09 + Math.random() * 0.16;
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
