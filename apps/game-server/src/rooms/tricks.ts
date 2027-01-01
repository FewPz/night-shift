import {
  CABLES,
  DIVE_FINDS,
  DOOR_ASIDE,
  DOING_MS,
  DOOR_REACH,
  isTrick,
  LIFT,
  SCREEN_RISES_MS,
  SCREEN_WARNS_MS,
  SLOW_AFTER_SCREEN,
  type Trick,
  TRICK_LASTS_MS,
  TRICK_PAUSE_MS,
} from "@night-shift/shared";
import { type Door, doorsOf, IT_BUILDING, liftAt, roomAt, SCREENS, toVec3 } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { type CableThrow, isBusy, isHeld, LiftState, type MatchState, type PlayerState, type TrickPause, type TrickWish } from "@night-shift/shared/net";

const DOORS = doorsOf(IT_BUILDING.data);
const LIFTS = IT_BUILDING.data.lifts;
/** The places in a lift for one to five people, from left to right, so that nobody crosses the way of somebody else: 0 is in the middle, 1 and 3 are on the left, and 2 and 4 on the right. */
const SIDE_BY_SIDE = [[0], [1, 2], [1, 0, 2], [1, 3, 4, 2], [1, 3, 0, 4, 2]] as const;
/** Metres around a doorway in which nobody may stand when it is locked, or they would be stuck in it. */
const DOORWAY = 0.55;
/** How much higher or lower the floor of a door may be than the one of the ghost. */
const SAME_FLOOR = 1.5;
/** Metres over the floor where the ghost has its eyes, and where the cables fly. Most furniture is lower. */
const [EYES, FLIGHT] = [1.6, 1.1];

interface Surroundings {
  /** Tells the ghost when a trick can be used again. */
  tell(sessionId: string, pause: TrickPause): void;
  /** Pulls whoever the cables of a ghost hit first, and returns who that is and where they were. */
  catch(ghost: PlayerState, yaw: number, delay: unknown, now: number): { id: string; at: Vec3 } | undefined;
  /** Lets everybody see the cables fly. */
  show(flight: CableThrow): void;
  /** Whether a player fits there. */
  isClear(feet: Vec3): boolean;
  /** Whether nothing solid is between two points. */
  isOpen(from: Vec3, to: Vec3): boolean;
  /** Somebody gets into a lift or out of it, which takes a while, see `DOING_MS`. */
  begin(sessionId: string, what: "boards" | "alights", now: number): void;
  /** They do not get into it after all. */
  stop(sessionId: string): void;
  /** A trick of the ghost has found somebody, which is worth a score. */
  hits(deed: "catches" | "darkens" | "dives"): void;
}

/** What only the ghost can do, and the lifts, which everybody can use. `now` is always in milliseconds. */
export class Tricks {
  private readonly readyAt = new Map<Trick, number>();
  private powerBackAt = 0;
  private doorOpensAt = 0;
  private comesOutAt = 0;
  /** When a lift does what it is about to do, and whether everybody has got into it who comes along, by its id. */
  private readonly trips = new Map<string, { at: number; boarded: boolean }>();

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {
    for (const { id } of LIFTS) state.lifts.set(id, new LiftState());
  }

  reset(): void {
    this.readyAt.clear();
    this.state.darkRoom = this.state.lockedDoor = this.state.screen = "";
    this.state.emerges = false;
    this.trips.clear();
    for (const lift of this.state.lifts.values()) [lift.at, lift.does] = [0, "waits"];
  }

  /** `wish` comes from a client and can be anything. */
  use(sessionId: string, wish: unknown, now: number): void {
    const { trick, yaw, delay, screen } = (wish ?? {}) as Partial<Record<keyof TrickWish, unknown>>;
    const ghost = this.state.players.get(sessionId);
    if (!isTrick(trick) || ghost?.role !== "ghost" || this.state.phase !== "playing") return;
    if (ghost.stun > 0 || ghost.wipes || ghost.blocked || isHeld(this.state, ghost) || isBusy(ghost)) return;
    const wait = (this.readyAt.get(trick) ?? 0) - now;
    if (wait > 0) return this.around.tell(sessionId, { trick, left: wait });

    const pause = {
      cables: () => (typeof yaw === "number" && Number.isFinite(yaw) ? this.throwCables(ghost, yaw, delay, now) : 0),
      power: () => this.cutPower(ghost, now),
      screen: () => this.enterScreen(screen, now),
    }[trick]();
    if (pause) this.readyAt.set(trick, now + pause);
    this.around.tell(sessionId, { trick, left: pause, ...(!pause && { failed: true }) });
  }

  /** Somebody in front of a lift calls it, or goes to its other stop with it if it is there. */
  useLift(sessionId: string, now: number): void {
    const player = this.state.players.get(sessionId);
    if (!player || isHeld(this.state, player) || isBusy(player) || player.stun > 0) return;
    const near = liftAt(IT_BUILDING.data, player);
    const lift = near && this.state.lifts.get(near.lift.id);
    if (!near || lift?.does !== "waits") return;
    lift.does = lift.at === near.stop ? "leaves" : "comes";
    this.trips.set(near.lift.id, { at: now + LIFT[lift.does], boarded: false });
  }

  /** Called on every tick. */
  update(now: number): void {
    const { state } = this;
    if (state.darkRoom && now >= this.powerBackAt) state.darkRoom = "";
    if (state.lockedDoor && now >= this.doorOpensAt) state.lockedDoor = "";
    if (state.screen && !state.emerges && now >= this.comesOutAt - SCREEN_RISES_MS) this.emerge();
    if (state.screen && now >= this.comesOutAt) {
      state.screen = "";
      state.emerges = false;
    }
    for (const [id, trip] of [...this.trips]) {
      const lift = state.lifts.get(id)!;
      if (lift.does === "leaves" && !trip.boarded && now >= trip.at - DOING_MS.boards) {
        trip.boarded = true;
        this.board(id, now);
      }
      if (now < trip.at) continue;
      this.trips.delete(id);
      if (lift.does === "leaves") this.carry(id, now);
      if (lift.does !== "dead") lift.at = 1 - lift.at;
      lift.does = "waits";
    }
  }

  // What a trick does. Each of them returns after how many milliseconds it can be used again, or 0 if it was not possible.

  /** Catches somebody, or else closes the door that the ghost looks at. */
  private throwCables(ghost: PlayerState, yaw: number, delay: unknown, now: number): number {
    ghost.slow = Math.max(ghost.slow, CABLES.slowsGhost);
    const hit = this.around.catch(ghost, yaw, delay, now);
    if (hit) {
      this.around.hits("catches");
      this.around.show({ x: hit.at.x, y: hit.at.y + FLIGHT, z: hit.at.z, caught: hit.id });
      return TRICK_PAUSE_MS.cables;
    }
    const door = this.lockDoor(ghost, yaw, now);
    const { x, y, z } = door?.box.center ?? {
      x: ghost.x - Math.sin(yaw) * CABLES.reach, y: ghost.y + FLIGHT, z: ghost.z - Math.cos(yaw) * CABLES.reach,
    };
    this.around.show({ x, y, z, caught: "" });
    return door ? TRICK_PAUSE_MS.cables : CABLES.missPause;
  }

  /** The room of the ghost gets dark, and both lifts stay where they are. */
  private cutPower(ghost: PlayerState, now: number): number {
    const room = roomAt(IT_BUILDING.data, ghost);
    if (!room) return 0;
    this.state.darkRoom = room.id;
    this.powerBackAt = now + TRICK_LASTS_MS.power;
    if (this.isSomebody((player) => roomAt(IT_BUILDING.data, player)?.id === room.id)) this.around.hits("darkens");
    for (const [id, lift] of this.state.lifts) {
      lift.does = "dead";
      this.trips.set(id, { at: this.powerBackAt, boarded: false });
    }
    for (const [id, { doing }] of this.state.players) if (doing === "boards") this.around.stop(id);
    return TRICK_PAUSE_MS.power;
  }

  private lockDoor(ghost: PlayerState, yaw: number, now: number): Door | undefined {
    let best: Door | undefined;
    let least = Number.POSITIVE_INFINITY;
    for (const door of DOORS) {
      const { center, size } = door.box;
      const [x, z] = [center.x - ghost.x, center.z - ghost.z];
      const far = Math.hypot(x, z);
      if (far > DOOR_REACH || Math.abs(center.y - size.y / 2 - ghost.y) > SAME_FLOOR) continue;
      const aside = Math.acos(Math.max(-1, Math.min(1, (-x * Math.sin(yaw) - z * Math.cos(yaw)) / Math.max(far, 0.01))));
      // Looking straight at a door counts more than being near another one.
      const score = aside + far * 0.02;
      if (aside < DOOR_ASIDE && score < least && !this.isInUse(door) && this.sees(ghost, door)) [best, least] = [door, score];
    }
    if (!best) return undefined;
    this.state.lockedDoor = best.id;
    this.doorOpensAt = now + TRICK_LASTS_MS.door;
    return best;
  }

  private sees({ x, y, z }: PlayerState, { box: { center, size } }: Door): boolean {
    return this.around.isOpen({ x, y: y + EYES, z }, { x: center.x, y: center.y - size.y / 2 + EYES, z: center.z });
  }

  private isInUse({ box: { center, size } }: Door): boolean {
    return [...this.state.players.values()].some(
      ({ x, y, z }) =>
        Math.abs(x - center.x) < size.x / 2 + DOORWAY &&
        Math.abs(z - center.z) < size.z / 2 + DOORWAY &&
        Math.abs(y - (center.y - size.y / 2)) < SAME_FLOOR,
    );
  }

  private enterScreen(id: unknown, now: number): number {
    const screen = SCREENS.find((other) => other.id === id);
    if (!screen) return 0;
    this.state.screen = screen.id;
    this.comesOutAt = now + SCREEN_WARNS_MS;
    return TRICK_PAUSE_MS.screen;
  }

  /** The ghost has been under the floor, and comes out in front of the screen. It is not free yet. */
  private emerge(): void {
    this.state.emerges = true;
    const screen = SCREENS.find(({ id }) => id === this.state.screen);
    const ghost = [...this.state.players.values()].find(({ role }) => role === "ghost");
    if (!screen || !ghost) return;
    move(ghost, screen.place);
    ghost.slow = SCREEN_RISES_MS / 1000 + SLOW_AFTER_SCREEN;
    const { x, y, z } = screen.place;
    if (this.isSomebody((player) => Math.hypot(player.x - x, player.z - z) < DIVE_FINDS && Math.abs(player.y - y) < SAME_FLOOR)) this.around.hits("dives");
  }

  /** Whether that is true of a survivor who lives. */
  private isSomebody(isIt: (player: PlayerState) => boolean): boolean {
    return [...this.state.players.values()].some((player) => player.role === "survivor" && player.life === "up" && isIt(player));
  }

  /** Everybody who stands in front of a lift gets into it. Whoever has something else to do, or cannot move, stays there. */
  private board(id: string, now: number): void {
    const all = [...this.state.players]
      .filter(([, player]) => !isHeld(this.state, player) && !isBusy(player) && player.stun === 0 && this.isAtLift(id, player))
      .sort(([, a], [, b]) => a.x - b.x);
    all.forEach(([sessionId, player], i) => {
      player.place = SIDE_BY_SIDE[all.length - 1]?.[i] ?? 0;
      this.around.begin(sessionId, "boards", now);
    });
  }

  /** Takes whoever has got into a lift to its other stop, where they get out again. */
  private carry(id: string, now: number): void {
    const { at } = this.state.lifts.get(id)!;
    const { stops } = LIFTS.find((lift) => lift.id === id)!;
    const [from, to] = [toVec3(stops[at]!.at), toVec3(stops[1 - at]!.at)];
    for (const [sessionId, player] of this.state.players) {
      if (player.doing !== "boards" || !this.isAtLift(id, player)) continue;
      const beside = { x: to.x + player.x - from.x, y: to.y + 0.02, z: to.z + player.z - from.z };
      move(player, this.around.isClear(beside) ? beside : { ...to, y: to.y + 0.02 });
      this.around.begin(sessionId, "alights", now);
    }
  }

  /** Whether somebody is in front of the door behind which a lift waits. */
  private isAtLift(id: string, player: PlayerState): boolean {
    const near = liftAt(IT_BUILDING.data, player);
    return near?.lift.id === id && near.stop === this.state.lifts.get(id)!.at;
  }
}

/** Puts somebody somewhere else, at rest. */
export function move(player: PlayerState, { x, y, z }: Vec3): void {
  Object.assign(player, { x, y, z, vx: 0, vy: 0, vz: 0, grounded: false });
}
