/** How many files the page has begun to load for its scenes, and how many of them are ready. */
export interface FileCount {
  readonly begun: number;
  readonly ready: number;
}

let count: FileCount = { begun: 0, ready: 0 };
const listeners = new Set<() => void>();

function set(next: FileCount): void {
  count = next;
  for (const listener of listeners) listener();
}

/** Counts a file for whoever waits. One that fails is counted as well: whoever needs it says so. */
export async function counted<T>(file: Promise<T>): Promise<T> {
  set({ ...count, begun: count.begun + 1 });
  try {
    return await file;
  } finally {
    set({ ...count, ready: count.ready + 1 });
  }
}

export const filesLoaded = (): FileCount => count;

export function onFileLoaded(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
