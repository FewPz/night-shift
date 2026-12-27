import { type LampKind, type LampRow, type MapData, places } from "@night-shift/shared/map";
import { type Finish, PARTS } from "./finishes";
import { MeshWriter, type Model, standing, type Vec3 } from "./mesh";
import { box, lathe, tube } from "./shapes";
import { randomFrom, spaceAt } from "./spaces";

/** Something that gives light: a flat area that shines to one side. */
export interface Lamp {
  /** Middle of the area, the direction it shines in and its sides from edge to edge. */
  at: Vec3;
  facing: Vec3;
  u: Vec3;
  v: Vec3;
  /** Brightness straight ahead, in candela, and how quickly it fades towards the sides. */
  candela: number;
  focus: number;
  /** The room whose switch it hangs on. */
  zone: number;
}

/** Side of the squares in a hung ceiling, which panels take the place of. */
const GRID = 0.6;
/** Size of the shining part, in the direction of the lamp. */
const SIZES: Record<LampKind, readonly [w: number, d: number]> = {
  downlight: [0.15, 0.15],
  panel: [0.54, 1.14],
  tube: [1.2, 0.03],
  gridLight: [1.16, 1.16],
  pendant: [0.12, 0.12],
  flood: [0.24, 0.24],
  strip: [1.2, 0.04],
};
/** How bright each kind is straight below, and how narrow its beam. */
const POWER: Record<LampKind, readonly [candela: number, focus: number]> = {
  downlight: [520, 3.2],
  panel: [980, 1.15],
  tube: [330, 1],
  gridLight: [1250, 1.7],
  pendant: [240, 0.8],
  flood: [1900, 2.6],
  strip: [260, 1],
};
/** Height of a hanging lamp above the floor of its room. */
const PENDANT_HEIGHT = 1.95;

const LIT: Finish = { layer: "plastic", color: "#fff8ec", glow: 9, wear: 0.3 };
const DEAD: Finish = { layer: "plastic", color: "#b9b9b2", rough: 0.9, wear: 0.8 };

/** Hangs every lamp of the map, and returns those that are on. */
export function hangLamps(data: MapData, mesh: MeshWriter): Lamp[] {
  const lamps = data.lamps.flatMap((row) =>
    places(row).map((place) => {
      const [x, y, z] = snap(data, row, place);
      const zone = spaceAt(data, x, y - 0.7, z);
      const floor = data.rooms[zone - 1]?.y ?? 0;
      const below = row.kind === "pendant" ? y - (floor + (floor === 4.8 ? 0.15 : 0) + PENDANT_HEIGHT) : { downlight: 0.004, panel: 0.004, tube: 0.09, gridLight: 0.004, flood: 0.26, strip: 0.035 }[row.kind];
      const turned = Math.round((row.turn ?? 0) / 90) % 2 === 1;
      const [w, d] = SIZES[row.kind];
      return { row, zone, on: false, drop: below, at: [x, y, z] as Vec3, size: (turned ? [d, w] : [w, d]) as [number, number] };
    }),
  );
  data.rooms.forEach((room, i) => {
    switchOn(lamps.filter(({ zone }) => zone === i + 1), room.light.level, i + 1);
  });

  const models = new Map<string, Model>();
  return lamps.flatMap(({ row: { kind, turn = 0 }, at, zone, on, drop, size }): Lamp[] => {
    const key = `${kind} ${on} ${drop.toFixed(2)}`;
    let model = models.get(key);
    if (!model) {
      model = MeshWriter.model((part) => MODELS[kind](part, on ? LIT : DEAD, drop));
      models.set(key, model);
    }
    mesh.stamp(model, zone, standing(at, turn), kind !== "pendant" && kind !== "flood");
    if (!on) return [];
    const [candela, focus] = POWER[kind];
    // Just below its fins and rims, which would only hide it from itself.
    const height = at[1] - drop - (kind === "gridLight" ? 0.05 : 0.02);
    return [{ at: [at[0], height, at[2]], facing: [0, -1, 0], u: [size[0], 0, 0], v: [0, 0, size[1]], candela, focus, zone }];
  });
}

/** Panels replace whole squares of a hung ceiling. */
function snap(data: MapData, { kind }: LampRow, [x, y, z]: readonly [number, number, number]): Vec3 {
  const hung = data.slabs.some(
    ({ x: xs, z: zs, top, thick, under }) =>
      under === "gridCeiling" && Math.abs(top - thick - y) < 0.06 && x > xs[0] && x < xs[1] && z > zs[0] && z < zs[1],
  );
  if (kind !== "panel" || !hung) return [x, y, z];
  return [(Math.floor(x / GRID) + 0.5) * GRID, y, Math.round(z / GRID) * GRID];
}

/**
 * At night only a few lamps stay on. They are spread over the room, so that light and dark
 * take turns instead of everything being dim. The darkest rooms have none.
 */
function switchOn(lamps: { at: Vec3; on: boolean }[], level: number, seed: number): void {
  const count = level < 0.25 ? 0 : Math.max(1, Math.round(lamps.length * level ** 2 * 0.55));
  const random = randomFrom(seed + 40);
  let next = lamps[Math.floor(random() * lamps.length)];
  for (let i = 0; i < count && next; i++) {
    next.on = true;
    const lit = lamps.filter(({ on }) => on);
    let best = -1;
    next = undefined;
    for (const lamp of lamps) {
      if (lamp.on) continue;
      const near = Math.min(...lit.map(({ at }) => Math.hypot(at[0] - lamp.at[0], at[2] - lamp.at[2])));
      const score = near * (0.75 + random() * 0.5);
      if (score > best) {
        best = score;
        next = lamp;
      }
    }
  }
}

/** Every lamp hangs from the point where it is fixed to the ceiling. */
const MODELS: Record<LampKind, (mesh: MeshWriter, light: Finish, drop: number) => void> = {
  downlight(mesh, light) {
    lathe(mesh, PARTS.whiteFrame, [[0.108, 0], [0.106, -0.006], [0.09, -0.009], [0.076, -0.003]], { sides: 24 });
    lathe(mesh, light, [[0.077, -0.003], [0, -0.0035]], { sides: 24 });
  },

  panel(mesh, light) {
    const [w, d] = [0.3, 0.6];
    for (const way of [-1, 1]) {
      box(mesh, PARTS.whiteFrame, [Math.min(way * w, way * (w - 0.03)), -0.016, -d], [Math.max(way * w, way * (w - 0.03)), 0, d], { soft: 0.003 });
      box(mesh, PARTS.whiteFrame, [-w + 0.03, -0.016, Math.min(way * d, way * (d - 0.03))], [w - 0.03, 0, Math.max(way * d, way * (d - 0.03))], { soft: 0.003 });
    }
    mesh.grid(light, [-w + 0.03, -0.003, -d + 0.03], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], [0, 2 * w - 0.06], [0, 2 * d - 0.06]);
    // Reflecting fins, which hide the tubes from the side.
    for (let i = 1; i < 9; i++) {
      const z = -d + 0.03 + (i * (2 * d - 0.06)) / 9;
      box(mesh, PARTS.steel, [-w + 0.03, -0.015, z - 0.0015], [w - 0.03, -0.003, z + 0.0015], { skip: ["top"] });
    }
    box(mesh, PARTS.steel, [-0.002, -0.015, -d + 0.03], [0.002, -0.003, d - 0.03], { skip: ["top"] });
  },

  tube(mesh, light) {
    box(mesh, PARTS.whiteFrame, [-0.63, -0.05, -0.028], [0.63, 0, 0.028], { soft: 0.006 });
    for (const x of [-0.61, 0.61]) box(mesh, PARTS.whitePlastic, [x - 0.012, -0.105, -0.014], [x + 0.012, -0.045, 0.014], { soft: 0.004 });
    tube(mesh, light, [[-0.6, -0.088, 0], [0.6, -0.088, 0]], 0.0135, { sides: 10 });
  },

  gridLight(mesh, light) {
    const half = 0.62;
    for (const way of [-1, 1]) {
      box(mesh, PARTS.blackSteel, [Math.min(way * half, way * 0.58), -0.045, -half], [Math.max(way * half, way * 0.58), 0, half], { soft: 0.003 });
      box(mesh, PARTS.blackSteel, [-0.58, -0.045, Math.min(way * half, way * 0.58)], [0.58, 0, Math.max(way * half, way * 0.58)], { soft: 0.003 });
    }
    mesh.grid(light, [-0.58, -0.003, -0.58], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], [0, 1.16], [0, 1.16]);
    for (let i = 1; i < 10; i++) {
      const at = -0.58 + i * 0.116;
      box(mesh, PARTS.blackSteel, [at - 0.003, -0.042, -0.58], [at + 0.003, -0.003, 0.58], { skip: ["top"] });
      box(mesh, PARTS.blackSteel, [-0.58, -0.042, at - 0.003], [0.58, -0.003, at + 0.003], { skip: ["top"] });
    }
  },

  pendant(mesh, light, drop) {
    lathe(mesh, PARTS.whiteFrame, [[0.05, 0], [0.05, -0.02], [0.004, -0.03]], { sides: 16 });
    tube(mesh, PARTS.blackPlastic, [[0, -0.02, 0], [0, -drop + 0.2, 0]], 0.0035, { sides: 6, caps: false });
    // A dome of white enamel, open below.
    const dome = [[0.02, 0.21], [0.03, 0.17], [0.09, 0.14], [0.15, 0.08], [0.18, 0], [0.183, -0.008]] as const;
    lathe(mesh, PARTS.whiteFrame, dome.map(([r, y]) => [r, y - drop] as const), { sides: 28 });
    lathe(mesh, PARTS.whiteFrame, [...dome].reverse().map(([r, y]) => [r - 0.004, y - 0.004 - drop] as const), { sides: 28 });
    lathe(mesh, light, [[0, -0.005], [0.035, 0.005], [0.045, 0.04], [0.03, 0.085], [0.012, 0.12]].map(([r, y]) => [r!, y! - drop] as const), { sides: 16 });
  },

  flood(mesh, light) {
    lathe(mesh, PARTS.blackSteel, [[0.15, 0], [0.15, -0.255], [0.145, -0.26], [0.125, -0.26], [0.12, -0.245]], { sides: 28 });
    lathe(mesh, light, [[0.121, -0.245], [0, -0.25]], { sides: 28 });
  },

  strip(mesh, light) {
    box(mesh, PARTS.aluminium, [-0.62, -0.03, -0.024], [0.62, 0, 0.024], { soft: 0.003 });
    box(mesh, light, [-0.61, -0.036, -0.018], [0.61, -0.028, 0.018], { skip: ["top"] });
  },
};
