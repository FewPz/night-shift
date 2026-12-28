import { type Camera, Matrix4, Vector3 } from "three";
import { wallsBetween } from "../boxes/sight";
import { givesWay, leftAt } from "./hearing";
import type { Library } from "./library";
import { heardOf, type Sound, VOICES, WALLS } from "./table";

/** Fainter than this it is lost in the noise of the building, and what goes on for longer begins a little above that. */
const [NOTHING, BEGINS] = [0.004, 0.006];
/** Seconds until somebody looks again whether there is a wall in between. The last part of the way does not count, in metres, because a sound may come from the floor or out of a wall. */
const [LOOKS, LAST] = [0.25, 0.3];
/** Seconds in which a sound follows what happens to it, in which one goes that has to make room, and in which one begins and ends that goes on for longer. */
const [FOLLOWS, CUT, FADES] = [0.06, 0.03, 0.35];
/** Whoever is so near to their head does it themselves, in metres. */
const OWN = 0.75;
/** How much a sound differs from its take: in pitch, and in decibels. */
const [PITCHES, DECIBELS] = [0.045, 1.5];
/** Nearer to the camera than this, in metres, it comes from ahead, because it could jump from one ear to the other. */
const CLOSE = 1;
/** After more than so many metres in one picture, the player is somewhere else. */
const JUMP = 2;

interface Voice {
  sound: Sound;
  /** Where it is. Whoever moves that moves the sound. Without a place it comes from nowhere. */
  at: Vector3 | undefined;
  source: AudioBufferSourceNode;
  gain: GainNode;
  wall: BiquadFilterNode | undefined;
  panner: PannerNode | undefined;
  /** How loud it is where it is, how far it reaches, and how loud it arrives. */
  power: number;
  reach: number;
  loud: number;
  walls: number;
  looked: number;
  /** For those that go on for longer: whether somebody still wants them. */
  held?: boolean;
}

export interface How {
  at?: Vector3;
  /** From 0 to 1. It is less loud, and does not get as far. */
  strength?: number;
  faster?: number;
  /** Seconds until it begins. */
  late?: number;
}

const fromDecibels = (decibels: number) => 10 ** (decibels / 20);

/** Plays sounds where they happen in the building. */
export class Mixer {
  private readonly voices = new Set<Voice>();
  private readonly loops = new Map<string, Voice>();
  /** When somebody looks again whether one of these can be heard. Most of them are too far away. */
  private readonly again = new Map<string, number>();
  private readonly last = new Map<Sound, AudioBuffer>();
  /** The head of the player. How far away something is counts from there, and not from the camera behind them. */
  private readonly ears = new Vector3();
  /** The camera says what is left and right. */
  private readonly view = new Matrix4();
  private readonly way = new Vector3();

  constructor(
    private readonly context: BaseAudioContext,
    private readonly out: AudioNode,
    readonly library: Library,
  ) {}

  /** Plays a sound once. */
  play(sound: Sound, { at, strength = 1, faster = 1, late = 0 }: How = {}): void {
    const { reach = 0, loud: decibels, most = 3, steady } = heardOf(sound);
    const [pitch, louder] = steady ? [1, 0] : [1 + PITCHES * (2 * Math.random() - 1), DECIBELS * (2 * Math.random() - 1)];
    const place = { sound, at, power: fromDecibels(decibels + louder - this.less(sound, at)) * strength, reach: reach * strength };
    const [walls, loud] = this.arrives(place);
    if (loud < NOTHING) return;
    const buffer = this.pick(sound);
    if (!buffer) return;
    for (const [group, room] of [[[...this.voices].filter((voice) => voice.sound === sound), most], [this.voices, VOICES]] as const) {
      const other = givesWay(group, loud, room);
      if (other === "none") return;
      if (other !== "room") this.end(other, CUT);
    }
    const voice = this.start(buffer, { ...place, walls, loud }, faster * pitch, late);
    voice.gain.gain.value = loud;
    this.voices.add(voice);
  }

  /**
   * Goes on with a sound as long as this is called for every picture. `key` says which one it is, because there may be more of its kind.
   * `from` is where it begins, in seconds, or anywhere.
   */
  hold(key: string, sound: Sound, { at, strength = 1, faster = 1 }: How = {}, from?: number): void {
    const { reach = 0, loud: decibels } = heardOf(sound);
    const power = fromDecibels(decibels) * strength;
    let voice = this.loops.get(key);
    if (!voice) {
      const now = this.context.currentTime;
      if (now < (this.again.get(key) ?? 0)) return;
      this.again.set(key, now + LOOKS);
      const [walls, loud] = this.arrives({ sound, at, power, reach });
      const buffer = loud < BEGINS ? undefined : this.pick(sound);
      if (!buffer) return;
      voice = this.start(buffer, { sound, at, power, reach, walls, loud }, faster, 0, from ?? Math.random() * buffer.duration);
      voice.gain.gain.value = 0;
      voice.gain.gain.setTargetAtTime(loud, this.context.currentTime, FADES / 3);
      this.loops.set(key, voice);
    }
    Object.assign(voice, { at, power, held: true });
  }

  /** Called once for every picture, after everybody has moved. */
  update(ears: Vector3, camera: Camera): void {
    const jumps = this.ears.distanceTo(ears) > JUMP;
    if (jumps) this.again.clear();
    this.ears.copy(ears);
    this.view.copy(camera.matrixWorld).invert();
    const now = this.context.currentTime;
    for (const [key, voice] of this.loops) {
      const goesOn = voice.held && voice.loud >= NOTHING;
      voice.held = false;
      if (goesOn) continue;
      this.loops.delete(key);
      this.end(voice, FADES);
    }
    for (const voice of [...this.voices, ...this.loops.values()]) {
      if (!voice.at) {
        if (voice.loud !== voice.power) this.follow(voice, voice.power, now);
        continue;
      }
      this.turn(voice, voice.at);
      const isDue = jumps || now - voice.looked > LOOKS;
      if (isDue) voice.looked = now;
      const [walls, loud] = this.arrives(voice, isDue ? undefined : voice.walls);
      if (walls !== voice.walls) voice.wall?.frequency.setTargetAtTime(WALLS[walls]!.below, now, FOLLOWS);
      voice.walls = walls;
      if (Math.abs(loud - voice.loud) > 0.04 * voice.loud) this.follow(voice, loud, now);
    }
  }

  /** Ends everything. */
  silence(): void {
    for (const voice of [...this.voices, ...this.loops.values()]) this.end(voice, FADES);
    this.loops.clear();
  }

  private follow(voice: Voice, loud: number, now: number): void {
    voice.loud = loud;
    voice.gain.gain.setTargetAtTime(loud, now, voice.held === undefined ? FOLLOWS : FADES / 3);
  }

  /** By how many decibels it is quieter because the player does it. */
  private less(sound: Sound, at: Vector3 | undefined): number {
    return at && Math.hypot(at.x - this.ears.x, at.z - this.ears.z) < OWN ? -(heardOf(sound).own ?? 0) : 0;
  }

  /** How many walls are in between, and how loud it is behind them. */
  private arrives({ sound, at, power, reach }: Pick<Voice, "sound" | "at" | "power" | "reach">, walls?: number): [walls: number, loud: number] {
    if (!at) return [0, power];
    const far = at.distanceTo(this.ears);
    const left = power * leftAt(far, reach);
    if (left < NOTHING || heardOf(sound).through) return [walls ?? 0, left];
    const between = walls ?? wallsBetween(this.ears, this.way.copy(at).lerp(this.ears, Math.min(1, LAST / Math.max(far, LAST))), WALLS.length - 1);
    return [between, left * WALLS[between]!.left];
  }

  /** Any take but the last one. */
  private pick(sound: Sound): AudioBuffer | undefined {
    const takes = this.library.takes(sound);
    const others = takes.length > 1 ? takes.filter((take) => take !== this.last.get(sound)) : takes;
    const take = others[Math.floor(Math.random() * others.length)];
    if (take) this.last.set(sound, take);
    return take;
  }

  private start(buffer: AudioBuffer, place: Pick<Voice, "sound" | "at" | "power" | "reach" | "walls" | "loud">, faster: number, late: number, from?: number): Voice {
    const { context } = this;
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: faster, loop: from !== undefined });
    const gain = context.createGain();
    const wall = place.at && new BiquadFilterNode(context, { type: "lowpass", frequency: WALLS[place.walls]!.below, Q: 0 });
    const panner = place.at && new PannerNode(context, { panningModel: "HRTF", rolloffFactor: 0 });
    const chain = [source, gain, wall, panner, this.out].filter((node) => node !== undefined);
    chain.reduce((from, to) => from.connect(to));
    const voice: Voice = { source, gain, wall, panner, looked: context.currentTime, ...place };
    if (place.at) this.turn(voice, place.at);
    source.onended = () => {
      this.voices.delete(voice);
      for (const node of chain.slice(0, -1)) node.disconnect();
    };
    source.start(context.currentTime + late, from);
    return voice;
  }

  /** Turns a sound to where the camera sees its place. */
  private turn({ panner }: Voice, at: Vector3): void {
    if (!panner) return;
    const way = this.way.copy(at).applyMatrix4(this.view);
    const far = way.length();
    if (far < CLOSE) way.z -= CLOSE - far;
    way.normalize();
    [panner.positionX.value, panner.positionY.value, panner.positionZ.value] = [way.x, way.y, way.z];
  }

  private end(voice: Voice, seconds: number): void {
    this.voices.delete(voice);
    const { gain, source } = voice;
    const now = this.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, seconds / 4);
    source.stop(now + seconds);
  }
}
