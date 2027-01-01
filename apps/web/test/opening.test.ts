import { expect, test } from "bun:test";
import { OPENING_MS } from "@night-shift/shared";
import { BOX_SIZES, type BoxKind } from "@night-shift/shared/map";
import { type Bone, Group, Vector3 } from "three";
import { COURSES } from "../src/game/boxes/course";
import { Opening } from "../src/game/boxes/opening";
import { AtWork, KNEELING } from "../src/game/figure/at-work";
import { Hand } from "../src/game/figure/hand";
import { InHand } from "../src/game/figure/in-hand";
import { type Cue, listen } from "../src/game/sound/cues";
import type { ThingView } from "../src/game/things/thing-view";
import { bonesOf, FASTEST, FINGERS, FRAME, SIDES, watchTips } from "./bones";

/** Metres from the last joint of a finger to what its tip touches. */
const TIP = 0.03;

const FIGURES = { student: await bonesOf("student"), general: await bonesOf("general-box"), equipment: await bonesOf("equipment-box") };

class Box extends Opening {
  step(delta: number): void {
    this.move(delta);
  }
}

interface Ends {
  /** Seconds after which they let go, and after which the lid slips out of their hands. */
  gives?: number;
  slams?: number;
  /** How many times faster than usual they are. */
  pace?: number;
  /** Seconds from one picture to the next. */
  frame?: number;
}
/** Somebody kneels in front of a box and opens it. Afterwards they stay there for a moment, and stand up. */
function open(kind: BoxKind, see: (box: Box, bones: Record<string, Bone>, time: number) => void, { gives = Infinity, slams = Infinity, frame = FRAME, pace = 1 }: Ends = {}): void {
  const box = new Box(kind, ...(Object.values(FIGURES[kind]()) as [Group, Record<string, Bone>]), []);
  const { group, bones } = FIGURES.student();
  group.position.z = -BOX_SIZES[kind][2] / 2 - 0.5;
  group.rotation.y = Math.PI;
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const work = new AtWork(bones, hands, KNEELING);
  const long = OPENING_MS[kind] / 1000 / pace;
  const stops = Math.min(gives, slams);
  for (let i = 0; i * frame < Math.min(long + 1.6, stops + 1.6); i++) {
    const time = i * frame;
    const works = time < Math.min(long + 0.9, stops);
    if (Math.abs(time - slams) < frame / 2) box.slam();
    // The server says it in whole percents.
    Object.assign(box, { held: works, pace, open: time >= long && stops === Infinity, worked: Math.min(1, Math.floor((Math.min(time, stops) / long) * 100) / 100) });
    box.step(frame);
    for (const bone of Object.values(bones)) bone.quaternion.identity();
    bones["hips"]!.position.set(0, 0.95, 0);
    work.update(works ? box : undefined, group, time, frame);
    for (const side of SIDES) hands[side].update(frame);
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

  const moments = Array.from({ length: 6 }, (_, i) => 0.6 + ((OPENING_MS[kind] / 1000 - 0.7) * i) / 5);
  const endings: Record<string, readonly Ends[]> = {
    "nothing happens": [{}],
    "they have quick hands": [{ pace: 1.2 }],
    "somebody gives up": moments.map((gives) => ({ gives })),
    "the lid slips": moments.map((slams) => ({ slams })),
  };
  test.each(Object.keys(endings))(`hands never jump at a ${kind} box, and never go through it, when %s`, (how) => {
    for (const ends of endings[how]!) {
      const tips = watchTips();
      let [most, deepest] = [0, 0];
      open(kind, (box, bones, time) => {
        most = tips(bones);
        // A lid that slips falls onto them.
        if (time < (ends.slams ?? Infinity)) for (const side of SIDES) for (const finger of FINGERS) deepest = Math.min(deepest, box.outside(bones[`${finger}3${side}`]!.getWorldPosition(at)));
      }, ends);
      expect(most).toBeLessThan(FASTEST);
      expect(deepest).toBeGreaterThan(-0.01);
    }
  });

  test(`the right hand comes out of a ${kind} box with what is in it, also when the picture stands still`, () => {
    /** Between which moments it can be seen in the hand. */
    const seen = (found: "coffee" | undefined, ends: Ends): [from: number, to: number] | undefined => {
      const thing = new Group();
      const times: number[] = [];
      let hand: InHand | undefined;
      open(kind, (box, bones, time) => {
        hand ??= new InHand(bones, { L: new Hand(bones, "L"), R: new Hand(bones, "R") }, () => ({ group: thing, shine: () => undefined }) as unknown as ThingView, undefined);
        box.found = found;
        thing.visible = false;
        hand.find(box.finds, new Group(), Math.min(ends.frame ?? FRAME, 0.1));
        if (thing.visible) times.push(time);
      }, ends);
      return times.length > 0 ? [times[0]!, times.at(-1)!] : undefined;
    };
    const long = OPENING_MS[kind] / 1000;
    // It is in there when it takes that.
    const { cues, hands: { R } } = COURSES[kind];
    const [digs] = cues.find(([, cue]) => cue === "rummage")!;
    const [from, to] = seen("coffee", {})!;
    expect(from).toBeWithin(digs, R.at(-1)![0]);
    expect(to).toBeGreaterThan(long + 1.3);
    expect(seen("coffee", { frame: 0.4 })).toBeDefined();
    expect(seen(undefined, {})).toBeUndefined();
    expect(seen("coffee", { gives: long - 0.1 })).toBeUndefined();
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
