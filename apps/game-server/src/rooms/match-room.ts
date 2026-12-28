import {
  FULL_HEALTH,
  INTRO_MS,
  isLook,
  isRole,
  LEAST_PLAYERS,
  MATCH_PLAYER_COUNT,
  MATCH_TIME_LIMIT_SECONDS,
  RECONNECT_WINDOW_SECONDS,
  type Role,
  SERVER_TICK_RATE,
  STATE_PATCH_RATE,
} from "@night-shift/shared";
import { IT_BUILDING, toVec3 } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { MOVE_AXIS_SCALE, MovementWorld } from "@night-shift/shared/movement";
import {
  ClientMessage,
  gaitOf,
  inTheWayOf,
  isBusy,
  isHeld,
  JoinError,
  type JoinOptions,
  type MatchEnd,
  MatchState,
  MoveInput,
  PlayerState,
  ServerMessage,
  signalOf,
} from "@night-shift/shared/net";
import { type AuthContext, type Client, type Delayed, Room, ServerError } from "colyseus";
import type { JoinGrant, JoinTokenVerifier } from "../auth/join-token";
import { Fights } from "./fights";
import { InputBudget } from "./input-budget";
import { Parts } from "./parts";
import { Repairs } from "./repairs";
import { Searches } from "./searches";
import { move, Tricks } from "./tricks";

const STAY = { moveX: 0, moveZ: 0, run: false };
/** How long a room opened by the api waits for its first player. */
const EMPTY_ROOM_LIFETIME_MS = 60_000;

interface Seat {
  playerId: string;
  spawnIndex: number;
  budget: InputBudget;
  /** Where they look, in radians. */
  view: number;
}

/** Colyseus creates rooms itself, so what they depend on is bound to a subclass here. */
export function createMatchRoom(tokens: JoinTokenVerifier) {
  return class MatchRoom extends Room<{ state: MatchState; input: MoveInput }> {
    override maxClients = MATCH_PLAYER_COUNT;
    override patchRate = 1000 / STATE_PATCH_RATE;
    override autoDispose = false;
    override state = new MatchState();

    override inputs = this.defineInput(MoveInput, {
      sanitize: (input) => {
        input.moveX = clampAxis(input.moveX);
        input.moveZ = clampAxis(input.moveZ);
        if (!Number.isFinite(input.yaw)) input.yaw = 0;
        if (!Number.isFinite(input.view)) input.view = 0;
      },
    });

    override messages = {
      [ClientMessage.SetRole]: (client: Client, role: unknown) => {
        if (isRole(role)) this.setRole(client.sessionId, role);
      },
      [ClientMessage.Search]: (client: Client, boxId: unknown) =>
        this.searches.begin(client.sessionId, boxId, performance.now()),
      [ClientMessage.SearchPress]: (client: Client, press: unknown) =>
        this.searches.press(client.sessionId, press, performance.now()),
      [ClientMessage.StopSearch]: (client: Client, jammed: unknown) =>
        this.searches.quit(client.sessionId, jammed === true, performance.now()),
      [ClientMessage.Take]: (client: Client, partId: unknown) => this.parts.take(client.sessionId, partId),
      [ClientMessage.Repair]: (client: Client, wish: unknown) =>
        this.repairs.begin(client.sessionId, wish, performance.now()),
      [ClientMessage.RepairPress]: (client: Client, press: unknown) =>
        this.repairs.press(client.sessionId, press, performance.now()),
      [ClientMessage.StopRepair]: (client: Client, typing: unknown) =>
        this.repairs.quit(client.sessionId, typing === true, performance.now()),
      [ClientMessage.Start]: () => this.start(),
      [ClientMessage.Attack]: (client: Client, wish: unknown) =>
        this.fights.attack(client.sessionId, (wish as { delay?: unknown } | null)?.delay, performance.now()),
      [ClientMessage.Help]: (client: Client, targetId: unknown) => this.fights.help(client.sessionId, targetId),
      [ClientMessage.StopHelp]: (client: Client) => this.fights.stopHelp(client.sessionId),
      [ClientMessage.UseLift]: (client: Client) => this.tricks.useLift(client.sessionId, performance.now()),
      [ClientMessage.Trick]: (client: Client, wish: unknown) =>
        this.tricks.use(client.sessionId, wish, performance.now()),
      [ClientMessage.Ping]: (client: Client, ping: unknown) => {
        const player = this.state.players.get(client.sessionId);
        if (player && typeof ping === "number") player.signal = signalOf(ping);
      },
    };

    private readonly seats = new Map<string, Seat>();
    private readonly searches = new Searches(this.state, {
      check: (sessionId, check) => this.clients.getById(sessionId)?.send(ServerMessage.SearchCheck, check),
      slam: (boxId) => this.broadcast(ServerMessage.BoxSlammed, boxId),
      open: (boxId) => this.parts.show(boxId),
      found: (sessionId, boxId) => this.parts.take(sessionId, boxId),
    });
    private readonly parts = new Parts(this.state);
    private readonly repairs = new Repairs(this.state, {
      command: (sessionId, command) => this.clients.getById(sessionId)?.send(ServerMessage.RepairCommand, command),
      spark: (spark) => this.broadcast(ServerMessage.RackSparked, spark),
      isClear: (feet) => this.movement.isClear(feet),
    });
    private readonly fights = new Fights(this.state, {
      isOpen: (from, to) => isFree(this.movement, from, to),
      isVisible: (from, to) => isFree(this.sight, from, to),
      interrupt: (sessionId) => {
        this.searches.stop(sessionId);
        this.repairs.stop(sessionId);
      },
      bury: (sessionId) => this.parts.drop(sessionId),
    });
    private readonly tricks = new Tricks(this.state, {
      tell: (sessionId, pause) => this.clients.getById(sessionId)?.send(ServerMessage.TrickPause, pause),
      catch: (ghost, yaw, delay, now) => this.fights.catch(ghost, yaw, delay, now),
      show: (flight) => this.broadcast(ServerMessage.Cables, flight),
      isClear: (feet) => this.movement.isClear(feet),
      isOpen: (from, to) => isFree(this.movement, from, to),
    });
    private movement!: MovementWorld;
    /** Only what nobody can look through. */
    private sight!: MovementWorld;
    /** Ends the intro. */
    private opening: Delayed | undefined;
    /** When the time of the match is up, in milliseconds. */
    private endsAt = 0;

    static override async onAuth(
      token: string,
      _options: unknown,
      _context: AuthContext,
    ): Promise<JoinGrant> {
      try {
        return await tokens.verify(token);
      } catch {
        // One answer for every cause, so a caller learns nothing about why it failed.
        throw new ServerError(JoinError.InvalidToken, "invalid join token");
      }
    }

    override async onCreate() {
      [this.movement, this.sight] = await Promise.all([MovementWorld.create(IT_BUILDING.layout), MovementWorld.create(IT_BUILDING.opaque)]);
      this.setFixedTimestep(({ dt }) => this.simulate(dt), SERVER_TICK_RATE);
      this.clock.setTimeout(() => {
        this.autoDispose = true;
      }, EMPTY_ROOM_LIFETIME_MS);
    }

    override onJoin(client: Client, options: JoinOptions | undefined, grant: JoinGrant) {
      if (grant.roomId !== this.roomId || !tokens.consume(grant)) {
        throw new ServerError(JoinError.InvalidToken, "invalid join token");
      }
      const seats = [...this.seats.values()];
      if (seats.some((seat) => seat.playerId === grant.playerId)) {
        throw new ServerError(JoinError.AlreadyInRoom, "player is already in this room");
      }

      const taken = new Set(seats.map((seat) => seat.spawnIndex));
      const spawnIndex = IT_BUILDING.layout.spawns.findIndex((_, index) => !taken.has(index));
      const spawn = IT_BUILDING.layout.spawns[spawnIndex];
      if (!spawn) throw new Error("The layout has fewer spawns than the room has seats");

      this.seats.set(client.sessionId, {
        playerId: grant.playerId,
        spawnIndex,
        budget: new InputBudget(),
        view: 0,
      });
      const player = new PlayerState();
      player.name = grant.name;
      if (isLook(options?.look)) player.look = options.look;
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      this.state.players.set(client.sessionId, player);
      // Whoever comes too late watches until the match is over.
      if (this.state.phase !== "waiting") Object.assign(player, { life: "dead", health: 0 });
      else if (options?.preferredRole === "ghost") this.setRole(client.sessionId, "ghost");

      this.autoDispose = true;
    }

    override onDrop(client: Client) {
      const player = this.state.players.get(client.sessionId);
      if (player) player.connected = false;
      this.letGo(client.sessionId);
      this.fights.stopHelp(client.sessionId);
      // onLeave follows when nobody comes back in time.
      this.allowReconnection(client, RECONNECT_WINDOW_SECONDS);
    }

    override onReconnect(client: Client) {
      const player = this.state.players.get(client.sessionId);
      if (player) player.connected = true;
    }

    override onLeave(client: Client) {
      this.letGo(client.sessionId);
      this.fights.forget(client.sessionId);
      this.parts.drop(client.sessionId);
      this.seats.delete(client.sessionId);
      this.state.players.delete(client.sessionId);
      this.checkEnd();
    }

    override onDispose() {
      this.movement.dispose();
      this.sight.dispose();
    }

    /** Somebody is gone in the middle of what they were doing. */
    private letGo(sessionId: string) {
      this.searches.quit(sessionId, true, performance.now());
      this.repairs.quit(sessionId, true, performance.now());
    }

    private simulate(dt: number) {
      const now = performance.now();
      this.searches.update(now);
      this.repairs.update(now);
      this.tricks.update(now);
      this.movement.lockOnly(this.state.lockedDoor);
      this.movement.standOnly(this.state.racks);
      for (const [sessionId, seat] of this.seats) {
        const player = this.state.players.get(sessionId);
        if (!player) continue;
        const { budget } = seat;
        player.sees = player.role === "ghost" && this.fights.sees(player, seat.view);
        const inputs = this.inputs.get(sessionId);
        const others = inTheWayOf(this.state, player);
        const stays = isHeld(this.state, player) || isBusy(player);
        budget.startTick();
        while (inputs.size > 0 && budget.trySpend()) {
          const input = inputs.next();
          if (!input) break;
          this.movement.step(player, stays ? STAY : input, dt, others, gaitOf(player));
          if (player.life === "up") player.yaw = input.yaw;
          seat.view = input.view;
          player.crouched = !stays && input.crouch && player.role === "survivor";
        }
      }
      this.fights.update(now);
      if (this.state.phase === "playing") this.state.secondsLeft = Math.max(0, Math.ceil((this.endsAt - now) / 1000));
      this.checkEnd();
    }

    /** Begins a match. If nobody wants to be the ghost, chance decides. */
    private start() {
      const players = [...this.state.players].filter(([, { connected }]) => connected);
      if (this.state.phase !== "waiting" || players.length < LEAST_PLAYERS) return;
      if (![...this.state.players.values()].some(({ role }) => role === "ghost")) {
        this.setRole(players[Math.floor(Math.random() * players.length)]![0], "ghost");
      }
      this.settle();
      // Everybody is taken to another place now. At any other time, a rack could come down on somebody.
      this.repairs.place();
      const { survivorSpawns, ghostSpawn } = IT_BUILDING.data;
      let next = 0;
      for (const player of this.state.players.values()) {
        move(player, toVec3(player.role === "ghost" ? ghostSpawn : survivorSpawns[next++]!));
      }
      this.state.phase = "intro";
      this.state.secondsLeft = MATCH_TIME_LIMIT_SECONDS;
      this.opening = this.clock.setTimeout(() => {
        this.state.phase = "playing";
        this.endsAt = performance.now() + MATCH_TIME_LIMIT_SECONDS * 1000;
      }, INTRO_MS);
    }

    /** A match needs a ghost, somebody who can still be saved, and time. */
    private checkEnd() {
      if (this.state.phase === "waiting") return;
      const players = [...this.state.players.values()];
      if (!players.some(({ role }) => role === "ghost")) this.end("ghost-left");
      else if (!players.some(({ role, life }) => role === "survivor" && life === "up")) this.end("all-dead");
      else if (this.state.secondsLeft === 0) this.end("time-up");
    }

    /** Everybody can walk around again, until the next match. */
    private end(reason: MatchEnd) {
      this.opening?.clear();
      this.state.phase = "waiting";
      this.settle();
      this.broadcast(ServerMessage.MatchOver, reason);
    }

    /** Puts building and people back to how they were at first. */
    private settle() {
      this.searches.reset();
      this.repairs.reset();
      this.parts.reset();
      this.tricks.reset();
      this.fights.reset();
    }

    /** There is one ghost slot and the first to claim it keeps it. */
    private setRole(sessionId: string, role: Role) {
      const player = this.state.players.get(sessionId);
      if (!player || this.state.phase !== "waiting") return;
      const ghostTaken = [...this.state.players.values()].some(
        (other) => other !== player && other.role === "ghost",
      );
      if (role === "ghost" && ghostTaken) return;
      player.role = role;
      player.health = FULL_HEALTH[role];
      if (role !== "ghost") return;
      this.searches.stop(sessionId);
      this.repairs.stop(sessionId);
      this.parts.drop(sessionId);
    }
  };
}

/** Whether nothing in this world is between two points. */
function isFree(world: MovementWorld, from: Vec3, to: Vec3): boolean {
  const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const far = Math.hypot(x, y, z);
  return far < 0.01 || world.raycast(from, { x: x / far, y: y / far, z: z / far }, far) >= far;
}

function clampAxis(value: number): number {
  return Number.isFinite(value)
    ? Math.max(-MOVE_AXIS_SCALE, Math.min(MOVE_AXIS_SCALE, value))
    : 0;
}
