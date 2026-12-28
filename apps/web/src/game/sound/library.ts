import { takesOf } from "./hearing";
import type { Made } from "./made/make.worker";
import type { Instrument } from "./pieces";
import type { Sound } from "./table";

type Name = Sound | Instrument;

const files = import.meta.glob<string>("../../assets/sounds/*.mp3", { query: "?url", import: "default", eager: true });
const urlOf = (name: Name) => files[`../../assets/sounds/${name}.mp3`];

/** All sounds that are ready. Some are recorded, and the others are made here, away from the page, once. */
export class Library {
  private readonly ready = new Map<Name, readonly AudioBuffer[]>();
  private readonly wanted = new Set<Name>();

  constructor(private readonly context: BaseAudioContext) {}

  /** Every take of a sound, or none as long as it is not ready. */
  takes(name: Name): readonly AudioBuffer[] {
    return this.ready.get(name) ?? [];
  }

  /** Gets these sounds ready. */
  want(names: readonly Name[]): void {
    const missing = names.filter((name) => !this.wanted.has(name));
    for (const name of missing) this.wanted.add(name);
    // Without a sound the game goes on. It is tried again the next time.
    for (const name of missing) if (urlOf(name)) this.load(name, urlOf(name)!).catch(() => this.wanted.delete(name));
    const made = missing.filter((name) => !urlOf(name));
    if (made.length > 0) this.make(made);
  }

  private async load(name: Name, url: string): Promise<void> {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
    const recording = await this.context.decodeAudioData(await answer.arrayBuffer());
    this.keep(name, takesOf(recording.getChannelData(0), recording.sampleRate), recording.sampleRate);
  }

  private make(names: readonly Name[]): void {
    const worker = new Worker(new URL("./made/make.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: { name, takes, rate, isLast } }: MessageEvent<Made>) => {
      this.keep(name, takes, rate);
      if (isLast) worker.terminate();
    };
    worker.postMessage(names);
  }

  private keep(name: Name, takes: readonly Float32Array<ArrayBuffer>[], rate: number): void {
    this.ready.set(
      name,
      takes.map((samples) => {
        const buffer = this.context.createBuffer(1, samples.length, rate);
        buffer.copyToChannel(samples, 0);
        return buffer;
      }),
    );
  }
}
