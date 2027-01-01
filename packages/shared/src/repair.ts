// How a server is brought back. A rack needs a USB drive, then a LAN cable, and then somebody who repairs it for a while.
// Drives and cables come out of the equipment boxes. During the repair a command appears from time to time, and has to be
// typed before its time is up. Whoever is very fast gets further. A wrong key, or a command that was not finished, throws
// the repair back, and the ghost hears it. Up to three people can repair a rack together. Each of them gets commands of their
// own, and what they do adds up. Commands get harder with every rack that runs. The server draws them and judges every key.
// The page follows the same rules, to show at once what the server is going to say. Every number is a first guess.

/** What gets plugged into a rack, in this order. Everybody can carry one of each. */
export const PARTS = ["usb", "lan"] as const;
export type Part = (typeof PARTS)[number];
/** What a rack needs next. One that needs `nothing` runs. */
export type RackNeed = Part | "repair" | "nothing";

/** So many racks stand in the building, at other places in every match, and so many of them have to run. */
export const [RACKS_PER_MATCH, RACKS_NEEDED] = [4, 3];
/** Milliseconds for plugging in a part, and for the repair after that when one person does it alone. */
export const PLUG_MS: Readonly<Record<Part, number>> = { usb: 2000, lan: 3000 };
export const REPAIR_MS = 60_000;

/** How far away somebody can pick something up, in metres, and how much higher or lower it may lie. */
const TAKING = { reach: 1.3, height: 1 };

/** Milliseconds for typing a command. */
export const COMMAND_MS = 3000;
/** Milliseconds of work until the next command: at least so many, and at most. */
const PAUSE_MS = [6000, 10_000] as const;
/** The share of the repair that a very fast command brings, and that a missed one costs. */
export const [COMMAND_GAIN, COMMAND_LOSS] = [0.05, 0.1];
/** The share of the repair that the ghost undoes at a rack where nobody is. It can do so again once somebody has gone on there. */
export const SPOIL_LOSS = 0.15;
/** A command is very fast within so many milliseconds, and so many more for each of its keys. */
const FAST_MS = { begins: 700, key: 200 };
/** Milliseconds for which everything can be seen, before the hidden keys of a command are covered. */
export const LOOK_AT_MS = 900;
/** Nobody can have read a command so soon. Whatever else they press then was meant for something else. */
const UNREAD_MS = 350;
/** The same key again so shortly after it was right is a finger that slipped. */
const SLIP_MS = 220;

/** The keys of the easy mode. */
export const ARROWS = ["↑", "↓", "←", "→"] as const;
/** What is typed when so many racks run already. The later ones are longer. */
const WORDS = [
  ["ssh", "top", "cat", "dig", "ping", "sudo", "kill", "grep", "curl", "nano", "echo", "exit", "wget", "boot", "sync", "bash", "host", "diff"],
  ["mount", "chmod", "rsync", "reboot", "docker", "whoami", "update", "deploy", "backup", "kernel", "apache", "restart", "install", "upgrade", "netstat", "crontab", "restore", "service"],
  ["mount", "shell", "patch", "proxy", "cache", "login", "reboot", "server", "backup", "router", "kernel", "docker", "python", "socket", "domain", "rescue", "access", "deploy"],
] as const;
/** How many arrows there are instead: at least, and at most. */
const ARROW_COUNTS = [[3, 4], [5, 6], [5, 5]] as const;
/** How many keys of a command are covered. */
const HIDDEN = [0, 0, 2] as const;

export interface RepairCommand {
  /** Letters from a to z, or arrows. Every one of them is a key. */
  text: string;
  /** Which keys are covered after `LOOK_AT_MS`, counted from 0 on. */
  hidden: number[];
}

export function isCommandKey(value: unknown): value is string {
  return typeof value === "string" && /^[a-z↑↓←→]$/.test(value);
}

interface Place {
  x: number;
  y: number;
  z: number;
}

export function canTake(player: Place, thing: Place): boolean {
  return Math.hypot(thing.x - player.x, thing.z - player.z) < TAKING.reach && Math.abs(thing.y - player.y) < TAKING.height;
}

/** `running` is how many racks run already, and `random` returns numbers from 0 to 1. */
export function drawCommand(running: number, easy: boolean, random: () => number): RepairCommand {
  const level = Math.min(running, WORDS.length - 1);
  const pick = <T>(from: readonly T[]): T => from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
  const [least, most] = ARROW_COUNTS[level]!;
  const count = least + Math.min(most - least, Math.floor(random() * (most - least + 1)));
  const text = easy ? Array.from({ length: count }, () => pick(ARROWS)).join("") : pick(WORDS[level]!);
  // The first key always stays, so that nobody stands there without any idea.
  const places = Array.from({ length: text.length - 1 }, (_, i) => i + 1);
  const hidden = Array.from({ length: HIDDEN[level]! }, () => {
    const place = pick(places);
    places.splice(places.indexOf(place), 1);
    return place;
  });
  return { text, hidden: hidden.sort((a, b) => a - b) };
}

/** After how many milliseconds of work the next command comes. */
export function drawPause(random: () => number): number {
  const [least, most] = PAUSE_MS;
  return least + (most - least) * random();
}

/** Somebody's way through one command. All times are milliseconds since it appeared. */
export class CommandRun {
  /** How many of its keys were pressed. */
  typed = 0;
  /** When the last of them was. */
  private last = Number.NEGATIVE_INFINITY;

  constructor(readonly command: RepairCommand) {}

  get done(): boolean {
    return this.typed >= this.command.text.length;
  }

  /** It is done, and that was very fast. */
  get fast(): boolean {
    return this.done && this.last <= FAST_MS.begins + FAST_MS.key * this.command.text.length;
  }

  press(key: string, ms: number): "hit" | "miss" | "nothing" {
    const { text } = this.command;
    if (this.done) return "nothing";
    if (this.isLate(ms)) return "miss";
    if (key !== text[this.typed]) {
      const slipped = key === text[this.typed - 1] && ms - this.last < SLIP_MS;
      return slipped || ms < UNREAD_MS ? "nothing" : "miss";
    }
    this.typed++;
    this.last = ms;
    return "hit";
  }

  /** Whether the time is up. */
  isLate(ms: number): boolean {
    return !this.done && ms > COMMAND_MS;
  }
}
