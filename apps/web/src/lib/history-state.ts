/** What a page tells the next one. It stays with the entry in the history of the browser, and is in no address. */
declare module "@tanstack/react-router" {
  interface HistoryState {
    /** They pressed "เล่นเลย", and so many rooms had no place any more when they got there. */
    tries?: number;
    /** A public room did not wait for them. */
    isLate?: boolean;
    /** How many pages ago somebody was on the launch page, if they have only turned sheets of the binder since then. */
    away?: number;
  }
}
export {};
