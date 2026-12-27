// Paints the three large pieces of the dust coat.
import { clamp, noise, rough, step } from "../../noise";
import { layer, line, over, peak, times } from "../brushes";
import type { Grown } from "../module";
import { type Dab, type Painter, Sheet } from "../sheet";
import { beyondArmhole, FRONT, heightAt, OPEN, TIES } from "./coat";
import { canvasOf, pieceOf, type PieceName } from "./pieces";
import { turnFrom } from "./rags";
import { downArm, type Side } from "./sleeves";
import { covered } from "./sewn";
import { brushed, climbed, cotton, dried, flung, frayed, GREASE, mould, RUST, soaked, SOOT, stain, stitched, SWEAT } from "./stains";

/** One turn around the coat and around a sleeve in metres. */
export const GIRTH = 1.2;
const AROUND_ARM = 0.36;

/** Holes of the raised floor on which it lay on its back, not quite straight. */
function floorTile(dab: Dab, x: number, y: number, pressed: number): void {
  if (pressed <= 0) return;
  const pitch = 0.0215;
  const [a, b] = [x * 0.977 + y * 0.213, y * 0.977 - x * 0.213];
  const far = Math.hypot(a - Math.round(a / pitch) * pitch, b - Math.round(b / pitch) * pitch);
  const kept = pressed * step(0.35, 0.6, rough(x * 14, y * 14, 81));
  stain(dab, RUST, kept * 0.9 * line(far - 0.0058, 0.0019));
  times(dab, 1 + 0.13 * kept * step(0.0055, 0.0035, far));
}

/** Where the old blood ran: from the neck along both edges of the open front, until it stood above the cables, and on below them. */
const RUNS = [
  { from: [0.052, 1.48], to: [0.028, 1.23], half: 0.034 }, { from: [-0.05, 1.47], to: [-0.012, 1.23], half: 0.019 }, { from: [-0.075, 1.262], to: [0.095, 1.25], half: 0.016 },
  { from: [0.022, 1.25], to: [0.012, 1.11], half: 0.03 }, { from: [0.075, 1.25], to: [0.082, 1.15], half: 0.009 }, { from: [-0.05, 1.25], to: [-0.044, 1.17], half: 0.011 },
  { from: [0.024, 1.13], to: [0.03, 0.9], half: 0.013 }, { from: [-0.018, 1.13], to: [-0.022, 0.98], half: 0.008 }, { from: [0.058, 1.13], to: [0.064, 0.83], half: 0.0065 }, { from: [0.0, 1.13], to: [0.002, 1.05], half: 0.009 },
] as const;
const bled = (x: number, y: number): number => {
  if (Math.abs(x) > 0.2) return -1;
  // No run is straight.
  const wander = x + 0.028 * (noise(y * 9, 3, 23) - 0.5) + 0.012 * (noise(y * 31, 4, 24) - 0.5);
  return Math.max(...RUNS.map(({ from, to, half }) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const t = clamp(((wander - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy));
    return 1.15 - 0.85 * (Math.hypot(wander - from[0] - t * dx, y - from[1] - t * dy) / half);
  }));
};

/** All stains on a place of the coat. Whatever is sewn onto it has the same ones. */
export function worn(dab: Dab, u: number, v: number, fold: number): void {
  const y = heightAt(v);
  // Metres to the right of the buttons, and to the left of the spine.
  const [right, behind] = [turnFrom(FRONT, u) * GIRTH, turnFrom(0.25, u) * GIRTH];
  const x = ((u - FRONT + 1) % 1) * GIRTH;
  cotton(dab, x, y, 1);

  const beyond = beyondArmhole(u, v);
  const armpit = step(1.9, 1.1, beyond) * step(1.37, 1.3, y) * (0.7 + 0.9 * (rough(x * 20, y * 20, 12) - 0.5));
  const collar = step(1.39, 1.47, y + 0.04 * (rough(x * 12, 2, 11) - 0.5));
  stain(dab, SWEAT, 1.5 * Math.max(collar, armpit));
  // What came out of the back while it lay there.
  const lay = 1.2 - Math.hypot(behind / 0.17, (y - 1.3) / 0.15) + 0.55 * (rough(x * 9, y * 9, 13) - 0.5);
  stain(dab, SWEAT, step(0, 0.5, lay));
  stain(dab, RUST, 0.6 * line(lay - 0.05, 0.045) + 0.7 * step(0.45, 0.95, lay));
  floorTile(dab, behind, y, Math.max(peak(Math.abs(behind), 0.08, 0.05) * peak(y, 1.35, 0.06), 0.7 * peak(behind, 0.02, 0.09) * peak(y, 1.18, 0.05)));

  climbed(dab, x, y, 14);
  mould(dab, x, y, 17, step(0.36, 0.1, Math.abs(behind)) * step(1, 1.2, y) * (0.3 + 0.7 * fold) + 0.6 * peak(y, 0.84, 0.08) + 0.4 * peak(y, 1.09, 0.03));

  dried(dab, right, y, 22, bled(right, y));
  flung(dab, right, y, [0.5, 0.5], 26, step(-0.16, 0.06, right) * step(0.5, 0.3, right) * step(1.44, 1.3, y));
  // The right hand has hung beside it with the blade.
  brushed(dab, 0.99 - y, right - 0.27, [0.3, 0.045], 28);
  brushed(dab, 0.93 - y, right - 0.2, [0.17, 0.018], 30);

  // Rubber leaves black marks where the cables are tight.
  for (const height of TIES) over(dab, GREASE, 0.8 * line(y - height, 0.011) + 0.5 * line(y - height - 0.012 * (noise(x * 22, 3, 33) - 0.5), 0.02) * noise(x * 40, y * 90, 34));
}

const paintPiece = (grown: Grown, name: PieceName, painter: Painter, metres: readonly [number, number]): Sheet => {
  const piece = pieceOf(grown, name);
  const sheet = new Sheet(piece.region);
  const { tube, coarse } = canvasOf(piece);
  sheet.cloth(tube, piece.region, (across, down) => [across, down], coarse, piece.size, painter);
  sheet.emboss(piece.region, metres);
  return sheet;
};

export function paintCoat(grown: Grown): Sheet {
  const piece = pieceOf(grown, "gown");
  return paintPiece(grown, "gown", ({ u: across, v: down, fold }, dab) => {
    const [u, v] = piece.onCloth(across, down);
    worn(dab, u, v, fold);
    dab.open *= 1 - 0.5 * step(0.014, 0, covered(u, v));
    const y = heightAt(v);
    const [x, right] = [across * GIRTH, turnFrom(FRONT, u) * GIRTH];
    if (y < 1.26) for (const side of [0, 0.5]) stitched(dab, turnFrom(side, u) * GIRTH, y);
    if (y > 1.3) stitched(dab, y - 1.372, x);
    stitched(dab, (beyondArmhole(u, v) - 1) * 0.1 - 0.006, x + y);
    if (Math.abs(right) < 0.05) {
      if (v > OPEN && y > 0.83) {
        // The left side lies over the right one.
        dab.height += layer(0.021 - right, 0.0014);
        times(dab, 1 - 0.6 * line(right - 0.0225, 0.0026));
        for (const at of [0.0165, -0.019]) stitched(dab, right - at, y);
      } else for (const at of [0.006, 0.03]) stitched(dab, Math.abs(right) - at, y);
    }
    if (y < 0.9) frayed(dab, x, y, piece.left(across, down));
  }, piece.metres);
}

export function paintSleeve(grown: Grown, side: Side): Sheet {
  const name = `sleeve${side}` as const;
  const piece = pieceOf(grown, name);
  return paintPiece(grown, name, ({ u: across, v: down, fold }, dab) => {
    const [u, v] = piece.onCloth(across, down);
    const [x, y] = [u * AROUND_ARM, downArm(side, v)];
    /** From -1 at the outside of the arm to 1 at the body. */
    const inside = Math.cos(u * 2 * Math.PI) * (side === "R" ? -1 : 1);
    cotton(dab, x, y, 41);
    stain(dab, SWEAT, 1.5 * step(0.13, 0.03, y + 0.05 * (rough(x * 14, 5, 42) - 0.5)) * step(-0.1, 0.8, inside));
    if (side === "R") {
      mould(dab, x, y, 44, 0.45 * fold);
      flung(dab, x, y, [0.2, 0.75], 54, 0.9 * step(0.02, 0.16, y));
      soaked(dab, x, y, 51, y - 0.32);
    } else {
      mould(dab, x, y, 45, 0.3 + 0.6 * fold);
      climbed(dab, x, 1.06 - 0.76 * y, 56);
    }
    const end = side === "R" ? 0.56 : 0.46;
    over(dab, SOOT, 0.6 * step(end - 0.1, end + 0.02, y + 0.09 * (rough(x * 16, y * 16, 58) - 0.5)));
    stitched(dab, turnFrom(side === "R" ? 0.5 : 0, u) * AROUND_ARM, y);
    if (side === "R") for (const at of [0.522, 0.527]) stitched(dab, y - at, x);
    frayed(dab, x, y, piece.left(across, down));
    dab.open *= 1 - 0.35 * peak(y, 0, 0.04) * step(0.2, 1, inside);
  }, piece.metres);
}
