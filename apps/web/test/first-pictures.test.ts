import { expect, test } from "bun:test";
import { MOST_PATIENCE, waitForCard } from "../src/game/scene/first-pictures";

/** A graphics card that is done after it was asked `asks` times. */
function cardWith(asks: number, sync: WebGLSync | null = {} as WebGLSync) {
  const calls = { asked: 0, flushed: 0, deleted: 0 };
  const card = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, UNSIGNALED: 3,
    fenceSync: () => sync,
    getSyncParameter: () => (++calls.asked > asks ? 4 : 3),
    deleteSync: () => void calls.deleted++,
    flush: () => void calls.flushed++,
  };
  return { calls, card: card as never };
}

test("waits until the card is done, and gives it something to do with every question", () => {
  const { calls, card } = cardWith(3);
  const isDone = waitForCard(card, () => 0);
  expect([isDone(), isDone(), isDone(), isDone()]).toEqual([false, false, false, true]);
  expect(calls).toEqual({ asked: 4, flushed: 4, deleted: 1 });
});

test("keeps nobody out for good if the card never answers", () => {
  const { calls, card } = cardWith(Infinity);
  let time = 500;
  const isDone = waitForCard(card, () => time);
  time += MOST_PATIENCE - 1;
  expect(isDone()).toBe(false);
  time += 1;
  expect([isDone(), calls.deleted]).toEqual([true, 1]);
});

test("does not wait for a card that cannot tell", () => {
  expect(waitForCard(cardWith(Infinity, null).card, () => 0)()).toBe(true);
});
