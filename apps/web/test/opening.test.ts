import { expect, test } from "bun:test";
import { OPENING_MS } from "@night-shift/shared";
import { BOX_SIZES, type BoxKind } from "@night-shift/shared/map";
import { Bone, Group, Vector3 } from "three";
import { COURSES } from "../src/game/boxes/course";
import { Opening } from "../src/game/boxes/opening";
import { AtWork, KNEELING } from "../src/game/figure/at-work";
import type { FigureInfo } from "../src/game/figure/format";
import { Hand } from "../src/game/figure/hand";
import { type Cue, listen } from "../src/game/sound/cues";

const SIDES = ["L", "R"] as const;
const FINGERS = ["thumb", "index", "middle", "ring", "little"] as const;
const FRAME = 1 / 60;
/** Metres that a hand moves in one frame at most, even when it jerks back because it hurts, and from the last joint of a finger to what its tip touches. */
const [FASTEST, TIP] = [0.09, 0.03];

async function bonesOf(name: string) {
  const file = Bun.gunzipSync(await Bun.file(new URL(`../src/assets/figures/${name}.bin`, import.meta.url)).arrayBuffer()).buffer;
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, new DataView(file).getUint32(0, true)))) as FigureInfo;
  return () => {
    const group = new Group();
    const bones = info.bones.map(({ name }) => Object.assign(new Bone(), { name }));
    info.bones.forEach(({ parent, at }, i) => {
      const from = info.bones[parent]?.at ?? [0, 0, 0];
      bones[i]!.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      (bones[parent] ?? group).add(bones[i]!);
    });
    return { group, bones: Object.fromEntries(bones.map((bone) => [bone.name, bone])) as Record<string, Bone> };
  };
}
const FIGURES = { student: await bonesOf("student"), general: await bonesOf("general-box"), equipment: await bonesOf("equipment-box") };

class Box extends Opening {
  step(): void {
    this.move(FRAME);
  }
}

interface Ends {
  /** Seconds after which they let go, and after which the lid slips out of their hands. */
  gives?: number;
  slams?: number;
}
/** Somebody kneels in front of a box and opens it. Afterwards they stay there for a moment, and stand up. */
function open(kind: BoxKind, see: (box: Box, bones: Record<string, Bone>, time: number) => void, { gives = Infinity, slams = Infinity }: Ends = {}): void {
  const box = new Box(kind, ...(Object.values(FIGURES[kind]()) as [Group, Record<string, Bone>]), []);
  const { group, bones } = FIGURES.student();
  group.position.z = -BOX_SIZES[kind][2] / 2 - 0.5;
  group.rotation.y = Math.PI;
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const work = new AtWork(bones, hands, KNEELING);
  const long = OPENING_MS[kind] / 1000;
  const stops = Math.min(gives, slams);
  for (let frame = 0; frame * FRAME < Math.min(long + 1.6, stops + 1.6); frame++) {
    const time = frame * FRAME;
    const works = time < Math.min(long + 0.9, stops);
    if (Math.abs(time - slams) < FRAME / 2) box.slam();
    // The server says it in whole percents.
    Object.assign(box, { held: works, open: time >= long && stops === Infinity, worked: Math.min(1, Math.floor((Math.min(time, stops) / long) * 100) / 100) });
    box.step();
    for (const bone of Object.values(bones)) bone.quaternion.identity();
    bones["hips"]!.position.set(0, 0.95, 0);
    work.update(works ? box : undefined, group, time, FRAME);
    for (const side of SIDES) hands[side].update(FRAME);
    group.updateMatrixWorld(true);
    see(box, bones, time);
  }
}

const at = new Vector3();

for (const kind of ["general", "equipment"] as const) {
  test(`fingers are at the lid of a ${kind} box whenever it is pulled, and never in it`, () => {
    const { pulls } = COURSES[kind];
    open(kind, (box, bones, time) => {
      const isPulled = pulls.some(([from, , holds]) => time > from + 0.05 && time < from + holds + 0.1);
      if (!isPulled) return;
      for (const side of SIDES) {
        const far = FINGERS.map((finger) => box.outside(bones[`${finger}3${side}`]!.getWorldPosition(at)));
        expect(Math.min(...far)).toBeWithin(-0.001, TIP);
      }
    });
  });

  test(`hands never jump at a ${kind} box, whatever happens`, () => {
    const long = OPENING_MS[kind] / 1000;
    const times = Array.from({ length: 6 }, (_, i) => 0.6 + ((long - 0.7) * i) / 5);
    for (const ends of [{}, ...times.map((gives) => ({ gives })), ...times.map((slams) => ({ slams }))]) {
      const before = new Map<string, Vector3>();
      open(kind, (_, bones) => {
        for (const name of SIDES.flatMap((side) => FINGERS.map((finger) => `${finger}3${side}`))) {
          const now = bones[name]!.getWorldPosition(new Vector3());
          expect(before.get(name)?.distanceTo(now) ?? 0).toBeLessThan(FASTEST);
          before.set(name, now);
        }
      }, ends);
    }
  });

  test(`everybody hears once what happens at a ${kind} box`, () => {
    const heard: Partial<Record<Cue, number>> = {};
    const stop = listen((cue) => (heard[cue] = (heard[cue] ?? 0) + 1));
    open(kind, () => undefined);
    stop();
    const { pulls, cues } = COURSES[kind];
    expect(heard["strain"]).toBe(pulls.length + cues.filter(([, cue]) => cue === "strain").length);
    expect(heard["lid-open"]).toBe(1);
    expect(heard["lid-shut"]).toBeUndefined();
    expect(heard["rummage"]).toBe(1);
  });
}
