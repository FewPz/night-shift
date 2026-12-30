import { IT_BUILDING, isAlongX, OPENINGS, places } from "@night-shift/shared/map";
import { MathUtils, Vector3 } from "three";
import { landed, LEAKS } from "../particles/places";
import { EXITS } from "./happenings";
import type { Mixer } from "./mixer";
import { BREATHES, SOUNDS } from "./table";

const { data } = IT_BUILDING;

/** Where the wind gets in: at the windows of the outer walls, at the glass front, and under the ways out. */
const WINDS: readonly Vector3[] = [
  ...data.walls.flatMap(({ from, to, y, open = [] }) =>
    open.flatMap(({ kind, at }) => {
      if (kind !== "wideWindow" && kind !== "galleryWindow") return [];
      const { bottom, top } = OPENINGS[kind];
      const high = y + (bottom + top) / 2;
      return [isAlongX(from, to) ? new Vector3(at, high, from[1]) : new Vector3(from[0], high, at)];
    }),
  ),
  ...data.curtains.flatMap(({ points, y }) => points.slice(1).map(([x, z], i) => new Vector3((x + points[i]![0]) / 2, y + 2, (z + points[i]![1]) / 2))),
  ...EXITS,
];

/** The lamps that fail hum, and which room they are in. */
const LAMPS = data.rooms.filter(({ light }) => light.flicker).flatMap((room) =>
  data.lamps.flatMap(places).filter(([x, y, z]) => x > room.x[0] && x < room.x[1] && z > room.z[0] && z < room.z[1] && y > room.y && y < room.y + 4.5).map(([x, y, z]) => ({ at: new Vector3(x, y, z), room: room.id })),
);
/** Where drops land. */
const DROPS = LEAKS.map(({ from: [x, , z], floor }) => new Vector3(x, floor, z));
const BELLS = data.fixtures.filter(({ kind }) => kind === "alarm").map(({ at: [x, z], y }) => new Vector3(x, y + 2.2, z));

/** Seconds between two looks at what is near. */
const LOOKS = 0.5;
/** Seconds in which no other drop is heard after one, and between two times that metal is heard from somewhere far away. */
const [DRIPS, CREAKS] = [[1.5, 7], [22, 55]] as const;
/** What that is. None of it comes twice in a row. */
const SOMEWHERE = ["metal", "timber", "gecko", "thunder", "overhead", "chants", "phone"] as const;
/** Seconds between two times that something very low swells up. */
const GLOOMS = [38, 75] as const;
/** It seems to come from so many metres away. */
const FAR = 9;
/** Seconds for which the alarm is as loud as it can be, in which it gets quieter, and what is left of it then. */
const [WARNS, CALMS, CALM] = [9, 6, 0.4];

/** What the building sounds like when nobody does anything. */
export class Surroundings {
  private lookedAt = Number.NEGATIVE_INFINITY;
  private near = { winds: [] as Near[], lamps: [] as Near[], bells: [] as Near[], drops: [] as Near[] };
  /** How many drops had landed in each of the near places. */
  private readonly landed = new Map<number, number>();
  private dripsAt = 0;
  private creaksAt: number | undefined;
  private gloomsAt: number | undefined;
  private lastCreak: (typeof SOMEWHERE)[number] | undefined;
  private warnsSince: number | undefined;

  /** Called for every picture. `now` and `clock` are in seconds: the first one goes on for as long as the page is open, and the lights follow the second one. */
  hear(mixer: Pick<Mixer, "play" | "hold">, ears: Vector3, { now, clock, darkRoom, finale }: { now: number; clock: number; darkRoom: string; finale: boolean }): void {
    if (now - this.lookedAt > LOOKS) {
      this.lookedAt = now;
      this.near = { winds: nearest(WINDS, ears, 2), lamps: nearest(LAMPS.map(({ at }) => at), ears, 2), bells: nearest(BELLS, ears, 2), drops: nearest(DROPS, ears, 5).filter(({ at }) => at.distanceTo(ears) < SOUNDS.drip.reach) };
    }
    mixer.hold("room", "room");
    // Every window is a little different, because the same wind twice would be heard as one.
    for (const { i, at } of this.near.winds) mixer.hold(`wind ${i}`, "wind", { at, faster: 0.88 + 0.06 * (i % 5) });
    for (const { i, at } of this.near.lamps) if (LAMPS[i]!.room !== darkRoom) mixer.hold(`lamp ${i}`, "lamp", { at });

    for (const { i, at } of this.near.drops) {
      const count = landed(LEAKS[i]!, clock);
      // Whoever looks at it sees it land.
      const lands = count === (this.landed.get(i) ?? count) + 1;
      this.landed.set(i, count);
      if (!lands || now < this.dripsAt) continue;
      this.dripsAt = now + MathUtils.randFloat(...DRIPS);
      mixer.play("drip", { at });
    }
    this.creaksAt ??= now + MathUtils.randFloat(...CREAKS);
    if (now > this.creaksAt) {
      this.creaksAt = now + MathUtils.randFloat(...CREAKS);
      const way = MathUtils.randFloat(0, 2 * Math.PI);
      const others = SOMEWHERE.filter((sound) => sound !== this.lastCreak);
      const sound = others[Math.floor(Math.random() * others.length)]!;
      this.lastCreak = sound;
      mixer.play(sound, { at: new Vector3(ears.x + FAR * Math.sin(way), ears.y + (sound === "overhead" ? FAR / 2 : 0), ears.z + FAR * Math.cos(way)), faster: MathUtils.randFloat(0.82, 1.06) });
    }
    this.gloomsAt ??= now + MathUtils.randFloat(4, 12);
    // The finale has no time for that.
    if (now > this.gloomsAt && !finale) {
      this.gloomsAt = now + MathUtils.randFloat(...GLOOMS);
      mixer.play("gloom");
    }

    this.warnsSince = finale ? (this.warnsSince ?? now) : undefined;
    if (this.warnsSince === undefined) return;
    const strength = MathUtils.mapLinear(MathUtils.clamp(now - this.warnsSince - WARNS, 0, CALMS), 0, CALMS, 1, CALM);
    for (const { i, at } of this.near.bells) mixer.hold(`alarm ${i}`, "alarm", { at, strength }, clock % BREATHES);
  }
}

interface Near {
  i: number;
  at: Vector3;
}
const nearest = (all: readonly Vector3[], to: Vector3, count: number): Near[] =>
  all.map((at, i) => ({ i, at })).sort((a, b) => a.at.distanceToSquared(to) - b.at.distanceToSquared(to)).slice(0, count);
