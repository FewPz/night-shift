import { describe, expect, test } from "bun:test";
import { BANDS } from "../src/game/sound/music";
import { KEYS, type Mood, type Note, PIECES } from "../src/game/sound/pieces";

/** Chance that is the same in every run. */
const chances = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** All notes of the first `seconds` of a piece. */
function notesOf(mood: Mood, seconds: number, seed = 5): Note[] {
  const piece = PIECES[mood](chances(seed));
  const notes: Note[] = [];
  for (let at = 0; at < seconds; ) {
    const part = piece();
    expect(part.seconds).toBeGreaterThan(0);
    notes.push(...part.notes.map((note) => ({ ...note, at: note.at + at })));
    at += part.seconds;
  }
  return notes;
}
const MOODS = Object.keys(PIECES) as Mood[];

describe("music", () => {
  test("every note is one that its instrument can play, and none lies in the past", () => {
    for (const mood of MOODS) {
      for (const { on, key, at, side } of notesOf(mood, 900)) {
        // Further away than that from the note that was made, it would sound like another instrument.
        expect(Math.min(...KEYS[on].map((made) => Math.abs(made - key)))).toBeLessThanOrEqual(5);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(Math.abs(side)).toBeLessThanOrEqual(1);
        expect(BANDS[mood]).toContain(on);
      }
    }
  });

  test("goes on without a loop that one could hear", () => {
    for (const mood of ["launch", "finale"] as const) {
      const parts = (seed: number) => {
        const piece = PIECES[mood](chances(seed));
        return Array.from({ length: 60 }, () => piece().notes.map(({ on, key }) => on + key).join(" "));
      };
      expect(new Set(parts(5)).size).toBeGreaterThan(40);
      expect(parts(5)).not.toEqual(parts(6));
    }
  });

  test("is hardly there in a match, and drives on in the finale", () => {
    expect(notesOf("match", 600).length).toBeLessThan(40);
    const beats = notesOf("finale", 60).filter(({ on }) => on === "pulse");
    for (let i = 1; i < beats.length; i++) expect(beats[i]!.at - beats[i - 1]!.at).toBeLessThan(0.6);
  });
});
