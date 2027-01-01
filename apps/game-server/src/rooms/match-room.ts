import {
  COUNTDOWN_MS,
  EXITS_FOR_THE_LAST,
  EXITS_PER_MATCH,
  FULL_HEALTH,
  INTRO_MS,
  isBarrier,
  isLook,
  type Look,
  isPerk,
  isRole,
  LEAST_PLAYERS,
  type MatchEnd,
  MATCH_PLAYER_COUNT,
  MATCH_TIME_LIMIT_SECONDS,
  NO_PARTS,
  RACKS_NEEDED,
  RECONNECT_WINDOW_SECONDS,
  type Role,
  SECONDS_PER_SERVER,
  sumOf,
  SERVER_TICK_RATE,
  STATE_PATCH_RATE,
} from "@night-shift/shared";
import { exitAt, IT_BUILDING, toVec3, yawOf } from "@night-shift/shared/map";
import { MOVE_AXIS_SCALE, MovementWorld } from "@night-shift/shared/movement";
import {
  ClientMessage,
  firesFor,
  gaitOf,
  inTheWayOf,
  isBusy,
  isFinale,
  isHeld,
  isLastStand,
  JoinError,
  type JoinOptions,
  LeaveCode,
  type MatchResult,
  MatchState,
  MoveInput,
  PlayerState,
  runningRacks,
  ServerMessage,
  signalOf,
} from "@night-shift/shared/net";
import { type AuthContext, type Client, type Delayed, Room, ServerError } from "colyseus";
import type { SendMatch } from "../api";
import type { JoinGrant, JoinTokenVerifier } from "../auth/join-token";
import { Cards } from "./cards";
import { Closets } from "./closets";
import { Doings } from "./doings";
import { Fights } from "./fights";
import { Gathering } from "./gathering";
import { InTurn } from "./in-turn";
import { InputBudget } from "./input-budget";
import { Items } from "./items";
import type { Matchmaking, PublicRoom } from "./matchmaking";
import { Pins } from "./pins";
import { Repairs } from "./repairs";
import { Scores } from "./scores";
import { Searches } from "./searches";
import { drawSpawns } from "./spawns";
import { Things } from "./things";
import { move, Tricks } from "./tricks";
import { drawWaysOut } from "./ways-out";

const STAY = { moveX: 0, moveZ: 0, run: false };
/** How long a room opened by the api waits for its first player. */
const EMPTY_ROOM_LIFETIME_MS = 60_000;

interface Seat {
  playerId: string;
  budget: InputBudget;
  /** What they want as soon as they are where they were when they wanted it. */
  wishes: InTurn;
  /** Where they look, in radians. */
  view: number;
  /** Gives their place up before the time to come back is over. */
  giveUp?: () => void;
}

/** What a room is opened with. Only the game server itself can do that. */
export interface RoomOptions {
  isPublic?: boolean;
}

/** Colyseus creates rooms itself, so what they depend on is bound to a subclass here. */
export function createMatchRoom(tokens: JoinTokenVerifier, sendMatch: SendMatch, matchmaking: Matchmaking) {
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
      [ClientMessage.SetPerk]: (client: Client, perk: unknown) => {
        const player = this.state.players.get(client.sessionId);
        if (player && isPerk(perk) && this.state.phase === "waiting") player.perk = perk;
      },
      [ClientMessage.Search]: (client: Client, boxId: unknown) =>
        this.searches.begin(client.sessionId, boxId, performance.now()),
      [ClientMessage.SearchPress]: (client: Client, press: unknown) =>
        this.searches.press(client.sessionId, press, performance.now()),
      [ClientMessage.StopSearch]: (client: Client, jammed: unknown) =>
        this.searches.quit(client.sessionId, jammed === true, performance.now()),
      [ClientMessage.Take]: (client: Client, id: unknown) => this.things.take(client.sessionId, id, performance.now()),
      [ClientMessage.TakeCard]: (client: Client, ownerId: unknown) => this.cards.take(client.sessionId, ownerId),
      // They have just walked up to the screen.
      [ClientMessage.Recover]: (client: Client) =>
        this.inTurn(client.sessionId, () => !this.fights.isBeaten && this.cards.recover(client.sessionId, performance.now())),
      [ClientMessage.Drop]: (client: Client) => {
        if (!this.cards.layDown(client.sessionId)) this.things.layDown(client.sessionId);
      },
      [ClientMessage.Use]: (client: Client, wish: unknown) => {
        const { sessionId } = client;
        const { item = "" } = this.state.players.get(sessionId) ?? {};
        const use = () => this.items.use(sessionId, wish, performance.now());
        // They have just walked up to the gate.
        if (item !== "" && isBarrier(item)) this.inTurn(sessionId, use);
        else use();
      },
      [ClientMessage.Escape]: (client: Client) => this.escape(client.sessionId),
      [ClientMessage.UseCloset]: (client: Client, id: unknown) => this.closets.use(client.sessionId, id, performance.now()),
      [ClientMessage.Spoil]: (client: Client, rackId: unknown) => this.repairs.spoil(client.sessionId, rackId, performance.now()),
      [ClientMessage.StopDoing]: (client: Client) => {
        // Whoever comes out of a closet, a lift or a screen is out when they are out.
        const { sessionId } = client;
        const { doing } = this.state.players.get(sessionId) ?? {};
        if (!this.closets.leave(sessionId, performance.now()) && doing !== "leaves" && doing !== "alights" && doing !== "returns") this.stopDoing(sessionId);
      },
      [ClientMessage.Repair]: (client: Client, wish: unknown) =>
        this.repairs.begin(client.sessionId, wish, performance.now()),
      [ClientMessage.RepairPress]: (client: Client, press: unknown) =>
        this.repairs.press(client.sessionId, press, performance.now()),
      [ClientMessage.StopRepair]: (client: Client, typing: unknown) =>
        this.repairs.quit(client.sessionId, typing === true, performance.now()),
      [ClientMessage.Ready]: (client: Client, ready: unknown) => {
        const player = this.state.players.get(client.sessionId);
        if (player && this.state.phase === "waiting") player.ready = ready === true;
      },
      [ClientMessage.Arrived]: (client: Client) => this.gathering.arrive(client.sessionId, performance.now()),
      [ClientMessage.Attack]: (client: Client, wish: unknown) =>
        this.fights.attack(client.sessionId, (wish as { delay?: unknown } | null)?.delay, performance.now()),
      [ClientMessage.UseLift]: (client: Client) => this.tricks.useLift(client.sessionId, performance.now()),
      [ClientMessage.Trick]: (client: Client, wish: unknown) =>
        this.tricks.use(client.sessionId, wish, performance.now()),
      // Friends see it at once, also if steps of whoever pins still wait: it says where their camera is.
      [ClientMessage.Pin]: (client: Client, wish: unknown) => this.pins.press(client.sessionId, wish, performance.now()),
      [ClientMessage.Ping]: (client: Client, ping: unknown) => {
        const player = this.state.players.get(client.sessionId);
        if (player && typeof ping === "number") player.signal = signalOf(ping);
      },
      [ClientMessage.Ask]: (client: Client, number: unknown) => {
        if (typeof number !== "number") return;
        this.inTurn(client.sessionId, () => client.send(ServerMessage.Answer, number, { afterNextPatch: true }));
      },
    };

    private readonly seats = new Map<string, Seat>();
    private readonly scores = new Scores(this.state);
    private readonly searches = new Searches(this.state, {
      check: (sessionId, check) => this.clients.getById(sessionId)?.send(ServerMessage.SearchCheck, check),
      slam: (boxId) => this.broadcast(ServerMessage.BoxSlammed, boxId),
      open: (boxId, sessionId) => {
        this.things.show(boxId);
        this.scores.earn(sessionId, "opens");
      },
      found: (sessionId, boxId) => this.things.take(sessionId, boxId, performance.now()),
    });
    private readonly things = new Things(this.state, (boxId) => this.searches.shut(boxId));
    private readonly repairs = new Repairs(this.state, {
      command: (sessionId, command) => this.clients.getById(sessionId)?.send(ServerMessage.RepairCommand, command),
      spark: (spark) => this.broadcast(ServerMessage.RackSparked, spark),
      isClear: (feet) => this.movement.isClear(feet),
      begin: (sessionId, what, now) => this.doings.begin(sessionId, what, now),
      earn: (sessionId, deed) => this.scores.earn(sessionId, deed),
      worked: (sessionId, rackId, milliseconds) => this.scores.worked(sessionId, rackId, milliseconds),
    });
    private readonly fights = new Fights(this.state, {
      isOpen: (from, to) => this.movement.isOpen(from, to),
      isVisible: (from, to) => this.sight.isOpen(from, to),
      interrupt: (sessionId) => {
        this.searches.stop(sessionId);
        this.repairs.stop(sessionId);
        this.stopDoing(sessionId);
        if (this.state.players.get(sessionId)?.health === 0) this.cards.drop(sessionId);
      },
      bury: (sessionId) => {
        this.lastDead = this.state.players.get(sessionId)?.look;
        this.things.drop(sessionId);
        this.cards.leave(sessionId);
      },
      earn: (sessionId, deed) => this.scores.earn(sessionId, deed),
    });
    private readonly items = new Items(this.state, {
      show: (use) => this.broadcast(ServerMessage.ItemUsed, use),
      strike: (sessionId, weapon, yaw, delay, now) => {
        // There is nothing to win from a ghost that falls already.
        const counts = !this.fights.isBeaten;
        const hit = this.fights.strike(sessionId, weapon, yaw, delay, now);
        if (hit && counts) this.scores.struck(sessionId, now);
        return hit;
      },
      hurt: (damage, stuns, now) => this.fights.hurtGhost(damage, stuns, now),
      begin: (sessionId, what, now) => this.doings.begin(sessionId, what, now),
      earn: (sessionId, deed) => this.scores.earn(sessionId, deed),
    });
    private readonly doings = new Doings(this.state, (sessionId, what) => {
      if (what === "eats") return this.items.feed(sessionId);
      if (what === "ties" || what === "lights") return this.items.putUp(sessionId, what === "ties" ? "trap" : "firewall", performance.now());
      if (what === "boards" || what === "alights" || what === "returns") return;
      if (what === "spoils") return this.repairs.spoiled(sessionId);
      if (what === "recovers") return this.cards.recovered(sessionId, performance.now());
      if (what !== "escapes") return this.closets.done(sessionId, what, performance.now());
      const player = this.state.players.get(sessionId)!;
      player.life = "escaped";
      this.scores.earn(sessionId, "escapes");
      this.lastOut = player.look;
      this.things.drop(sessionId);
      this.cards.drop(sessionId);
    });
    private readonly cards = new Cards(this.state, {
      begin: (sessionId, what, now, ms) => this.doings.begin(sessionId, what, now, ms),
      tell: (screenId) => this.broadcast(ServerMessage.RecoveryBegun, screenId),
      isOpen: (from, to) => this.movement.isOpen(from, to),
      earn: (sessionId, deed) => this.scores.earn(sessionId, deed),
    });
    private readonly closets = new Closets(this.state, {
      begin: (sessionId, what, now) => this.doings.begin(sessionId, what, now),
      pullOut: (ghostId, sessionId, now) => {
        this.scores.earn(ghostId, "pullOuts");
        this.fights.pullOut(ghostId, sessionId, now);
      },
      creak: (closetId) => this.broadcast(ServerMessage.ClosetCreaked, closetId),
    });
    private readonly tricks = new Tricks(this.state, {
      tell: (sessionId, pause) => this.clients.getById(sessionId)?.send(ServerMessage.TrickPause, pause),
      catch: (ghost, yaw, delay, now) => this.fights.catch(ghost, yaw, delay, now),
      show: (flight) => this.broadcast(ServerMessage.Cables, flight),
      isClear: (feet) => this.movement.isClear(feet),
      isOpen: (from, to) => this.movement.isOpen(from, to),
      begin: (sessionId, what, now) => this.doings.begin(sessionId, what, now),
      stop: (sessionId) => this.stopDoing(sessionId),
      hits: (deed) => this.scores.ghostEarns(deed),
    });
    private readonly pins = new Pins(this.state, {
      tell: (pins) => {
        for (const client of this.clients) if (this.state.players.get(client.sessionId)?.role === "survivor") client.send(ServerMessage.Pins, pins);
      },
      ghostSeen: (delay, now) => this.fights.ghostSeen(delay, now),
      waysOut: () => this.waysOut,
      solidIn: (from, way, far) => this.movement.raycast(from, way, far),
      opaqueIn: (from, way, far) => this.sight.raycast(from, way, far),
    });
    private movement!: MovementWorld;
    /** Only what nobody can look through. */
    private sight!: MovementWorld;
    /** When the match begins for which everybody is ready, in milliseconds, or 0 as long as somebody is not. */
    private startsAt = 0;
    private readonly gathering = new Gathering();
    /** How strangers find this room, if they can. */
    private listing: PublicRoom | undefined;
    /** Ends the intro. */
    private opening: Delayed | undefined;
    /** The ids of those ways out that can be opened. */
    private readonly waysOut = new Set<string>();
    /** When the time of the match is up if no server comes back, in milliseconds. */
    private endsAt = 0;
    /** Everybody who is in the match, and not only watching. Whoever has left stays in it, as they were then. */
    private readonly cast = new Map<string, PlayerState>();
    /** Their player ids. The seats lose whoever leaves. */
    private playerIds = new Map<string, string>();
    /** When the match began, in milliseconds since the epoch. */
    private beganAt = 0;
    /** What whoever got out last wears, and whoever the ghost has killed last. Those who only left the room are not shown. */
    private lastOut: Look | undefined;
    private lastDead: Look | undefined;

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

    override async onCreate({ isPublic = false }: RoomOptions = {}) {
      [this.movement, this.sight] = await Promise.all([MovementWorld.create(IT_BUILDING.layout), MovementWorld.create(IT_BUILDING.opaque)]);
      this.setFixedTimestep(({ dt }) => this.simulate(dt), SERVER_TICK_RATE);
      this.clock.setTimeout(() => {
        this.autoDispose = true;
      }, EMPTY_ROOM_LIFETIME_MS);
      if (!isPublic) return;
      this.state.isPublic = true;
      this.listing = {
        id: this.roomId,
        isOpen: () => this.state.phase === "waiting",
        players: () => [...this.seats.values()].map(({ playerId }) => playerId),
      };
      matchmaking.add(this.listing);
    }

    override onJoin(client: Client, options: JoinOptions | undefined, grant: JoinGrant) {
      if (grant.roomId !== this.roomId || !tokens.consume(grant)) {
        throw new ServerError(JoinError.InvalidToken, "invalid join token");
      }
      const seats = [...this.seats.values()];
      if (seats.some((seat) => seat.playerId === grant.playerId)) {
        throw new ServerError(JoinError.AlreadyInRoom, "player is already in this room");
      }
      // Nobody watches strangers, and nobody takes a place that is kept for somebody else.
      if (this.listing && !matchmaking.admit(this.listing, grant.playerId)) {
        throw new ServerError(JoinError.NoPlace, "no place in this room");
      }

      this.seats.set(client.sessionId, {
        playerId: grant.playerId,
        budget: new InputBudget(),
        wishes: new InTurn(),
        view: 0,
      });
      const player = new PlayerState();
      player.name = grant.name;
      if (isLook(options?.look)) player.look = options.look;
      if (isPerk(options?.perk)) player.perk = options.perk;
      // Only so that there is a floor under them. Nobody goes anywhere before a match, which takes them somewhere else.
      move(player, toVec3(IT_BUILDING.data.spawns[0]!.at));
      this.state.players.set(client.sessionId, player);
      this.gathering.expect(client.sessionId, performance.now());
      // Whoever comes too late watches until the match is over.
      if (this.state.phase !== "waiting") Object.assign(player, { life: "dead", health: 0 });
      else if (options?.preferredRole === "ghost") this.setRole(client.sessionId, "ghost");

      this.autoDispose = true;
    }

    override onDrop(client: Client) {
      const seat = this.seats.get(client.sessionId);
      // Their place is not theirs any more, or never was. onLeave follows at once.
      if (!seat) return;
      const player = this.state.players.get(client.sessionId);
      if (player) player.connected = false;
      this.letGo(client.sessionId);
      seat.wishes.forget();
      // onLeave follows when nobody comes back in time.
      const back = this.allowReconnection(client, RECONNECT_WINDOW_SECONDS);
      seat.giveUp = () => back.reject(false);
    }

    override onReconnect(client: Client) {
      const player = this.state.players.get(client.sessionId);
      if (player) player.connected = true;
      // They may have missed it, and some of the pins.
      if (this.state.lastStand) this.tellWaysOut(client);
      if (player?.role === "survivor") client.send(ServerMessage.Pins, this.pins.all);
    }

    override onLeave(client: Pick<Client, "sessionId">) {
      this.letGo(client.sessionId);
      this.fights.forget(client.sessionId);
      this.things.drop(client.sessionId);
      this.cards.forget(client.sessionId);
      this.pins.forget(client.sessionId);
      this.seats.delete(client.sessionId);
      this.gathering.forget(client.sessionId);
      // Nobody can be saved who is not there any more.
      const player = this.cast.get(client.sessionId);
      if (player?.role === "survivor" && player.life === "up" && !this.fights.isBeaten) this.scores.ghostEarns("kills");
      if (player && player.life !== "escaped") player.life = "dead";
      this.state.players.delete(client.sessionId);
      this.checkEnd();
    }

    /** Everybody is about to be thrown out. That is nobody's fault, so the match is cancelled before they count as dead. */
    override onBeforeShutdown() {
      if (this.state.phase !== "waiting") this.end("ghost-left");
      super.onBeforeShutdown();
    }

    override onDispose() {
      if (this.listing) matchmaking.remove(this.listing);
      this.movement.dispose();
      this.sight.dispose();
    }

    /** Somebody is gone in the middle of what they were doing. */
    private letGo(sessionId: string) {
      this.searches.quit(sessionId, true, performance.now());
      this.repairs.quit(sessionId, true, performance.now());
      this.stopDoing(sessionId);
    }

    /** Does something as soon as the player is where they were when they wanted it. Whoever does not move anyway is there already. */
    private inTurn(sessionId: string, does: () => void) {
      const [seat, player] = [this.seats.get(sessionId), this.state.players.get(sessionId)];
      if (!seat || !player) return;
      const inputs = this.inputs.get(sessionId);
      const stays = isHeld(this.state, player) || isBusy(player);
      seat.wishes.add(inputs.consumedCount, stays ? 0 : inputs.size, does);
    }

    private stopDoing(sessionId: string) {
      this.doings.stop(sessionId);
      this.closets.stop(sessionId);
    }

    /** Somebody at a way out begins to push it open. */
    private escape(sessionId: string) {
      const player = this.state.players.get(sessionId);
      if (player?.role !== "survivor" || this.fights.isBeaten || isHeld(this.state, player) || isBusy(player)) return;
      const exit = exitAt(IT_BUILDING.data, player);
      if (exit && this.waysOut.has(exit.id)) this.doings.begin(sessionId, "escapes", performance.now());
    }

    /** Unchains the ways out, all of them in the finale, and some for the last survivor of several. */
    private openWaysOut() {
      const { state, waysOut } = this;
      const isAlone = isLastStand(state) && !this.fights.isBeaten && [...this.cast.values()].filter(({ role }) => role === "survivor").length > 1;
      const most = isFinale(state) ? EXITS_PER_MATCH : isAlone ? EXITS_FOR_THE_LAST : 0;
      if (waysOut.size >= most) return;
      for (const id of drawWaysOut(most - waysOut.size, [...waysOut])) waysOut.add(id);
      if (isFinale(state)) for (const id of waysOut) state.waysOut.set(id, true);
      else {
        state.lastStand = true;
        for (const client of this.clients) this.tellWaysOut(client);
      }
    }

    /** Tells a survivor which ways out are open for the last one of them. The ghost only knows that there are some. */
    private tellWaysOut(client: Client) {
      if (this.state.players.get(client.sessionId)?.role === "survivor") client.send(ServerMessage.WaysOut, [...this.waysOut]);
    }

    /** Finds out whom the ghost sees. */
    private look(now: number) {
      const players = [...this.state.players];
      const [id, ghost] = players.find(([, { role }]) => role === "ghost") ?? [];
      const seen = id && ghost ? this.fights.seenBy(ghost, this.seats.get(id)?.view ?? ghost.yaw) : [];
      for (const [, player] of players) {
        player.sees = player === ghost && seen.length > 0;
        player.chased = seen.includes(player);
      }
      this.scores.update(seen, now);
    }

    private simulate(dt: number) {
      const now = performance.now();
      if (this.state.phase === "waiting") this.countDown(now);
      this.searches.update(now);
      this.repairs.update(now);
      this.tricks.update(now);
      this.things.update(now);
      this.cards.update(now);
      this.doings.update(now);
      this.closets.update(now);
      this.openWaysOut();
      this.pins.update(now);
      this.movement.lockOnly(this.state.lockedDoor);
      this.movement.standOnly(this.state.racks);
      this.look(now);
      for (const [sessionId, seat] of this.seats) {
        const player = this.state.players.get(sessionId);
        if (!player) continue;
        const { budget, wishes } = seat;
        const inputs = this.inputs.get(sessionId);
        const others = inTheWayOf(this.state, player);
        budget.startTick(now);
        wishes.goOn(inputs.consumedCount, inputs.size);
        while (inputs.size > 0 && budget.trySpend()) {
          const input = inputs.next();
          if (!input) break;
          const stays = isHeld(this.state, player) || isBusy(player);
          this.movement.step(player, stays ? STAY : input, dt, others, gaitOf(this.state, player), firesFor(this.state, player));
          if (player.life === "up" && this.state.phase === "playing") player.yaw = input.yaw;
          seat.view = input.view;
          wishes.goOn(inputs.consumedCount, inputs.size);
        }
      }
      this.fights.update(now);
      this.items.update(now);
      const more = Math.min(runningRacks(this.state), RACKS_NEEDED) * SECONDS_PER_SERVER;
      if (this.state.phase === "playing") this.state.secondsLeft = Math.max(0, Math.ceil((this.endsAt - now) / 1000) + more);
      this.checkEnd();
    }

    /** Begins a match a few seconds after the last one is ready. Whoever comes, or is not ready after all, stops that. */
    private countDown(now: number) {
      const players = [...this.state.players].filter(([, { connected }]) => connected);
      if (this.state.isPublic) {
        const { left, begins, late } = this.gathering.update([...this.state.players], now);
        this.state.startsIn = left;
        for (const sessionId of late) this.sendHome(sessionId);
        if (begins) this.start(players.map(([sessionId]) => sessionId));
        return;
      }
      const isReady = players.length >= LEAST_PLAYERS && players.every(([, { ready }]) => ready);
      this.startsAt = isReady ? this.startsAt || now + COUNTDOWN_MS : 0;
      this.state.startsIn = isReady ? Math.max(0, Math.ceil((this.startsAt - now) / 1000)) : 0;
      if (isReady && now >= this.startsAt) this.start(players.map(([sessionId]) => sessionId));
    }

    /** The match does not wait for them any more. They are gone at once, however long their connection takes to close. */
    private sendHome(sessionId: string) {
      const isHere = this.state.players.get(sessionId)?.connected;
      const giveUp = this.seats.get(sessionId)?.giveUp;
      this.onLeave({ sessionId });
      if (isHere) this.clients.getById(sessionId)?.leave(LeaveCode.NotReady);
      else giveUp?.();
    }

    /** Begins a match. If nobody wants to be the ghost, chance decides who of those who are there it is. */
    private start(present: readonly string[]) {
      if (![...this.state.players.values()].some(({ role }) => role === "ghost")) {
        this.setRole(present[Math.floor(Math.random() * present.length)]!, "ghost");
      }
      this.startsAt = 0;
      this.settle();
      // Everybody is taken to another place now. At any other time, a rack could come down on somebody.
      this.repairs.place();
      this.cast.clear();
      for (const [sessionId, player] of this.state.players) this.cast.set(sessionId, player);
      this.playerIds = new Map([...this.seats].map(([sessionId, { playerId }]) => [sessionId, playerId]));
      this.beganAt = Date.now();
      this.lastOut = this.lastDead = undefined;
      const [lair, ...places] = drawSpawns(this.state.players.size - 1);
      for (const player of this.state.players.values()) {
        const place = player.role === "ghost" ? lair : places.pop()!;
        player.ready = false;
        player.yaw = yawOf(place);
        move(player, toVec3(place.at));
      }
      this.state.phase = "intro";
      this.state.secondsLeft = MATCH_TIME_LIMIT_SECONDS;
      this.opening = this.clock.setTimeout(() => {
        this.state.phase = "playing";
        this.endsAt = performance.now() + MATCH_TIME_LIMIT_SECONDS * 1000;
      }, INTRO_MS);
    }

    /** A match needs a ghost, somebody who is still alive, and time. Once the ghost is beaten nothing changes that, not even when it leaves. */
    private checkEnd() {
      if (this.state.phase === "waiting") return;
      const players = [...this.state.players.values()];
      const ghost = players.find(({ role }) => role === "ghost");
      if (this.fights.isBeaten) {
        if (!ghost || this.fights.hasFallen(performance.now())) this.end("ghost-beaten");
      } else if (!ghost) this.end("ghost-left");
      else if (players.some(({ role, life }) => role === "survivor" && life === "up")) {
        if (this.state.secondsLeft === 0) this.end("time-up");
      } else if (!isBusy(ghost)) {
        // Everybody has seen the last one die.
        this.end([...this.cast.values()].some(({ life }) => life === "escaped") ? "escaped" : "all-dead");
      }
    }

    /** Everybody is back in the line-up, until the next match. */
    private end(end: MatchEnd) {
      this.opening?.clear();
      const isCounted = end !== "ghost-left";
      const players = [...this.cast].map(([id, player]) => {
        const { name, role, life } = player;
        if (end === "ghost-beaten" && role === "survivor" && life === "up") this.scores.earn(id, "wins");
        const parts = isCounted ? this.scores.partsOf(id, player) : NO_PARTS;
        return { id, name, role, life, parts, score: sumOf(parts) };
      });
      const record = players.map(({ id, role, life, parts, score }) => ({
        playerId: this.playerIds.get(id)!, role, life, parts, score, ...(role === "ghost" && { kills: isCounted ? this.scores.killsOf(id) : 0 }),
      }));
      this.cast.clear();
      this.state.phase = "waiting";
      // Their pages show how it ended first.
      for (const sessionId of this.seats.keys()) this.gathering.expect(sessionId, performance.now());
      this.settle();
      this.broadcast(ServerMessage.MatchOver, { end, players, last: end === "escaped" ? this.lastOut : end === "all-dead" ? this.lastDead : undefined } satisfies MatchResult);
      void sendMatch({
        matchId: crypto.randomUUID(),
        end,
        beganAt: this.beganAt,
        endedAt: Date.now(),
        players: record,
      });
    }

    /** Puts building and people back to how they were at first. */
    private settle() {
      this.scores.reset();
      this.searches.reset();
      this.repairs.reset();
      this.doings.reset();
      this.closets.reset();
      this.state.waysOut.clear();
      this.waysOut.clear();
      if (this.state.lastStand) for (const client of this.clients) this.tellWaysOut(client);
      this.state.lastStand = false;
      this.things.reset();
      this.cards.reset();
      this.pins.reset();
      this.items.reset();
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
    }
  };
}

function clampAxis(value: number): number {
  return Number.isFinite(value)
    ? Math.max(-MOVE_AXIS_SCALE, Math.min(MOVE_AXIS_SCALE, value))
    : 0;
}
