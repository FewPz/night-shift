/** Milliseconds before each of the next tries. A connection that is gone for a moment, as on a train, is mostly back by then. */
const PAUSES = [400, 1500, 4000] as const;

/** Loads something, and tries again if that fails. The building needs about a hundred files, and with one of them missing nobody could play. */
export async function again<T>(load: () => Promise<T>, pauses: readonly number[] = PAUSES): Promise<T> {
  for (const pause of pauses) {
    try {
      return await load();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
  return load();
}
