import { FIXTURES, type FixtureKind, type MapData, places } from "@night-shift/shared/map";
import { type Finish, PARTS } from "../finishes";
import type { Lamp } from "../lamps";
import { add, MeshWriter, type Model, scale, standing, type Vec3 } from "../mesh";
import { box } from "../shapes";
import { randomFrom, spaceAt, zonesOf } from "../spaces";
import { fittings } from "./fittings";
import { hall } from "./hall";
import { outdoors } from "./outdoors";
import { seating } from "./seating";

/**
 * A model stands on the origin with its front to the south. What hangs on a wall starts at
 * the wall, on the height of the floor, and what hangs from a ceiling starts there.
 */
export type Models = Partial<Record<FixtureKind, Spec>>;
interface Spec {
  variants?: number;
  build: (mesh: MeshWriter, random: () => number) => void;
  /** What it lights up by itself, such as a screen. */
  lights?: readonly Glow[];
}
interface Glow {
  at: Vec3;
  towards: "front" | "back" | "floor";
  size: readonly [w: number, h: number];
  candela: number;
  zone: "screens" | "exits" | "street";
}

const MODELS: Models = { ...seating, ...hall, ...fittings, ...outdoors };

/** Things whose `y` is the ceiling that they hang from. */
const FROM_CEILING = new Set<FixtureKind>(["projector", "ceilingAc", "vent", "roundSpeaker", "exitSign", "spotRow", "timberSlats"]);

/** Fittings that are too thin to darken the ceiling around them. */
const FLAT = new Set<FixtureKind>(["vent", "roundSpeaker"]);

export function placeFurniture(data: MapData, mesh: MeshWriter): Lamp[] {
  const lamps: Lamp[] = [];
  const zones = zonesOf(data);
  const made = new Map<string, Model>();
  for (const fixture of data.fixtures) {
    const { kind, turn = 0 } = fixture;
    const { variants = 1, build = rough(kind), lights = [] } = MODELS[kind] ?? {};
    for (const at of places(fixture)) {
      const variant = Math.floor(Math.abs(at[0] * 7.3 + at[2] * 3.1)) % variants;
      const key = `${kind} ${variant}`;
      let model = made.get(key);
      if (!model) {
        model = MeshWriter.model((part) => build(part, randomFrom(variant * 97 + kind.length * 13 + 7)));
        made.set(key, model);
      }
      const angle = (turn * Math.PI) / 180;
      // Just in front of it, because walls belong to no room.
      const y = at[1] + (FROM_CEILING.has(kind) ? -0.7 : 0.4);
      const room = spaceAt(data, at[0] + Math.sin(angle) * 0.25, y, at[2] + Math.cos(angle) * 0.25);
      const placement = standing([at[0], at[1], at[2]], turn);
      mesh.stamp(model, room, placement, FLAT.has(kind));
      const { x, z } = placement;
      for (const { at: [lx, ly, lz], towards, size: [w, h], candela, zone } of lights) {
        const facing: Vec3 = towards === "floor" ? [0, -1, 0] : scale(z, towards === "front" ? 1 : -1);
        const middle = add(add(add([at[0], at[1] + ly, at[2]], x, lx), z, lz), facing, 0.03);
        lamps.push({ at: middle, facing, u: scale(x, w), v: towards === "floor" ? scale(z, h) : [0, h, 0], candela, focus: 1, zone: zones[zone] });
      }
    }
  }
  return lamps;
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
