import { OPENING_MS } from "@night-shift/shared";
import type { BoxKind } from "@night-shift/shared/map";
import { type Bone, CubicInterpolant, Euler, type Group, MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { bow, ELBOW, FROM, type Hold, newEffort, type Workable } from "../figure/at-work";
import type { Bursts } from "../figure/bursts";
import { OUT, type Side } from "../figure/feet";
import { aiming, aimsOf, type Point, type Shape, TOUCHES } from "../figure/hand";
import { Sway } from "../scene/sway";
import { type Cue, cue } from "../sound/cues";
import type { ThingKind } from "../things/thing-view";
import { type Block, BLOCKS, type Course, COURSES, type Grab, LOCK_FALLS, LOCK_LET_GO, LOCK_LIES, LOCK_OFF, LOCK_TAKEN, LOCK_WAY, type Rows } from "./course";

const { clamp, degToRad, smoothstep } = MathUtils;

/** Seconds until hands are there, for which the end of an opening goes on, and after which nothing trembles any more. */
const [ARRIVES, AFTER, STILL] = [0.42, 2, 1.5];
/** What somebody sees may be so many seconds behind or ahead of what the server says. How fast it is put right, in shares a second. */
const [ASTRAY, CATCHES_UP] = [0.6, 4];
/** Radians a second that the lid gets faster every second when it falls shut and when it is thrown open. Then how it follows a pull: how hard, and how much it is held back. */
const [FALLS, OPENS, PULLED, DAMPED] = [14, 15, 420, 26];
/** How fast it is pushed shut again, and a slip makes it jump, in radians a second. */
const [SHUTS, JUMPS] = [3, 1.1];
/** It knocks as loud as it can at this speed. Slower than that, nobody hears it. */
const [HARD, SOFT] = [4.5, 0.5];
/** What it does within so many seconds after a knock is no other knock. */
const ECHO = 0.5;
/** Longest step in which the lid moves, and how much of the time from one picture to the next counts for whatever moves, in seconds. */
const [STEP, LONGEST] = [1 / 240, 0.1];
/** A slipped lid is not held for so many seconds. */
const LOST = 1;
/** How high what lies in it is thrown by a knock, and how far the box rocks, and tilts under a pull. */
const SHAKES: Record<BoxKind, { throws: number; rocks: number; tilts: number }> = {
  general: { throws: 0.008, rocks: 0.004, tilts: 0.002 }, equipment: { throws: 0.004, rocks: 0.012, tilts: 0.022 },
};
/** How far the lid turns. Beyond the top it leans against its stop, still in front of the wall. */
const WIDE: Record<BoxKind, number> = { general: 1.7, equipment: 1.75 };
/** Whoever works on it looks the other way. */
const FACING = new Quaternion(0, 1, 0, 0);

/** Trembles for a moment. */
const tremble = (t: number, speed: number) => (t <= 0 ? 0 : Math.exp(-9 * t) * Math.sin(speed * t));
/** What a knock throws up falls back and hops once or twice more, always lower. */
function hops(t: number, high: number, long: number): number {
  if (t <= 0 || high < 1e-4) return 0;
  return t < long ? (4 * high * t * (long - t)) / long ** 2 : hops(t - long, high * 0.24, long * 0.5);
}
/** How far something is from a corner, if it is so far beyond both of its sides. It is inside where both are below 0. */
const length = (a: number, b: number) => (a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b));
const row: number[] = [];
/** The numbers of some rows at a moment. They are always written to the same list. */
function read(rows: Rows, t: number): number[] {
  let i = 0;
  while (i < rows.length - 1 && rows[i + 1]![0]! <= t) i++;
  const [from, to] = [rows[i]!, rows[i + 1] ?? rows[i]!];
  const share = to === from ? 0 : smoothstep(t, from[0]!, to[0]!);
  for (let k = 1; k < from.length; k++) row[k - 1] = from[k]! + (to[k]! - from[k]!) * share;
  return row;
}
/** How much of a pull is there so many seconds after it began. */
const pullAt = (t: number, long: number) => smoothstep(t, 0, 0.15) * (1 - smoothstep(t, 0.15 + long, 0.36 + long));

/** How a box is opened: what the hands do that open it, and what moves meanwhile. It knows nothing about looks. */
export class Opening implements Workable {
  /** Whether it should stand open. */
  open = false;
  /** How far it is open, from 0 to 1, and whether somebody works on it right now. */
  worked = 0;
  held = false;
  /** How many times faster than usual that is. */
  pace = 1;
  /** What is in it for whoever opens it, if they have room for that. */
  found: ThingKind | undefined;
  /** Where its dust goes. */
  bursts: Bursts | undefined;
  readonly effort = newEffort();
  private readonly course: Course;
  /** Seconds that it takes, and how many of them are done, as far as it can be seen. Once it is open they go on for a while. */
  private readonly long: number;
  private clock = 0;
  /** For how many seconds somebody has had their hands on it. */
  private on = 0;
  /** How far the lid is open, in radians, and how fast it moves. */
  private angle = 0;
  private speed = 0;
  private wasOpen: boolean | undefined;
  /** Seconds since it hit something, how hard that was, and since it slipped out of somebody's hands. */
  private knocked = STILL;
  private hard = 0;
  private slipped = STILL;
  /** How far everything that holds the lid is moved, as a share of how far it goes. */
  private readonly loose: Readonly<Record<string, Sway>>;
  /** What lies in it, and where. */
  private readonly things: readonly { bone: Bone; at: Vector3 }[];
  /** Where every bone is in the closed box. */
  private readonly rests: Readonly<Record<string, Vector3>>;
  /** What fingers feel, and what brings a place in the world to where it is in the closed box, for each bone. */
  private readonly blocks: readonly (readonly [bone: string, blocks: readonly Block[]])[];
  private readonly undo: Readonly<Record<string, Matrix4>>;
  /** Where the hands were last. */
  private readonly last: Readonly<Record<Side, Held>> = { L: newHeld(), R: newHeld() };
  private readonly lockWay = new CubicInterpolant(new Float32Array(LOCK_WAY.map(([at]) => at!)), new Float32Array(LOCK_WAY.flatMap(([, ...rest]) => rest)), 6, new Float32Array(6));
  /** Whether the padlock is off the box, how fast it falls, and whether it lies on the floor. */
  private lock = { off: false, falls: 0, lies: false };

  /** Its bones, and where the padlock is while somebody has it in their hand. */
  private readonly bones: Readonly<Record<string, Object3D>>;

  constructor(readonly kind: BoxKind, readonly group: Group, bones: Readonly<Record<string, Bone>>, things: readonly string[]) {
    this.course = COURSES[kind];
    this.long = OPENING_MS[kind] / 1000;
    this.loose = Object.fromEntries(Object.keys(this.course.fastenings).map((name) => [name, new Sway(900, 30, -0.1, 1.2)]));
    const inHand = new Object3D();
    if (bones["padlock"]) bones["base"]!.add(inHand.copy(bones["padlock"], false));
    this.bones = { ...bones, inHand };
    this.rests = Object.fromEntries(Object.entries(this.bones).map(([name, bone]) => {
      const at = bone.position.clone();
      for (let above = bone.parent; above && above !== group; above = above.parent) at.add(above.position);
      return [name, at];
    }));
    this.blocks = Object.entries(BLOCKS[kind]);
    this.undo = Object.fromEntries(this.blocks.map(([name]) => [name, new Matrix4()]));
    this.things = things.flatMap((name) => (bones[name] ? [{ bone: bones[name], at: bones[name].position.clone() }] : []));
  }

  /** The things that nobody has taken yet. All of them at first. */
  set inside(names: readonly string[]) {
    for (const { bone } of this.things) bone.scale.setScalar(names.includes(bone.name) ? 1 : 0);
  }

  /** The lid slips out of their hands, and falls shut with a bang. */
  slam(): void {
    this.slipped = 0;
    if (!this.open) this.speed = JUMPS;
  }

  get isSlammed(): boolean {
    return this.slipped < 0.1;
  }

  get finds(): ThingKind | undefined {
    return this.open && this.held ? this.found : undefined;
  }

  protected move(delta: number): void {
    const before = this.clock;
    this.tick(delta);
    if (this.clock > before && this.clock - before < ASTRAY && (this.held || this.open)) this.tell(before);
    // Only the clock goes on like the one of the server when pictures are missing.
    const short = Math.min(delta, LONGEST);
    this.swing(short);
    this.fasten(short);
    if (this.bones["padlock"]) this.carry(this.bones["padlock"], this.bones["inHand"]!, short);
    this.rattle(short);
    this.help();
  }

  private tick(delta: number): void {
    const { open, held, long } = this;
    // Whatever stands open when somebody comes in was not opened just now.
    if (this.wasOpen === undefined && open) [this.clock, this.angle] = [long + AFTER, WIDE[this.kind]];
    if (this.wasOpen && !open) this.speed = -SHUTS;
    this.wasOpen = open;
    this.on = held ? this.on + delta : 0;
    this.slipped += delta;
    const [goal, next] = [this.worked * long, this.clock + delta * (open ? 1 : this.pace)];
    if (open) this.clock = Math.min(Math.max(next, long), long + AFTER);
    else if (!held || Math.abs(goal - next) > ASTRAY) this.clock = goal;
    else this.clock = Math.min(next + (goal - next) * (1 - Math.exp(-CATCHES_UP * delta)), long - 0.01);
  }

  /** Lets everybody hear and see what has just happened. */
  private tell(before: number): void {
    const { clock, course: { cues, pulls } } = this;
    const comes = (at: number) => before < at && at <= clock;
    for (const [at, what, strength, bone] of cues) {
      if (!comes(at)) continue;
      this.say(what, strength, bone);
      if (what === "latch" || what === "padlock") this.bursts?.burst("rust", heard, this.away(way), this.group.position.y, strength);
      if (what === "strain") this.sprinkle(strength);
      if (what === "rummage") this.bursts?.burst("dust", heard, UP, this.group.position.y);
    }
    for (const [at, strength] of pulls) {
      if (!comes(at + 0.06)) continue;
      this.say("strain", strength, "lid");
      this.sprinkle(strength);
    }
  }

  /** Dust and rust come out of the gap when the lid moves. */
  private sprinkle(much: number): void {
    const { edge, rust } = GAPS[this.kind];
    this.away(way).setY(-0.3);
    for (const x of ALONG) {
      this.spot("lid", [x * edge[0], edge[1], edge[2]], heard);
      for (const [kind, share] of [["grit", 1], ["dust", 1], ["rust", rust]] as const) this.bursts?.burst(kind, heard, way, this.group.position.y, share * much);
    }
  }

  /** A knock throws up the dust that lies around: behind the lid when it hits its stop, and out of the gap when it falls shut. */
  private puff(isShut: boolean): void {
    const { edge: [long, y, z], deep, dust } = GAPS[this.kind];
    const { bursts, group: { position, quaternion } } = this;
    const hard = this.hard * dust;
    for (const x of ALONG) {
      bursts?.burst("cloud", this.spot("base", [x * long, y, isShut ? z : -z], heard), way.set(x * 0.5, isShut ? 0.12 : 0.5, isShut ? -1 : -0.35).applyQuaternion(quaternion).normalize(), position.y, hard * (isShut ? 1 : 0.5));
      // The dust that lay on the lid slides off it.
      if (!isShut) bursts?.burst("grit", this.spot("lid", [x * long, y, z], heard), DOWN, position.y, hard * 2);
    }
    if (isShut) for (const side of [-1, 1]) bursts?.burst("cloud", this.spot("base", [side * deep, y, 0], heard), way.set(side, 0.12, 0).applyQuaternion(quaternion), position.y, hard);
  }

  private say(what: Cue, strength: number, bone: string): void {
    cue(what, bone === "lid" ? this.spot("lid", [0, this.rests["lid"]!.y, FRONT[this.kind]], heard) : this.bones[bone]!.getWorldPosition(heard), strength);
  }

  private swing(delta: number): void {
    const { course, clock, open, kind } = this;
    const wide = WIDE[kind];
    this.knocked += delta;
    const holds = this.held && this.on > ARRIVES && this.slipped > LOST;
    const goal = !open && holds ? degToRad(read(course.gives, clock)[0]! + this.pull * read(course.lifts, clock)[0]!) : 0;
    if (this.speed === 0 && goal === 0 && this.angle === (open ? wide : 0)) return;
    for (let left = delta; left > 0; left -= STEP) {
      const dt = Math.min(left, STEP);
      if (open) this.speed += OPENS * (this.angle < 1.35 ? 1 : 0.6) * dt;
      else if (goal > 0) this.speed += ((goal - this.angle) * PULLED - this.speed * DAMPED) * dt;
      else this.speed -= FALLS * Math.max(0.25, Math.cos(this.angle)) * dt;
      this.angle += this.speed * dt;
      if (this.angle < 0 || this.angle > wide) this.knock(wide);
    }
    this.bones["lid"]!.rotation.x = this.angle;
  }

  /** The lid hits the body, or its stop. */
  private knock(wide: number): void {
    const { slipped } = this;
    const speed = Math.abs(this.speed);
    this.angle = clamp(this.angle, 0, wide);
    this.speed = speed < SOFT ? 0 : -0.2 * this.speed;
    if (speed < SOFT || this.knocked < ECHO) return;
    this.hard = slipped < 0.6 ? 1 : Math.min(1, speed / HARD);
    this.knocked = 0;
    this.say(this.angle > 1 ? "lid-open" : "lid-shut", this.hard, "lid");
    this.puff(this.angle < 1);
  }

  /** How hard somebody pulls at the lid right now. */
  private get pull(): number {
    return this.course.pulls.reduce((sum, [at, strength, long]) => sum + strength * pullAt(this.clock - at, long), 0);
  }

  private fasten(delta: number): void {
    for (const [name, { moves, snaps = Infinity, turn }] of Object.entries(this.course.fastenings)) {
      const by = read(moves, this.clock)[0]! / turn;
      // It falls back if nobody holds it, and stays up as long as the lid is up.
      const goal = this.open || this.clock >= snaps || this.angle > 0.03 ? 1 : this.held || by > 0.6 ? by : 0;
      this.bones[name]!.rotation.x = degToRad(turn) * this.loose[name]!.update(goal, delta);
    }
  }

  /** The padlock hangs at the box, is in somebody's hand, or falls to the floor. */
  private carry(padlock: Object3D, inHand: Object3D, delta: number): void {
    const { lock, clock, open } = this;
    const rest = this.rests["padlock"]!;
    if (this.held && clock < LOCK_LET_GO + 1) {
      const [x, y, z, turn, pitch, roll] = this.lockWay.evaluate(clamp(clock, LOCK_TAKEN, LOCK_LET_GO)) as Float32Array;
      inHand.position.set(x!, y!, z!).add(rest);
      inHand.rotation.set(degToRad(pitch!), degToRad(turn!), degToRad(roll!), "YXZ");
    }
    if (lock.off && !open && this.worked === 0 && this.angle === 0) lock.off = false;
    if (!lock.off && (open || clock >= LOCK_OFF)) {
      // If it is there already, nobody has seen how it got there.
      [lock.off, lock.falls, lock.lies] = [true, 0, open || clock > LOCK_LET_GO];
      if (lock.lies) {
        padlock.position.set(...LOCK_LIES);
        padlock.quaternion.copy(FLAT);
      }
    }
    if (!open && this.held && this.on > 0.3 && clock >= LOCK_TAKEN && clock < LOCK_LET_GO) {
      const share = this.on > 0.7 ? 1 : 1 - Math.exp(-16 * delta);
      padlock.position.lerp(inHand.position, share);
      padlock.quaternion.slerp(inHand.quaternion, share);
      [lock.falls, lock.lies] = [0, false];
    } else if (!lock.off) {
      padlock.position.lerp(rest, 1 - Math.exp(-16 * delta));
      padlock.quaternion.slerp(whole.identity(), 1 - Math.exp(-9 * delta));
    } else if (!lock.lies) {
      lock.falls += 9.8 * delta;
      padlock.position.y -= lock.falls * delta;
      padlock.quaternion.slerp(FLAT, 1 - Math.exp(-LOCK_FALLS * delta));
      if (padlock.position.y > LOCK_LIES[1]) return;
      padlock.position.y = LOCK_LIES[1];
      if (lock.falls > 0.9) this.say("padlock", Math.min(0.5, lock.falls / 5), "padlock");
      lock.lies = lock.falls < 0.5;
      lock.falls *= -0.3;
    }
  }

  /** A knock shakes the box and what lies in it, and a pull tilts it. */
  private rattle(delta: number): void {
    const { knocked, hard, bones } = this;
    if (knocked > STILL + delta && this.on === 0) return;
    const { throws, rocks, tilts } = SHAKES[this.kind];
    // Backwards when the lid is thrown open, and forwards when it falls shut.
    bones["base"]!.rotation.x = (this.angle > 1 ? rocks : -1.6 * rocks) * hard * tremble(knocked, 30) + (this.held && !this.open ? tilts * this.pull : 0);
    this.things.forEach(({ bone, at }, i) => {
      // One after the other, and not all of them equally far.
      const after = knocked - i * 0.012;
      const far = hard * (1 - 0.18 * (i % 3));
      bone.position.y = at.y + hops(after, throws * far, 0.11);
      bone.rotation.x = throws * 6 * far * tremble(after, 38 + 5 * i);
      bone.rotation.z = throws * 5 * far * tremble(after, 31 - 4 * i);
    });
  }

  /** What the rest of their body does. They look at their hands, and most of all at the right one. */
  private help(): void {
    if (!this.held && !this.open) return;
    const { effort, last, pull } = this;
    const [back, bow, turn] = read(this.course.body, this.clock) as [number, number, number];
    effort.back = back + pull;
    effort.bow = bow - 0.08 * pull;
    effort.turn = turn;
    effort.sees.lerpVectors(last.L.at, last.R.at, 0.62);
  }

  /** Where the hand of somebody is who kneels in front of it. Once they give up, it goes away from where it was. */
  hold(side: Side, out: Hold): void {
    const { clock, last } = this;
    const now = last[side];
    if (this.held || this.open) {
      const ways = this.course.hands[side];
      let i = ways.length - 1;
      while (i > 0 && ways[i]![0] > clock) i--;
      const [leaves, arrives, to] = ways[i]!;
      this.grab(to, side, now);
      const t = (clock - leaves) / (arrives - leaves);
      if (i > 0 && t < 1) {
        this.grab(ways[i - 1]![2], side, before);
        const done = smoothstep(t, 0, 1);
        const share = smoothstep(done, 0, 1);
        const between = (from: Point, to: Point) => from.map((one, k) => one + (to[k]! - one) * share) as unknown as Point;
        // It lets go first, goes around edges, and does not close before it is there, unless it only moves what it holds.
        const opens = before.shape === now.shape ? smoothstep(before.at.distanceTo(now.at), 0.025, 0.06) : 1;
        this.facing(whole);
        now.at.lerpVectors(before.at, now.at, share);
        for (const [{ from }, far] of [[before, bow(1 - done)], [now, bow(done)]] as const) now.at.addScaledVector(way.set(from.x * OUT[side], from.y, from.z).applyQuaternion(whole), far * opens);
        now.elbow.lerpVectors(before.elbow, now.elbow, share);
        now.from.lerpVectors(before.from, now.from, share);
        now.aims = between(before.aims, now.aims);
        now.touches = between(before.touches, now.touches);
        if (t < 0.4) [now.shape, now.closes] = [before.shape, before.closes * (1 - opens * smoothstep(t, 0, 0.25))];
        // Fingers that go under an edge are bent already.
        else if (now.shape !== "hooks") now.closes *= 1 - opens * (1 - smoothstep(t, 0.75, 1));
      }
    }
    if (!this.held) now.closes = 0;
    for (const [name, undo] of Object.entries(this.undo)) {
      this.bones[name]!.updateWorldMatrix(true, false);
      undo.copy(this.bones[name]!.matrixWorld).invert().premultiply(moved.makeTranslation(this.rests[name]!));
    }
    const { at, aims, elbow, from, touches, shape, closes } = now;
    out.at.copy(at);
    out.elbow.copy(elbow);
    out.from.copy(from);
    aiming(side, ...aims, out.turn).premultiply(this.facing(whole));
    Object.assign(out, { touches, shape, closes });
  }

  outside(at: Vector3): number {
    let least = Number.POSITIVE_INFINITY;
    for (const [name, blocks] of this.blocks) {
      const { x, y, z } = goal.copy(at).applyMatrix4(this.undo[name]!);
      for (const [from, to, round = 0, thick] of blocks) {
        const [a, c] = [Math.max(from[0] - x, x - to[0]), Math.max(from[2] - z, z - to[2])];
        const above = Math.max(from[1] - y, y - to[1]);
        // It is no nearer than that. Fingers ask for this very often.
        if (Math.max(a, above, c) >= least) continue;
        let beside = length(a + round, c + round) - round;
        if (thick) beside = Math.max(beside, -beside - thick);
        least = Math.min(least, length(beside, above));
      }
    }
    return least;
  }

  private grab({ on, turns, at: [aside, y, z], hand, shape, closes = 1, touches = TOUCHES[shape], elbow = ELBOW, from = FROM }: Grab, side: Side, out: Held): void {
    // They look at each other, so its left is on their right.
    this.spot(on, [-OUT[side] * aside, y, z], out.at);
    const [pitch, yaw, roll] = read(hand, MathUtils.radToDeg(this.angle)) as [number, number, number];
    out.aims = [pitch, yaw, roll];
    if (turns) {
      // How they see it who hold it.
      const turn = this.bones[on]!.getWorldQuaternion(spin).multiply(FACING).multiply(aiming(side, pitch, yaw, roll, whole));
      out.aims = aimsOf(side, turn.premultiply(this.facing(whole).invert()));
    }
    out.elbow.set(...elbow);
    out.from.set(...from);
    Object.assign(out, { shape, closes, touches });
  }

  /** How somebody is turned who works on it. */
  private facing(out: Quaternion): Quaternion {
    return this.group.getWorldQuaternion(out).multiply(FACING);
  }

  /** Where a place on one of its bones is in the world, if it is somewhere in the closed box. */
  private spot(bone: string, [x, y, z]: Point, out: Vector3): Vector3 {
    this.bones[bone]!.updateWorldMatrix(true, false);
    return this.bones[bone]!.localToWorld(out.set(x, y, z).sub(this.rests[bone]!));
  }

  /** Away from its front, and up. */
  private away(out: Vector3): Vector3 {
    return out.set(0, 0.6, -0.8).applyQuaternion(this.group.quaternion);
  }
}

/** Where the front of the lid is. */
const FRONT: Record<BoxKind, number> = { general: -0.221, equipment: -0.173 };
/** From where the dust comes, along the edge of the lid: how far it goes to the sides, how high and where it is, and where the edge at the sides is. The one of plastic is smaller and has little rust. */
const ALONG = [-0.8, -0.4, 0, 0.4, 0.8] as const;
const GAPS: Record<BoxKind, { edge: Point; deep: number; dust: number; rust: number }> = {
  general: { edge: [0.42, 0.309, -0.224], deep: 0.442, dust: 1, rust: 1 }, equipment: { edge: [0.16, 0.471, -0.174], deep: 0.188, dust: 0.5, rust: 0.4 },
};
const FLAT = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0.7, 0, "YXZ"));
/** Where a hand is, and how it is turned there, see `aiming`. */
interface Held {
  readonly at: Vector3;
  readonly elbow: Vector3;
  readonly from: Vector3;
  aims: Point;
  touches: Point;
  shape: Shape;
  closes: number;
}
const newHeld = (): Held => ({ at: new Vector3(), elbow: new Vector3(), from: new Vector3(), aims: [0, 0, 0], touches: TOUCHES.flat, shape: "flat", closes: 0 });
const before = newHeld();
const [heard, goal, way] = [new Vector3(), new Vector3(), new Vector3()];
const [spin, whole, moved] = [new Quaternion(), new Quaternion(), new Matrix4()];
const [UP, DOWN] = [new Vector3(0, 1, 0), new Vector3(0, -1, 0)];
