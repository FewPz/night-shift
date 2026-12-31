import { expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";
import { LOOKS } from "@night-shift/shared";
import { Bone, Group, Quaternion, Ray, Vector3 } from "three";
import { AtWork, KNEELING, newEffort } from "../src/game/figure/at-work";
import { Ground } from "../src/game/figure/footing";
import { type FigureInfo, VERTEX_BYTES } from "../src/game/figure/format";
import { Gait } from "../src/game/figure/gait";
import { Hand } from "../src/game/figure/hand";
import { InHand } from "../src/game/figure/in-hand";
import { Joints } from "../src/game/figure/joints";
import { newPlace, placeOf } from "../src/game/figure/limb";
import { tiedHair } from "../src/game/figure/puppet";
import { Skirt } from "../src/game/figure/skirt";
import type { ThingView } from "../src/game/things/thing-view";
import { bonesOf } from "./bones";

/** A figure as it is downloaded. */
async function read(name: string): Promise<{ info: FigureInfo; vertices: DataView }> {
  const file = gunzipSync(await Bun.file(new URL(`../src/assets/figures/${name}.bin`, import.meta.url)).bytes());
  const long = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  return { info: JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + long))) as FigureInfo, vertices: new DataView(file.buffer, file.byteOffset + 4 + long) };
}

/** What the bones of a figure hang on, by name. */
async function parentsIn(name: string): Promise<(bone: string) => string | undefined> {
  const { bones } = (await read(name)).info;
  return (bone) => bones[bones.find(({ name }) => name === bone)?.parent ?? -1]?.name;
}

test("every finger of the student bends at three joints", async () => {
  const parentOf = await parentsIn("student");
  for (const side of ["L", "R"]) {
    for (const finger of ["thumb", "index", "middle", "ring", "little"]) {
      expect([1, 2, 3].map((joint) => parentOf(`${finger}${joint}${side}`))).toEqual([`hand${side}`, `${finger}1${side}`, `${finger}2${side}`]);
    }
  }
});

test("the skin of a finger is not twisted around its joints", async () => {
  const { info: { bones, parts }, vertices } = await read("student");
  const corners = parts.reduce((sum, part) => sum + part.vertices[1], 0) * VERTEX_BYTES;
  const isFinger = (at: number) => [0, 1, 2, 3].some((k) => vertices.getUint8(at + 24 + k) > 127 && /^(index|middle|ring|little)[23]/.test(bones[vertices.getUint8(at + 20 + k)]!.name));
  const facing: number[] = [];
  for (const part of parts) {
    for (let i = part.corners[0]; i < part.corners[0] + part.corners[1]; i += 3) {
      const triangle = [0, 1, 2].map((k) => (part.vertices[0] + vertices.getUint16(corners + (i + k) * 2, true)) * VERTEX_BYTES);
      if (!triangle.every(isFinger)) continue;
      const [a, b, c] = triangle.map((at) => new Vector3(vertices.getInt16(at, true), vertices.getInt16(at + 2, true), vertices.getInt16(at + 4, true))) as [Vector3, Vector3, Vector3];
      const out = b.sub(a).cross(c.sub(a)).normalize();
      facing.push(...triangle.map((at) => new Vector3(vertices.getInt8(at + 8), vertices.getInt8(at + 9), vertices.getInt8(at + 10)).normalize().dot(out)));
    }
  }
  expect(facing.length).toBeGreaterThan(1000);
  expect(Math.min(...facing)).toBeGreaterThan(0.7);
});

test("the fork leaves the cup of noodles with what hangs on it", async () => {
  const parentOf = await parentsIn("items");
  expect(["fork", "bite", "lid"].map(parentOf)).toEqual(["noodles", "fork", "noodles"]);
});

test("a sleeve goes half of the way with a bent elbow, and does not turn around with the forearm", () => {
  const [arm, elbow, half, swing, hand] = ["armR", "elbowR", "elbowHalfR", "elbowSwingR", "handR"].map((name) => Object.assign(new Bone(), { name })) as [Bone, Bone, Bone, Bone, Bone];
  arm.add(elbow.add(hand), half, swing);
  elbow.position.y = hand.position.y = -0.27;
  const joints = new Joints([arm, elbow, half, swing, hand], [{ joint: "elbowR", angle: 1.6 }]);
  const bent = (angle: number) => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), angle);
  elbow.quaternion.copy(bent(0.8)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1));
  joints.update();
  expect(half.quaternion.angleTo(bent(0.4))).toBeCloseTo(0, 5);
  expect(swing.quaternion.angleTo(bent(0.8))).toBeCloseTo(0, 5);
  expect(joints.folds[0]).toBeCloseTo(0.5, 5);
});

test("what a student wears hangs on bones that this look has", async () => {
  const { info: { bones, parts }, vertices } = await read("student");
  for (const look of LOOKS) {
    // Vertices know bones by their number, so none may be missing before the last one.
    const own = bones.filter((bone) => (bone.look ?? look) === look);
    expect(bones.slice(0, own.length)).toEqual(own);
    const worn = parts.filter((part) => (part.look ?? look) === look);
    expect(worn.some((part) => part.look === look && part.material === "hair")).toBe(true);
    for (const { vertices: [first, count] } of worn) {
      for (let at = first * VERTEX_BYTES; at < (first + count) * VERTEX_BYTES; at += VERTEX_BYTES) {
        for (let k = 0; k < 4; k++) if (vertices.getUint8(at + 24 + k) > 0 && vertices.getUint8(at + 20 + k) >= own.length) throw new Error(`${look} hangs on a bone that is not there`);
      }
    }
  }
});

/** The student in a skirt, without anything to be seen. */
async function inSkirt() {
  const { info } = await read("student");
  const list = info.bones.map(({ name }) => Object.assign(new Bone(), { name }));
  info.bones.forEach(({ parent, at }, i) => {
    list[i]!.position.set(...at).sub(new Vector3(...(info.bones[parent]?.at ?? [0, 0, 0])));
    list[parent]?.add(list[i]!);
  });
  const bones = Object.fromEntries(list.map((bone) => [bone.name, bone]));
  return { list, bones, skirt: new Skirt(bones), ground: new Ground(), whereIs: (name: string) => placeOf(bones[name]!, newPlace()).at };
}

test("a skirt covers the knees of whoever sits down at once, and stays off the floor", async () => {
  const { list, bones, skirt, ground, whereIs } = await inSkirt();
  skirt.update(ground, 1 / 60);
  bones["hips"]!.position.y = 0.55;
  for (const side of ["L", "R"]) {
    bones[`leg${side}`]!.rotation.x = 1.5;
    bones[`knee${side}`]!.rotation.x = -1.5;
  }
  for (let frame = 0; frame < 60; frame++) skirt.update(ground, 1 / 60);
  // The middle of its front, from ring to ring.
  const front = [2, 3, 4, 5].map((ring) => whereIs(`skirt${ring}-12`));
  const knee = whereIs("kneeR");
  expect(front[0]!.y).toBeGreaterThan(knee.y);
  expect(front[3]!.z).toBeLessThan(knee.z);
  // And its hem hangs down there.
  expect(front[3]!.y).toBeLessThan(front[2]!.y - 0.05);
  for (const bone of list) if (bone.name.startsWith("skirt")) expect(whereIs(bone.name).y).toBeGreaterThan(0);
});

test("a skirt does not slide up on whoever sneaks", async () => {
  const { bones, skirt, ground, whereIs } = await inSkirt();
  const [gait, group] = [new Gait(bones, 0), new Group()];
  gait.crouches = true;
  for (let frame = 0; frame < 600; frame++) {
    group.position.z -= 1.2 / 60;
    gait.update({ speed: 1.2, forward: 1.2, side: 0, turn: 0 }, group, undefined, frame / 60, 1 / 60);
    ground.follow(group);
    skirt.update(ground, 1 / 60);
    // It is 60 cm long. If it lies on the thighs in folds, much less of that is left.
    expect(whereIs("skirt5-12").distanceTo(whereIs("skirt0-12"))).toBeGreaterThan(0.4);
  }
});

/** How far it is from a place to the cloth of a skirt in one direction, or no number if there is none. */
function toCloth(whereIs: (name: string) => Vector3, at: Vector3, way: Vector3): number {
  const [line, hit] = [new Ray(at, way), new Vector3()];
  const far = Array.from({ length: 5 * 16 }, (_, i) => {
    const [ring, one, next] = [Math.floor(i / 16), i % 16, (i + 1) % 16];
    const [a, b, c, d] = [[ring, one], [ring, next], [ring + 1, one], [ring + 1, next]].map(([r, knot]) => whereIs(`skirt${r}-${knot}`)) as [Vector3, Vector3, Vector3, Vector3];
    return (line.intersectTriangle(a, b, c, false, hit) ?? line.intersectTriangle(b, c, d, false, hit))?.distanceTo(at) ?? Number.POSITIVE_INFINITY;
  });
  return Math.min(...far);
}

test("no knee comes out at the side of a skirt, however fast somebody goes", async () => {
  for (const speed of [2.3, 3.4, 4.6]) {
    const { bones, skirt, ground, whereIs } = await inSkirt();
    const [gait, group] = [new Gait(bones, 0), new Group()];
    for (let frame = 0; frame < 600; frame++) {
      group.position.z -= speed / 60;
      gait.update({ speed, forward: speed, side: 0, turn: 0 }, group, undefined, frame / 60, 1 / 60);
      ground.follow(group);
      skirt.update(ground, 1 / 60);
      // A knee is 5 cm thick. While it is lower than the hem there is no cloth beside it.
      if (frame > 60) for (const [knee, out] of [["kneeL", -1], ["kneeR", 1]] as const) expect(toCloth(whereIs, whereIs(knee), new Vector3(out, 0, 0))).toBeGreaterThan(0.05);
    }
  }
});

test("a skirt covers the raised knee of whoever kneels at a box", async () => {
  const { bones, skirt, ground, whereIs } = await inSkirt();
  const [gait, group] = [new Gait(bones, 0), new Group()];
  const work = new AtWork(bones, { L: new Hand(bones, "L"), R: new Hand(bones, "R") }, KNEELING);
  const box = { isSlammed: false, effort: newEffort(), hold: () => {} };
  /** Whether cloth is between the knee and somebody who looks from there. */
  const isHidden = (from: Vector3) => toCloth(whereIs, whereIs("kneeL"), from) < Number.POSITIVE_INFINITY;
  for (let frame = 0; frame < 600; frame++) {
    gait.update({ speed: 0, forward: 0, side: 0, turn: 0 }, group, undefined, frame / 60, 1 / 60);
    // They pull at it with all of their weight.
    box.effort.back = Math.sin(frame / 15);
    work.update(box, group, frame / 60, 1 / 60);
    skirt.update(ground, 1 / 60);
    if (frame > 60 && frame % 10 === 0) for (const from of [[-1, 0, 0], [-1, 1, 0], [0, 1, 0], [-1, 0, -1]] as const) expect(isHidden(new Vector3(...from).normalize())).toBe(true);
  }
});

test("tied hair does not fly over the head of whoever has put a firewall down and gets up", async () => {
  const { group, bones } = (await bonesOf("student"))();
  const [gait, ground, hair] = [new Gait(bones, 0), new Ground(), tiedHair(bones)];
  const hands = { L: new Hand(bones, "L"), R: new Hand(bones, "R") };
  const hand = new InHand(bones, hands, () => ({ group: new Group(), shine: () => {} }) as unknown as ThingView, undefined);
  for (let frame = 0; frame < 180; frame++) {
    if (frame === 60) hand.use("firewall");
    gait.crouches = hand.low;
    gait.update({ speed: 0, forward: 0, side: 0, turn: 0 }, group, undefined, frame / 60, 1 / 60);
    hand.update(true, group, frame / 60, 1 / 60);
    for (const one of Object.values(hands)) one.update(1 / 60);
    ground.follow(group);
    hair.update(ground, 1 / 60);
    expect(placeOf(bones["tail4"]!, newPlace()).at.y).toBeLessThan(placeOf(bones["tail1"]!, newPlace()).at.y);
  }
});
