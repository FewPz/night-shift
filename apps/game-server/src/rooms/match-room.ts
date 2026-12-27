import {
  isLook,
  isRole,
  MATCH_PLAYER_COUNT,
  RECONNECT_WINDOW_SECONDS,
  type Role,
  SERVER_TICK_RATE,
  STATE_PATCH_RATE,
} from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { MOVE_AXIS_SCALE, MovementWorld } from "@night-shift/shared/movement";
import {
  ClientMessage,
  JoinError,
  type JoinOptions,
  MatchState,
  MoveInput,
  PlayerState,
  ServerMessage,
} from "@night-shift/shared/net";
import { type AuthContext, type Client, Room, ServerError } from "colyseus";
import type { JoinGrant, JoinTokenVerifier } from "../auth/join-token";
import { InputBudget } from "./input-budget";
import { Searches } from "./searches";

const STAY = { moveX: 0, moveZ: 0, run: false };
/** How long a room opened by the api waits for its first player. */
const EMPTY_ROOM_LIFETIME_MS = 60_000;

interface Seat {
  playerId: string;
  spawnIndex: number;
  budget: InputBudget;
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
    };

    private readonly seats = new Map<string, Seat>();
    private readonly searches = new Searches(this.state, {
      check: (sessionId, check) => this.clients.getById(sessionId)?.send(ServerMessage.SearchCheck, check),
      slam: (boxId) => this.broadcast(ServerMessage.BoxSlammed, boxId),
    });
    private movement!: MovementWorld;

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
      this.movement = await MovementWorld.create(IT_BUILDING.layout);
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
      });
      const player = new PlayerState();
      player.name = grant.name;
      if (isLook(options?.look)) player.look = options.look;
      player.x = spawn.x;
      player.y = spawn.y;
      player.z = spawn.z;
      this.state.players.set(client.sessionId, player);
      if (options?.preferredRole === "ghost") this.setRole(client.sessionId, "ghost");

      this.autoDispose = true;
    }

    override onDrop(client: Client) {
      const player = this.state.players.get(client.sessionId);
      if (player) player.connected = false;
      this.searches.quit(client.sessionId, true, performance.now());
      // onLeave follows when nobody comes back in time.
      this.allowReconnection(client, RECONNECT_WINDOW_SECONDS);
    }

    override onReconnect(client: Client) {
      const player = this.state.players.get(client.sessionId);
      if (player) player.connected = true;
    }

    override onLeave(client: Client) {
      this.searches.quit(client.sessionId, true, performance.now());
      this.seats.delete(client.sessionId);
      this.state.players.delete(client.sessionId);
    }

    override onDispose() {
      this.movement.dispose();
    }

    private simulate(dt: number) {
      this.searches.update(performance.now());
      for (const [sessionId, { budget }] of this.seats) {
        const player = this.state.players.get(sessionId);
        if (!player) continue;
        const inputs = this.inputs.get(sessionId);
        const others = [...this.state.players.values()].filter((other) => other !== player);
        budget.startTick();
        while (inputs.size > 0 && budget.trySpend()) {
          const input = inputs.next();
          if (!input) break;
          this.movement.step(player, player.searching ? STAY : input, dt, others);
          player.yaw = input.yaw;
        }
      }
    }

    /** There is one ghost slot and the first to claim it keeps it. */
    private setRole(sessionId: string, role: Role) {
      const player = this.state.players.get(sessionId);
      if (!player) return;
      const ghostTaken = [...this.state.players.values()].some(
        (other) => other !== player && other.role === "ghost",
      );
      if (role === "ghost" && ghostTaken) return;
      player.role = role;
      if (role === "ghost") this.searches.stop(sessionId);
    }
  };
}

function clampAxis(value: number): number {
  return Number.isFinite(value)
    ? Math.max(-MOVE_AXIS_SCALE, Math.min(MOVE_AXIS_SCALE, value))
    : 0;
}
