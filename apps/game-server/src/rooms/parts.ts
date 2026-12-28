import { canTake, PARTS, type Part } from "@night-shift/shared";
import { IT_BUILDING, toVec3 } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { isBusy, isHeld, type MatchState, PartState } from "@night-shift/shared/net";

const BOXES = IT_BUILDING.data.boxes.filter(({ kind }) => kind === "equipment");

/** Who carries which USB drive and LAN cable, and where the others are. */
export class Parts {
  /** What is in the boxes that are still shut. No page may get to know that. */
  private readonly hidden = new Map<string, Part>();

  constructor(
    private readonly state: MatchState,
    private readonly random: () => number = Math.random,
  ) {
    this.reset();
  }

  /** Puts a part into every equipment box, for a new match. There are as many drives as cables. */
  reset(): void {
    this.state.parts.clear();
    for (const player of this.state.players.values()) player.usb = player.lan = false;
    const kinds = BOXES.map((_, i) => PARTS[i % PARTS.length]!);
    for (const { id } of BOXES) this.hidden.set(id, kinds.splice(Math.floor(this.random() * kinds.length), 1)[0]!);
  }

  /** A box is open, and everybody can see what is in it. */
  show(boxId: string): void {
    const [box, kind] = [BOXES.find(({ id }) => id === boxId), this.hidden.get(boxId)];
    if (!box || !kind) return;
    this.hidden.delete(boxId);
    this.lay(boxId, kind, toVec3(box.at));
  }

  /** `partId` comes from a client and can be anything. */
  take(sessionId: string, partId: unknown): void {
    if (typeof partId !== "string") return;
    const [player, part] = [this.state.players.get(sessionId), this.state.parts.get(partId)];
    if (!player || !part || player.role !== "survivor" || isHeld(this.state, player) || isBusy(player)) return;
    if (player[part.kind] || !canTake(player, part)) return;
    player[part.kind] = true;
    this.state.parts.delete(partId);
  }

  /** What somebody carried falls to the floor, because they are dead or gone. */
  drop(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    for (const kind of PARTS) {
      if (!player?.[kind]) continue;
      player[kind] = false;
      this.lay(`${kind} of ${sessionId}`, kind, player);
    }
  }

  private lay(id: string, kind: Part, { x, y, z }: Vec3): void {
    this.state.parts.set(id, Object.assign(new PartState(), { kind, x, y, z }));
  }
}
