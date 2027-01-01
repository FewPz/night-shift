import {
  COMMAND_GAIN,
  CommandRun,
  drawCommand,
  drawPause,
  isCommandKey,
  lossOf,
  PLUG_MS,
  RACKS_NEEDED,
  RACKS_PER_MATCH,
  REPAIR_MS,
  type RepairCommand,
  repairPace,
  SPOIL_LOSS,
} from "@night-shift/shared";
import { hasRoom, IT_BUILDING, placesAtRack, type RackSpot, STOREYS, storeyOf } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { canSpoil, isBusy, isHeld, isPlaceFree, type MatchState, missingPart, type PlayerState, type RackSpark, RackState, runningRacks } from "@night-shift/shared/net";
import { believedTime, isAt, MOST_DELAY_MS } from "./trust";

/** A repair does not go on before somebody has been there for so long. A command that is due comes then, and going away all the time gains nothing. */
const SETTLE_MS = 1000;

/** Every place for a rack, and where people can work there. */
const RACKS = new Map(IT_BUILDING.data.racks.map((spot) => [spot.id, placesAtRack(spot)]));

/** What was done at a rack by everybody who repaired it. It stays when they go away. */
interface Work {
  /** Milliseconds. */
  done: number;
  /** Milliseconds of work until the next command, for whoever has each of its places. */
  next: number[];
}

interface Repair {
  rackId: string;
  place: number;
  player: PlayerState;
  rack: RackState;
  work: Work;
  /** Arrows instead of letters. */
  easy: boolean;
  /** Until when the work was counted. */
  counted: number;
  /** For how many milliseconds they have held the part that goes in now. */
  plugs: number;
  /** The command that runs now, and when it was sent. */
  command?: { run: CommandRun; since: number };
}

interface Surroundings {
  /** Asks a player to type something. */
  command(sessionId: string, command: RepairCommand): void;
  /** Lets everybody hear that a command was missed, or some of a repair undone. */
  spark(spark: RackSpark): void;
  /** Whether a player fits there. */
  isClear(feet: Vec3): boolean;
  /** The ghost stands still at a rack. `spoiled` is called afterwards, unless something came in between. */
  begin(sessionId: string, what: "spoils", now: number): void;
  /** Somebody has done something that is worth a score, see `SCORES`. */
  earn(sessionId: string, deed: "plugs" | "spoils"): void;
  /** Somebody has brought a repair so many milliseconds further, or back if they are below 0. */
  worked(sessionId: string, rackId: string, milliseconds: number): void;
}

/** Everybody who works on a rack. `now` is always in milliseconds. */
export class Repairs {
  private readonly all = new Map<string, Repair>();
  private readonly works = new Map<string, Work>();
  /** The rack at which the ghost was last. */
  private spoils = "";

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
    private readonly random: () => number = Math.random,
  ) {
    this.place();
  }

  /** Racks stand at other places, for a new match. Every storey has one before any of them gets another. */
  place(): void {
    const chosen: RackSpot[] = [];
    while (chosen.length < RACKS_PER_MATCH) {
      const free = IT_BUILDING.data.racks.filter((spot) => canJoin(spot, chosen));
      chosen.push(free[Math.floor(this.random() * free.length)]!);
    }
    const { racks } = this.state;
    for (const id of RACKS.keys()) {
      if (!chosen.some((spot) => spot.id === id)) racks.delete(id);
      else if (!racks.has(id)) racks.set(id, new RackState());
    }
    this.reset();
  }

  /** `wish` comes from a client and can be anything. */
  begin(sessionId: string, wish: unknown, now: number): void {
    const { rack: rackId, place, easy } = (wish ?? {}) as { rack?: unknown; place?: unknown; easy?: unknown };
    if (typeof rackId !== "string" || typeof place !== "number") return;
    const spot = RACKS.get(rackId)?.[place];
    const player = this.state.players.get(sessionId);
    if (!spot || player?.role !== "survivor" || isHeld(this.state, player) || isBusy(player) || !isAt(player, spot) || !hasRoom(this.around, spot)) return;
    const rack = this.state.racks.get(rackId);
    if (!rack || rack.needs === "nothing" || missingPart(rack, player) || runningRacks(this.state) >= RACKS_NEEDED || !isPlaceFree(this.state, rackId, place, sessionId)) return;
    [player.repairing, player.place] = [rackId, place];
    const counted = rack.needs === "repair" ? now + SETTLE_MS : now;
    this.all.set(sessionId, { rackId, place, player, rack, work: this.works.get(rackId)!, easy: easy === true, counted, plugs: 0 });
  }

  /** `press` comes from a client and can be anything. */
  press(sessionId: string, press: unknown, now: number): void {
    const repair = this.all.get(sessionId);
    const { key, at } = (press ?? {}) as { key?: unknown; at?: unknown };
    if (!repair?.command || !isCommandKey(key) || typeof at !== "number" || !Number.isFinite(at)) return;
    const { run, since } = repair.command;
    if (run.press(key, believedTime(at, now - since)) === "miss") this.miss(sessionId, repair);
    if (!run.done) return;
    repair.command = undefined;
    if (run.fast) this.work(sessionId, repair, COMMAND_GAIN * REPAIR_MS);
  }

  /**
   * Somebody does not want to go on, or is gone. With a command on their screen that is as good as a miss. `typing` says
   * whether there was one, and "no" is only believed for as long as a command can be on its way to them.
   */
  quit(sessionId: string, typing: boolean, now: number): void {
    const repair = this.all.get(sessionId);
    if (repair?.command && (typing || now - repair.command.since > MOST_DELAY_MS)) this.miss(sessionId, repair);
    else this.stop(sessionId);
  }

  /** The ghost begins to undo some of a repair. `rackId` comes from a client and can be anything. */
  spoil(sessionId: string, rackId: unknown, now: number): void {
    const ghost = this.state.players.get(sessionId);
    if (typeof rackId !== "string" || ghost?.role !== "ghost" || isHeld(this.state, ghost) || isBusy(ghost) || ghost.stun > 0 || ghost.wipes) return;
    if (!canSpoil(this.state, rackId) || !RACKS.get(rackId)?.some((spot) => isAt(ghost, spot) && hasRoom(this.around, spot))) return;
    this.spoils = rackId;
    this.around.begin(sessionId, "spoils", now);
  }

  /** The ghost was there for long enough. If somebody works there by now it was too late. */
  spoiled(sessionId: string): void {
    const { spoils: rackId } = this;
    const [rack, work] = [this.state.racks.get(rackId), this.works.get(rackId)];
    if (!rack || !work || !canSpoil(this.state, rackId)) return;
    this.count({ rack, work }, -SPOIL_LOSS * REPAIR_MS);
    this.around.earn(sessionId, "spoils");
    rack.spoiled = true;
    this.around.spark({ rack: rackId, by: sessionId });
  }

  /** Lets go of a rack, and nobody hears it. */
  stop(sessionId: string): void {
    this.all.delete(sessionId);
    const player = this.state.players.get(sessionId);
    if (player) player.repairing = "";
  }

  /** All racks are down again, where they are. */
  reset(): void {
    for (const sessionId of [...this.all.keys()]) this.stop(sessionId);
    for (const [id, rack] of this.state.racks) {
      rack.needs = "usb";
      rack.done = 0;
      rack.spoiled = false;
      this.works.set(id, { done: 0, next: RACKS.get(id)!.map(() => drawPause(this.random)) });
    }
  }

  /** Called on every tick. */
  update(now: number): void {
    for (const [sessionId, repair] of this.all) {
      const passed = Math.max(0, now - repair.counted);
      repair.counted += passed;
      const { rack, player, command } = repair;
      if (missingPart(rack, player) || rack.needs === "nothing" || runningRacks(this.state) >= RACKS_NEEDED) this.stop(sessionId);
      else if (command?.run.isLate(now - command.since - MOST_DELAY_MS)) this.miss(sessionId, repair);
      else if (rack.needs === "repair") this.goOn(sessionId, repair, passed, now);
      else {
        repair.plugs += passed;
        if (repair.plugs < PLUG_MS[rack.needs]) continue;
        // On the next tick they go on with what it needs then, or let go if they do not have that.
        player[rack.needs] = false;
        this.around.earn(sessionId, "plugs");
        rack.needs = rack.needs === "usb" ? "lan" : "repair";
        repair.plugs = 0;
      }
    }
  }

  private goOn(sessionId: string, repair: Repair, passed: number, now: number): void {
    const { rack, work, place, easy } = repair;
    this.work(sessionId, repair, passed * repairPace(repair.player.perk));
    if (passed > 0) rack.spoiled = false;
    // A command that is on the screen has to be finished as well.
    if (repair.command) return;
    if (work.done >= REPAIR_MS) {
      rack.needs = "nothing";
      rack.done = 100;
      return this.stop(sessionId);
    }
    work.next[place]! -= passed;
    if (work.next[place]! > 0) return;
    work.next[place] = drawPause(this.random);
    const command = drawCommand(runningRacks(this.state), easy, this.random);
    repair.command = { run: new CommandRun(command), since: now };
    this.around.command(sessionId, command);
  }

  /** Sparks fly, which can be heard, and they have to let go. Whoever else is there goes on. */
  private miss(sessionId: string, repair: Repair): void {
    this.work(sessionId, repair, -lossOf(repair.player.perk) * REPAIR_MS);
    this.around.spark({ rack: repair.rackId, by: sessionId });
    this.stop(sessionId);
  }

  /** What somebody does themselves. Nobody can do more than is left, or lose more than there is. */
  private work(sessionId: string, repair: Repair, milliseconds: number): void {
    const before = Math.min(REPAIR_MS, repair.work.done);
    this.count(repair, milliseconds);
    this.around.worked(sessionId, repair.rackId, Math.min(REPAIR_MS, repair.work.done) - before);
  }

  private count({ rack, work }: Pick<Repair, "rack" | "work">, milliseconds: number): void {
    work.done = Math.max(0, work.done + milliseconds);
    rack.done = Math.min(99, Math.floor((work.done / REPAIR_MS) * 100));
  }
}

/** Whether a rack can stand there together with those that were chosen already. */
const canJoin = (spot: RackSpot, chosen: readonly RackSpot[]): boolean => {
  const besides = ({ at }: RackSpot) => chosen.filter((other) => storeyOf(other.at[1]) === storeyOf(at[1])).length;
  return !chosen.includes(spot) && besides(spot) === Math.floor(chosen.length / STOREYS);
};
