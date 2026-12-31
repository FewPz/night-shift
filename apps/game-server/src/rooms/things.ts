import { canTake, type Item, ITEMS, PARTS, type Part, REFILL_MS, usesOf } from "@night-shift/shared";
import { IT_BUILDING, toVec3 } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { isBusy, isHeld, type MatchState, type PlayerState, ThingState } from "@night-shift/shared/net";

type Kind = Part | Item;

const BOXES = new Map(IT_BUILDING.data.boxes.map((box) => [box.id, box]));
/** Metres in front of themselves where somebody lays something down. No wall can be so close to them. */
const AHEAD = 0.3;

const isPart = (kind: Kind): kind is Part => PARTS.some((part) => part === kind);

/** Who carries which drive, cable and item, what is in the boxes, and what lies around. `now` is always in milliseconds. */
export class Things {
  /** What is in the boxes that are still shut. No page may get to know that. */
  private readonly hidden = new Map<string, Kind>();
  /** When the red boxes that somebody has emptied are full again. */
  private readonly refills = new Map<string, number>();
  /** The items that come next. Every kind of them comes before one comes again. */
  private bag: Item[] = [];
  private laid = 0;

  constructor(
    private readonly state: MatchState,
    /** Lets the lid of a box fall shut. */
    private readonly shut: (boxId: string) => void,
    private readonly random: () => number = Math.random,
  ) {
    this.reset();
  }

  /** Puts something into every box, for a new match. There are as many drives as cables. */
  reset(): void {
    this.state.things.clear();
    this.refills.clear();
    this.bag = [];
    for (const player of this.state.players.values()) {
      player.usb = player.lan = false;
      player.item = "";
      player.left = 0;
    }
    const blue = [...BOXES.values()].filter(({ kind }) => kind === "equipment");
    const parts = blue.map((_, i) => PARTS[i % PARTS.length]!);
    for (const { id, kind } of BOXES.values()) this.hidden.set(id, kind === "equipment" ? this.draw(parts) : this.nextItem());
  }

  /** A box is open, and everybody can see what is in it. */
  show(boxId: string): void {
    const [box, kind] = [BOXES.get(boxId), this.hidden.get(boxId)];
    if (!box || !kind) return;
    this.hidden.delete(boxId);
    this.lay(boxId, kind, toVec3(box.at), isPart(kind) ? 1 : usesOf(kind));
  }

  /** `id` comes from a client and can be anything. */
  take(sessionId: string, id: unknown, now: number): void {
    if (typeof id !== "string") return;
    const [player, thing] = [this.state.players.get(sessionId), this.state.things.get(id)];
    if (!player || !thing || player.role !== "survivor" || isHeld(this.state, player) || isBusy(player)) return;
    const { kind, left } = thing;
    if ((isPart(kind) ? player[kind] : player.item !== "") || !canTake(player, thing)) return;
    if (isPart(kind)) player[kind] = true;
    else Object.assign(player, { item: kind, left });
    this.state.things.delete(id);
    if (BOXES.get(id)?.kind === "general") this.refills.set(id, now + REFILL_MS);
  }

  /** Somebody lays down their item, or one of the parts if they have none. */
  layDown(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (!player || isHeld(this.state, player) || isBusy(player)) return;
    const kind = player.item || PARTS.find((part) => player[part]);
    const { x, y, z, yaw } = player;
    if (kind) this.lose(player, kind, { x: x - Math.sin(yaw) * AHEAD, y, z: z - Math.cos(yaw) * AHEAD });
  }

  /** Everything that somebody carried falls to the floor, because they are out of the match or gone. */
  drop(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    for (const part of PARTS) if (player[part]) this.lose(player, part, player);
    if (player.item) this.lose(player, player.item, player);
  }

  /** Called on every tick. */
  update(now: number): void {
    for (const [boxId, at] of this.refills) {
      if (now < at) continue;
      this.refills.delete(boxId);
      this.hidden.set(boxId, this.nextItem());
      this.shut(boxId);
    }
  }

  private lose(player: PlayerState, kind: Kind, at: Vec3): void {
    // Nothing gets better by lying around.
    const left = isPart(kind) ? 1 : player.left;
    if (isPart(kind)) player[kind] = false;
    else Object.assign(player, { item: "", left: 0 });
    this.lay(`${kind} ${++this.laid}`, kind, at, left);
  }

  private lay(id: string, kind: Kind, { x, y, z }: Vec3, left: number): void {
    this.state.things.set(id, Object.assign(new ThingState(), { kind, left, x, y, z }));
  }

  private nextItem(): Item {
    if (this.bag.length === 0) this.bag = [...ITEMS];
    return this.draw(this.bag);
  }

  private draw<T>(from: T[]): T {
    return from.splice(Math.floor(this.random() * from.length), 1)[0]!;
  }
}
