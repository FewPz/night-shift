// What the tailor put onto the coat: its collar and lapels, the pockets and the buttons.
import { add, cross, scale, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, step } from "../../noise";
import { type Hold, only } from "../bones";
import type { Grown } from "../module";
import { grid, type Patch, type Region } from "../patch";
import { down, FRONT, heightAt, OPEN } from "./coat";
import { coatHold, downPicture, pieceOf } from "./pieces";
import { turnFrom } from "./rags";
import { REGIONS } from "./regions";

const { x, y } = REGIONS.gownSmall;
const at = (left: number, top: number, w: number, h: number): Region => ({ x: x + left, y: y + top, w, h });
export const SPOTS = {
  cardFront: at(0, 0, 222, 146), cardBack: at(222, 0, 96, 146), collar: at(318, 0, 322, 56),
  lapelR: at(318, 56, 44, 90), lapelL: at(362, 56, 44, 90), breast: at(406, 56, 66, 90), sideR: at(472, 56, 84, 90), sideL: at(556, 56, 84, 90),
  button: at(0, 146, 46, 46), ribbon: at(46, 146, 120, 24), pen: at(46, 170, 120, 22), driver: at(166, 146, 120, 46), clip: at(286, 146, 32, 46),
  threads: at(318, 146, 160, 46), trousers: at(478, 146, 162, 46),
} as const;

/** Metres of cloth in one turn around the coat, and from the collar to the hem. */
const [TURN, LONG] = [1.2, 1.45] as const;
/** A place that is so many metres to the right of the buttons. */
const beside = (right: number) => (FRONT + right / TURN + 1) % 1;

/** The coat as something that other cloth lies on: a place on it, and so many metres above that. */
type Ground = (u: number, v: number, lift: number) => { at: Vec3; out: Vec3 };
export const groundOf = (grown: Grown): Ground => {
  const coat = pieceOf(grown, "gown");
  // A second layer does not go into the small folds of the first one.
  const wide = 0.006;
  return (u, v, lift) => {
    const s = (u - FRONT + 1) % 1;
    // The coat is open in front, and nothing goes on beyond its edge.
    const read = (across: number, along: number) => coat.at(Math.min(1 - 1e-6, Math.max(0, across)), downPicture(Math.max(0, along)));
    const [a, b, c, d] = [read(s - wide, v), read(s + wide, v), read(s, v - wide), read(s, v + wide)];
    const out = unit(cross(subtract(b, a), subtract(d, c)));
    const middle = scale(add(add(a, b), add(c, d)), 0.25);
    return { at: add(middle, out, lift), out };
  };
};

/** A piece of cloth on the coat. Across and down it, from 0 to 1. */
export interface Sewn {
  region: Region;
  size: readonly [columns: number, rows: number];
  metres: Vec2;
  /** The place on the coat below it, as it was sewn. */
  below: (across: number, along: number) => Vec2;
}
/** The collar goes around the neck from its right end to the left one, and down from the fold. */
const collarLong = (across: number) => (0.05 + 0.017 * step(0.12, 0.01, Math.min(across, 1 - across))) / LONG;
const collarAt = (across: number, along: number): Vec2 => {
  // Its corners lie away from the open front.
  const s = across + 0.02 * along * step(0.09, 0, Math.min(across, 1 - across)) * (across < 0.5 ? 1 : -1);
  return [(FRONT + Math.min(s, 1 - 1e-6)) % 1, collarLong(across) * along];
};
/** How wide a lapel is, in turns around the coat. */
const lapelWide = (along: number) => 0.062 * (1 - along) ** 0.75 * (0.72 + 0.28 * step(0.04, 0.12, along));
const LAPEL = { from: 0.012, long: OPEN - 0.014 } as const;
const lapel = (side: 1 | -1) => (across: number, along: number): Vec2 =>
  [(FRONT + side * (0.0004 + lapelWide(along) * across) + 1) % 1, LAPEL.from + LAPEL.long * along];
/** The middle of a pocket to the right of the buttons, how wide it is, and its heights, in metres. */
const POCKETS = { breast: [-0.125, 0.118, 1.372, 1.264], sideR: [0.2, 0.15, 1.015, 0.855], sideL: [-0.2, 0.15, 1.02, 0.86] } as const;
const pocket = (name: keyof typeof POCKETS) => (across: number, along: number): Vec2 => {
  const [right, wide, top, low] = POCKETS[name];
  return [beside(right + (across - 0.5) * wide), down(top) + (down(low) - down(top)) * along];
};
/** Metres from a place on the coat to the nearest thing that is sewn onto it, or 0 below that. */
export function covered(u: number, v: number): number {
  const s = (u - FRONT + 1) % 1;
  const side = Math.min(s, 1 - s);
  const collar = (v - collarLong(s)) * LONG;
  const along = (v - LAPEL.from) / LAPEL.long;
  const flap = along < 1 ? (side - lapelWide(Math.max(0, along))) * TURN : 1;
  const y = heightAt(v);
  const right = turnFrom(FRONT, u) * TURN;
  const pockets = Object.values(POCKETS).map(([middle, wide, top, low]) => Math.hypot(Math.max(0, Math.abs(right - middle) - wide / 2), Math.max(0, y - top, low - y)));
  return Math.max(0, Math.min(collar, flap, ...pockets));
}
export const SEWN = {
  collar: { region: SPOTS.collar, size: [26, 5], metres: [0.5, 0.08], below: collarAt },
  lapelR: { region: SPOTS.lapelR, size: [3, 10], metres: [0.06, 0.2], below: lapel(1) },
  lapelL: { region: SPOTS.lapelL, size: [3, 10], metres: [0.06, 0.2], below: lapel(-1) },
  breast: { region: SPOTS.breast, size: [5, 5], metres: [0.1, 0.11], below: pocket("breast") },
  sideR: { region: SPOTS.sideR, size: [6, 5], metres: [0.15, 0.16], below: pocket("sideR") },
  sideL: { region: SPOTS.sideL, size: [6, 5], metres: [0.15, 0.16], below: pocket("sideL") },
} as const satisfies Record<string, Sewn>;
type SewnName = keyof typeof SEWN;

/** The neck leans forward, and the collar stands up beside it. */
const UP = unit([0, 0.86, -0.51]);
const places = (ground: Ground): Record<SewnName, (across: number, along: number) => Vec3> => {
  /** The seam around the neck. The stiff collar does not follow the wrinkles below it. */
  const neck = (across: number, along: number): { at: Vec3; out: Vec3 } => {
    const near = [-0.05, -0.025, 0, 0.025, 0.05].map((away) => ground(collarAt(Math.min(1, Math.max(0, across + away)), 0)[0], along, 0.002));
    return { at: scale(near.reduce<Vec3>((sum, spot) => add(sum, spot.at), [0, 0, 0]), 0.2), out: unit(near.reduce<Vec3>((sum, spot) => add(sum, spot.out), [0, 0, 0])) };
  };
  const pocketPlace = (name: "breast" | "sideR" | "sideL", mouth: number) => (across: number, along: number): Vec3 => {
    const [u, v] = SEWN[name].below(across, along);
    const rim = 0.0022 + 0.002 * Math.sin(across * Math.PI) * Math.sin(along * Math.PI);
    return ground(u, v, rim + mouth * Math.sin(across * Math.PI) ** 0.8 * (1 - along) ** 3).at;
  };
  return {
    collar: (across, along) => {
      // On the left the seam has opened, and the collar has slid down over the chest.
      const fallen = step(0.6, 0.86, across);
      const base = neck(across, 0.004 + 0.012 * fallen);
      const high = (0.009 + 0.013 * step(0.05, 0.3, Math.min(across, 1 - across))) * (1 - 0.75 * fallen);
      const row = Math.round(along * 5);
      if (row === 0) return base.at;
      const top = add(base.at, UP, high);
      if (row === 1) return add(top, base.out, 0.0015);
      if (row === 2) return add(add(top, UP, -0.002), base.out, 0.007);
      const wave = 0.004 * fallen * Math.sin(across * 44) + 0.003 * (noise(across * 9, 1, 61) - 0.5);
      const t = [0, 0, 0, 0.35, 0.7, 1][row]!;
      const [lu, lv] = collarAt(across, t);
      return ground(lu, lv + 0.021 * fallen * (0.5 + 0.5 * t), [0, 0, 0, 0.0105, 0.0075, 0.005][row]! + wave * t + 0.007 * fallen * t).at;
    },
    lapelR: (across, along) => lapelPlace(ground, "lapelR", across, along),
    lapelL: (across, along) => lapelPlace(ground, "lapelL", across, along),
    breast: pocketPlace("breast", 0.008),
    sideR: pocketPlace("sideR", 0.009),
    sideL: (across, along) => {
      const place = pocketPlace("sideL", 0.012)(across, along);
      // The corner beside the slit has come off and hangs down.
      const off = step(0.75, 0, Math.hypot(1 - across, along * 1.1));
      const [u, v] = SEWN.sideL.below(across, along);
      return add(add(place, ground(u, v, 0).out, 0.034 * off ** 1.2), [0, -0.045 * off ** 2, 0]);
    },
  };
};
const lapelPlace = (ground: Ground, name: "lapelR" | "lapelL", across: number, along: number): Vec3 => {
  const [u, v] = SEWN[name].below(across, along);
  return ground(u, v, [0.0004, 0.0065, 0.006, 0.0035][Math.round(across * 3)]! * (1 - 0.6 * along)).at;
};

/** The buttons that are left, by their height. The three above them are gone. */
const BUTTONS = [1.066, 0.966, 0.866] as const;
/** This one hangs on its last thread. */
const LOOSE = { height: 1.178, long: 0.034 } as const;

export function sew(patch: Patch, grown: Grown): void {
  const ground = groundOf(grown);
  const place = places(ground);
  for (const name of Object.keys(SEWN) as SewnName[]) {
    const { region, size: [columns, rows], metres, below } = SEWN[name];
    const first = patch.at.length;
    // The left lapel runs from the open edge the other way around.
    grid(patch, columns, rows, place[name], { region, metres, follow: only("chest"), flip: name !== "lapelL" });
    for (let i = first; i < patch.at.length; i++) {
      const spot = below(((i - first) % (columns + 1)) / columns, Math.floor((i - first) / (columns + 1)) / rows);
      patch.hold[i] = coatHold(...spot, patch.at[i]!);
    }
  }
}

interface Turned {
  sides: number;
  /** From the front to the back: metres to the axis, and how far along it. */
  profile: readonly Vec2[];
  region: Region;
  hold: Hold;
  spot?: (around: number, along: number) => Vec2;
}
/** Something that was turned on a lathe around an axis. */
function turned(patch: Patch, middle: Vec3, axis: Vec3, { sides, profile, region, hold, spot }: Turned): void {
  const right = unit(cross(Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], axis));
  const up = cross(axis, right);
  const rows = profile.length - 1;
  grid(patch, sides, rows, (around, along) => {
    const [far, high] = profile[Math.round(along * rows)]!;
    const turn = around * 2 * Math.PI;
    return add(add(add(middle, right, Math.cos(turn) * far), up, Math.sin(turn) * far), axis, high);
  }, { region, metres: [0.02, 0.02], follow: () => hold, closed: true, spot });
}

/** Buttons are of plastic, and so are the things that stick in the breast pocket. */
export function fasten(patch: Patch, thread: Patch, grown: Grown): void {
  const ground = groundOf(grown);
  const [r, thick] = [0.0088, 0.0032];
  const button = (middle: Vec3, out: Vec3, hold: Hold) => turned(patch, middle, out, {
    sides: 9, profile: [[0, thick * 0.55], [0.55 * r, thick * 0.5], [0.8 * r, thick], [r, thick * 0.6], [0.96 * r, 0]], region: SPOTS.button, hold,
    spot: (around, along) => {
      const far = [0, 0.26, 0.38, 0.46, 0.5][Math.round(along * 4)]!;
      return [0.5 + far * Math.cos(around * 2 * Math.PI), 0.5 - far * Math.sin(around * 2 * Math.PI)];
    },
  });
  for (const height of BUTTONS) {
    const [u, v] = [beside(0.009), down(height)];
    const { at: middle, out } = ground(u, v, 0.0014);
    button(middle, unit(add(out, [0.1 * (noise(height * 90, 1, 62) - 0.5), -0.06, 0])), coatHold(u, v, middle));
  }
  const [u, v] = [beside(0.011), down(LOOSE.height)];
  const from = ground(u, v, 0.001);
  const hold = coatHold(u, v, from.at);
  const end = add(add(from.at, [0, -LOOSE.long, 0]), from.out, 0.012);
  button(end, unit(add(from.out, [0.35, -0.5, 0])), hold);
  const way = subtract(end, from.at);
  turned(thread, from.at, unit(way), { sides: 3, profile: [[0.0005, Math.hypot(...way)], [0.0005, 0]], region: SPOTS.ribbon, hold });
}

/** A ballpoint pen and a small screwdriver. Nobody has needed them for a long time. */
export function pocketed(patch: Patch, grown: Grown): void {
  const ground = groundOf(grown);
  /** Something that sticks in the pocket, and how far it looks out of it. */
  const stick = (across: number, out: number, lean: number, region: Region, profile: readonly Vec2[]) => {
    const [u, v] = SEWN.breast.below(across, 0.04);
    const mouth = ground(u, v, 0.0052);
    const low = ground(...SEWN.breast.below(across, 0.7), 0.0055).at;
    const up = unit(add(add(subtract(mouth.at, low), [lean * 0.03, 0, 0]), mouth.out, 0.012));
    const hold = coatHold(u, v, mouth.at);
    const top = add(mouth.at, up, out);
    turned(patch, top, up, { sides: 7, profile, region, hold });
    return { top, up, out: mouth.out, hold };
  };
  const pen = stick(0.33, 0.043, -0.25, SPOTS.pen, [[0, 0], [0.0036, -0.0004], [0.0046, -0.0075], [0.0046, -0.075]]);
  // Its clip is over the edge of the pocket.
  const clip = add(pen.top, pen.out, 0.0062);
  grid(patch, 1, 2, (across, along) => add(add(add(clip, unit(cross(pen.up, pen.out)), (across - 0.5) * 0.0042), pen.up, -0.006 - 0.04 * along), pen.out, along === 0 ? -0.003 : 0.0006), {
    region: SPOTS.pen, metres: [0.004, 0.04], follow: () => pen.hold, spot: (across, along) => [0.02 + 0.03 * across, 0.1 + 0.2 * along],
  });
  stick(0.68, 0.052, 0.3, SPOTS.driver, [[0, 0], [0.0052, -0.0006], [0.0074, -0.006], [0.0074, -0.03], [0.0056, -0.036], [0.0056, -0.04], [0.0074, -0.047], [0.0074, -0.06], [0.0024, -0.064], [0.0024, -0.085]]);
}
