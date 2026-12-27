import { Callbacks } from "@colyseus/schema";
import { CloseCode, type InputHandle } from "@colyseus/sdk";
import { Predict, type Reconciler } from "@colyseus/sdk/predict";
import type { Look, Role, SearchCheck } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { MovementWorld } from "@night-shift/shared/movement";
import {
  ClientMessage,
  type MatchState,
  MoveInput,
  type PlayerState,
  PREDICTED_FIELDS,
  type SearchPress,
  ServerMessage,
} from "@night-shift/shared/net";
import { saveReconnectionToken } from "../../lib/storage";
import type { MatchConnection } from "./connect";
import type { Controls } from "./controls";

/** How far in the past other players are drawn, to always have two updates to blend. */
const INTERPOLATION_DELAY_MS = 100;
/** Jumps longer than this many metres are teleports and are not smoothed. */
const TELEPORT_DISTANCE = 3;

export interface RosterEntry {
  id: string;
  name: string;
  role: Role;
  look: Look;
  connected: boolean;
  isSelf: boolean;
}

/** `moved` means that the player opened the same room in another tab, which took the seat over. */
export type ConnectionStatus = "online" | "reconnecting" | "moved" | "ended";

/** The slow-changing part of a match: what React may render. Positions are never in here. */
export interface MatchSnapshot {
  status: ConnectionStatus;
  roster: readonly RosterEntry[];
  /** Ids of the boxes that were opened. */
  openBoxes: ReadonlySet<string>;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** One joined match. Owns prediction and interpolation, and is driven by `update` every frame. */
export class MatchSession {
  static async create(code: string, room: MatchConnection): Promise<MatchSession> {
    return new MatchSession(code, room, await MovementWorld.create(IT_BUILDING.layout));
  }

  private readonly input: InputHandle<MoveInput>;
  private readonly predict: Predict<MatchState>;
  private self: { player: PlayerState; reconciler: Reconciler } | null = null;
  private snapshot: MatchSnapshot = { status: "online", roster: [], openBoxes: new Set() };
  /** Which way the body of the player is turned, as their own screen shows it at once. The others see it later. */
  private facing = 0;
  private readonly subscribers = new Set<() => void>();
  private readonly detachCallbacks: () => void;
  private disposed = false;

  private constructor(
    readonly code: string,
    private readonly room: MatchConnection,
    readonly world: MovementWorld,
  ) {
    this.input = room.input<MoveInput>({ type: MoveInput });
    this.predict = Predict.get(room, { mode: "lerp", delay: INTERPOLATION_DELAY_MS });
    this.predict.attachAll("players", {
      x: { snap: TELEPORT_DISTANCE },
      y: { snap: TELEPORT_DISTANCE },
      z: { snap: TELEPORT_DISTANCE },
      yaw: { angle: true },
    });
    this.detachCallbacks = this.watchState();
    room.onDrop(() => this.publish({ status: "reconnecting" }));
    room.onReconnect(() => this.publish({ status: "online" }));
    room.onLeave((code) => {
      // Colyseus closes the older connection like this when someone else reclaims its seat.
      const moved = code === CloseCode.WITH_ERROR;
      if (!this.disposed) this.publish({ status: moved ? "moved" : "ended" });
    });
  }

  get selfId(): string {
    return this.room.sessionId;
  }

  /** Advances the match by one rendered frame, which took `delta` seconds. */
  update(now: number, delta: number, controls: Controls): void {
    if (this.disposed) return;
    this.followSelf();
    const player = this.self?.player;
    controls.update({ x: player ? this.predict.value(player, "vx") : 0, z: player ? this.predict.value(player, "vz") : 0 }, delta);
    this.facing = controls.facing.yaw;
    const steps = this.predict.tick(now);
    for (let i = 0; i < steps; i++) {
      controls.write(this.input.data);
      // The reconciler watches the handle and predicts each input as it is sent.
      this.input.send();
    }
  }

  /** Writes where a player should be drawn this frame. Returns false once they have left. */
  readPose(id: string, pose: Pose): boolean {
    const player = this.room.state.players.get(id);
    if (this.disposed || !player) return false;
    pose.x = this.predict.value(player, "x");
    pose.y = this.predict.value(player, "y");
    pose.z = this.predict.value(player, "z");
    pose.yaw = id === this.selfId ? this.facing : this.predict.value(player, "yaw");
    return true;
  }

  setRole(role: Role): void {
    this.room.send(ClientMessage.SetRole, role);
  }

  /** The id of the box that somebody kneels at, or nothing. */
  boxOf(id: string): string {
    return this.room.state.players.get(id)?.searching ?? "";
  }

  /** How far a box is open, from 0 to 1. */
  openedShare(boxId: string): number {
    return (this.room.state.boxes.get(boxId) ?? 0) / 100;
  }

  /** Asks to search a box. */
  search(boxId: string): void {
    this.room.send(ClientMessage.Search, boxId);
  }

  pressAtBox(press: SearchPress): void {
    this.room.send(ClientMessage.SearchPress, press);
  }

  /** `jammed` says whether a check is on the screen. */
  stopSearch(jammed: boolean): void {
    this.room.send(ClientMessage.StopSearch, jammed);
  }

  onSearchCheck(listener: (check: SearchCheck) => void): () => void {
    return this.room.onMessage(ServerMessage.SearchCheck, listener);
  }

  /** Somebody's hands slipped off the lid of the box with this id. */
  onBoxSlammed(listener: (boxId: string) => void): () => void {
    return this.room.onMessage(ServerMessage.BoxSlammed, listener);
  }

  readonly subscribe = (onChange: () => void): (() => void) => {
    this.subscribers.add(onChange);
    return () => this.subscribers.delete(onChange);
  };

  readonly getSnapshot = (): MatchSnapshot => this.snapshot;

  /** Leaves for good and gives up the seat. */
  dispose(): void {
    this.disposed = true;
    // After a move, the stored token belongs to the other tab.
    if (this.snapshot.status !== "moved") saveReconnectionToken(this.code, null);
    this.detachCallbacks();
    this.self?.reconciler.dispose();
    this.predict.dispose();
    void this.room.leave();
    this.world.dispose();
  }

  /** Reconnecting may replace the state objects, so prediction follows the current one. */
  private followSelf(): void {
    const player = this.room.state.players.get(this.selfId);
    if (!player || player === this.self?.player) return;
    this.self?.reconciler.dispose();
    const reconciler = this.predict.reconciler(player, {
      input: this.input,
      fields: PREDICTED_FIELDS,
      step: (ctx, state, command) => {
        const others = [...this.room.state.players.values()].filter((other) => other !== player);
        this.world.step(state, command, ctx.dt, others);
      },
    });
    this.self = { player, reconciler };
  }

  private watchState(): () => void {
    const callbacks = Callbacks.get(this.room);
    const refresh = () => this.publish({ roster: this.readRoster() });
    const perPlayer = new Map<string, (() => void)[]>();
    const detachAdd = callbacks.onAdd("players", (player, id) => {
      perPlayer.set(id, [
        callbacks.listen(player, "name", refresh, false),
        callbacks.listen(player, "role", refresh, false),
        callbacks.listen(player, "connected", refresh, false),
      ]);
      refresh();
    });
    const detachRemove = callbacks.onRemove("players", (_player, id) => {
      for (const detach of perPlayer.get(id) ?? []) detach();
      perPlayer.delete(id);
      refresh();
    });
    const note = (id: string, percent: number) => {
      const { openBoxes } = this.snapshot;
      if (percent === 100 && !openBoxes.has(id)) this.publish({ openBoxes: new Set([...openBoxes, id]) });
    };
    const detachBoxes = [
      callbacks.onAdd("boxes", (percent, id) => note(id, percent)),
      callbacks.onChange("boxes", note),
    ];
    return () => {
      detachAdd();
      detachRemove();
      for (const detach of [...detachBoxes, ...[...perPlayer.values()].flat()]) detach();
    };
  }

  private readRoster(): RosterEntry[] {
    return [...this.room.state.players.entries()].map(([id, player]) => ({
      id,
      name: player.name,
      role: player.role,
      look: player.look,
      connected: player.connected,
      isSelf: id === this.selfId,
    }));
  }

  private publish(change: Partial<MatchSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const notify of this.subscribers) notify();
  }
}
