import { asideOf, PIN, type Pin, type Pinned, PinPace, type Shape, wayOf } from "@night-shift/shared";
import { BOX_SIZES, CLOSET_SIZE, IT_BUILDING, RACK_SIZE, SCREENS, toVec3, TURNS } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { carrierOf, isClosetFree, type MatchState, type PinWish } from "@night-shift/shared/net";

/** What pins need from the rest of the match. */
interface Surroundings {
  /** Tells every survivor which pins there are, and never the ghost. */
  tell(pins: readonly Pin[]): void;
  /** Where somebody saw the ghost who presses a key now, or nothing if nobody can see it. */
  ghostSeen(delay: unknown, now: number): Vec3 | undefined;
  /** The ids of the ways out that are open, also of those that only survivors know of. */
  waysOut(): ReadonlySet<string>;
  /** How far it is along a way to the first thing that is solid, and to the first one that nobody can look through. */
  solidIn(from: Vec3, way: Vec3, far: number): number;
  opaqueIn(from: Vec3, way: Vec3, far: number): number;
}

/** Something that could be pinned now. Two of them are the same if their keys are. */
interface Target {
  key: string;
  pinned: Pinned;
  shape: Shape;
  /** Metres from its lower side to its mark. */
  mark: number;
}

/** One of them that somebody looks at, and how far beside its middle, in radians. */
interface Seen extends Target {
  aside: number;
}

/** What a pin is on, and until when it stays. */
interface Kept {
  pin: Pin;
  key: string;
  until: number;
}

/** The head of a player, in metres above the floor. */
const HEAD = 1.45;
/** Metres over something where its mark is. */
const OVER = 0.3;
/** The middle of what lies on the floor or in an open box floats over that, and a mark for everybody is a little above the floor. */
const LYING = { size: [0.5, 0.9, 0.5], mark: 1.1 } as const satisfies Partial<Target> & Pick<Shape, "size">;
const GATHERS = 0.7;
const GHOST = [0.8, 1.95, 0.8] as const;
const EXIT = { size: [1.6, 2.3, 1.6], mark: 2 } as const satisfies Partial<Target> & Pick<Shape, "size">;
/** The mark of a pin itself, which whoever has set it can press again. */
const MARK = 0.5;
/** Somebody who looks at a wall means the floor so many metres in front of it, if that is not deeper than this. */
const [FROM_WALL, DEEPEST] = [0.4, 3.5];
const DOWN = { x: 0, y: -1, z: 0 };
/** Somebody who stands at something, so many metres away, means it and not the floor beside it. Their camera looks past it over their shoulder, by so many metres for every metre. */
const [AT, BESIDE] = [2, 0.15];
/** Whoever looks near one of these means it, whatever stands behind it. */
const FIRST: readonly Pinned["kind"][] = ["ghost", "card", "thing"];

/** What survivors pin for each other. `now` is always in milliseconds. */
export class Pins {
  /** By the session ids of whoever has set them. Everybody has one at most. */
  private readonly pins = new Map<string, Kept>();
  private readonly paces = new Map<string, PinPace>();
  private count = 0;

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {}

  reset(): void {
    this.paces.clear();
    if (this.pins.size === 0) return;
    this.pins.clear();
    this.tell();
  }

  /** Somebody has left the room. */
  forget(sessionId: string): void {
    this.paces.delete(sessionId);
    if (this.pins.delete(sessionId)) this.tell();
  }

  /** Those that there are now. */
  get all(): readonly Pin[] {
    return [...this.pins.values()].map(({ pin }) => pin);
  }

  /** Somebody pins what they look at, or takes their pin away from it. `wish` comes from a client and can be anything. */
  press(sessionId: string, wish: unknown, now: number): void {
    const player = this.state.players.get(sessionId);
    if (player?.role !== "survivor" || player.life !== "up" || this.state.phase !== "playing") return;
    const { x, y, z, yaw, pitch, delay } = (wish ?? {}) as Partial<Record<keyof PinWish, unknown>>;
    if (![x, y, z, yaw, pitch].every(Number.isFinite)) return;
    const from = this.cameraOf(player, { x, y, z } as Vec3);
    const way = wayOf(yaw as number, pitch as number);
    const target = this.lookedAt(player, from, way, delay, now);
    const own = this.pins.get(sessionId);
    if (own && this.isSame(own, target, from, way)) {
      this.pins.delete(sessionId);
      return this.tell();
    }
    if (!target) return;
    const pace = this.paces.get(sessionId) ?? new PinPace();
    this.paces.set(sessionId, pace);
    if (!pace.trySet(now)) return;
    const { shape, mark, pinned, key } = target;
    const pin = { ...pinned, id: ++this.count, by: sessionId, x: shape.x, y: shape.y + mark, z: shape.z };
    this.pins.set(sessionId, { pin, key, until: now + PIN.lasts });
    this.tell();
  }

  /** Called on every tick. A pin is gone after its time, with whoever has set it and with what it is on, and tells the next step at a rack. */
  update(now: number): void {
    if (this.pins.size === 0) return;
    const there = new Map(this.targets().map(({ key, pinned }) => [key, pinned]));
    const isGhostThere = [...this.state.players.values()].some(({ role, health }) => role === "ghost" && health > 0);
    let changed = false;
    for (const [sessionId, kept] of this.pins) {
      const { pin, key, until } = kept;
      const pinned = pin.kind === "floor" || (pin.kind === "ghost" && isGhostThere) ? pin : there.get(key);
      if (!pinned || now >= until || this.state.players.get(sessionId)?.life !== "up") this.pins.delete(sessionId);
      else if ("what" in pinned && "what" in pin && pinned.what !== pin.what) kept.pin = { ...pin, ...pinned };
      else continue;
      changed = true;
    }
    if (changed) this.tell();
  }

  private tell(): void {
    this.around.tell(this.all);
  }

  /** Where somebody sees everything from. If their camera cannot be where they say, it is their head. */
  private cameraOf(player: Vec3, said: Vec3): Vec3 {
    const head = { x: player.x, y: player.y + HEAD, z: player.z };
    const [x, y, z] = [said.x - head.x, said.y - head.y, said.z - head.z];
    const far = Math.hypot(x, y, z);
    if (far < 0.01 || far > PIN.camera) return head;
    return this.around.solidIn(head, { x: x / far, y: y / far, z: z / far }, far) >= far ? said : head;
  }

  /** Whether somebody presses what they have pinned already: the thing itself, or its mark. */
  private isSame({ pin, key }: Kept, target: Seen | undefined, from: Vec3, way: Vec3): boolean {
    const isPlace = target?.key === "ghost" || target?.key === "floor";
    if (target?.key === key && (!isPlace || Math.hypot(target.shape.x - pin.x, target.shape.z - pin.z) < PIN.same)) return true;
    // Something else may be in front of the mark or behind it, and they mean what is nearer to the middle of their screen.
    const aside = asideOf(from, way, { x: pin.x, y: pin.y - MARK / 2, z: pin.z, size: [MARK, MARK, MARK] }, PIN.far);
    return aside !== undefined && aside < (target?.aside ?? Number.POSITIVE_INFINITY);
  }

  /** The one that is the nearest to the middle of their screen, and that they can see. */
  private lookedAt(body: Vec3, from: Vec3, way: Vec3, delay: unknown, now: number): Seen | undefined {
    const end = this.around.opaqueIn(from, way, PIN.far);
    const ghost = this.around.ghostSeen(delay, now);
    const all = this.targets();
    if (ghost) all.push({ key: "ghost", pinned: { kind: "ghost" }, shape: { ...ghost, size: GHOST }, mark: GHOST[1] + OVER });
    const isAt = ({ shape }: Target) => Math.abs(shape.y - body.y) < 1 && Math.hypot(shape.x - body.x, shape.z - body.z) < AT;
    return this.nearest(all, from, way, end) ?? this.nearest(all.filter(isAt), from, way, end, BESIDE) ?? this.floorAt(from, way);
  }

  private nearest(all: readonly Target[], from: Vec3, way: Vec3, end: number, beside?: number): Seen | undefined {
    let best: Seen | undefined;
    let least = Number.POSITIVE_INFINITY;
    for (const target of all) {
      const aside = asideOf(from, way, target.shape, end, beside);
      if (aside === undefined) continue;
      const score = aside + (FIRST.includes(target.pinned.kind) ? FIRST.indexOf(target.pinned.kind) : FIRST.length) * Math.PI;
      if (score < least && this.sees(from, way, target.shape, end)) [best, least] = [{ ...target, aside }, score];
    }
    return best;
  }

  /** Whether somebody looks right at it with no wall in between, or sees a part of its middle. */
  private sees(from: Vec3, way: Vec3, shape: Shape, end: number): boolean {
    if (asideOf(from, way, shape, end, 0) !== undefined) return true;
    return [0.2, 0.55, 0.9].some((share) => {
      const [x, y, z] = [shape.x - from.x, shape.y + shape.size[1] * share - from.y, shape.z - from.z];
      const far = Math.hypot(x, y, z);
      return this.around.opaqueIn(from, { x: x / far, y: y / far, z: z / far }, far) >= far;
    });
  }

  private floorAt(from: Vec3, way: Vec3): Seen | undefined {
    const far = this.around.solidIn(from, way, PIN.far);
    if (far >= PIN.far) return undefined;
    const along = Math.max(0, far - FROM_WALL);
    const at = { x: from.x + way.x * along, y: from.y + way.y * along, z: from.z + way.z * along };
    const deep = this.around.opaqueIn(at, DOWN, DEEPEST);
    if (deep >= DEEPEST) return undefined;
    return { key: "floor", pinned: { kind: "floor" }, shape: { ...at, y: at.y - deep, size: [0, 0, 0] }, mark: GATHERS, aside: Number.POSITIVE_INFINITY };
  }

  /** Everything in the building that can be pinned now, besides the ghost and the floor. */
  private targets(): Target[] {
    const { state } = this;
    const all: Target[] = [];
    const add = (pinned: Pinned, id: string, at: Vec3, { size, turn, mark }: Pick<Shape, "size" | "turn"> & { mark?: number }) =>
      all.push({ key: `${pinned.kind} ${id}`, pinned, shape: { x: at.x, y: at.y, z: at.z, size, turn }, mark: mark ?? size[1] + OVER });
    for (const [id, thing] of state.things) add({ kind: "thing", what: thing.kind }, id, thing, LYING);
    for (const [id, card] of state.cards) if (!carrierOf(state, id)) add({ kind: "card", what: id }, id, card, LYING);
    const { boxes, racks, closets, exits } = IT_BUILDING.data;
    for (const { id, kind, at, turn } of boxes) if ((state.boxes.get(id) ?? 0) < 100) add({ kind: "box", what: kind }, id, toVec3(at), { size: BOX_SIZES[kind], turn });
    for (const { id, at, facing } of racks) {
      const needs = state.racks.get(id)?.needs ?? "nothing";
      if (needs !== "nothing") add({ kind: "rack", what: needs }, id, toVec3(at), { size: [RACK_SIZE.width, RACK_SIZE.height, RACK_SIZE.depth], turn: TURNS[facing] });
    }
    for (const { id, at, turn } of closets) if (isClosetFree(state, id)) add({ kind: "closet" }, id, toVec3(at), { size: [CLOSET_SIZE.width, CLOSET_SIZE.height, CLOSET_SIZE.depth], turn });
    for (const { id, middle, size: [wide, high], turn } of SCREENS) add({ kind: "screen" }, id, { ...middle, y: middle.y - high / 2 }, { size: [wide, high, 0.2], turn, mark: high / 2 });
    const open = this.around.waysOut();
    for (const { id, at } of exits) add({ kind: "exit", what: open.size === 0 ? "unknown" : open.has(id) ? "open" : "shut" }, id, toVec3(at), EXIT);
    return all;
  }
}
