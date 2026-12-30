import { expect, test } from "bun:test";
import { STABS } from "../src/game/figure/kill";
import { CAUGHT, lastsFor, type SceneName } from "../src/game/scene/ending";
import { EFFECTS } from "../src/game/sound/made/effects";
import { RATE } from "../src/game/sound/made/kit";
import { CLIMBS, ScorePlayer, scoreOf } from "../src/game/sound/score";

const SCENES: readonly SceneName[] = ["caught", "burnt", "fled", "dark"];

/** What is played in a scene, and when, if there are so many pictures a second. */
function heard(name: SceneName, rate: number, from = 0) {
  const [played, held] = [[] as { sound: string; now: number }[], new Set<string>()];
  let now = from;
  const mixer = { play: (sound: string) => void played.push({ sound, now }), hold: (_: string, sound: string) => void held.add(sound) };
  const score = new ScorePlayer(name, "skirt");
  for (; now < lastsFor(name); now += 1 / rate) score.hear(mixer, now);
  return { played, held };
}

test("everything in a scene is heard once, however slow the pictures come", () => {
  for (const name of SCENES) {
    const all = scoreOf(name, "skirt").moments;
    for (const { at } of all) expect(at).toBeLessThan(lastsFor(name) - 0.5);
    for (const rate of [60, 7]) expect(heard(name, rate).played.map(({ sound }) => sound).sort()).toEqual(all.map(({ sound }) => sound).sort());
  }
});

test("a scene is never without a sound for long", () => {
  for (const name of SCENES) {
    const { played, held } = heard(name, 60);
    const moments = [0, ...played.map(({ now }) => now), lastsFor(name)];
    for (const [i, now] of moments.slice(1).entries()) expect(now - moments[i]!).toBeLessThan(2.3);
    expect(held.has(name === "fled" ? "wind" : "static")).toBe(true);
  }
});

test("every stab is heard when it goes in, and what climbs ends with the first one", () => {
  const { played } = heard("caught", 60);
  const when = (sound: string) => played.filter((one) => one.sound === sound).map(({ now }) => now);
  const stabs = STABS.map((at) => CAUGHT.kills + at);
  for (const [i, now] of when("gore").entries()) expect(now).toBeCloseTo(stabs[i]!, 1);
  expect(when("climbs")[0]! + CLIMBS).toBeCloseTo(stabs[0]!, 1);
  expect(EFFECTS.climbs()[0]!.length / RATE).toBeCloseTo(CLIMBS);
  // Its heart stops with the last stab, and nobody breathes after that.
  expect(Math.max(...when("heart"), ...when("breath-woman"))).toBeLessThan(stabs[2]!);
});

test("whoever comes back in the middle of a scene does not hear all of it at once", () => {
  const first = heard("caught", 60, 5).played.filter(({ now }) => now === 5).map(({ sound }) => sound);
  // Only the last stab, and what follows it.
  expect(first.sort()).toEqual(["boom", "climbs", "dies-woman", "fall", "gore"]);
});
