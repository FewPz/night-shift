/** Decibels above which the limiter holds back, by how much, and in how many seconds it does so and lets go again. */
const LIMITER = { threshold: -9, ratio: 20, knee: 0, attack: 0.002, release: 0.12 } as const;
/** From here on, peaks are bent, so that nothing gets over the second one. */
const [BENDS, CEILING] = [0.6, 0.84];

/** Where everything goes that can be heard: two groups with a volume each, and behind them a limiter for both. */
export interface Output {
  effects: GainNode;
  music: GainNode;
  /** Of everything. */
  all: GainNode;
}

export function outputOf(context: BaseAudioContext): Output {
  const [effects, music, all] = [context.createGain(), context.createGain(), context.createGain()];
  const limiter = new DynamicsCompressorNode(context, LIMITER);
  // Every browser makes what it has limited louder again, by 0.6 times of what a full signal has lost.
  const undone = new GainNode(context, { gain: 10 ** ((0.6 * LIMITER.threshold * (1 - 1 / LIMITER.ratio)) / 20) });
  const ceiling = new WaveShaperNode(context, { curve: bent() });
  effects.connect(all);
  music.connect(all);
  all.connect(limiter).connect(undone).connect(ceiling).connect(context.destination);
  return { effects, music, all };
}

function bent(): Float32Array<ArrayBuffer> {
  const room = CEILING - BENDS;
  return Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1;
    const over = Math.abs(x) - BENDS;
    return over < 0 ? x : Math.sign(x) * (BENDS + room * Math.tanh(over / room));
  });
}
