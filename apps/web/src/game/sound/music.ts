import type { Library } from "./library";
import { type Instrument, KEYS, type Mood, type Note, type Piece, PIECES } from "./pieces";
import { MUSIC } from "./table";

/** Notes are given to the browser so many seconds ahead, because a page that draws a building is not on time. That is looked after so often, in milliseconds. */
const [AHEAD, OFTEN] = [1.5, 400];
/** Seconds in which a piece comes, and in which it goes. */
const COMES: Readonly<Record<Mood, number>> = { launch: 3, match: 5, late: 5, chase: 0.8, finale: 1.5, caught: 0.1, burnt: 0.1, fled: 0.1, dark: 0.1 };
const GOES = 5;
/** What comes all of a sudden does not wait for the last piece, which goes in so many times the seconds that the next one takes to come. */
const MAKES_WAY = 10;
const ALL = Object.keys(KEYS) as Instrument[];
/** What has to be ready before a piece begins. The finale comes all of a sudden, so that a match gets everything ready for it. */
export const BANDS: Readonly<Record<Mood, readonly Instrument[]>> = { launch: ["felt", "pad", "far"], match: ALL, late: ALL, chase: ALL, finale: ALL, caught: ALL, burnt: ALL, fled: ALL, dark: ALL };

interface Playing {
  mood: Mood;
  piece: Piece;
  gain: GainNode;
  /** The moment up to which its notes are given to the browser. */
  until: number;
  sources: Set<AudioBufferSourceNode>;
}

/** Plays one piece after another, and lets the last one fade while the next one comes. */
export class Music {
  private playing: Playing | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly out: AudioNode,
    private readonly library: Library,
    private readonly random: () => number = Math.random,
  ) {}

  /** Goes over to the piece for a moment, or to silence. */
  play(mood: Mood | undefined): void {
    if (this.playing?.mood === mood) return;
    if (this.playing) this.fade(this.playing, mood ? Math.min(GOES, MAKES_WAY * COMES[mood]) : GOES);
    clearInterval(this.timer);
    this.playing = this.timer = undefined;
    if (!mood) return;
    this.library.want(BANDS[mood]);
    const gain = this.context.createGain();
    gain.connect(this.out);
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(10 ** (MUSIC[mood] / 20), this.context.currentTime, COMES[mood] / 3);
    this.playing = { mood, piece: PIECES[mood](this.random), gain, until: 0, sources: new Set() };
    this.timer = setInterval(() => this.fill(this.context.currentTime + AHEAD), OFTEN);
    this.fill(this.context.currentTime + AHEAD);
  }

  /** Gives the browser all notes up to a moment. */
  fill(until: number): void {
    const { playing } = this;
    if (!playing || !BANDS[playing.mood].every((on) => this.library.takes(on).length > 0)) return;
    playing.until = Math.max(playing.until, this.context.currentTime + 0.1);
    while (playing.until < until) {
      const { seconds, notes } = playing.piece();
      for (const note of notes) this.strike(playing, note, playing.until + note.at);
      playing.until += seconds;
    }
  }

  private strike({ gain: out, sources }: Playing, { on, key, decibels, side }: Note, at: number): void {
    const keys: readonly number[] = KEYS[on];
    const nearest = keys.reduce((best, one, i) => (Math.abs(one - key) < Math.abs(keys[best]! - key) ? i : best), 0);
    const source = new AudioBufferSourceNode(this.context, { buffer: this.library.takes(on)[nearest], playbackRate: 2 ** ((key - keys[nearest]!) / 12) });
    const gain = new GainNode(this.context, { gain: 10 ** (decibels / 20) });
    const pan = new StereoPannerNode(this.context, { pan: side });
    source.connect(gain).connect(pan).connect(out);
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      for (const node of [source, gain, pan]) node.disconnect();
    };
    source.start(at);
  }

  private fade({ gain, sources }: Playing, seconds: number): void {
    const now = this.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, seconds / 4);
    for (const source of sources) source.stop(now + seconds);
  }
}
