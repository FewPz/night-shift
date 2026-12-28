import { isWeapon, type Item } from "@night-shift/shared";
import { Color, Group, MathUtils } from "three";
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

/** How much of its beam falls on a thing itself. */
const LIT = 0.22;
/** Metres above the floor where somebody lets go of a thing, and seconds until it lies still and until the beam over it is there. */
const [LET_GO, LANDS, SHINES] = [0.8, 0.62, 1.1];
/** Whatever is there when somebody comes in has not just been dropped. */
const [EARLY, LONG_AGO] = [0.5, -100];

/** Something that lies somewhere, on the floor or in an open box. */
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
  /** Somebody has dropped it, so it comes from above. */
  falls?: boolean;
  /** It can be seen in its box already. Only its beam is missing. */
  drawn?: boolean;
}

/** How high something still is that was dropped so many seconds ago. It hops once. */
export function heightOf(since: number): number {
  const first = Math.sqrt(LET_GO / 4.9);
  if (since < first) return LET_GO - 4.9 * since ** 2;
  const hop = since - first;
  const long = LANDS - first;
  return hop < long ? 4.9 * hop * (long - hop) : 0;
}

/** Everything that lies around, with a beam over it, so that it can be found in the dark. */
export class LooseThings {
  readonly group = new Group();
  readonly beams = new Beams();
  private readonly views = new Map<ThingKind, ThingView[]>();
  /** Since when each of them has been there. */
  private readonly since = new Map<string, number>();
  private began = Number.POSITIVE_INFINITY;

  constructor(private readonly make: MakeThing) {
    this.group.add(this.beams.mesh);
    // One of each from the start, so that the graphics card has met all of them before a match begins.
    for (const kind of Object.keys(THINGS) as ThingKind[]) this.view(kind, 0).group.visible = false;
  }

  update(things: Iterable<Loose>, seconds: number): void {
    const { beams } = this;
    beams.clear();
    this.began = Math.min(this.began, seconds);
    const used = new Map<ThingKind, number>();
    const gone = new Set(this.since.keys());
    for (const { id, kind, x, y, z, turn, shines, falls, drawn } of things) {
      gone.delete(id);
      if (!this.since.has(id)) this.since.set(id, seconds - this.began < EARLY ? LONG_AGO : seconds);
      const since = seconds - this.since.get(id)!;
      // It breathes slowly.
      const bright = shines * MathUtils.smoothstep(since, LANDS / 2, SHINES) * (0.85 + 0.15 * Math.sin(seconds * 2.2 + x + z));
      if (!drawn) {
        const number = used.get(kind) ?? 0;
        used.set(kind, number + 1);
        const view = this.view(kind, number);
        view.group.position.set(x, y + (THINGS[kind].low ?? 0) + (falls ? heightOf(since) : 0), z);
        view.group.rotation.y = turn;
        view.shine(undefined, lit.copy(colorOf(kind)).multiplyScalar(bright * LIT));
      }
      if (bright > 0) beams.add({ x, y, z }, colorOf(kind), bright);
    }
    for (const id of gone) this.since.delete(id);
    for (const [kind, views] of this.views) views.forEach(({ group }, i) => (group.visible = i < (used.get(kind) ?? 0)));
  }

  private view(kind: ThingKind, number: number): ThingView {
    let views = this.views.get(kind);
    if (!views) this.views.set(kind, (views = []));
    let view = views[number];
    if (!view) {
      view = views[number] = this.make(kind);
      this.group.add(view.group);
    }
    return view;
  }
}

const lit = new Color();
