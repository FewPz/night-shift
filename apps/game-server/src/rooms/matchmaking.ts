import { MATCH_PLAYER_COUNT, QUICK_MATCH } from "@night-shift/shared";

/** What has to be known about a room to send somebody there. */
export interface PublicRoom {
  readonly id: string;
  /** Whether somebody who comes now would be in the next match. */
  isOpen: () => boolean;
  /** The player ids of everybody who has a place, also while their connection is lost. */
  players: () => readonly string[];
}

/**
 * Finds a room for whoever wants to play with anybody. There is no queue: the public rooms of this process are all there is to know,
 * and who is in them is asked every time. Only the places of those who are still on their way are kept here.
 */
export class Matchmaking {
  /** Until when a place is kept for whom, in milliseconds. */
  private readonly rooms = new Map<PublicRoom, Map<string, number>>();
  /** Requests are answered one after the other. Otherwise ten people at once would open ten rooms. */
  private last: Promise<unknown> = Promise.resolve();

  /** `open` opens another public room, which adds itself. */
  constructor(
    private readonly open: () => Promise<unknown>,
    private readonly now: () => number = () => performance.now(),
  ) {}

  add(room: PublicRoom): void {
    this.rooms.set(room, new Map());
  }

  remove(room: PublicRoom): void {
    this.rooms.delete(room);
  }

  /** The id of the room where a place is kept for this player from now on. */
  find(playerId: string): Promise<string> {
    const found = this.last.then(() => this.choose(playerId));
    this.last = found.catch(() => {});
    return found;
  }

  /** Whether somebody may come in, with a place that was kept for them or one that is free. */
  admit(room: PublicRoom, playerId: string): boolean {
    if (!this.hasPlace(room, playerId)) return false;
    this.rooms.get(room)?.delete(playerId);
    return true;
  }

  private async choose(playerId: string): Promise<string> {
    // Whoever asks again does not need the place any more that they had.
    for (const kept of this.rooms.values()) kept.delete(playerId);
    let room = this.fullest(playerId);
    if (!room) {
      await this.open();
      room = this.fullest(playerId);
    }
    if (!room) throw new Error("A new public room has no place");
    this.rooms.get(room)!.set(playerId, this.now() + QUICK_MATCH.holds);
    return room.id;
  }

  /** Where the match begins soonest. Whoever is in a room already stays there. */
  private fullest(playerId: string): PublicRoom | undefined {
    const rooms = [...this.rooms.keys()];
    const own = rooms.find((room) => room.isOpen() && room.players().includes(playerId));
    if (own) return own;
    const taken = (room: PublicRoom) => room.players().length + this.keptIn(room);
    return rooms.filter((room) => this.hasPlace(room, playerId)).sort((a, b) => taken(b) - taken(a))[0];
  }

  private hasPlace(room: PublicRoom, playerId: string): boolean {
    return room.isOpen() && room.players().length + this.keptIn(room, playerId) < MATCH_PLAYER_COUNT;
  }

  /** How many places are kept for others, after those are gone that were kept for too long. */
  private keptIn(room: PublicRoom, except?: string): number {
    const kept = this.rooms.get(room) ?? new Map<string, number>();
    const now = this.now();
    for (const [id, until] of kept) if (until <= now) kept.delete(id);
    return kept.size - (except !== undefined && kept.has(except) ? 1 : 0);
  }
}
