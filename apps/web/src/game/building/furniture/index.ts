import { FIXTURES, type FixtureKind, isSamePlace, type MapData, places, TURNS } from "@night-shift/shared/map";
import { type Finish, PARTS } from "../finishes";
import type { Lamp } from "../lamps";
import { LEAF } from "../leaves";
import { add, MeshWriter, type Model, scale, standing, type Vec2, type Vec3 } from "../mesh";
import { box } from "../shapes";
import { randomFrom, spaceAt, zonesOf } from "../spaces";
import { fittings } from "./fittings";
import { hall } from "./hall";
import { CHAINS } from "./chains";
import { closetBody, closetLeaf } from "./closet";
import { heaps } from "./heaps";
import { leisure } from "./leisure";
import { placeLifts } from "./lift";
import { outdoors } from "./outdoors";
import { openRack, RACK_LIGHTS, serverRack } from "./rack";
import { rooms } from "./rooms";
import { seating } from "./seating";
import { stage } from "./stage";
import { storage } from "./storage";
import { tables } from "./tables";

/**
 * A model stands on the origin with its front to the south. What hangs on a wall starts at
 * the wall, on the height of the floor, and what hangs from a ceiling starts there.
 */
export type Models = Partial<Record<FixtureKind, Spec>>;
export interface Spec {
  variants?: number;
  build: (mesh: MeshWriter, random: () => number, variant?: number) => void;
  /** What it lights up by itself, such as a screen. */
  lights?: readonly Glow[];
  /** Single ones that met another fate, by where they stand on the map. */
  odd?: readonly { at: Vec2; build: (mesh: MeshWriter, random: () => number) => void }[];
}
interface Glow {
  at: Vec3;
  towards: "front" | "back" | "floor";
  size: readonly [w: number, h: number];
  candela: number;
  zone: "screens" | "exits" | "street";
}
type Shining = Omit<Glow, "zone"> & { zone: number };

export const MODELS: Models = {
  ...seating, ...hall, ...fittings, ...outdoors, ...tables, ...storage, ...rooms, ...leisure, ...stage, ...heaps,
  openRack: { variants: 3, build: openRack },
};

/** What makes the numbers for one of the `variants`, the same every time. */
export const luckOf = (kind: FixtureKind, variant: number): (() => number) => randomFrom(variant * 97 + kind.length * 13 + 7);

/** Things whose `y` is the ceiling that they hang from. */
const FROM_CEILING = new Set<FixtureKind>(["projector", "ceilingAc", "vent", "roundSpeaker", "exitSign", "spotRow", "timberSlats"]);

/** Fittings that are too thin to darken the ceiling around them. */
const FLAT = new Set<FixtureKind>(["vent", "roundSpeaker"]);

export function placeFurniture(data: MapData, mesh: MeshWriter): Lamp[] {
  const lamps: Lamp[] = [];
  const zones = zonesOf(data);
  const made = new Map<string, Model>();
  const counts = new Map<FixtureKind, number>();
  const place = (model: Model, [x, y, z]: Vec3, turn: number, lights: readonly Shining[], fromCeiling = false, flat = false, rack?: number) => {
    const angle = (turn * Math.PI) / 180;
    // Just in front of it, because walls belong to no room.
    const room = spaceAt(data, x + Math.sin(angle) * 0.25, y + (fromCeiling ? -0.7 : 0.4), z + Math.cos(angle) * 0.25);
    const placement = standing([x, y, z], turn);
    mesh.stamp(model, room, placement, flat, { rack });
    for (const { at: [lx, ly, lz], towards, size: [w, h], candela, zone } of lights) {
      const facing: Vec3 = towards === "floor" ? [0, -1, 0] : scale(placement.z, towards === "front" ? 1 : -1);
      const middle = add(add(add([x, y + ly, z], placement.x, lx), placement.z, lz), facing, 0.03);
      lamps.push({ at: middle, facing, u: scale(placement.x, w), v: towards === "floor" ? scale(placement.z, h) : [0, h, 0], candela, focus: 1, zone });
    }
  };
  for (const fixture of data.fixtures) {
    const { kind, turn = 0 } = fixture;
    const { variants = 1, build = rough(kind), lights = [], odd = [] } = MODELS[kind] ?? {};
    for (const at of places(fixture)) {
      // They take turns, so that every kind of damage is about as common.
      const count = counts.get(kind) ?? 0;
      counts.set(kind, count + 1);
      const variant = count % variants;
      const own = odd.findIndex((other) => isSamePlace(other.at, at));
      const key = own < 0 ? `${kind} ${variant}` : `${kind} odd ${own}`;
      let model = made.get(key);
      if (!model) {
        model = MeshWriter.model((part) => (odd[own]?.build ?? build)(part, luckOf(kind, variant), variant));
        made.set(key, model);
      }
      place(model, at, turn, lights.map((light) => ({ ...light, zone: zones[light.zone] })), FROM_CEILING.has(kind), FLAT.has(kind));
    }
  }
  data.racks.forEach(({ at, facing }, i) => {
    const model = MeshWriter.model((part) => void serverRack(part, randomFrom(i + 1)));
    place(model, at, TURNS[facing], RACK_LIGHTS.map((light) => ({ ...light, zone: zones.racks + i })), false, false, i);
  });
  placeClosets(data, mesh);
  placeChains(data, mesh);
  lamps.push(...placeLifts(data, mesh));
  return lamps;
}

/** What holds the ways out shut, on the side of the doors that people see from inside the building. */
function placeChains(data: MapData, mesh: MeshWriter): void {
  data.exits.forEach(({ at: [x, y, z] }, i) => {
    const door = data.fixtures.find((fixture) => CHAINS[fixture.kind] && fixture.y === y && Math.hypot(fixture.at[0] - x, fixture.at[1] - z) < 1.5);
    if (!door) return;
    const [away, along] = [z - door.at[1], x - door.at[0]];
    const turn = Math.abs(away) > Math.abs(along) ? (away > 0 ? TURNS.south : TURNS.north) : along > 0 ? TURNS.east : TURNS.west;
    mesh.stamp(MeshWriter.model(CHAINS[door.kind]!), spaceAt(data, x, y + 0.4, z), standing([door.at[0], y, door.at[1]], turn), false, { chain: i });
  });
}

/** The cupboards to hide in. Their leaves are parts of their own, two for every closet. */
function placeClosets(data: MapData, mesh: MeshWriter): void {
  const bodies = [0, 1].map((variant) => MeshWriter.model((part) => closetBody(part, variant)));
  const leaves = ([1, -1] as const).map((hand) => MeshWriter.model((part) => closetLeaf(part, hand)));
  data.closets.forEach(({ at, turn }, i) => {
    const angle = (turn * Math.PI) / 180;
    const room = spaceAt(data, at[0] + Math.sin(angle) * 0.5, at[1] + 0.4, at[2] + Math.cos(angle) * 0.5);
    const placement = standing(at, turn);
    mesh.stamp(bodies[i % 2]!, room, placement);
    leaves.forEach((leaf, k) => {
      const [x, y, z] = LEAF.hinges[k]!;
      const hinge = add(add(add(at, placement.x, x), placement.y, y), placement.z, z);
      mesh.stamp(leaf, room, { ...placement, at: hinge }, false, { leaf: i * 2 + k });
    });
  });
}

const PLAIN: Finish = { layer: "veneer", color: "#a48b6c" };

/** A plain box, for things that have no model yet. */
function rough(kind: FixtureKind): (mesh: MeshWriter) => void {
  const { size: [w, h, d], solid } = FIXTURES[kind];
  return (mesh) => {
    const [low, high] = FROM_CEILING.has(kind) ? [-h, 0] : [solid ? 0 : 1, solid ? h : 1 + h];
    box(mesh, solid ? PLAIN : PARTS.greySteel, [-w / 2, low, solid ? -d / 2 : 0], [w / 2, high, solid ? d / 2 : d], { soft: 0.01, step: 0.5 });
  };
}
