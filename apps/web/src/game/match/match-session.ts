import { Callbacks } from "@colyseus/schema";
import { CloseCode, type InputHandle } from "@colyseus/sdk";
import { Predict, type Reconciler } from "@colyseus/sdk/predict";
import { ATTACK, canReach, type Doing, GRIP, isWeapon, type Item, type Life, type Look, type Part, type Perk, type Pin, type Chosen, type RackNeed, type RepairCommand, type Role, type SearchCheck, type Thrown, type Trick, WEAPONS } from "@night-shift/shared";
import { type Gate, IT_BUILDING, type Screen, type Standing, yawOf } from "@night-shift/shared/map";
import { MovementWorld, seekSpeed, type Vec3 } from "@night-shift/shared/movement";
import {
  type AttackWish,
  type CableThrow,
  canUse,
  carrierOf,
  ClientMessage,
  firesFor,
  gaitOf,
  inTheWayOf,
  isClosetFree,
  isFinale,
  isHeld,
  isOpenTo,
  isGateFree,
  isPlaceFree,
  isScreenFree,
  type ItemUse,
  type MatchResult,
  type MatchState,
  missingPart,
  MoveInput,
  type Phase,
  type PinWish,
  type PlayerState,
  PREDICTED_FIELDS,
  type RackSpark,
  type RackState,
  type RepairPress,
  type RepairWish,
  type SearchPress,
  ServerMessage,
  type TrickPause,
  type TrickWish,
  type UseWish,
} from "@night-shift/shared/net";
import { saveReconnectionToken } from "../../lib/storage";
import type { Line } from "../figure/stance";
import type { MatchConnection } from "./connect";
import type { Controls } from "./controls";

/** How far in the past other players are drawn, to always have two updates to blend. */
const INTERPOLATION_DELAY_MS = 100;
/** Jumps longer than this many metres are teleports and are not smoothed. */
const TELEPORT_DISTANCE = 3;
/** Milliseconds between two looks at how long messages need. */
const PING_MS = 2000;
const STAY = { moveX: 0, moveZ: 0, run: false };

export interface RosterEntry {
  id: string;
  name: string;
  role: Role;
  look: Look;
  /** What they are good at as a survivor. */
  perk: Chosen;
  connected: boolean;
  /** For the next match. */
  ready: boolean;
  /** How well they are connected, from 1 to 3, or 0 when they are gone. */
  signal: number;
  health: number;
  life: Life;
  /** Whom they help up or hold as the ghost, whether it kills them, and how far somebody on the floor was helped, in percent. */
  helping: string;
  kills: boolean;
  helped: number;
  /** The parts that they carry, and the item. */
  usb: boolean;
  lan: boolean;
  item: Item | "";
  /** How often they can still use it, and seconds until they can strike again. */
  left: number;
  rest: number;
  /** Whose card they carry, by their id, and whether there still is one of themselves. */
  card: string;
  hasCard: boolean;
  /** What they stand still for, and whether they are in a closet. */
  doing: Doing;
  hidden: boolean;
  /** What items have done to the ghost. */
  blurred: boolean;
  blocked: boolean;
  /** It wipes its blade, and can do nothing else with its hands. */
  wipes: boolean;
  isSelf: boolean;
}

/** `moved` means that the player opened the same room in another tab, which took the seat over. */
export type ConnectionStatus = "online" | "reconnecting" | "moved" | "ended";

/** The slow-changing part of a match: what React may render. Positions are never in here. */
export interface MatchSnapshot {
  status: ConnectionStatus;
  phase: Phase;
  /** Seconds until the match begins for which everybody is ready, or 0. */
  startsIn: number;
  roster: readonly RosterEntry[];
  /** Ids of the boxes that were opened. */
  openBoxes: ReadonlySet<string>;
  /** Ids of the racks that run again, in the order in which that happened. */
  running: readonly string[];
  /** What each rack needs next, by its id. */
  needs: ReadonlyMap<string, RackNeed>;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** What the ghost does with somebody whom it has got hold of. */
export interface Grip {
  readonly victim: string;
  /** When it got hold of them, in milliseconds. */
  readonly since: number;
  /** What it has decided. Its own page knows that first. */
  wants: "" | "kill" | "let go";
  /** When it began to kill them, or 0. */
  killsSince: number;
  /** How often it had struck until then. It cannot strike as long as it holds them. */
  readonly blows: number;
}

/** Whether somebody only watches from now on. */
export const isOut = (life: Life | undefined): boolean => life === "dead" || life === "escaped";

/** One joined match. Owns prediction and interpolation, and is driven by `update` every frame. */
export class MatchSession {
  static async create(code: string, room: MatchConnection): Promise<MatchSession> {
    return new MatchSession(code, room, await MovementWorld.create(IT_BUILDING.layout));
  }

  private readonly input: InputHandle<MoveInput>;
  private readonly predict: Predict<MatchState>;
  private self: { player: PlayerState; reconciler: Reconciler } | null = null;
  private snapshot: MatchSnapshot = { status: "online", phase: "waiting", startsIn: 0, roster: [], openBoxes: new Set(), running: [], needs: new Map() };
  /** Which way the body of the player is turned, as their own screen shows it at once. The others see it later. */
  private facing = 0;
  /** Where the player looks. */
  private view = 0;
  /** Milliseconds for a message to the server and back. */
  ping = 0;
  private readonly pings: ReturnType<typeof setInterval>;
  /** The number of the last question to the server, and of the last one that it has answered. */
  private readonly questions = { asked: 0, answered: 0 };
  private nextBlow = 0;
  /** The weapon that the player has just used, and whether the server has heard of it. Until then their own page knows better what comes of that. */
  private struck: { readonly item: Thrown; readonly heard: () => boolean } | undefined;
  private held: Grip | undefined;
  /** What survivors have pinned for each other. The ghost never hears of any. */
  pins: readonly Pin[] = [];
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
    const measure = () =>
      room.ping((ms) => {
        this.ping = ms;
        room.send(ClientMessage.Ping, ms);
      });
    this.pings = setInterval(measure, PING_MS);
    measure();
    room.onMessage(ServerMessage.Pins, (pins: readonly Pin[]) => void (this.pins = pins));
    room.onMessage(ServerMessage.Answer, (number: number) => void (this.questions.answered = number));
    // Questions get lost with the connection. The server ends everything that somebody was at when they are gone.
    const settle = () => (this.questions.answered = this.questions.asked);
    room.onDrop(() => {
      settle();
      this.publish({ status: "reconnecting" });
    });
    room.onReconnect(() => {
      settle();
      this.publish({ status: "online" });
    });
    room.onLeave((code) => {
      // Colyseus closes the older connection like this when someone else reclaims its seat.
      const moved = code === CloseCode.WITH_ERROR;
      if (!this.disposed) this.publish({ status: moved ? "moved" : "ended" });
    });
  }

  /**
   * Asks the server whether it has heard everything that was sent so far. What it returns says whether that is so, and then the
   * state is no older than that. Nobody can tell from the ping alone, because the next message may need much longer. When the
   * connection is lost there is nothing left to wait for.
   */
  readonly asks = (): (() => boolean) => {
    const { questions } = this;
    const number = ++questions.asked;
    this.room.send(ClientMessage.Ask, number);
    return () => questions.answered >= number;
  };

  get selfId(): string {
    return this.room.sessionId;
  }

  /** Advances the match by one rendered frame, which took `delta` seconds. */
  update(now: number, delta: number, controls: Controls): void {
    if (this.disposed) return;
    this.followSelf();
    this.followGrip(now);
    if (this.struck?.heard()) {
      this.struck = undefined;
      this.publish({ roster: this.readRoster() });
    }
    this.world.lockOnly(this.room.state.lockedDoor);
    this.world.standOnly(this.room.state.racks);
    const player = this.self?.player;
    controls.mayCrouch = player?.role === "survivor" && !isHeld(this.room.state, player);
    const gait = player && gaitOf(this.room.state, player);
    controls.pace = gait?.alwaysRuns ? gait.run + seekSpeed(this.seek) : undefined;
    controls.update({ x: player ? this.predict.value(player, "vx") : 0, z: player ? this.predict.value(player, "vz") : 0 }, delta);
    // Neither mouse nor keys disturb what everybody is shown before a match. The server says which way they look when it begins.
    if (this.room.state.phase !== "playing") controls.turnTo(player?.yaw ?? 0);
    // The ghost turns whomever it holds, and they get up the way they lie.
    if (player && player.life !== "up") controls.facing.yaw = player.yaw;
    this.facing = controls.facing.yaw;
    this.view = controls.yaw;
    const steps = this.tick(now);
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
    const stand = this.lineOf(id)?.stand;
    if (stand) {
      [pose.x, pose.y, pose.z] = stand.at;
      pose.yaw = yawOf(stand);
      return true;
    }
    pose.x = this.predict.value(player, "x");
    pose.y = this.predict.value(player, "y");
    pose.z = this.predict.value(player, "z");
    pose.yaw = id === this.selfId && player.life === "up" ? this.facing : this.predict.value(player, "yaw");
    return true;
  }

  /** How somebody stands in the line-up of the map, or nothing during a match. On their own screen, everybody who survives is in front. */
  lineOf(id: string): (Line & { stand: Standing }) | undefined {
    const { phase, players } = this.room.state;
    const player = players.get(id);
    if (phase !== "waiting" || !player) return undefined;
    const place = [...new Set([this.selfId, ...players.keys()])].filter((other) => players.get(other)?.role === "survivor").indexOf(id);
    const { survivors, ghost } = IT_BUILDING.data.lineUp;
    // Whoever has just become the ghost is still drawn as one of the others for a moment.
    return { place: Math.max(0, place), ready: player.ready, stand: survivors[place] ?? ghost };
  }

  setRole(role: Role): void {
    this.room.send(ClientMessage.SetRole, role);
  }

  /** For the next match. The server does not listen during one. */
  setPerk(perk: Perk): void {
    this.room.send(ClientMessage.SetPerk, perk);
  }

  setReady(ready: boolean): void {
    this.room.send(ClientMessage.Ready, ready);
  }

  /** Whom the ghost holds or kills. It is busy with them for a moment longer than they live. */
  get victim(): string {
    return this.ghost?.helping ?? "";
  }

  /** The same with everything that is known about it, as long as the ghost does not let go of them. */
  get grip(): Grip | undefined {
    return this.held?.wants === "let go" ? undefined : this.held;
  }

  /** The player is the ghost, and kills whom it holds, or lets go of them. */
  decide(wants: "kill" | "let go"): void {
    if (!this.held) return;
    this.held.wants = wants;
    if (wants === "kill") this.help(this.held.victim);
    else this.stopHelp();
  }

  private get ghost(): PlayerState | undefined {
    return [...this.room.state.players.values()].find(({ role }) => role === "ghost");
  }

  private followGrip(now: number): void {
    const { ghost } = this;
    if (!ghost?.helping) return void (this.held = undefined);
    if (this.held?.victim !== ghost.helping) this.held = { victim: ghost.helping, since: now, wants: "", killsSince: 0, blows: ghost.blows };
    if (!ghost.kills) return;
    this.held.wants = "kill";
    // The server waits for this as well.
    if (now - this.held.since >= GRIP.takes) this.held.killsSince ||= now;
  }

  /** Whom the camera follows: the player, or somebody else once the player is outside, or dead and left alone by the ghost. */
  get watched(): string {
    const { players } = this.room.state;
    if (!isOut(players.get(this.selfId)?.life) || this.victim === this.selfId) return this.selfId;
    const others = [...players.entries()].filter(([, { role, life }]) => role === "survivor" && !isOut(life));
    return (others.find(([, { life }]) => life === "up") ?? others[0])?.[0] ?? this.selfId;
  }

  /** What the ghost has done to the building. */
  get haunting(): Pick<MatchState, "darkRoom" | "lockedDoor" | "screen" | "emerges"> {
    return this.room.state;
  }

  /** Where the lifts are and what they do, by their ids. */
  get lifts(): Pick<MatchState["lifts"], "get"> {
    return this.room.state.lifts;
  }

  /** Until the match is over. */
  get secondsLeft(): number {
    return this.room.state.secondsLeft;
  }

  /** How much breath the player has left. Their own screen knows it at once. */
  get breath(): { stamina: number; breathless: boolean } {
    const player = this.self?.player;
    if (!player) return { stamina: 1, breathless: false };
    return { stamina: this.predict.value(player, "stamina"), breathless: this.predict.value(player, "slow") > 0 };
  }

  /** Blood seek of the ghost, from 0 to 1. Its own screen knows it at once. */
  get seek(): number {
    const { ghost } = this;
    return ghost ? this.predict.value(ghost, "seek") : 0;
  }

  /** Whether the player is the ghost, and sees a survivor. */
  get sees(): boolean {
    return this.self?.player.sees ?? false;
  }

  /** Enough servers run: the lights are red, and whoever pushes one of the `waysOut` open is free. */
  get finale(): boolean {
    return isFinale(this.room.state);
  }

  /** The ids of those ways out that can be opened. There are none before the finale. */
  get waysOut(): Pick<MatchState["waysOut"], "has"> {
    return this.room.state.waysOut;
  }

  /** Whether the player crouches. Their own screen knows it at once, and also when there is no room to stand up. */
  get crouches(): boolean {
    return this.self?.reconciler.state.crouched ?? false;
  }

  /** What can be seen of how somebody is. Another number of blows is a new blow. */
  bodyOf(id: string): Pick<PlayerState, "life" | "health" | "stamina" | "crouched" | "helping" | "blows" | "wipes" | "stun" | "sees" | "exposed" | "item" | "card" | "doing" | "closet" | "hidden"> | undefined {
    return this.room.state.players.get(id);
  }

  /** The ghost strikes. Returns whether it can, as far as the page knows. */
  attack(now: number): boolean {
    const player = this.self?.player;
    const { state } = this.room;
    if (player?.role !== "ghost" || now < this.nextBlow || player.wipes || player.stun > 0 || isHeld(state, player)) return false;
    this.nextBlow = now + ATTACK.pause;
    this.room.send(ClientMessage.Attack, { delay: this.lateness } satisfies AttackWish);
    return true;
  }

  /** Uses the item that the player carries. Returns which one it is if they can, as far as the page knows. */
  useItem(): Item | undefined {
    const player = this.self?.player;
    if (!player || !player.item || this.struck || !canUse(this.room.state, player)) return undefined;
    const { item } = player;
    this.room.send(ClientMessage.Use, { yaw: this.view, delay: this.lateness } satisfies UseWish);
    if (isWeapon(item)) {
      this.struck = { item, heard: this.asks() };
      this.publish({ roster: this.readRoster() });
    }
    return item;
  }

  /** Somebody uses an item. */
  onItemUsed(listener: (use: ItemUse) => void): () => void {
    return this.room.onMessage(ServerMessage.ItemUsed, listener);
  }

  /** Lays down the card that the player holds, the item, or one of the parts if they have neither. */
  drop(): void {
    this.room.send(ClientMessage.Drop);
  }

  /** What is left of those who have died and can still be brought back, by their ids. */
  get cards(): MatchState["cards"] {
    return this.room.state.cards;
  }

  /** The id of whoever carries the card of somebody, or nothing. */
  carrierOf(ownerId: string): string {
    return carrierOf(this.room.state, ownerId);
  }

  /** Picks up the card of somebody. */
  takeCard(ownerId: string): void {
    this.room.send(ClientMessage.TakeCard, ownerId);
  }

  /** Begins to bring the friend back whose card the player carries, at the screen that they stand at. */
  recover(): void {
    this.room.send(ClientMessage.Recover);
  }

  /** Whether nobody else brings a friend back at a screen. */
  isScreenFree(screen: Screen): boolean {
    return isScreenFree(this.room.state, screen, this.selfId);
  }

  /** Somebody begins to bring a friend back at the screen with this id. */
  onRecoveryBegun(listener: (screenId: string) => void): () => void {
    return this.room.onMessage(ServerMessage.RecoveryBegun, listener);
  }

  /** Begins to push the way out open that the player stands at. */
  escape(): void {
    this.room.send(ClientMessage.Escape);
  }

  /** Gets into a closet, or opens it as the ghost. */
  useCloset(id: string): void {
    this.room.send(ClientMessage.UseCloset, id);
  }

  isClosetFree(id: string): boolean {
    return isClosetFree(this.room.state, id);
  }

  /** The closet with this id makes a noise, because somebody has been in it for too long. */
  onClosetCreaked(listener: (closetId: string) => void): () => void {
    return this.room.onMessage(ServerMessage.ClosetCreaked, listener);
  }

  /** The player does not want to eat or to push any more, or wants to get out of their closet. */
  stopDoing(): void {
    this.room.send(ClientMessage.StopDoing);
  }

  useTrick(trick: Trick, screen?: string): void {
    this.room.send(ClientMessage.Trick, { trick, yaw: this.view, delay: this.lateness, ...(screen && { screen }) } satisfies TrickWish);
  }

  /** Pins what the player looks at, or takes their pin away from it. */
  pin({ x, y, z }: Vec3, yaw: number, pitch: number): void {
    this.room.send(ClientMessage.Pin, { x, y, z, yaw, pitch, delay: this.lateness } satisfies PinWish);
  }

  /** By how many milliseconds the others are late on this screen, once the server hears of it. */
  private get lateness(): number {
    return this.ping + INTERPOLATION_DELAY_MS;
  }

  /** Calls the lift that the player stands in front of, or leaves with it if it is there. */
  useLift(): void {
    this.room.send(ClientMessage.UseLift);
  }

  /** Whether the player could help somebody up who lies on the floor, or kill them as the ghost, as far as the page knows. */
  canTend(id: string): boolean {
    const { state } = this.room;
    const player = this.self?.player;
    if (!player || player.stun > 0 || player.wipes || isHeld(state, player) || state.players.get(id)?.life !== "down") return false;
    // One at a time. The server says a moment later than the player themself that they have let go.
    if ([...state.players].some(([other, { helping }]) => other !== this.selfId && helping === id)) return false;
    const [from, to] = [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: 0, yaw: 0 }];
    return this.readPose(this.selfId, from) && this.readPose(id, to) && canReach(from, to) && isOpenTo(state, this.world, { ...from, role: player.role }, to);
  }

  /** Helps somebody up who lies on the floor, or lifts and kills them as the ghost. */
  help(id: string): void {
    this.room.send(ClientMessage.Help, id);
  }

  stopHelp(): void {
    this.room.send(ClientMessage.StopHelp);
  }

  /** The id of the player whom somebody helps up, or holds as the ghost, or nothing. */
  helpedBy(id: string): string {
    return this.room.state.players.get(id)?.helping ?? "";
  }

  onTrickPause(listener: (pause: TrickPause) => void): () => void {
    return this.room.onMessage(ServerMessage.TrickPause, listener);
  }

  /** The ghost has thrown its cables. */
  onCables(listener: (flight: CableThrow) => void): () => void {
    return this.room.onMessage(ServerMessage.Cables, listener);
  }

  onMatchOver(listener: (result: MatchResult) => void): () => void {
    return this.room.onMessage(ServerMessage.MatchOver, listener);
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

  /** The racks that stand in this match, by their ids. */
  get racks(): MatchState["racks"] {
    return this.room.state.racks;
  }

  /** What a rack needs next, and how far it is repaired. */
  rack(id: string): RackState | undefined {
    return this.room.state.racks.get(id);
  }

  /** The part that the player has to bring before they can go on with a rack, or nothing. */
  missingAt(rackId: string): Part | undefined {
    const [player, rack] = [this.self?.player, this.rack(rackId)];
    return player && rack && missingPart(rack, player);
  }

  /** The id of the rack that somebody works on, or nothing. */
  rackOf(id: string): string {
    return this.room.state.players.get(id)?.repairing ?? "";
  }

  /** Which of the places at their rack or in their lift somebody has. */
  placeOf(id: string): number {
    return this.room.state.players.get(id)?.place ?? 0;
  }

  /** Whether something can be put up at a gate. */
  isGateFree(gate: Gate): boolean {
    return isGateFree(this.room.state, gate, this.selfId);
  }

  isPlaceFree(rackId: string, place: number): boolean {
    return isPlaceFree(this.room.state, rackId, place, this.selfId);
  }

  /** The parts and items that nobody carries, by their ids. Those in an open box have the id of the box. */
  get things(): MatchState["things"] {
    return this.room.state.things;
  }

  /** The cables and the walls of fire at the gates, by the ids of those. */
  get set(): Pick<MatchState, "traps" | "fires"> {
    return this.room.state;
  }

  take(thingId: string): void {
    this.room.send(ClientMessage.Take, thingId);
  }

  /** Asks to work on a rack. `easy` asks for arrows instead of letters. */
  repair(rack: string, place: number, easy: boolean): void {
    this.room.send(ClientMessage.Repair, { rack, place, easy } satisfies RepairWish);
  }

  pressAtRack(press: RepairPress): void {
    this.room.send(ClientMessage.RepairPress, press);
  }

  /** `typing` says whether a command is on the screen. */
  stopRepair(typing: boolean): void {
    this.room.send(ClientMessage.StopRepair, typing);
  }

  onRepairCommand(listener: (command: RepairCommand) => void): () => void {
    return this.room.onMessage(ServerMessage.RepairCommand, listener);
  }

  /** Somebody missed a command at a rack. */
  onRackSparked(listener: (spark: RackSpark) => void): () => void {
    return this.room.onMessage(ServerMessage.RackSparked, listener);
  }

  readonly subscribe = (onChange: () => void): (() => void) => {
    this.subscribers.add(onChange);
    return () => this.subscribers.delete(onChange);
  };

  readonly getSnapshot = (): MatchSnapshot => this.snapshot;

  /** Leaves for good and gives up the seat. */
  dispose(): void {
    this.disposed = true;
    clearInterval(this.pings);
    // After a move, the stored token belongs to the other tab.
    if (this.snapshot.status !== "moved") saveReconnectionToken(this.code, null);
    this.detachCallbacks();
    this.self?.reconciler.dispose();
    this.predict.dispose();
    void this.room.leave();
    this.world.dispose();
  }

  /** Reads what the server says. Whoever it has put somewhere else is there at once, and does not fly there through the building. */
  private tick(now: number): number {
    const self = this.self?.reconciler;
    if (!self) return this.predict.tick(now);
    const { x, y, z } = self.state;
    const steps = this.predict.tick(now);
    if (Math.hypot(self.state.x - x, self.state.y - y, self.state.z - z) > TELEPORT_DISTANCE) self.reset();
    return steps;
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
        const match = this.room.state;
        const stays = isHeld(match, player) || player.doing !== "";
        this.world.step(state, stays ? STAY : command, ctx.dt, inTheWayOf(match, player), gaitOf(match, player), firesFor(match, player));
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
        ...(["name", "role", "perk", "connected", "ready", "signal", "health", "life", "helping", "kills", "helped", "usb", "lan", "item", "left", "rest", "card", "doing", "hidden", "blurred", "blocked", "wipes"] as const).map((field) => callbacks.listen(player, field, refresh, false)),
      ]);
      refresh();
    });
    const detachRemove = callbacks.onRemove("players", (_player, id) => {
      for (const detach of perPlayer.get(id) ?? []) detach();
      perPlayer.delete(id);
      refresh();
    });
    // A red box shuts again after a while, when there is something new in it.
    const note = (id: string, percent: number) => {
      const { openBoxes } = this.snapshot;
      if ((percent === 100) === openBoxes.has(id)) return;
      this.publish({ openBoxes: new Set(percent === 100 ? [...openBoxes, id] : [...openBoxes].filter((other) => other !== id)) });
    };
    const detachMatch = callbacks.listen("phase", () => {
      // All boxes are shut again when a match begins or ends.
      const openBoxes = new Set([...this.room.state.boxes.entries()].filter(([, percent]) => percent === 100).map(([id]) => id));
      this.publish({ phase: this.room.state.phase, openBoxes });
    });
    const perRack = new Map<string, () => void>();
    const noteRack = (id: string, need?: RackNeed) => {
      const others = this.snapshot.running.filter((other) => other !== id);
      const needs = new Map(this.snapshot.needs);
      if (need) needs.set(id, need);
      else needs.delete(id);
      this.publish({ needs, running: need === "nothing" ? [...others, id] : others });
    };
    const watchRack = (rack: RackState, id: string) => {
      perRack.set(id, callbacks.listen(rack, "needs", (need: RackNeed) => noteRack(id, need)));
    };
    // They stand at other places in the next match.
    const forgetRack = (_rack: RackState, id: string) => {
      perRack.get(id)?.();
      perRack.delete(id);
      noteRack(id);
    };
    const detachBoxes = [
      detachMatch,
      callbacks.onAdd("cards", refresh, false),
      callbacks.onRemove("cards", refresh),
      callbacks.listen("startsIn", (startsIn) => this.publish({ startsIn })),
      callbacks.onAdd("racks", watchRack),
      callbacks.onRemove("racks", forgetRack),
      callbacks.onAdd("boxes", (percent, id) => note(id, percent)),
      callbacks.onChange("boxes", note),
      callbacks.onRemove("boxes", (_percent, id) => note(id, 0)),
    ];
    return () => {
      detachAdd();
      detachRemove();
      for (const detach of [...detachBoxes, ...perRack.values(), ...[...perPlayer.values()].flat()]) detach();
    };
  }

  /** What somebody carries. Only the server knows whether a blow hits, but that something was sprayed or thrown is certain. */
  private carriedBy(id: string, player: PlayerState): Pick<RosterEntry, "item" | "left" | "rest"> {
    const { item, left, rest } = player;
    const { struck } = this;
    if (id !== this.selfId || !struck || rest > 0) return { item, left, rest };
    const { rests, lasts } = WEAPONS[struck.item];
    if (lasts || item !== struck.item) return { item, left, rest: rests };
    return { item: left > 1 ? item : "", left: left - 1, rest: rests };
  }

  private readRoster(): RosterEntry[] {
    return [...this.room.state.players.entries()].map(([id, player]) => ({
      id,
      name: player.name,
      role: player.role,
      look: player.look,
      perk: player.perk,
      connected: player.connected,
      ready: player.ready,
      signal: player.connected ? player.signal : 0,
      health: player.health,
      life: player.life,
      helping: player.helping,
      kills: player.kills,
      helped: player.helped,
      usb: player.usb,
      lan: player.lan,
      ...this.carriedBy(id, player),
      card: player.card,
      hasCard: this.room.state.cards.has(id),
      doing: player.doing,
      hidden: player.hidden,
      blurred: player.blurred,
      blocked: player.blocked,
      wipes: player.wipes,
      isSelf: id === this.selfId,
    }));
  }

  private publish(change: Partial<MatchSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const notify of this.subscribers) notify();
  }
}
