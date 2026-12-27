// The inside of the lid: soft foam with bumps, and pinned to it a card that says how a server is brought back.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, drops, line, over, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch } from "../patch";
import { type Printed, readPrint } from "../print";
import { Sheet } from "../sheet";
import { REGIONS } from "./atlas";
import { seenOnly } from "./faces";
import { CARD, GUIDE } from "./guide";
import { scratches } from "./wear";

const LINING = [0.335, 0.289] as const;
/** Fields of the foam from side to side and from back to front. Its bumps are two of them long. */
const [ACROSS, DEEP] = [15, 13];
const HEIGHT = 0.5;
const DUST = color("#857d6c");
const GRIME = color("#3a3326");

/** A place on the card, which hangs a bit crooked. Its lower right corner came loose and has curled up. */
function onCard(u: number, v: number): Vec3 {
  const [x, z] = [(0.5 - u) * CARD[0], (v - 0.5) * CARD[1]];
  const curl = Math.max(0, u - 0.72) * Math.max(0, v - 0.6) * 0.16;
  return [x + 0.004, 0.4915 - curl - 0.0012 * Math.sin(u * 5) * v, z - 0.006 + 0.012 * x];
}
/** Pins hold the other three corners. */
const PINS = [[0.028, 0.04], [0.972, 0.038], [0.03, 0.958]] as const;

function lining(): Patch {
  const patch = newPatch("lining", "foam");
  grid(patch, ACROSS, DEEP, (u, v): Vec3 => {
    const [i, k] = [Math.round(u * ACROSS), Math.round(v * DEEP)];
    const edge = i === 0 || k === 0 || i === ACROSS || k === DEEP;
    return [(0.5 - u) * LINING[0], HEIGHT + (edge ? 0.003 : (i + k) % 2 ? 0.0075 : -0.0075), -0.1535 + v * LINING[1]];
  }, { region: REGIONS.lidFoam, follow: only("lid"), metres: LINING });
  return seenOnly(patch, (corners) => corners.every(([x, , z]) => Math.abs(x - 0.004) < 0.118 && z < 0.072 && z > -0.082 && !(x < -0.04 && z > 0.02)));
}
function pins(): Patch {
  const patch = newPatch("pins", "plastic");
  const rings = [[0, 0.0034], [0.0034, 0.0031], [0.0052, 0]] as const;
  for (const [u, v] of PINS) {
    const middle = onCard(u, v);
    grid(patch, 7, 2, (turn, down): Vec3 => {
      const [radius, out] = rings[Math.round(down * 2)]!;
      return [middle[0] + radius * Math.cos(turn * 2 * Math.PI), middle[1] - out, middle[2] + radius * Math.sin(turn * 2 * Math.PI)];
    }, {
      region: REGIONS.pin, follow: only("lid"), metres: [0.012, 0.012], closed: true,
      spot: (turn, down) => [0.5 + 0.5 * down * Math.cos(turn * 2 * Math.PI), 0.5 + 0.5 * down * Math.sin(turn * 2 * Math.PI)],
    });
  }
  return seenOnly(patch);
}

function paintLining(): Sheet {
  const sheet = new Sheet(REGIONS.lidFoam);
  sheet.plain(REGIONS.lidFoam, (u, v, dab) => {
    const [x, z] = [u * LINING[0], v * LINING[1]];
    // The bumps come out where the fields of the grid meet, and dust stays on their tips.
    const bump = 0.5 - 0.5 * Math.cos(u * ACROSS * Math.PI) * Math.cos(v * DEEP * Math.PI);
    base(dab, color("#1c1d1f"));
    times(dab, 0.7 + 0.5 * rough(x * 60, z * 60, 951) + 0.12 * noise(x * 520, z * 520, 953));
    over(dab, color("#54534f"), 0.35 * step(0.6, 1, bump) * rough(x * 90, z * 90, 955));
    over(dab, DUST, 0.35 * drops(x, z, 0.012, 957, 0.1));
    dab.open = 0.4 + 0.6 * step(0.05, 0.7, bump);
    dab.rough = 0.97;
  });
  return sheet;
}
function paintCard(print: Printed): Sheet {
  const sheet = new Sheet();
  sheet.plain(REGIONS.card, (u, v, dab) => {
    const [x, y] = [u * CARD[0], v * CARD[1]];
    const rim = Math.min(x, CARD[0] - x, y, CARD[1] - y);
    base(dab, readPrint(print, u, v).slice(0, 3) as [number, number, number]);
    // It has gone yellow, and damp crept in between the two films from one corner.
    times(dab, 0.97, 0.93, 0.8);
    const damp = 0.5 * step(0.52, 0.6, rough(x * 13 + 4, y * 13, 961, 5)) * step(0.12, 0.02, Math.hypot(CARD[0] - x, CARD[1] - y) * 0.75);
    over(dab, color("#8f7440"), 0.6 * damp + 0.5 * line(rough(x * 13 + 4, y * 13, 961, 5) - 0.52, 0.022) * step(0.15, 0.04, Math.hypot(CARD[0] - x, CARD[1] - y) * 0.75));
    const film = step(0.0042, 0.0036, rim);
    over(dab, color("#83867c"), 0.7 * film);
    over(dab, GRIME, 0.35 * step(0.55, 0.8, rough(x * 22, y * 22, 963, 5)) + 0.3 * film * rough(x * 200, y * 200, 965));
    // Laminated things shine, but for fingerprints and fine scratches.
    dab.rough = 0.15 + 0.13 * step(0.45, 0.8, rough(x * 30, y * 30, 967));
    const drawn = scratches(x, y, 0.03, 969, 0.45, 25, 80);
    over(dab, color("#d0d0c8"), 0.2 * drawn);
    dab.rough += 0.2 * drawn;
    for (const [pinU, pinV] of PINS) times(dab, 1 - 0.4 * step(0.0085, 0.0045, Math.hypot(x - pinU * CARD[0] + 0.0006, y - pinV * CARD[1] - 0.0012)));
  });
  sheet.plain(REGIONS.pin, (u, v, dab) => {
    const far = Math.hypot(u - 0.5, v - 0.5) * 2;
    base(dab, color("#a8281c"));
    times(dab, 1 - 0.45 * line(far - 0.52, 0.12) - 0.4 * step(0.85, 1, far));
    dab.rough = 0.3;
  });
  return sheet;
}

export default {
  files: [],
  prints: { guide: GUIDE },
  patches: () => {
    const card = newPatch("card", "paper");
    grid(card, 8, 5, (u, v) => onCard(u, v), { region: REGIONS.card, follow: only("lid"), metres: CARD });
    return [lining(), card, pins()];
  },
  paint: { lining: paintLining, card: ({ prints }) => paintCard(prints["guide"]!) },
} satisfies Module;
