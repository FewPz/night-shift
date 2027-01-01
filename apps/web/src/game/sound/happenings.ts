import { GRIP, type Life } from "@night-shift/shared";
import { IT_BUILDING, screenAt, SCREENS, toVec3 } from "@night-shift/shared/map";
import type { MatchResult, Phase } from "@night-shift/shared/net";
import { MathUtils, Vector3 } from "three";
import { DOOR, SPEED } from "../figure/palms";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import { SHUTS_MS } from "../match/riding";
import type { Mixer } from "./mixer";

type Session = Pick<MatchSession, "bodyOf" | "readPose" | "breath" | "haunting" | "lifts" | "things" | "set" | "racks" | "waysOut" | "victim" | "secondsLeft">;
type Spot = { x: number; y: number; z: number };

const vectorOf = ({ x, y, z }: Spot) => new Vector3(x, y, z);
const { data, layout } = IT_BUILDING;
const BOXES: ReadonlySet<string> = new Set(data.boxes.map(({ id }) => id));
/** The keys of a rack are so high, in metres. */
const KEYS_AT = 1.1;
const RACKS = new Map(data.racks.map(({ id, at: [x, y, z] }) => [id, new Vector3(x, y + KEYS_AT, z)]));
const DOORS = new Map((layout.doors ?? []).map(({ id, box }) => [id, vectorOf(box.center)]));
const SCREENS_AT = new Map(SCREENS.map(({ id, middle, place }) => [id, { screen: vectorOf(middle), floor: vectorOf(place) }]));
/** Under the ceiling, where the lamps are. */
const ROOMS = new Map(data.rooms.map(({ id, x, y, z }) => [id, new Vector3((x[0] + x[1]) / 2, y + 2.6, (z[0] + z[1]) / 2)]));
const WAYS_OUT = new Map(data.exits.map(({ id, at }) => [id, vectorOf(toVec3(at)).setY(at[1] + 1.2)]));
export const EXITS = [...WAYS_OUT.values()];
/** Both doors of every lift, and the middle of its shaft. */
const LIFTS = data.lifts.map(({ id, stops }) => {
  const doors = stops.map(({ at }) => vectorOf(toVec3(at)).setY(at[1] + 1.2)) as [Vector3, Vector3];
  return { id, doors, shaft: doors[0].clone().lerp(doors[1], 0.5) };
});

/** Whoever was away for so many seconds does not hear what has happened meanwhile. */
const AWAY = 1;
/** The head of somebody who stands, crouches or lies, in metres above the floor. */
const HEAD = { up: 1.5, crouched: 1.05, down: 0.35 };
/** Somebody is out of breath below the first share of it, until they have the second one again. */
const [TIRED, RESTED] = [0.2, 0.45];
/** Seconds between two breaths of somebody who is out of breath and of the ghost. */
const [PANTS, BREATHES] = [[1.1, 1.35], [3.4, 6.5]] as const;
/** Seconds between two times that the ghost hums or moans while it sees nobody, that it cries out when it sees somebody, and that somebody on the floor groans. */
const [SINGS, CRIES, GROANS] = [[17, 32], [20, 28], [5.5, 9]] as const;
/** The last seconds of a match that everybody hears go by. */
const HURRIES = 30;
/** Seconds after a server has started from which on it hums. */
const HUMS = 2.6;
/** Metres from a cable within which the ghost is, if it has broken that. */
const BREAKS = 2.5;

interface Body {
  feet: Vector3;
  mouth: Vector3;
  tired: boolean;
}

/**
 * Hears what has happened in the match since the last picture, from what the server says. What somebody does with their hands
 * and feet tells of itself, see `cue`.
 */
export class Happenings {
  /** What everything was the last time. */
  private readonly last = new Map<string, unknown>();
  private readonly due = new Map<string, number>();
  private readonly bodies = new Map<string, Body>();
  private readonly lying: Record<"things" | "traps" | "fires", ReadonlyMap<string, Vector3>> = { things: new Map(), traps: new Map(), fires: new Map() };
  private readonly pose: Pose = { x: 0, y: 0, z: 0, yaw: 0 };
  private ghost: Body | undefined;
  private now = Number.NEGATIVE_INFINITY;
  /** What the clock of the scene says, which all bodies follow. */
  private clock = 0;
  /** Nothing is new for whoever has just come in, and everything is put back when a match begins or ends. */
  private isFresh = true;
  /** When that was, in seconds. */
  putBackAt = Number.NEGATIVE_INFINITY;

  /** `isPushed` tells whether the part that somebody plugs into a rack is in, as the picture shows it. */
  constructor(
    private readonly session: Session,
    private readonly isPushed: (rack: string) => boolean,
  ) {}

  /** Called for every picture. `now` and the `clock` of the scene are in seconds. */
  hear(mixer: Pick<Mixer, "play" | "hold">, roster: readonly RosterEntry[], phase: Phase, now: number, clock: number): void {
    this.isFresh = now - this.now > AWAY;
    [this.now, this.clock] = [now, clock];
    if (this.was("phase", phase) !== undefined) {
      [this.isFresh, this.putBackAt] = [true, now];
      if (phase === "playing") mixer.play("boom", { strength: 0.6 });
    }
    const left = this.session.secondsLeft;
    if (this.was("seconds left", left) !== undefined && phase === "playing" && left > 0 && left <= HURRIES) mixer.play("hurries", { strength: MathUtils.mapLinear(left, HURRIES, 0, 0.4, 1) });
    for (const player of roster) {
      if (this.was(`${player.id} is ready`, player.ready) === false) mixer.play("ready");
      this.hearBody(mixer, player);
    }
    this.hearThings(mixer);
    this.hearTricks(mixer);
    this.hearServers(mixer);
  }

  /** The match is over. The server puts everybody back at the same moment, so that only its result tells of the last breath and the last way out. */
  end(mixer: Pick<Mixer, "play">, roster: readonly RosterEntry[], { players }: MatchResult): void {
    this.isFresh = false;
    for (const { id, life } of players) {
      const player = roster.find((one) => one.id === id);
      if (player?.role === "survivor" && this.bodies.has(id)) this.hearLife(mixer, id, voiceOf(player), life, false);
    }
  }

  private hearBody(mixer: Pick<Mixer, "play" | "hold">, player: RosterEntry): void {
    const { session, pose } = this;
    const { id, role, isSelf } = player;
    const state = session.bodyOf(id);
    if (!state || !session.readPose(id, pose)) return;
    let body = this.bodies.get(id);
    if (!body) this.bodies.set(id, (body = { feet: new Vector3(), mouth: new Vector3(), tired: false }));
    const { feet, mouth } = body;
    const { life, health, crouched, helping, doing, stun } = state;
    // Whatever comes out of a mouth goes where its owner goes.
    feet.set(pose.x, pose.y, pose.z);
    mouth.copy(feet).y += life !== "up" ? HEAD.down : crouched ? HEAD.crouched : HEAD.up;
    const lost = (this.was(`${id} health`, health) ?? 0) > health;
    const wasStunned = this.was(`${id} stun`, stun > 0) === false;

    if (role === "ghost") {
      this.ghost = body;
      if ((lost || wasStunned) && this.isDue(`${id} hurts`, [0.4, 0.4])) mixer.play("shock", { at: mouth });
      if (session.haunting.screen === "" && player.health > 0 && this.isDue(`${id} breathes`, BREATHES)) mixer.play("breath-ghost", { at: mouth });
      const isThere = session.haunting.screen === "" && player.health > 0;
      if (this.was(`${id} sees`, state.sees) === false && isThere && this.isDue(`${id} cries`, CRIES)) mixer.play("shrieks", { at: mouth });
      // It has to be alone for a while first.
      if (this.isFresh || !isThere || state.sees || stun > 0) this.due.set(`${id} sings`, this.now + MathUtils.randFloat(...SINGS));
      else if (this.isDue(`${id} sings`, SINGS)) mixer.play(Math.random() < 0.6 ? "hums" : "moans", { at: mouth });
      return;
    }
    const voice = voiceOf(player);
    // They groan once more when the ghost has them by the throat.
    if (this.was(`${id} is held`, session.victim === id) === false) mixer.play(`groan-${voice}`, { at: mouth, late: GRIP.takes / 1000 });
    this.hearLife(mixer, id, voice, life, lost);
    if (life === "down" && session.victim !== id && this.isDue(`${id} groans`, GROANS)) mixer.play(`groan-${voice}`, { at: mouth, strength: 0.6 });
    if (life !== "up") return;
    const screen = doing === "recovers" || doing === "returns" ? screenAt(SCREENS, pose) : undefined;
    const isBack = this.was(`${id} comes back`, doing === "returns") === false;
    // It begins where it begins, because it rises for as long as they need.
    if (screen && doing === "recovers") mixer.hold(`${id} recovers`, "recovers", { at: SCREENS_AT.get(screen.id)!.screen }, 0);
    if (screen && isBack) {
      mixer.play("returns", { at: SCREENS_AT.get(screen.id)!.screen });
      mixer.play("fall", { at: SCREENS_AT.get(screen.id)!.floor, late: 1.55 });
      mixer.play(`effort-${voice}`, { at: mouth, late: 2.1 });
    }
    // They squeeze into a closet or a lift, or out of a closet.
    if (this.was(`${id} does`, doing) !== undefined && (doing === "hides" || doing === "leaves" || doing === "boards")) mixer.play("cloth", { at: feet });
    if (this.leans(id, SPEED) && helping) mixer.play("cloth", { at: feet });
    if (this.leans(id, DOOR.pushes[1]) && doing === "escapes") mixer.play("strain", { at: nearest(EXITS, feet), faster: 0.7 });
    // Their own page knows at once how much breath they have left.
    const stamina = isSelf ? session.breath.stamina : state.stamina;
    body.tired = stamina < (body.tired ? RESTED : TIRED);
    if (body.tired && this.isDue(`${id} pants`, PANTS)) mixer.play(`breath-${voice}`, { at: mouth, strength: MathUtils.mapLinear(stamina, 0, RESTED, 1, 0.4) });
  }

  /** What becomes of a survivor, who is struck if they have `lost` health. */
  private hearLife(mixer: Pick<Mixer, "play">, id: string, voice: "man" | "woman", life: Life, lost: boolean): void {
    const { feet, mouth } = this.bodies.get(id)!;
    const before = this.was(`${id} life`, life);
    if (lost) mixer.play("hit", { at: mouth });
    if (lost && life === "up") mixer.play(`hurt-${voice}`, { at: mouth, late: 0.06 });
    if (before === "up" && life !== "escaped") mixer.play("fall", { at: feet, late: 0.2 });
    if (before === "up" && life === "down") {
      mixer.play(`groan-${voice}`, { at: mouth, late: 0.1 });
      if (this.ghost) mixer.play("laughs", { at: this.ghost.mouth, late: 0.9 });
      this.due.set(`${id} groans`, this.now + GROANS[0]);
    }
    if (before && life === "dead") mixer.play(`dies-${voice}`, { at: mouth, late: 0.1 });
    if (before === "down" && life === "up") mixer.play(`effort-${voice}`, { at: mouth });
    if (before && life === "escaped") mixer.play("exit-opens", { at: nearest(EXITS, feet) });
  }

  private hearThings(mixer: Pick<Mixer, "play">): void {
    const { things, set } = this.session;
    const [laid, taken] = this.changes("things", things);
    for (const [id, at] of laid) if (!BOXES.has(id)) mixer.play("drop", { at });
    for (const [, at] of taken) mixer.play("take", { at });
    // A cable also comes down by itself when its time is over.
    for (const [, at] of this.changes("traps", set.traps)[1]) if (this.ghost && this.ghost.feet.distanceTo(at) < BREAKS) mixer.play("snare", { at });
    for (const [, at] of this.changes("fires", set.fires)[0]) mixer.play("fire", { at });
  }

  private hearTricks(mixer: Pick<Mixer, "play" | "hold">): void {
    const { darkRoom, lockedDoor, screen, emerges } = this.session.haunting;
    const lit = this.was("dark room", darkRoom);
    if (lit !== undefined && darkRoom) mixer.play("lamps-out", { at: ROOMS.get(darkRoom) });
    if (lit) mixer.play("lamps-on", { at: ROOMS.get(lit) });

    const freed = this.was("locked door", lockedDoor);
    if (freed !== undefined && lockedDoor) {
      mixer.play("door-shuts", { at: DOORS.get(lockedDoor) });
      mixer.play("cables-grow", { at: DOORS.get(lockedDoor) });
    }
    if (freed) mixer.play("cables-grow", { at: DOORS.get(freed), strength: 0.5 });

    if (this.was("screen", screen) === "") mixer.play("dives", { at: this.ghost?.feet.clone() });
    if (screen) mixer.hold("screen", "static", { at: SCREENS_AT.get(screen)?.screen });
    if (this.was("emerges", emerges) === false) mixer.play("emerges", { at: SCREENS_AT.get(screen)?.floor });

    for (const { id, doors, shaft } of LIFTS) {
      const lift = this.session.lifts.get(id);
      if (!lift) continue;
      const { does, at } = lift;
      const key = `${id} lift`;
      const went = this.was(key, does);
      // As long as its door is open, it stands still. The door itself says when it opens and shuts, see `cue`.
      if (went && does === "leaves") this.due.set(key, this.now + SHUTS_MS / 1000);
      if (does === "comes" || (does === "leaves" && this.now >= (this.due.get(key) ?? 0))) mixer.hold(key, "lift-moves", { at: shaft });
      if ((went === "leaves" || went === "comes") && does === "waits") mixer.play("lift-rings", { at: doors[at] });
    }
  }

  private hearServers(mixer: Pick<Mixer, "play" | "hold">): void {
    for (const [id, { needs }] of this.session.racks) {
      const at = RACKS.get(id);
      const before = this.was(`${id} needs`, needs);
      // Where pictures come slowly, the server is the first one that knows.
      const isIn = this.isPushed(id) || (before === "usb" && needs === "lan") || (before === "lan" && needs === "repair");
      if (this.was(`${id} is in`, isIn) === false) mixer.play("part-in", { at });
      if (needs !== "nothing") continue;
      if (before) {
        mixer.play("server-starts", { at });
        // The more of them run, the higher it is.
        const running = [...this.session.racks.values()].filter((rack) => rack.needs === "nothing").length;
        mixer.play("progress", { faster: 2 ** ([0, 0, 3, 7][Math.min(3, running)]! / 12) });
        this.due.set(id, this.now + HUMS);
      }
      if (this.now >= (this.due.get(id) ?? 0)) mixer.hold(id, "server-runs", { at });
    }
    for (const [id, at] of WAYS_OUT) {
      if (this.was(`${id} is open`, this.session.waysOut.has(id)) !== false) continue;
      mixer.play("exit-opens", { at });
      mixer.play("chain-falls", { at });
    }
  }

  /** What something was the last time, if it is something else now. */
  private was<T>(what: string, now: T): T | undefined {
    const last = this.last.get(what) as T | undefined;
    this.last.set(what, now);
    return this.isFresh || last === now ? undefined : last;
  }

  /** What has come since the last picture, and what is gone. */
  private changes(of: "things" | "traps" | "fires", all: Iterable<[string, Spot]>): readonly [came: [string, Vector3][], gone: [string, Vector3][]] {
    const before = this.lying[of];
    const now = new Map([...all].map(([id, at]) => [id, before.get(id) ?? vectorOf(at)]));
    this.lying[of] = now;
    if (this.isFresh) return [[], []];
    return [[...now].filter(([id]) => !before.has(id)), [...before].filter(([id]) => !now.has(id))];
  }

  /** Whether somebody who sways at this speed puts their weight into it again right now. */
  private leans(who: string, speed: number): boolean {
    return this.was(`${who} leans ${speed}`, Math.floor((this.clock * speed) / (2 * Math.PI))) !== undefined;
  }

  /** Whether it is time again for something that goes on, every so many seconds. */
  private isDue(what: string, [least, most]: readonly [number, number]): boolean {
    if (this.now < (this.due.get(what) ?? 0)) return false;
    this.due.set(what, this.now + MathUtils.randFloat(least, most));
    return true;
  }
}

const voiceOf = ({ look }: RosterEntry) => (look === "skirt" ? "woman" : "man");
const nearest = (places: readonly Vector3[], to: Vector3): Vector3 => places.reduce((best, one) => (one.distanceTo(to) < best.distanceTo(to) ? one : best));
