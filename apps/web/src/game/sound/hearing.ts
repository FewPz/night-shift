/** Below this, a recording is silent, and it is cut where that lasts for so many seconds. A little of the silence is kept on both sides. */
const [SILENT, PAUSE, KEPT] = [0.004, 0.2, 0.004];

/** The takes of a sound that one file has one after another. Every browser adds another little silence when it unpacks a file, and this takes it away. */
export function takesOf(recording: Float32Array, rate: number): Float32Array<ArrayBuffer>[] {
  const takes: Float32Array<ArrayBuffer>[] = [];
  let [first, last] = [-1, -1];
  for (let i = 0; i <= recording.length; i++) {
    if (Math.abs(recording[i] ?? 0) > SILENT) {
      if (first < 0) first = i;
      last = i;
    } else if (first >= 0 && (i === recording.length || i - last > PAUSE * rate)) {
      takes.push(new Float32Array(recording.slice(Math.max(0, first - KEPT * rate), last + KEPT * rate)));
      first = -1;
    }
  }
  return takes;
}
