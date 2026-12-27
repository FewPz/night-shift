// The inside of the trunk: bare steel, and the brown paper that somebody lined it with.
import { add, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, peak, tideMark, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch } from "../patch";
import { type Dab, type Painter, Sheet } from "../sheet";
import { clouds, DUST, enamel, MUD, rust, scratches, soiled, steel, streaks } from "./coat";
import { metresOf, onWall, sideView, spotOn, type View, walls } from "./panels";
import { LIST, onList, tape, taped } from "./paper";
import { REGIONS } from "./regions";
import { BODY, frame, LID, PRIED, raised, type SideName, under } from "./trunk";

const SEED = 23;
const KRAFT = color("#7c6246");
const TORN = color("#a08a6c");
const WET = color("#3d2c1c");

const BODY_WALLS = walls(BODY.x - 0.005, BODY.z - 0.005);
const LID_WALLS = walls(LID.x - 0.005, LID.z - 0.005);
const SIDES = ["front", "back", "right", "left"] as const satisfies readonly SideName[];
/** How high the walls go up inside, behind the rolled rim. */
const TOP = 0.309;
/** Seen from inside, so what is on the right of a wall comes first. */
const VIEWS = {
  back: sideView(REGIONS.backIn, { ...BODY_WALLS.back, right: [-1, 0, 0] }, 0.856, 0.31, 0.1),
  right: sideView(REGIONS.rightIn, { ...BODY_WALLS.right, right: [0, 0, 1] }, 0.42, 0.31, 0.1),
  left: sideView(REGIONS.leftIn, { ...BODY_WALLS.left, right: [0, 0, -1] }, 0.42, 0.31, 0.1),
  floor: { region: REGIONS.floorIn, size: [0.856, 0.42], corner: [0.428, 0, 0.21], right: [-1, 0, 0], down: [0, 0, -1] },
  // Seen by somebody who stands in front of the open box: what was in front is above.
  roof: { region: REGIONS.roof, size: [0.872, 0.436], corner: [0.436, 0, -0.218], right: [-1, 0, 0], down: [0, 0, 1] },
} satisfies Record<string, View>;

/** The paper stands off the steel towards the floor. In front it has to stay clear of the dent. */
const BULGE: Record<SideName, readonly [middle: number, floor: number]> = { front: [0.038, 0.05], back: [0.004, 0.02], right: [0.005, 0.02], left: [0.004, 0.018] };

function lining(): Patch[] {
  const patches = SIDES.map((side) => {
    const view = VIEWS[side === "front" ? "back" : side];
    const patch = newPatch(`${side}In`, "coat");
    const { out, right, half, far } = BODY_WALLS[side];
    const [middle, floor] = BULGE[side];
    const place = (u: number, v: number): Vec3 => {
      const [y, inset] = ([[TOP, 0], [0.185, middle], [0.006, floor]] as const)[Math.round(v * 2)]!;
      return add(add([0, y, 0], out, far - inset), right, (u - 0.5) * 2 * half);
    };
    // Below what can be seen the picture simply goes on.
    const spot = (u: number, v: number) => { const [a, b] = spotOn(view, place(u, v)); return [a, Math.min(1, b)] as const; };
    grid(patch, 1, 2, place, { region: view.region, follow: only("base"), metres: [half * 2, 0.31], flip: true, spot });
    return patch;
  });
  const floor = newPatch("floorIn", "paper");
  grid(floor, 1, 1, (u, v) => [0.428 - u * 0.856, 0.014, 0.21 - v * 0.42], { region: REGIONS.floorIn, follow: only("base"), metres: [0.856, 0.42] });
  return [...patches, floor];
}

/** Half a circle of steel all around the top of the body. */
const ROLL = { y: 0.3115, inset: 0.0043, thick: 0.005 };
function rim(): Patch {
  const patch = newPatch("rim", "coat");
  const { x, z, corner } = BODY;
  const around = walls(x, z);
  // The roll reaches further in than the corners are round.
  const straight = ROLL.inset + ROLL.thick + 0.003;
  for (const side of SIDES) {
    const { half } = around[side];
    const columns = [-half, straight - half, half - straight, half];
    grid(patch, 3, 4, (u, v) => {
      const { at, out } = onWall(around[side], corner, columns[Math.round(u * 3)]!, [ROLL.y, 0]);
      const turn = (1.12 - v * 1.24) * Math.PI;
      return add(add(at, out, Math.cos(Math.PI - turn) * -ROLL.thick - ROLL.inset), [0, 1, 0], Math.sin(turn) * ROLL.thick);
    }, { region: REGIONS.rim, follow: only("base"), metres: [half * 2, 0.02], flip: true, spot: (u, v) => [(columns[Math.round(u * 3)]! + half) / 0.87, v] });
  }
  return patch;
}

function lidInside(): Patch[] {
  const roof = newPatch("roof", "coat");
  const height = LID.top - 0.0105;
  const [wide, deep] = [LID.x - 0.005, LID.z - 0.005];
  grid(roof, 1, 1, (u, v) => [wide - u * 2 * wide, height, -deep + v * 2 * deep], { region: REGIONS.roof, follow: only("lid"), metres: [0.872, 0.436] });
  const sheets = newPatch("lidWall", "coat");
  for (const side of SIDES) {
    const { out, right, half, far } = LID_WALLS[side];
    // The front was bent together with its rim.
    const columns = side === "front" ? [-half, 0.045, 0.093, 0.141, half] : [-half, half];
    const last = columns.length - 1;
    grid(sheets, last, 1, (u, v) => {
      const along = columns[Math.round(u * last)]!;
      if (v < 0.5) return add(add([0, height, 0], out, far), right, along);
      const bent = side === "front" ? peak(-along, PRIED.x, PRIED.wide) : 0;
      const [x, , z] = add(add([0, 0, 0], out, far + bent * 0.0065), right, along);
      return [x, raised(x, LID.bottom + 0.001, z), z];
    }, { region: REGIONS.lidWall, follow: only("lid"), metres: [half * 2, 0.1], flip: true, spot: (u, v) => [(columns[Math.round(u * last)]! + half) / (2 * wide), v] });
  }
  return [roof, sheets];
}

/** The paper ends in a torn edge below the rim, and at one place somebody has ripped a strip out of it. */
const paperTop = (s: number) => 0.287 - 0.02 * rough(s * 9, 4, SEED, 3) - 0.055 * step(0.045, 0.02, Math.abs(s - 0.17 - 0.02 * noise(s * 70, 2, SEED))) - 0.004 * noise(s * 160, 1, SEED + 1);

function paper(dab: Dab, x: number, y: number): void {
  base(dab, KRAFT);
  dab.rough = 0.9;
  times(dab, 0.8 + 0.4 * rough(x * 9, y * 9, SEED + 2, 4));
  // It was folded to fit, and has soaked and dried since.
  const crease = (scale: number, seed: number) => 1 - Math.abs(noise(x * scale + y * 6, y * scale * 0.8 - x * 3, seed) - 0.5) * 2;
  dab.height += (crease(16, SEED + 3) ** 7 * 0.0016 + crease(37, SEED + 4) ** 6 * 0.0008);
  times(dab, 1 - 0.3 * crease(16, SEED + 3) ** 14);
  over(dab, WET, tideMark(x + 2, y * 1.5, SEED + 5, 0.46) * 0.6);
}

const wallPainter = (side: "back" | "right" | "left"): Painter => ({ at: [x, y, z] }, dab) => {
  const s = side === "back" ? x : side === "right" ? 1 + z : 3 + z;
  const above = y - paperTop(s);
  if (above < 0) {
    paper(dab, s, y);
    over(dab, TORN, step(-0.0022, -0.0004, above) * 0.7);
    dab.height += 0.0007;
  } else {
    steel(dab, s, y, SEED + 10, 0.45);
    times(dab, 0.62);
    // Glue still sits where the paper was.
    over(dab, KRAFT, step(0.6, 0.72, rough(s * 40, y * 40, SEED + 11, 3)) * 0.45);
    rust(dab, s, y, SEED + 12, step(0.6, 0.76, rough(s * 22, y * 22, SEED + 13, 4)) * 0.8);
  }
  // Less and less light finds its way down between the walls.
  const half = side === "back" ? 0.427 : 0.209;
  const corner = half - Math.abs(side === "back" ? x : z);
  dab.open = (0.2 + 0.72 * step(0.1, 0.31, y)) * (0.6 + 0.4 * step(0, 0.05, corner)) * (above > 0 && above < 0.006 ? 0.75 : 1);
};

/** The steel of the lid was never painted inside. The frame that was pressed into it shows the other way around. */
const roofPainter: Painter = ({ at: [x, , z] }, dab) => {
  const edge = Math.min(LID.x - Math.abs(x), LID.z - Math.abs(z));
  steel(dab, x, z + 5, SEED + 20, 0);
  times(dab, 0.62 + 0.3 * clouds(x * 4, z * 4, SEED + 21, 3));
  over(dab, MUD, 0.5 * step(0.4, 0.75, clouds(x * 7, z * 7, SEED + 22)));
  // Damp air has crept in along the rim and condensed on the steel, and ran down when the lid stood open.
  const damp = clouds(x * 11, z * 11, SEED + 24, 5) + 0.34 * step(0.09, 0, edge + 0.02 * noise(x * 30, z * 30, SEED + 28));
  over(dab, WET, step(0.56, 0.76, damp) * 0.35);
  rust(dab, x, z + 5, SEED + 23, step(0.7, 0.84, damp) * 0.85);
  over(dab, WET, streaks(x, -z, 0.17, 0.2, SEED + 25) * 0.35);
  const pressed = step(1, 0.5, frame(x, z));
  over(dab, WET, line(frame(x, z) - 1, 0.35) * 0.3);
  over(dab, STEEL_SCRATCH, scratches(x, z, SEED + 26, 0.12) * 0.5);
  const [right, down] = onList(x, z);
  tape(dab, taped(right, down));
  // The list keeps the light off the steel around it, most of all behind its loose corner.
  const beside = Math.max(-right, right - LIST.wide, -down, down - LIST.high);
  dab.open = (0.42 + 0.5 * step(0, 0.09, edge)) * (1 - 0.18 * pressed) * (1 - 0.35 * step(0.006, 0, beside)) * (1 - 0.5 * step(0.05, 0.01, Math.hypot(right - LIST.wide, down - LIST.high)));
};
const STEEL_SCRATCH = color("#8f908c");

const wallPiece = (side: "back" | "right" | "left") => (_: unknown, patches: readonly Patch[]): Sheet => {
  const view = VIEWS[side];
  const sheet = new Sheet(view.region);
  const facing = add([0, 0, 0], BODY_WALLS[side].out, -1);
  sheet.patch(patches.find(({ name }) => name === `${side}In`)!, view.region, wallPainter(side), () => ({ facing, open: 1 }), () => 0);
  sheet.emboss(view.region, metresOf(view));
  return sheet;
};

export default {
  files: [],
  patches: () => [...lining(), rim(), ...lidInside()],
  paint: {
    back: wallPiece("back"),
    right: wallPiece("right"),
    left: wallPiece("left"),
    floor: () => {
      const sheet = new Sheet(REGIONS.floorIn);
      sheet.plain(REGIONS.floorIn, (u, v, dab) => {
        paper(dab, u * 0.856, v * 0.42);
        dab.open = 0.2;
      });
      return sheet;
    },
    roof: (_, patches) => {
      const sheet = new Sheet(REGIONS.roof);
      sheet.patch(patches.find(({ name }) => name === "roof")!, REGIONS.roof, roofPainter, ([x, , z]) => ({ facing: under(x, z), open: 1 }), () => 0);
      sheet.emboss(REGIONS.roof, metresOf(VIEWS.roof));
      return sheet;
    },
    lidWall: () => {
      const sheet = new Sheet(REGIONS.lidWall);
      sheet.plain(REGIONS.lidWall, (u, v, dab) => {
        steel(dab, u * 0.87, v * 0.1, SEED + 30, 0.5);
        times(dab, 0.6);
        rust(dab, u * 0.87, v * 0.1, SEED + 31, step(0.5, 0.7, rough(u * 20, v * 3, SEED + 32, 4) + 0.2 * v));
        dab.open = 0.4 + 0.5 * v;
      });
      return sheet;
    },
    rim: () => {
      const sheet = new Sheet(REGIONS.rim);
      // The lid has rubbed on this rim whenever somebody closed it.
      sheet.plain(REGIONS.rim, (u, v, dab) => {
        const top = peak(v, 0.45, 0.28);
        const paint = enamel(dab, u * 0.87, v * 0.02 + 9, SEED + 40, { worn: 0.2 + 0.42 * top * step(0.2, 0.6, rough(u * 14, 1, SEED + 41, 3)), damp: 0.4 });
        over(dab, STEEL_SCRATCH, scratches(u * 0.87, v * 0.02, SEED + 42, 0.5 * top) * 0.7);
        soiled(dab, DUST, step(0.55, 1, v) * 0.4 * paint);
        dab.open = clamp(0.95 - 0.55 * step(0.62, 1, v) - 0.4 * step(0.25, 0, v));
      });
      return sheet;
    },
  },
} satisfies Module;
