/** How long somebody waits at most for the graphics card to say that it is done, in milliseconds. */
export const MOST_PATIENCE = 6000;

type Card = Pick<WebGL2RenderingContext, "fenceSync" | "getSyncParameter" | "deleteSync" | "flush" | "SYNC_GPU_COMMANDS_COMPLETE" | "SYNC_STATUS" | "UNSIGNALED">;

/**
 * Begins to wait until the graphics card is done with everything that it has got so far, and returns what tells that. It has to be
 * asked with every picture until it says yes.
 *
 * A browser only looks for the answer when it gets something to do for this page, or when it has nothing else to do. Beside another
 * page that draws all the time that is never, so it gets something with every question. And nobody is kept out of a room for good,
 * because all that they would miss is a smooth first moment.
 */
export function waitForCard(card: Card, now: () => number = () => performance.now()): () => boolean {
  const sync = card.fenceSync(card.SYNC_GPU_COMMANDS_COMPLETE, 0);
  card.flush();
  const until = now() + MOST_PATIENCE;
  return () => {
    if (!sync) return true;
    if (card.getSyncParameter(sync, card.SYNC_STATUS) === card.UNSIGNALED && now() < until) {
      card.flush();
      return false;
    }
    card.deleteSync(sync);
    return true;
  };
}
