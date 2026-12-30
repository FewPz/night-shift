import {
  CABLES,
  DOOR_ASIDE,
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
import { type Door, doorsOf, IT_BUILDING, roomAt, SCREENS, toVec3 } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { type CableThrow, isBusy, isHeld, type MatchState, type PlayerState, type TrickPause, type TrickWish } from "@night-shift/shared/net";

const DOORS = doorsOf(IT_BUILDING.data);
const STOPS = IT_BUILDING.data.elevator.stops.map(({ at }) => toVec3(at));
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
}

/** What only the ghost can do, and the lift, which everybody can use. `now` is always in milliseconds. */
export class Tricks {
  private readonly readyAt = new Map<Trick, number>();
  private powerBackAt = 0;
  private doorOpensAt = 0;
  private comesOutAt = 0;
  /** When the lift does what it is about to do. */
  private liftAt = 0;

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {}

  reset(): void {
    this.readyAt.clear();
    this.state.darkRoom = this.state.lockedDoor = this.state.screen = "";
    this.state.emerges = false;
    this.state.lift = "waits";
    this.state.liftAt = this.state.liftTo = 0;
  }

  /** `wish` comes from a client and can be anything. */
  use(sessionId: string, wish: unknown, now: number): void {
    const { trick, yaw, delay, screen } = (wish ?? {}) as Partial<Record<keyof TrickWish, unknown>>;
    const ghost = this.state.players.get(sessionId);
    if (!isTrick(trick) || ghost?.role !== "ghost" || this.state.phase !== "playing") return;
    if (ghost.stun > 0 || ghost.blocked || isHeld(this.state, ghost) || isBusy(ghost)) return;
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

  /** Somebody in front of the lift calls it, or presses one of its buttons if it is there. `to` is the number of a stop, but comes from a client and can be anything. */
  useLift(sessionId: string, to: unknown, now: number): void {
    const player = this.state.players.get(sessionId);
    if (!player || isHeld(this.state, player) || player.stun > 0 || this.state.lift !== "waits") return;
    const stop = STOPS.findIndex((place) => isAtStop(player, place));
    if (stop < 0) return;
    const isHere = this.state.liftAt === stop;
    if (isHere && (typeof to !== "number" || !STOPS[to] || to === stop)) return;
    this.state.lift = isHere ? "leaves" : "comes";
    this.state.liftTo = isHere ? (to as number) : stop;
    this.liftAt = now + (isHere ? LIFT.leaves : LIFT.comes);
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
    if (state.lift === "waits" || now < this.liftAt) return;
    if (state.lift === "leaves") this.carry(STOPS[state.liftAt]!, STOPS[state.liftTo]!);
    state.liftAt = state.liftTo;
    state.lift = "waits";
  }

  // What a trick does. Each of them returns after how many milliseconds it can be used again, or 0 if it was not possible.

  /** Catches somebody, or else closes the door that the ghost looks at. */
  private throwCables(ghost: PlayerState, yaw: number, delay: unknown, now: number): number {
    ghost.slow = Math.max(ghost.slow, CABLES.slowsGhost);
    const hit = this.around.catch(ghost, yaw, delay, now);
    if (hit) {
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

  /** The room of the ghost gets dark, and the lift stays where it is. */
  private cutPower(ghost: PlayerState, now: number): number {
    const room = roomAt(IT_BUILDING.data, ghost);
    if (!room) return 0;
    this.state.darkRoom = room.id;
    this.state.lift = "dead";
    this.state.liftTo = this.state.liftAt;
    this.powerBackAt = this.liftAt = now + TRICK_LASTS_MS.power;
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
  }

  private carry(from: Vec3, to: Vec3): void {
    for (const player of this.state.players.values()) {
      if (player.life !== "up" || player.hidden || !isAtStop(player, from)) continue;
      const beside = { x: to.x + player.x - from.x, y: to.y + 0.02, z: to.z + player.z - from.z };
      move(player, this.around.isClear(beside) ? beside : { ...to, y: to.y + 0.02 });
    }
  }
}

const isAtStop = ({ x, y, z }: Vec3, stop: Vec3): boolean =>
  Math.hypot(x - stop.x, z - stop.z) < LIFT.reach && Math.abs(y - stop.y) < 1;

/** Puts somebody somewhere else, at rest. */
export function move(player: PlayerState, { x, y, z }: Vec3): void {
  Object.assign(player, { x, y, z, vx: 0, vy: 0, vz: 0, grounded: false });
}
