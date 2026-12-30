// Cuts the sounds that code cannot make out of recordings, with ffmpeg: bun run sounds [name …]
import { existsSync } from "node:fs";
import { join } from "node:path";
import { takesOf } from "../../apps/web/src/game/sound/hearing";
import { add, by, chances, echo, filter, finish, noise, RATE, tone, type Wave } from "../../apps/web/src/game/sound/made/kit";
import { CACHE } from "./sources";

/** Their page has no address that a script could download them from, so somebody has to unpack them here, see CREDITS.md. */
const RECORDINGS = join(CACHE, "nox-sound");
/** Single recordings from many places, which CREDITS.md names as well. */
const FREE = join(CACHE, "free-sound");
const OUTPUT = join(import.meta.dir, "../../apps/web/src/assets/sounds");
/** Seconds of silence before the first take and after each of them. The game finds them by that. */
const [BEGINS, PAUSE] = [0.05, 0.3];

function ffmpeg(how: readonly string[], input?: Wave): Uint8Array<ArrayBuffer> {
  const { success, stdout, stderr } = Bun.spawnSync(["ffmpeg", "-v", "error", ...how], { stdin: input && new Uint8Array(input.buffer) });
  if (!success) throw new Error(stderr.toString());
  return new Uint8Array(stdout);
}
const SAMPLES = ["-f", "f32le", "-ar", String(RATE), "-ac", "1"] as const;
const read = (file: string): Wave => new Float32Array(ffmpeg(["-i", file, ...SAMPLES, "-"]).buffer);
const highest = (of: Wave) => of.reduce((most, x) => Math.max(most, Math.abs(x)), 0);

interface Cut {
  /** Seconds in the recording, if it is not all of it. */
  from?: number;
  to?: number;
  /** Only what is above and below these pitches, in hertz. */
  above?: number;
  below?: number;
  faster?: number;
  /** Seconds in which it goes at its end, and the share of its peak from which on that is only noise. */
  fades?: number;
  noise?: number;
  also?: (of: Wave) => Wave;
}

/** One take, without the silence around it. */
function take(name: string, { from = 0, to = Infinity, above = 60, below, faster = 1, fades = 0.04, noise = 0.006, also }: Cut = {}): Wave {
  // Only the names in the second folder have an ending.
  const file = name.includes(".") ? join(FREE, name) : join(RECORDINGS, `${name}.wav`);
  if (!existsSync(file)) throw new Error(`${file} is missing, see CREDITS.md`);
  let x: Wave = read(file).slice(Math.round(from * RATE), Math.round(to * RATE));
  x = filter(filter(x, "high", above), "high", above);
  if (below) x = filter(filter(x, "low", below), "low", below);
  if (faster !== 1) x = add(x.length / RATE / faster, [x, 1, 0, faster]);
  if (also) x = also(x);
  const peak = highest(x);
  const [first, last] = [x.findIndex((v) => Math.abs(v) > 0.02 * peak), x.findLastIndex((v) => Math.abs(v) > noise * peak)];
  return finish(x.slice(Math.max(0, first - 0.002 * RATE), last + 1), { to: fades });
}
const many = (name: string, numbers: readonly number[], cut?: Cut) => numbers.map((n) => take(`${name}_${String(n).padStart(2, "0")}`, cut));
const parts = (name: string, all: readonly (readonly [from: number, to: number])[], cut: Cut) => all.map(([from, to]) => take(name, { ...cut, from, to }));

const random = chances(77);
/** A voice out of a broken screen: only the middle pitches, torn by the mains, with some of its snow. */
function broken(of: Wave): Wave {
  const narrow = filter(filter(of, "high", 140), "low", 2600);
  const loud = highest(narrow);
  const torn = by(narrow.map((v) => Math.tanh((3.2 * v) / loud)), (t) => 0.62 + 0.38 * Math.tanh(4 * Math.sin(2 * Math.PI * 50 * t)));
  let follows = 0;
  const snow = filter(noise(of.length / RATE + 0.01, random), "band", 2400, 0.8).slice(0, of.length).map((v, i) => v * (follows += (Math.abs(torn[i]!) - follows) * 0.004));
  return add(of.length / RATE, [torn], [snow, 0.9]);
}
/** The breath of what lives in it, which is only a little torn. */
function rotten(of: Wave): Wave {
  const narrow = filter(of, "low", 2600);
  return add(of.length / RATE, [by(narrow, (t) => 0.85 + 0.15 * Math.sin(2 * Math.PI * 50 * t))], [filter(narrow, "band", 330, 3), 0.8]);
}
/** From the other end of the building. */
const far = (dark: number) => (of: Wave) => add(of.length / RATE + 3, [echo(filter(filter(of, "low", dark), "high", 90), 4, dark)]);
/** Clothes fall, and so does whoever wears them, a moment later. */
const heavy = (loud: number, at: number) => (of: Wave) =>
  add(of.length / RATE, [of], [by(tone(0.3, (t) => 48 + 60 * Math.exp(-t / 0.03)), (t) => Math.min(1, t / 0.004) * Math.exp(-t / 0.07)), loud, at]);

/** A tape that somebody has played too often: its pitch drifts. */
const worn = (of: Wave): Wave => {
  let at = 0;
  return of.map((_, i) => {
    at += 1 + 0.018 * Math.sin((2 * Math.PI * 0.7 * i) / RATE) + 0.006 * Math.sin((2 * Math.PI * 4.3 * i) / RATE);
    const n = Math.floor(at);
    return (of[n] ?? 0) + ((of[n + 1] ?? 0) - (of[n] ?? 0)) * (at - n);
  });
};
/** Out of the same screen, in an empty hall. */
const hall = (how: (of: Wave) => Wave, seconds: number, loud: number) => (of: Wave) => {
  const heard = how(of);
  const all = heard.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
  return add(of.length / RATE + seconds * 0.7, [heard, 1 / all], [echo(filter(heard, "low", 1800), seconds, 1500), loud / all]);
};
/** The screen gives up: more and more is missing. */
function failing(of: Wave): Wave {
  const long = of.length / RATE;
  const gaps = Array.from({ length: Math.ceil(long * 16) + 1 }, () => random());
  let open = 1;
  return broken(of).map((v, i) => v * (open += ((gaps[Math.floor((i / RATE) * 16)]! > 0.75 * (i / of.length) ** 1.5 ? 1 : 0.06) - open) * 0.01));
}
/** Comes and goes so slowly that nobody notices when. */
const slowly = (seconds: number) => (of: Wave) => by(of, (t) => Math.sin((Math.PI / 2) * Math.min(1, t / seconds)) ** 2);
/** So loud that it breaks up: what is too low for small speakers is heard by its overtones there. */
const driven = (much: number, dark: number) => (of: Wave) => {
  const loud = highest(of);
  return filter(of.map((v) => Math.tanh((much * v) / loud)), "low", dark);
};
/** Several recordings at once, each as loud as it can be. */
const together = (seconds: number, ...all: readonly (readonly [of: Wave, loud: number, at?: number])[]) => finish(add(seconds, ...all), { to: 0.3 });

const [MAN, WOMAN, GHOST, CAR, TRUCK] = ["Voice_Male_V1", "Voice_Female_V1", "Voice_Male_V2", "Vehicle_Car", "Vehicle_Truck"] as const;
const PANTS = { below: 9000, fades: 0.08 } as const;
const BREATHES = { faster: 0.6, above: 90, fades: 0.4, also: rotten } as const;
const CREAKS = { above: 200, faster: 0.8, fades: 0.1 } as const;
const DISTANT = { fades: 0.8, noise: 0.02 } as const;
const HUMS = { above: 120, faster: 0.88, fades: 0.5, also: hall((of) => broken(worn(of)), 2.6, 0.5) } as const;
const SHRIEKS = { above: 200, fades: 0.3, also: hall(broken, 2, 0.45) } as const;
const GLOOM = { above: 32, below: 900, fades: 8, noise: 0, also: slowly(6) } as const;

/** What each sound is made of. A low `rate` and few `kbits` are enough for what has no high pitches. */
const SOUNDS: Readonly<Record<string, { rate?: number; kbits?: number; takes: () => Wave[] }>> = {
  "walk-tile": { takes: () => many("Footsteps_Tile_Walk", [3, 4, 5, 6, 7, 8], { above: 90 }) },
  "run-tile": { takes: () => many("Footsteps_Tile_Run", [1, 2, 3, 4, 5, 6], { above: 90 }) },
  "walk-stone": { takes: () => many("Footsteps_Rock_Walk", [3, 4, 5, 7, 8, 9], { above: 80 }) },
  "run-stone": { takes: () => many("Footsteps_Rock_Run", [2, 4, 5, 8, 9, 10], { above: 80 }) },
  "walk-wood": { takes: () => many("Footsteps_Wood_Walk", [1, 2, 4, 6, 8, 10]) },
  "run-wood": { takes: () => many("Footsteps_Wood_Run", [1, 3, 4, 5, 6, 7]) },

  "hurt-man": { takes: () => many(`${MAN}_Hit_Short_Mono`, [4, 6, 7, 10, 11], { above: 80 }) },
  "hurt-woman": { takes: () => many(`${WOMAN}_Hit_Short_Mono`, [1, 2, 5, 7, 10], { above: 120 }) },
  "groan-man": { takes: () => many(`${MAN}_Pain_Mono`, [14, 16, 17], { above: 80 }) },
  "groan-woman": { takes: () => [take(`${WOMAN}_Pain_Mono_03`, { above: 120 }), take(`${WOMAN}_Pain_Mono_07`, { from: 0.62, above: 120 }), take(`${WOMAN}_Pain_Mono_08`, { above: 120 })] },
  "dies-man": { takes: () => many(`${GHOST}_Sigh_Mono`, [1, 4], { above: 90, fades: 0.2 }) },
  "dies-woman": { takes: () => many(`${WOMAN}_Sigh_Mono`, [10, 11], { above: 120, fades: 0.2 }) },
  "effort-man": { takes: () => many(`${MAN}_Effort_Mono`, [3, 6, 8], { above: 80 }) },
  "effort-woman": { takes: () => [take(`${WOMAN}_Effort_Mono_05`, { above: 120 }), take(`${WOMAN}_Effort_Mono_07`, { from: 0.35, above: 120 })] },
  "breath-man": { kbits: 56, takes: () => parts(`${MAN}_Breath_Mouth_Fast_Sequence_Mono_03`, [[2.53, 3.56], [3.57, 4.65], [4.66, 5.74], [5.75, 6.88], [6.9, 7.98]], { ...PANTS, above: 120 }) },
  "breath-woman": { kbits: 56, takes: () => parts(`${WOMAN}_Breath_Strong_Sequence_Mono_01`, [[0.46, 1.4], [1.41, 2.45], [2.46, 3.5], [3.51, 4.64], [4.65, 5.7]], { ...PANTS, above: 160 }) },

  "breath-ghost": {
    rate: 22050, kbits: 32,
    takes: () => [...parts(`${GHOST}_Breath_Frozen_Mono_01`, [[3.95, 6.3], [0.02, 2.05]], BREATHES), take(`${GHOST}_Breath_Mouth_Moderate_Sequence_Mono_02`, { ...BREATHES, from: 3.85, to: 5.3 })],
  },
  growl: { rate: 32000, kbits: 48, takes: () => many(`${GHOST}_Attack_Short_Mono`, [2, 3, 8], { faster: 0.62, also: broken }) },

  padlock: { takes: () => [take(`${CAR}_Keys_Mono_01`, { to: 0.5, above: 200 }), take(`${TRUCK}_Keys_Interior_Mono_04`, { from: 0.5, above: 200 }), take(`${TRUCK}_Keys_Interior_Mono_02`, { to: 0.6, above: 200 })] },
  latch: { takes: () => [take(`${CAR}_Glove_Box_Interior_Mono_02`, { from: 0.2, above: 120 }), take(`${CAR}_Glove_Box_Interior_Mono_03`, { above: 120 }), take(`${TRUCK}_Buttons_Interior_Mono_09`, { above: 120 })] },
  strain: { takes: () => ([[1, 0.8, 1.3], [2, 2.03, 2.4], [3, 1.6, 2]] as const).map(([n, from, to]) => take(`${TRUCK}_Body_Movement_Interior_Mono_0${n}`, { ...CREAKS, from, to })) },
  "lid-open": { takes: () => [take(`${CAR}_Trunk_Open_Button_Mono`, { from: 0.24, above: 80 }), take(`${CAR}_Glove_Box_Interior_Mono_01`, { above: 80, faster: 0.85 })] },
  "lid-shut": { takes: () => many(`${TRUCK}_Back_Door_Closing_Exterior_Mono`, [1, 3], { above: 70, faster: 1.2 }) },
  slam: { takes: () => many(`${TRUCK}_Trunk_Closing_Mono`, [3, 8], { faster: 1.08 }) },
  rummage: {
    takes: () => [
      take(`${CAR}_Button_Movement_Mono_01`, { above: 250 }),
      take("Cloth_Coat_PickUp_Stereo", { from: 0.12, to: 0.72, above: 200, also: (of) => filter(of, "low", 5000) }),
      take(`${CAR}_Keys_Mono_03`, { above: 250 }),
      take(`${CAR}_Button_Movement_Mono_02`, { above: 250 }),
    ],
  },
  take: { takes: () => [take("Backpack_Small_Polyester_PickUp_Stereo", { to: 0.4, above: 90 }), take("Cloth_Coat_PickUp_Stereo", { to: 0.45, above: 90 })] },
  drop: { takes: () => [take(`${TRUCK}_Buttons_Interior_Mono_03`, { to: 0.4, above: 90 }), take("Backpack_Medium_Polyester_Drop_Stereo", { from: 0.15, to: 0.5, above: 80 })] },
  fall: {
    takes: () => [
      take("Backpack_Medium_Polyester_Drop_Stereo", { to: 0.7, faster: 0.72, above: 45, also: heavy(0.5, 0.33) }),
      take("Cloth_Winter_Coat_Throw_Moderate_Stereo", { to: 0.8, faster: 0.8, above: 45, also: heavy(0.3, 0.44) }),
    ],
  },

  "part-in": { takes: () => [take(`${CAR}_Seat_Belt_Mono_01`, { to: 0.5, above: 150 }), take(`${TRUCK}_Seat_Belt_Mono_01`, { to: 0.5, above: 150 })] },
  key: {
    kbits: 56,
    takes: () => [
      take(`${CAR}_Button_Mono_02`, { to: 0.12, above: 150 }),
      ...parts(`${CAR}_Button_Mono_01`, [[0, 0.12], [0.16, 0.3]], { above: 150 }),
      ...many(`${TRUCK}_Buttons_Interior_Mono`, [6, 1, 10, 5], { to: 0.12, above: 200 }),
    ],
  },
  drive: { takes: () => many(`${TRUCK}_Buttons_Interior_Mono`, [11, 13, 15], { to: 0.6, above: 120 }) },

  "lift-opens": { takes: () => many(`${TRUCK}_Sliding_Door_Opening_Mono`, [2], { above: 90, faster: 0.8, fades: 0.2 }) },
  "lift-closes": { takes: () => many(`${TRUCK}_Sliding_Door_Closing_Mono`, [2], { above: 90, faster: 0.8 }) },
  "door-shuts": { takes: () => many(`${TRUCK}_Door_Closing_Exterior_Mono`, [4, 5], { above: 45, faster: 0.85 }) },
  "exit-opens": { takes: () => many(`${TRUCK}_Door_Opening_Interior_Mono`, [1, 2], { faster: 0.85 }) },
  // The ghost was somebody once. It hums what she hummed, moans, cries out when it sees somebody, laughs when they fall, and burns.
  hums: { rate: 22050, kbits: 24, takes: () => [[0.6, 4.7], [5.5, 9.9]].map(([from, to]) => take("ghostly_humming.ogg", { ...HUMS, from, to })) },
  moans: { rate: 22050, kbits: 24, takes: () => [1, 2].map((n) => take(`ghost_moan_${n}.wav`, { above: 70, faster: 0.85, fades: 0.5, also: hall(rotten, 2.4, 0.4) })) },
  shrieks: {
    rate: 22050, kbits: 32,
    takes: () => [
      take("female_scream_1.ogg", { ...SHRIEKS, from: 0.62, to: 1.5, faster: 0.72 }),
      take("ahhh.mp3", { ...SHRIEKS, to: 1.9, faster: 0.82 }),
      take("screams_0.ogg", { ...SHRIEKS, to: 1.4, faster: 0.6 }),
    ],
  },
  laughs: { rate: 22050, kbits: 32, takes: () => [take("ghostly_cackle_laugh_1.ogg", { above: 120, from: 0.4, to: 3.8, faster: 0.8, fades: 0.4, also: hall(broken, 2, 0.35) })] },
  wails: {
    rate: 22050, kbits: 40,
    takes: () => [
      together(6.5,
        [take("demonic_woman_scream.mp3", { above: 110, to: 3.4, faster: 0.66, fades: 0.8, also: hall(failing, 3, 0.45) }), 1],
        [take("ahhh.mp3", { above: 110, to: 2.4, faster: 0.5, fades: 0.8, also: failing }), 0.6, 0.25]),
    ],
  },
  // The scenes after a match: the ghost looks at whoever looks on, everything is over, and a fire breaks out.
  leers: { rate: 32000, kbits: 40, takes: () => [take("jumpscare.wav", { above: 45, to: 2.8, fades: 0.8 })] },
  boom: { rate: 22050, kbits: 32, takes: () => [together(5, [take("bassy_6.wav", { above: 34, fades: 1, also: driven(7, 1600) }), 0.8], [take("very_bassy_3.wav", { above: 34, fades: 1 }), 0.8], [take("very_bassy_3.wav", { above: 34, faster: 2, fades: 0.8, also: driven(9, 2400) }), 0.6], [take("bassy_6.wav", { above: 34, faster: 3.2, fades: 0.8, also: (of) => filter(driven(9, 2600)(of), "high", 220) }), 0.9], [heavy(1, 0)(new Float32Array(RATE * 0.4)), 0.35])] },
  flares: { rate: 32000, kbits: 40, takes: () => [together(2, [take("ignition.flac", { above: 90, faster: 0.75, fades: 0.3 }), 0.8, 0.1], [take("flame_0.ogg", { above: 40, faster: 0.45, fades: 0.4 }), 1, 0.15], [heavy(1, 0.15)(new Float32Array(RATE * 0.5)), 0.4])] },
  // What is heard now and then from somewhere: a storm, a gecko outside, the building, and somebody who prays or does not.
  thunder: { rate: 22050, kbits: 24, takes: () => [take("sfx100v2_thunder_01.ogg", { above: 40, faster: 0.8, fades: 1.5, also: (of) => add(of.length / RATE + 3, [filter(of, "low", 2600), 1 / highest(of)], [far(1100)(of), 0.5 / highest(far(1100)(of))]) })] },
  gecko: { rate: 22050, kbits: 24, takes: () => [take("tokay_gecko.ogg", { above: 250, below: 2400, from: 10.95, to: 18.1, noise: 0, fades: 1.5, also: far(1500) })] },
  timber: { rate: 22050, kbits: 24, takes: () => [[0, 2.7], [2.6, 5.2]].map(([from, to]) => take("tree_creak_0.ogg", { ...DISTANT, above: 90, from, to, faster: 0.55, also: far(1300) })) },
  chants: { rate: 22050, kbits: 24, takes: () => [take("wierdcreepyeffect.wav", { ...DISTANT, above: 120, from: 0.3, to: 2.2, faster: 0.5, also: far(1000) })] },
  // Very low, for a while, and then it is gone again.
  gloom: { rate: 22050, kbits: 24, takes: () => [take("lost_2.ogg", { ...GLOOM, from: 20, to: 44 })] },
  metal: {
    rate: 22050, kbits: 32,
    takes: () => [
      take(`${TRUCK}_Trunk_Opening_Stereo_01`, { ...DISTANT, faster: 0.45, also: far(900) }),
      take(`${TRUCK}_Trunk_Opening_Stereo_04`, { ...DISTANT, faster: 0.38, also: far(700) }),
      take(`${TRUCK}_Body_Movement_Interior_Mono_01`, { ...DISTANT, from: 0.8, to: 1.3, faster: 0.3, also: far(900) }),
    ],
  },
};

const words = process.argv.slice(2);
const unknown = words.filter((name) => !(name in SOUNDS));
if (unknown.length > 0) throw new Error(`there is no ${unknown.join(", ")}, only ${Object.keys(SOUNDS).join(", ")}`);

for (const name of words.length > 0 ? words : Object.keys(SOUNDS)) {
  const { rate = RATE, kbits = 64, takes } = SOUNDS[name]!;
  const all = takes();
  const at = all.map((_, i) => all.slice(0, i).reduce((sum, { length }) => sum + length / RATE + PAUSE, BEGINS));
  const joined = add(at.at(-1)! + all.at(-1)!.length / RATE + PAUSE, ...all.map((one, i) => [one, 1, at[i]] as const));
  const file = join(OUTPUT, `${name}.mp3`);
  ffmpeg(["-y", ...SAMPLES, "-i", "-", "-map_metadata", "-1", "-id3v2_version", "0", "-ar", String(rate), "-c:a", "libmp3lame", "-b:a", `${kbits}k`, "-compression_level", "0", file], joined);
  const found = takesOf(read(file), RATE).length;
  if (found !== all.length) throw new Error(`the game would find ${found} takes in ${name}, and not ${all.length}`);
  console.log(`[sounds] ${name}, ${all.length} takes, ${(Bun.file(file).size / 1000).toFixed(0)} KB`);
}
