import { expect, test } from "bun:test";
import { type Doing, DOING_MS } from "@night-shift/shared";
import { CLOSET_SIZE } from "@night-shift/shared/map";
import { type Bone, Vector3 } from "three";
import { INSIDE_AT, LEAF, THICK } from "../src/game/building/leaves";
import { onLeaf } from "../src/game/figure/at-closet";
import { AtWork, ELBOW, newHold, STANDING } from "../src/game/figure/at-work";
import type { Side } from "../src/game/figure/feet";
import { Gait } from "../src/game/figure/gait";
import { Hand, TOUCHES } from "../src/game/figure/hand";
import { measureMotion, newMotion } from "../src/game/figure/motion";
import { CLOSETS, Hiding } from "../src/game/match/hiding";
import { bonesOf, FASTEST, FRAME, SIDES } from "./bones";

const student = await bonesOf("student");
const [id, closet] = [...CLOSETS][0]!;
/** Below the rail in a closet, and from the joint of the head to the highest hair, in metres. */
const [RAIL, HAIR] = [1.829, 0.193];
/** An arm that goes around the free edge of a leaf may touch the last few centimetres of it. */
const AROUND = 0.05;
/** Metres that a hand moves in one frame at most when a blow tears it away. */
const TORN = 0.1;

interface Seen {
  share: number;
  /** Metres from each hand to the place on a leaf where it should be, if it should. */
  off: Partial<Record<Side, number>>;
  /** What is seen from the closet, whose front looks to +z. */
  at: (name: string, spot?: Vector3) => Vector3;
  /** What is seen from where they stand. */
  own: (name: string) => Vector3;
  open: readonly [number, number];
  doing: Doing;
}

/** Somebody gets into a closet or out of it, or is torn away from that after a share of the time. Returns how far their hands and hips move at most in one picture. */
function go(doing: "hides" | "leaves", see: (seen: Seen) => void, until = 1): { tips: number; hips: number } {
  const { group, bones } = student();
  const body = { doing: "" as Doing, closet: "", hidden: false };
  const hiding = new Hiding({ bodyOf: () => body as never });
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const [gait, stand, motion] = [new Gait(bones as never, 0), new AtWork(bones, hands, STANDING), newMotion()];
  const tips = new Map<string, Vector3>();
  const hips = new Vector3();
  const most = { tips: 0, hips: 0 };
  let placed = false;
  const step = (time: number) => {
    hiding.update(["one"], time * 1000, FRAME);
    const pose = { ...closet.place, yaw: doing === "hides" ? closet.out + Math.PI : closet.out };
    hiding.place("one", pose);
    if (placed) measureMotion(motion, pose, group.position, group.rotation.y, FRAME);
    group.position.set(pose.x, pose.y, pose.z);
    group.rotation.y = pose.yaw;
    if (body.hidden) return;
    gait.update(motion, group, undefined, time, FRAME);
    const thing = hiding.handsOf("one");
    stand.update(thing, group, time, FRAME);
    for (const side of SIDES) hands[side].update(FRAME);
    group.updateMatrixWorld(true);
    const now = bones["hips"]!.getWorldPosition(new Vector3());
    if (placed) most.hips = Math.max(most.hips, now.distanceTo(hips));
    hips.copy(now);
    for (const name of SIDES.flatMap((side) => [`thumb3${side}`, `middle3${side}`, `little3${side}`])) {
      const [tip, last] = [group.worldToLocal(bones[name]!.getWorldPosition(new Vector3())), tips.get(name)];
      if (last) most.tips = Math.max(most.tips, tip.distanceTo(last));
      tips.set(name, tip);
    }
    placed = true;
    const front = hiding.handsOf("one") && thing;
    const off = Object.fromEntries(front ? SIDES.map((side) => {
      const hold = newHold();
      hold.elbow.set(...ELBOW);
      front.hold(side, hold);
      const spot = hands[side].spot(hold.touches ?? TOUCHES[hold.shape], new Vector3());
      return [side, bones[`hand${side}`]!.localToWorld(spot).distanceTo(hold.at)];
    }) : []);
    const at = (name: string, spot = new Vector3()) => {
      const [sin, cos] = [Math.sin(-closet.out - Math.PI), Math.cos(-closet.out - Math.PI)];
      const { x, y, z } = (bones[name] as Bone).localToWorld(spot.clone()).sub(closet.at as Vector3);
      return new Vector3(x * cos + z * sin, y, -x * sin + z * cos);
    };
    const own = (name: string) => group.worldToLocal(bones[name]!.getWorldPosition(new Vector3()));
    see({ share: ((time - 1) * 1000) / DOING_MS[doing], off, at, own, open: [hiding.openOf(id), hiding.openOf(id, 1)], doing: body.doing });
  };
  const long = DOING_MS[doing] / 1000;
  for (let frame = 0; frame * FRAME < 1 + long + 0.6; frame++) {
    const time = frame * FRAME;
    const begins = time >= 1;
    const over = time >= 1 + long * until;
    if (doing === "hides") Object.assign(body, begins && !over ? { doing, closet: id } : { doing: "", closet: over && until === 1 ? id : "", hidden: over && until === 1 });
    else Object.assign(body, !begins ? { hidden: true, closet: id } : over ? { doing: "", closet: "" } : { doing, hidden: false });
    step(time);
  }
  return most;
}

test("hands are on the leaves while somebody opens them, shuts them from the inside, and pushes them open", () => {
  const near = (from: number, to: number) => (seen: Seen) => {
    if (seen.share > from && seen.share < to) for (const side of SIDES) expect(seen.off[side]).toBeLessThan(0.04);
  };
  go("hides", (seen) => [near(0.3, 0.33), near(0.8, 0.93)].forEach((check) => check(seen)));
  go("leaves", near(0.03, 0.23));
});

test("nobody gets a hand, a foot or their head through a closet", () => {
  const [half, back] = [CLOSET_SIZE.width / 2, -CLOSET_SIZE.depth / 2];
  for (const doing of ["hides", "leaves"] as const) {
    go(doing, ({ at, open }) => {
      for (const name of ["hips", "chest", "head", ...SIDES.flatMap((side) => [`elbow${side}`, `hand${side}`, `middle3${side}`, `foot${side}`])]) {
        const { x, z } = at(name);
        // Whoever is in there is between its sides.
        if (z < 0.2) expect(Math.abs(x)).toBeLessThan(half);
        expect(z).toBeGreaterThan(back);
      }
      for (const [k, leaf] of [0, 1].entries()) for (const side of SIDES) {
        // A forearm is on one side of a leaf, or goes around its free edge.
        const [hinge, end] = [onLeaf(leaf as 0 | 1, open[k]!, [0, 0, THICK / 2], new Vector3()), onLeaf(leaf as 0 | 1, open[k]!, [LEAF.width - AROUND, 0, THICK / 2], new Vector3())];
        expect(crosses(hinge, end, at(`elbow${side}`), at(`hand${side}`))).toBe(false);
      }
      const head = at("head");
      if (head.z < 0.25) expect(head.y + HAIR).toBeLessThan(RAIL);
      for (const side of SIDES) {
        const { y, z } = at(`foot${side}`);
        if (z < 0.05) expect(y).toBeGreaterThan(INSIDE_AT + 0.04);
      }
    });
  }
});

test("no finger goes through a leaf that somebody pushes open", () => {
  go("leaves", ({ share, at, open }) => {
    if (share < 0.02 || share > 0.6) return;
    for (const side of SIDES) for (const finger of ["index", "middle", "ring", "little"]) {
      // Whoever comes out has the left leaf on their right.
      const leaf = side === "L" ? 1 : 0;
      const [near, far, out] = ([[0, 0, 0], [1, 0, 0], [0, 0, 1]] as const).map((spot) => onLeaf(leaf, open[leaf], spot, new Vector3())) as [Vector3, Vector3, Vector3];
      const tip = at(`${finger}3${side}`);
      expect(tip.clone().sub(near).dot(out.sub(near))).toBeLessThan(0.002);
      expect(tip.sub(near).dot(far.sub(near))).toBeLessThan(LEAF.width);
    }
  });
});

/** Whether two lines on the floor cross each other. */
function crosses(a: Vector3, b: Vector3, c: Vector3, d: Vector3): boolean {
  const side = (from: Vector3, to: Vector3, at: Vector3) => (to.x - from.x) * (at.z - from.z) - (to.z - from.z) * (at.x - from.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

test("nothing jumps, also when somebody is torn away from it", () => {
  const all = { hides: [1, 0.3, 0.5, 0.7, 0.9], leaves: [1, 0.3, 0.6] } as const;
  for (const doing of ["hides", "leaves"] as const) for (const until of all[doing]) {
    const { tips, hips } = go(doing, () => {}, until);
    // The hands as the body sees them, and the hips as everybody does. A blow tears hands away a little faster than they move by themselves.
    expect(tips).toBeLessThan(until === 1 ? FASTEST : TORN);
    expect(hips).toBeLessThan(0.08);
  }
});
