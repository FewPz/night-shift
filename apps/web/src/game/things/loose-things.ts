import { isWeapon, type Item, type Part } from "@night-shift/shared";
import { Color, Euler, Group, MathUtils, Quaternion, Vector3 } from "three";
import type { RosterEntry } from "../match/match-session";
import { Beams } from "./beams";
import type { MakeThing } from "./load-things";
import { type ThingKind, THINGS, type ThingView } from "./thing-view";

/** What hits the ghost shines like ice, what is laid for it like a spell, and what does somebody good is green. Whatever a server needs is amber. */
const COLORS = { hits: new Color("#a9deff"), waits: new Color("#b07bff"), helps: new Color("#63ff9f"), repairs: new Color("#ffb14a") } as const;
export function colorOf(kind: ThingKind): Color {
  if (kind === "usb" || kind === "lan") return COLORS.repairs;
  if (kind === "trap" || kind === "snare" || kind === "firewall") return COLORS.waits;
  return isWeapon(kind as Item) ? COLORS.hits : COLORS.helps;
}

/** Whether somebody can take something like that as well. */
export const hasRoom = (player: Pick<RosterEntry, Part | "item">, kind: Part | Item): boolean => (kind === "usb" || kind === "lan" ? !player[kind] : !player.item);

/** How much of its beam falls on a thing itself. It glows by that where it is dark. */
const LIT = 3;
/** Metres above the floor where somebody lets go of a thing, up to its middle where it floats, and how far it goes up and down from there. */
const [LET_GO, SWAYS] = [0.95, 0.045];
export const FLOATS = 0.38;
/** How fast it turns and goes up and down, in radians a second, and how far it leans over, in radians. */
const [TURNS, BOBS, LEANS] = [1.5, 2.2, 0.2];
/** Seconds after which the lid of a box is out of its way. */
const LID_UP = 0.6;
/** Whatever is there when somebody comes in has not just been dropped. */
const [EARLY, LONG_AGO] = [0.5, -100];

/** Something that nobody carries, over the floor or over an open box. */
export interface Loose {
  /** As long as this stays the same, it is the same thing. */
  id: string;
  kind: ThingKind;
  x: number;
  y: number;
  z: number;
  /** Which way its front looks, in radians. */
  turn: number;
  /** How bright the beam over it is, from 0 to 1. */
  shines: number;
  /** It floats and turns over the edge of a box, which is so many metres higher, or over the floor. Whatever waits for the ghost lies still. */
  over?: number;
}

/** How high the middle of something is so many seconds after it was let go, or after the box around it was opened. It goes a little too far first. */
export function heightOf(since: number, over: number): number {
  const [from, to, t] = over > 0 ? [0, over + FLOATS, Math.max(0, since - LID_UP)] : [LET_GO, FLOATS, since];
  return to + (from - to) * Math.exp(-4 * t) * (Math.cos(7 * t) + (4 / 7) * Math.sin(7 * t));
}

/** Everything that nobody carries, with a beam over it, so that it can be found in the dark. */
export class LooseThings {
  readonly group = new Group();
  readonly beams = new Beams();
  private readonly views = new Map<ThingKind, (ThingView & { line: Group })[]>();
  /** Since when each of them has been there. */
  private readonly since = new Map<string, number>();
  private began = Number.POSITIVE_INFINITY;

  constructor(private readonly make: MakeThing) {
    this.group.add(this.beams.mesh);
    // One of each from the start, so that the graphics card has met all of them before a match begins.
    for (const kind of Object.keys(THINGS) as ThingKind[]) this.view(kind, 0).group.visible = false;
  }

  /** The one with the id `offered` gets a line around it. */
  update(things: Iterable<Loose>, seconds: number, offered = ""): void {
    const { beams } = this;
    beams.clear();
    this.began = Math.min(this.began, seconds);
    const used = new Map<ThingKind, number>();
    const gone = new Set(this.since.keys());
    for (const { id, kind, x, y, z, turn, shines, over } of things) {
      gone.delete(id);
      if (!this.since.has(id)) this.since.set(id, seconds - this.began < EARLY ? LONG_AGO : seconds);
      const since = seconds - this.since.get(id)!;
      // It breathes slowly.
      const bright = shines * MathUtils.smoothstep(since, 0.3, 1.1) * (0.85 + 0.15 * Math.sin(seconds * 2.2 + x + z));
      const number = used.get(kind) ?? 0;
      used.set(kind, number + 1);
      const view = this.view(kind, number);
      if (over === undefined) view.lay(x, y, z, turn);
      else {
        // Not all of them go up and down together.
        at.set(x, y + heightOf(since, over) + SWAYS * Math.sin(seconds * BOBS + turn * 5), z);
        view.show(at, way.setFromEuler(angles.set(LEANS, turn + seconds * TURNS, 0)));
      }
      view.line.visible = id === offered;
      view.shine(undefined, lit.copy(colorOf(kind)).multiplyScalar(bright * LIT));
      if (bright > 0) beams.add({ x, y, z }, colorOf(kind), bright);
    }
    for (const id of gone) this.since.delete(id);
    for (const [kind, views] of this.views) views.forEach(({ group }, i) => (group.visible = i < (used.get(kind) ?? 0)));
  }

  private view(kind: ThingKind, number: number): ThingView & { line: Group } {
    let views = this.views.get(kind);
    if (!views) this.views.set(kind, (views = []));
    let view = views[number];
    if (!view) {
      const made = this.make(kind);
      view = views[number] = Object.assign(made, { line: made.outline() });
      this.group.add(view.group);
    }
    return view;
  }
}

const [lit, at, way, angles] = [new Color(), new Vector3(), new Quaternion(), new Euler(0, 0, 0, "YXZ")];
