import { beforeEach, describe, expect, test } from "bun:test";
import { CLOSET, type Doing, DOING_MS } from "@night-shift/shared";
import { CLOSET_SIZE, IT_BUILDING } from "@night-shift/shared/map";
import { inReach } from "../src/game/boxes/reach";
import { CLOSETS, Hiding } from "../src/game/match/hiding";
import { type Cue, listen } from "../src/game/sound/cues";
import { Matrix4, Object3D, Vector3 } from "three";

const [id, closet] = [...CLOSETS][0]!;
/** Milliseconds between two pictures. */
const FRAME = 20;

let heard: Cue[] = [];
beforeEach(() => {
  heard = [];
  listen((cue) => void heard.push(cue));
});

/** Somebody at a closet, without a server. */
function newHiding() {
  const body = { doing: "" as Doing, closet: "", hidden: false };
  const friend = { doing: "" as Doing, closet: "", hidden: false };
  const hiding = new Hiding({ bodyOf: (who: string) => (who === "one" ? body : friend) as never });
  let now = 1000;
  const run = (ms: number, look?: () => void) => {
    for (let past = 0; past < ms; past += FRAME) {
      hiding.update(["one", "friend"], (now += FRAME), FRAME / 1000);
      look?.();
    }
  };
  const poseNow = () => {
    const pose = { ...closet.place, yaw: closet.out + Math.PI };
    hiding.place("one", pose);
    return pose;
  };
  const does = (doing: Doing, hidden = false) => Object.assign(body, { doing, hidden, closet: doing || hidden ? id : "" });
  run(100);
  return { hiding, friend, run, does, poseNow };
}

test("somebody in front of a closet has it in reach when they look at it, and stands half a metre away from its front", () => {
  for (const [name, { at, place, out, group }] of CLOSETS) {
    expect(Math.hypot(place.x - at.x, place.z - at.z)).toBeCloseTo(CLOSET_SIZE.depth / 2 + 0.5);
    const [eye, camera] = [new Vector3(place.x, place.y + 1.45, place.z), new Object3D()];
    // Whoever is inside looks at them, and the camera looks to -z when it is not turned.
    expect((place.x - at.x) * -Math.sin(out) + (place.z - at.z) * -Math.cos(out)).toBeGreaterThan(0.7);
    const look = (yaw: number) => {
      camera.rotation.y = yaw;
      camera.updateMatrixWorld();
      return inReach([[name, { group }]], eye, new Matrix4().copy(camera.matrixWorld))?.[0];
    };
    expect(look(out + Math.PI)).toBe(name);
    expect(look(out)).toBeUndefined();
  }
  expect(CLOSETS.size).toBe(IT_BUILDING.data.closets.length);
});

describe("a closet", () => {
  test("opens for whoever gets in, and is shut before nobody sees them any more", () => {
    const { hiding, run, does, poseNow } = newHiding();
    does("hides");
    let widest = 0;
    let last = 0;
    run(DOING_MS.hides, () => {
      widest = Math.max(widest, hiding.openOf(id));
      // Nobody walks through leaves that are shut.
      const inside = hiding.insideOf("one");
      if (inside > last && inside < 0.9) expect(hiding.openOf(id)).toBeGreaterThan(0.5);
      last = inside;
    });
    expect(widest).toBe(1);
    expect(hiding.openOf(id)).toBeLessThan(0.05);
    does("", true);
    run(100);
    expect([hiding.openOf(id), hiding.insideOf("one")]).toEqual([0, 1]);
    const { x, z, yaw } = poseNow();
    expect([x, z, yaw]).toEqual([closet.at.x, closet.at.z, closet.out]);
    expect(heard).toEqual(["closet-opens", "closet-shuts"]);
  });

  test("lets them out at once, stays open for a moment, and falls shut by itself", () => {
    const { hiding, run, does, poseNow } = newHiding();
    does("", true);
    run(500);
    does("leaves");
    run(DOING_MS.leaves);
    const { x, z } = poseNow();
    expect(Math.hypot(x - closet.place.x, z - closet.place.z)).toBeLessThan(0.01);
    does("");
    run(500);
    expect([hiding.openOf(id), hiding.wasLeft(id, CLOSET.rests)]).toEqual([1, true]);
    run(2600);
    expect([hiding.openOf(id), hiding.wasLeft(id, CLOSET.rests)]).toEqual([0, false]);
    expect(heard).toEqual(["closet-opens", "closet-shuts"]);
  });

  test("shakes while the ghost is at it, and then bursts open", () => {
    const { hiding, friend, run, does, poseNow } = newHiding();
    // Whoever is in there cannot hold it shut.
    Object.assign(friend, { closet: id, hidden: true });
    does("opens");
    run(DOING_MS.opens / 2, () => expect(hiding.openOf(id)).toBeLessThan(0.1));
    run(DOING_MS.opens / 2);
    expect(hiding.openOf(id)).toBe(1);
    // It stays outside, and nobody has been in there because of it.
    expect(poseNow()).toMatchObject({ x: closet.place.x, z: closet.place.z });
    does("");
    Object.assign(friend, { closet: "", hidden: false });
    run(500);
    expect(hiding.openOf(id)).toBe(1);
    expect(heard).toEqual(["closet-rattles", "closet-bursts"]);
  });

  test("falls shut again when somebody changes their mind", () => {
    const { hiding, run, does } = newHiding();
    does("hides");
    run(200);
    does("");
    run(1500);
    expect([hiding.openOf(id), hiding.insideOf("one"), hiding.wasLeft(id, CLOSET.rests)]).toEqual([0, 0, true]);
  });
});
