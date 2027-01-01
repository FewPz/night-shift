import { canTake, type Doing, RECOVERY, recoveryOf } from "@night-shift/shared";
import { screenAt, SCREENS } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { CardState, carrierOf, isBusy, isHeld, isScreenFree, type MatchState, type PlayerState } from "@night-shift/shared/net";
import { move } from "./tricks";

/** What cards need from the rest of the match. */
interface Surroundings {
  /** Somebody stands still for something. `recovered` is called when they have brought a friend back. */
  begin(sessionId: string, what: Extract<Doing, "recovers" | "returns">, now: number, ms?: number): void;
  /** Everybody hears that somebody begins at the screen with this id. */
  tell(screenId: string): void;
  isOpen(from: Vec3, to: Vec3): boolean;
  /** Somebody has done something that is worth a score, see `SCORES`. */
  earn(sessionId: string, deed: "cards" | "recovers"): void;
}

/** Metres in front of themselves where somebody lays a card down, and above the floor where nothing may be in the way to a screen. */
const [AHEAD, CHEST] = [0.3, 1];

/** Whoever has died leaves a card behind, once in a match, and comes back when a friend takes that to a screen. `now` is always in milliseconds. */
export class Cards {
  /** How many milliseconds every card has left. */
  private readonly left = new Map<string, number>();
  /** Who has left a card in this match, and whose card somebody has picked up. */
  private readonly had = new Set<string>();
  private readonly found = new Set<string>();
  private last = 0;

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {}

  reset(): void {
    this.state.cards.clear();
    for (const player of this.state.players.values()) player.card = "";
    this.left.clear();
    this.had.clear();
    this.found.clear();
  }

  /** Somebody has died. What they held themselves falls down. */
  leave(sessionId: string): void {
    this.drop(sessionId);
    const player = this.state.players.get(sessionId);
    if (!player || this.had.has(sessionId)) return;
    this.had.add(sessionId);
    this.left.set(sessionId, RECOVERY.lasts);
    const { x, y, z } = player;
    this.state.cards.set(sessionId, Object.assign(new CardState(), { x, y, z, left: RECOVERY.lasts / 1000 }));
  }

  /** `ownerId` comes from a client and can be anything. */
  take(sessionId: string, ownerId: unknown): void {
    if (typeof ownerId !== "string") return;
    const [player, card] = [this.state.players.get(sessionId), this.state.cards.get(ownerId)];
    if (!player || !card || player.role !== "survivor" || player.card || isHeld(this.state, player) || isBusy(player)) return;
    if (carrierOf(this.state, ownerId) || !canTake(player, card)) return;
    player.card = ownerId;
    if (this.found.has(ownerId)) return;
    this.found.add(ownerId);
    this.around.earn(sessionId, "cards");
  }

  /** Somebody lays down the card that they carry. Returns whether they had one. */
  layDown(sessionId: string): boolean {
    const player = this.state.players.get(sessionId);
    if (!player?.card || isHeld(this.state, player) || isBusy(player)) return false;
    const { x, y, z, yaw } = player;
    this.putDown(player, { x: x - Math.sin(yaw) * AHEAD, y, z: z - Math.cos(yaw) * AHEAD });
    return true;
  }

  /** The card that somebody carries falls to the floor, because they die as well or are out of the match. */
  drop(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (player?.card) this.putDown(player, player);
  }

  /** Somebody has left the room, and nobody can bring them back any more. */
  forget(sessionId: string): void {
    this.drop(sessionId);
    this.goOut(sessionId);
  }

  /** Somebody at a screen begins to bring back whose card they carry. */
  recover(sessionId: string, now: number): void {
    const player = this.state.players.get(sessionId);
    if (!player?.card || player.role !== "survivor" || isHeld(this.state, player) || isBusy(player)) return;
    const screen = screenAt(SCREENS, player);
    const high = (at: Vec3) => ({ ...at, y: at.y + CHEST });
    if (!screen || !isScreenFree(this.state, screen, sessionId) || !this.around.isOpen(high({ x: player.x, y: player.y, z: player.z }), high(screen.aid))) return;
    this.around.begin(sessionId, "recovers", now, recoveryOf(player.perk).ms);
    this.around.tell(screen.id);
  }

  /** Somebody has stood at a screen for long enough. Their friend comes out of it. */
  recovered(sessionId: string, now: number): void {
    const player = this.state.players.get(sessionId);
    const [ownerId = "", screen] = [player?.card, player && screenAt(SCREENS, player)];
    const friend = this.state.players.get(ownerId);
    if (!player || !friend || !screen || !this.state.cards.has(ownerId)) return;
    this.goOut(ownerId);
    this.around.earn(sessionId, "recovers");
    move(friend, screen.place);
    Object.assign(friend, {
      life: "up", health: recoveryOf(player.perk).health, yaw: (screen.turn * Math.PI) / 180 + Math.PI,
      stamina: 1, slow: 0, stun: 0, haste: 0, crouched: false,
    });
    this.around.begin(ownerId, "returns", now);
  }

  /** Called on every tick. */
  update(now: number): void {
    const passed = this.last ? now - this.last : 0;
    this.last = now;
    if (this.state.phase !== "playing") return;
    for (const [ownerId, before] of [...this.left]) {
      if (this.state.players.get(carrierOf(this.state, ownerId))?.doing === "recovers") continue;
      const left = before - passed;
      this.left.set(ownerId, left);
      if (left <= 0) this.goOut(ownerId);
      else this.state.cards.get(ownerId)!.left = Math.ceil(left / 1000);
    }
  }

  private putDown(player: PlayerState, { x, y, z }: Vec3): void {
    const card = this.state.cards.get(player.card);
    if (card) Object.assign(card, { x, y, z });
    player.card = "";
  }

  /** A card is gone, wherever it is. */
  private goOut(ownerId: string): void {
    const carrier = this.state.players.get(carrierOf(this.state, ownerId));
    if (carrier) carrier.card = "";
    this.left.delete(ownerId);
    this.state.cards.delete(ownerId);
  }
}
