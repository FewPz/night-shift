import { CLOSET, type Doing } from "@night-shift/shared";
import { type Closet, IT_BUILDING, placeAtCloset } from "@night-shift/shared/map";
import { isBusy, isClosetFree, isHeld, type MatchState } from "@night-shift/shared/net";
import { isAt } from "./trust";

const CLOSETS = new Map<string, Closet>(IT_BUILDING.data.closets.map((closet) => [closet.id, closet]));

interface Surroundings {
  /** Somebody begins with something that takes a while, see `DOING_MS`. `done` is called afterwards, unless something came in between. */
  begin(sessionId: string, what: "hides" | "leaves" | "opens", now: number): void;
  /** The ghost has got hold of somebody who hid. */
  pullOut(ghostId: string, sessionId: string, now: number): void;
  /** A closet makes a noise, because somebody has been in it for too long. */
  creak(closetId: string): void;
}

/** Everybody who hides in a closet, and the ghost that opens them one by one. `now` is always in milliseconds. */
export class Closets {
  /** Until when nobody gets into a closet again. */
  private readonly rests = new Map<string, number>();
  /** When a closet creaks next, by the session id of whoever is in it. */
  private readonly creaks = new Map<string, number>();

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {}

  /** Somebody in front of a closet gets into it, or opens it as the ghost. `id` comes from a client and can be anything. */
  use(sessionId: string, id: unknown, now: number): void {
    const player = this.state.players.get(sessionId);
    const closet = typeof id === "string" ? CLOSETS.get(id) : undefined;
    if (!player || !closet || isHeld(this.state, player) || isBusy(player) || player.stun > 0 || player.wipes || !isAt(player, placeAtCloset(closet))) return;
    if (player.role === "survivor" && (!isClosetFree(this.state, closet.id) || now < (this.rests.get(closet.id) ?? 0))) return;
    player.closet = closet.id;
    this.around.begin(sessionId, player.role === "ghost" ? "opens" : "hides", now);
  }

  /** Somebody comes out again. The others see them at once. Returns whether they were in a closet. */
  leave(sessionId: string, now: number): boolean {
    const player = this.state.players.get(sessionId);
    if (!player?.hidden) return false;
    this.creaks.delete(sessionId);
    player.hidden = false;
    this.around.begin(sessionId, "leaves", now);
    return true;
  }

  /** Somebody has done what they began, see `begin`. */
  done(sessionId: string, what: Exclude<Doing, "">, now: number): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    if (what === "hides") {
      player.hidden = true;
      this.creaks.set(sessionId, now + CLOSET.creaks);
      return;
    }
    const id = player.closet;
    if (what === "opens") {
      const [found, other] = [...this.state.players].find(([, { closet, hidden }]) => hidden && closet === id) ?? [];
      if (found && other) {
        other.hidden = false;
        this.free(found, now);
        this.around.pullOut(sessionId, found, now);
      }
    }
    this.free(sessionId, now);
  }

  /** Somebody cannot go on with it, or does not want to. Whoever is in a closet stays there. */
  stop(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (player && !player.hidden) player.closet = "";
  }

  reset(): void {
    this.rests.clear();
    this.creaks.clear();
    for (const player of this.state.players.values()) [player.closet, player.hidden] = ["", false];
  }

  /** Called on every tick. */
  update(now: number): void {
    for (const [sessionId, at] of this.creaks) {
      const player = this.state.players.get(sessionId);
      if (!player?.hidden) this.creaks.delete(sessionId);
      else if (now >= at) {
        this.creaks.set(sessionId, now + CLOSET.again);
        this.around.creak(player.closet);
      }
    }
  }

  /** Somebody has nothing to do with their closet any more. */
  private free(sessionId: string, now: number): void {
    const player = this.state.players.get(sessionId);
    if (!player?.closet) return;
    if (player.role === "survivor") this.rests.set(player.closet, now + CLOSET.rests);
    this.creaks.delete(sessionId);
    player.closet = "";
  }
}
