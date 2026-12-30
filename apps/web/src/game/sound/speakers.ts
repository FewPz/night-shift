import { type Group, loadVolume, saveVolume } from "../../lib/storage";
import type { Mixer } from "./mixer";
import type { Mood } from "./pieces";
import type { Sound } from "./table";

/** Browsers keep a page silent until somebody does one of these. */
const GESTURES = ["pointerdown", "pointerup", "keydown"] as const;
/** Seconds in which a volume changes, so that nothing clicks. */
const FOLLOWS = 0.02;
const GROUPS = ["effects", "music"] as const;

/** Everything that makes sounds is only loaded now, because a page has enough to load before the first click. */
async function open(context: AudioContext) {
  const [{ Library }, { Mixer }, { Music }, { outputOf }] = await Promise.all([import("./library"), import("./mixer"), import("./music"), import("./output")]);
  const output = outputOf(context);
  const library = new Library(context);
  return { output, library, mixer: new Mixer(context, output.effects, library), music: new Music(context, output.music, library) };
}

/** The one way in which this page can be heard. It is there from the first click or key on, for as long as the page is open. */
class Speakers {
  private context: AudioContext | undefined;
  private opened: Awaited<ReturnType<typeof open>> | undefined;
  private readonly volumes: Record<Group, number> = { effects: 0, music: 0 };
  /** Every page has the music of the launch page until a match says something else. */
  private mood: Mood | undefined = "launch";
  private wanted: readonly Sound[] = ["button", "paper"];

  /** Waits for somebody who wants to hear something, and lets buttons and paper be heard. Returns what ends that. */
  attach(): () => void {
    for (const group of GROUPS) this.volumes[group] = loadVolume(group);
    const listening = new AbortController();
    const how = { capture: true, signal: listening.signal };
    for (const gesture of GESTURES) window.addEventListener(gesture, () => this.context?.state !== "running" && this.settle(), how);
    document.addEventListener("visibilitychange", () => this.settle(), how);
    document.addEventListener("click", ({ target }) => {
      const used = target instanceof Element ? target.closest("button, a, input[type=range]") : null;
      if (used) this.mixer?.play(used.closest(".paper") ? "paper" : "button");
    }, how);
    return () => listening.abort();
  }

  /** What plays the effects, as long as somebody can hear them. */
  get mixer(): Mixer | undefined {
    return this.context?.state === "running" && this.volumes.effects > 0 ? this.opened?.mixer : undefined;
  }

  /** Gets sounds ready that will be needed. */
  prepare(sounds: readonly Sound[]): void {
    this.wanted = sounds;
    this.settle();
  }

  /** Ends every effect, even if nobody can hear them right now, or they would go on once somebody can. */
  silence(): void {
    this.opened?.mixer.silence();
  }

  /** Goes over to other music, or to none. */
  play(mood: Mood | undefined): void {
    this.mood = mood;
    this.settle();
  }

  /** `share` goes from 0 to 1. */
  setVolume(group: Group, share: number): void {
    this.volumes[group] = share;
    saveVolume(group, share);
    this.settle();
  }

  /** Brings everything to how it should be now. What nobody can hear is not worked out either. */
  private settle(): void {
    const { volumes, opened } = this;
    const isHeard = !document.hidden && GROUPS.some((group) => volumes[group] > 0);
    if (!this.context) {
      if (!isHeard || !navigator.userActivation.isActive) return;
      this.context = new AudioContext();
      void open(this.context).then((next) => {
        this.opened = next;
        this.settle();
      });
    }
    // A browser that refuses is asked again with the next click.
    (isHeard ? this.context.resume() : this.context.suspend()).catch(() => {});
    if (!opened) return;
    const { output, library, music } = opened;
    for (const group of GROUPS) output[group].gain.setTargetAtTime(volumes[group] ** 2, this.context.currentTime, FOLLOWS);
    if (volumes.effects > 0) library.want(this.wanted);
    else this.silence();
    music.play(volumes.music > 0 ? this.mood : undefined);
  }
}

export const speakers = new Speakers();
