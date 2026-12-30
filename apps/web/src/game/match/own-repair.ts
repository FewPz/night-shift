import { COMMAND_MS, CommandRun, LOOK_AT_MS, type RepairCommand } from "@night-shift/shared";
import { hasRoom, IT_BUILDING, placesAtRack, type WorkPlace } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import type { RackSpark } from "@night-shift/shared/net";
import type { Controls } from "./controls";
import { Errand } from "./errand";
import type { MatchSession, Pose } from "./match-session";

/** Milliseconds for which the card still shows a command that was missed, and one that was typed. After a miss nobody can begin again for as long. */
const [MISS_SHOWN, DONE_SHOWN] = [1300, 700];
/** For so many milliseconds after a command, letters that somebody still types do nothing else. */
const STILL_TYPES = 700;

/** What the card with a command shows. */
export interface CommandShown {
  text: string;
  /** Which keys are covered now. */
  covered: readonly number[];
  typed: number;
  /** The share of the time that is left. */
  left: number;
  end: "" | "typed" | "fast" | "missed";
}

const ARROW_KEYS: Readonly<Record<string, string>> = {
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", KeyW: "↑", KeyS: "↓", KeyA: "←", KeyD: "→",
};

type Key = Pick<KeyboardEvent, "key" | "code"> & { repeat?: boolean };

/** What a key means for this command. The letters of another alphabet count as those that are printed beside them. */
export function commandKey({ key, code }: Key, { text }: Pick<RepairCommand, "text">): string | undefined {
  if (text[0]! > "z") return ARROW_KEYS[code];
  const letter = key.toLowerCase();
  return /^[a-z]$/.test(letter) ? letter : /^Key[A-Z]$/.test(code) ? code[3]!.toLowerCase() : undefined;
}

/**
 * What the player does at a rack, from the press of a key until they let go of it: they walk up to it, plug in what they
 * have, and repair it. Whoever misses a command lets go at once. The server decides about everything. This shows at once
 * what it is going to say.
 */
export class OwnRepair {
  /** The rack that they work on or walk up to, or nothing, and which of the places at it they have. */
  rack = "";
  place = 0;
  /** The places at every rack that nothing stands in. */
  private readonly places: ReadonlyMap<string, readonly (WorkPlace & { place: number })[]>;
  private errand: Errand | undefined;
  private command: { run: CommandRun; began: number } | undefined;
  /** The end of the last command, for as long as the card shows it. */
  private last: { until: number; shown: CommandShown } | undefined;
  /** When the last command was over. */
  private typedAt = Number.NEGATIVE_INFINITY;
  /** The rack that sparked, until the server says the same. */
  private sparked = "";
  /** When they may begin again after a miss. */
  private freeAt = 0;

  constructor(
    private readonly session: MatchSession,
    /** Whether they want arrows instead of letters. */
    private readonly isEasy: () => boolean,
    /** A command was missed at the rack with this id. */
    private readonly onSpark: (rackId: string) => void,
  ) {
    const open = (at: WorkPlace) => hasRoom(session.world, at);
    this.places = new Map(IT_BUILDING.data.racks.map((spot) => [spot.id, placesAtRack(spot).map((at, place) => ({ ...at, place })).filter(open)]));
  }

  /** They stand at it. */
  get works(): boolean {
    return this.errand?.there ?? false;
  }

  /** Whether they could begin with a rack now. */
  mayBegin(now: number): boolean {
    return !this.rack && now >= this.freeAt;
  }

  /** How many people can repair a rack at the same time. */
  seatsAt(rackId: string): number {
    return this.places.get(rackId)?.length ?? 0;
  }

  /** The place at a rack for somebody who comes from there: at its keys, or else the nearest one that nobody has. */
  seatFor(rackId: string, { x, z }: Vec3): (WorkPlace & { place: number }) | undefined {
    const far = (at: WorkPlace & { place: number }) => at.place && Math.hypot(at.x - x, at.z - z);
    return this.places.get(rackId)?.filter(({ place }) => this.session.isPlaceFree(rackId, place)).sort((a, b) => far(a) - far(b))[0];
  }

  begin(rackId: string, from: Vec3, now: number): void {
    const seat = this.mayBegin(now) && this.seatFor(rackId, from);
    if (!seat) return;
    [this.rack, this.place] = [rackId, seat.place];
    this.errand = new Errand(seat, (seat.turn * Math.PI) / 180, now, this.session.asks);
    this.last = undefined;
  }

  /** Called in every frame, with where the player is, after everything else that lets go of them. */
  update(now: number, pose: Pose, controls: Controls): void {
    const went = this.errand?.update(now, pose, controls, this.session.rackOf(this.session.selfId) === this.rack);
    if (went === "arrives") this.session.repair(this.rack, this.place, this.isEasy());
    if (went === "over") return this.end(now);
    if (this.command?.run.isLate(now - this.command.began)) this.miss(now);
  }

  /** The server has drawn a command. */
  ask(command: RepairCommand, now: number): void {
    if (this.works) this.command = { run: new CommandRun(command), began: now };
  }

  /** Any key was pressed. Returns whether it belonged to a command, and must not do anything else. */
  press(event: Key, now: number): boolean {
    const { command } = this;
    if (!command) {
      // Whoever has missed runs, and does not wait for that.
      const isTyped = /^(Key[A-Z]|Arrow.+)$/.test(event.code) && (this.works || !(event.code in ARROW_KEYS));
      return isTyped && now - this.typedAt < STILL_TYPES;
    }
    const key = commandKey(event, command.run.command);
    if (key === undefined) return false;
    // One that somebody still holds is no answer.
    if (event.repeat) return true;
    const at = now - command.began;
    const result = command.run.press(key, at);
    if (result === "nothing") return true;
    this.session.pressAtRack({ key, at });
    if (result === "miss") this.miss(now);
    else if (command.run.done) {
      this.last = { until: now + DONE_SHOWN, shown: shownOf(command, now) };
      this.command = undefined;
      this.typedAt = now;
    }
    return true;
  }

  /** They do not want to go on. During a command that is a miss. Returns false when there was nothing to stop. */
  stop(now: number): boolean {
    if (!this.rack) return false;
    if (this.command) this.miss(now);
    else this.end(now);
    return true;
  }

  /** The server says that a rack sparks. Returns whether they did that themselves, which the screen has shown by then. */
  hear({ rack, by }: RackSpark, now: number): boolean {
    if (by !== this.session.selfId) return false;
    if (this.rack === rack) this.miss(now);
    if (this.sparked !== rack) return false;
    this.sparked = "";
    return true;
  }

  /** What the card shows, if it is there. */
  card(now: number): CommandShown | undefined {
    if (this.command) return shownOf(this.command, now);
    return this.last && now < this.last.until ? this.last.shown : undefined;
  }

  /** A command was missed. They let go at once. */
  private miss(now: number): void {
    const { command, rack, last } = this;
    // On a slow connection the page can take something for a hit, and the server not.
    const shown = command ? shownOf(command, now) : last?.shown;
    if (shown) this.last = { until: now + MISS_SHOWN, shown: { ...shown, covered: [], end: "missed" } };
    this.sparked = rack;
    this.freeAt = now + MISS_SHOWN;
    this.onSpark(rack);
    this.end(now);
  }

  /** Whoever was at a rack tells the server that they are not any more. It could hold them there otherwise. */
  private end(now: number): void {
    if (this.works) this.session.stopRepair(this.command !== undefined);
    if (this.command) this.typedAt = now;
    this.errand = this.command = undefined;
    [this.rack, this.place] = ["", 0];
  }
}

function shownOf({ run, began }: { run: CommandRun; began: number }, now: number): CommandShown {
  const { command: { text, hidden }, typed, done, fast } = run;
  const passed = now - began;
  return {
    text,
    covered: passed < LOOK_AT_MS ? [] : hidden.filter((place) => place >= typed),
    typed,
    left: Math.max(0, 1 - passed / COMMAND_MS),
    end: fast ? "fast" : done ? "typed" : "",
  };
}
