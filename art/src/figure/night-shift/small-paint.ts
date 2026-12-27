// Paints everything small on the dust coat: what is sewn onto it, what hangs on it, and what it is frayed into.
import { clamp, noise, rough, step } from "../../noise";
import { base, color, line, over, peak, times } from "../brushes";
import type { Grown } from "../module";
import { type Dab, Sheet } from "../sheet";
import { cardBack, cardFront } from "./card";
import { worn } from "./coat-paint";
import { REGIONS } from "./regions";
import { SEWN, SPOTS } from "./sewn";
import { GREASE, GRIME, INK, RUST, SOOT, stain, stitched, SWEAT, THREAD } from "./stains";

const DIRT = color("#1d1912");
const BUTTON = color("#b4b09c");
const RIBBON = color("#152235");
const PEN = color("#b9bcb6");
const CAP = color("#14264f");
const HANDLE = color("#8a7426");
const STEEL = color("#85888a");
const TWILL = color("#3b3c40");

/** Metres to the nearest side of a piece of cloth, but not to its top. */
const toSide = (across: number, along: number, [wide, high]: readonly [number, number]) => Math.min(across * wide, (1 - across) * wide, (1 - along) * high);

function pocket(dab: Dab, across: number, along: number, [wide, high]: readonly [number, number]): void {
  const [x, y] = [across * wide, along * high];
  const side = toSide(across, along, [wide, high]);
  stitched(dab, side - 0.004, side === (1 - along) * high ? x : y);
  for (const at of [0.018, 0.022]) stitched(dab, y - at, x);
  // Hands went in and out for years.
  const handled = step(0.05, 0.004, y + 0.03 * (rough(x * 30, y * 30, 101) - 0.5)) * step(0, 0.03, side);
  stain(dab, GRIME, 3 * handled * (0.4 + 0.9 * rough(x * 55, y * 55, 100)));
  over(dab, DIRT, 0.5 * line(side, 0.0022));
  dab.height += 0.0006 * step(0.006, 0.002, side);
}
/** The pen has leaked into the bottom of the pocket. */
function leaked(dab: Dab, across: number, along: number): void {
  const blot = 1 - Math.hypot((across - 0.36) / 0.3, (along - 0.86) / 0.3) + 0.6 * (rough(across * 5, along * 5, 102) - 0.5);
  stain(dab, INK, 2.4 * step(0, 0.35, blot) + 0.4 * step(-0.22, 0, blot));
}

const sew: Record<keyof typeof SEWN, (dab: Dab, across: number, along: number) => void> = {
  collar: (dab, across, along) => {
    const x = across * 0.5;
    // It is worn through where it folds, and never got clean there.
    stain(dab, SWEAT, 0.9 * peak(along, 0.42, 0.16));
    over(dab, DIRT, 0.45 * peak(along, 0.4, 0.07) * (0.5 + noise(x * 50, 1, 103)));
    if (along > 0.45) stitched(dab, (1 - along) * 0.09 - 0.0055, x);
    stitched(dab, Math.min(across, 1 - across) * 0.5 - 0.0055, along * 0.08);
  },
  lapelR: (dab, across, along) => stitched(dab, (1 - across) * 0.06 - 0.005, along * 0.2),
  lapelL: (dab, across, along) => {
    stitched(dab, (1 - across) * 0.06 - 0.005, along * 0.2);
    // Buttonholes that nothing holds any more.
    for (const at of [0.22, 0.6]) {
      const hole = Math.hypot(Math.max(0, Math.abs(across - 0.42) * 0.06 - 0.007), (along - at) * 0.2);
      over(dab, THREAD, 0.5 * line(hole - 0.0014, 0.0015));
      over(dab, GREASE, 0.9 * step(0.0014, 0.0004, hole));
    }
  },
  breast: (dab, across, along) => {
    pocket(dab, across, along, SEWN.breast.metres);
    leaked(dab, across, along);
  },
  sideR: (dab, across, along) => pocket(dab, across, along, SEWN.sideR.metres),
  sideL: (dab, across, along) => {
    pocket(dab, across, along, SEWN.sideL.metres);
    // Something of iron was in there.
    stain(dab, RUST, 1.6 * step(0.1, 0.5, 1 - Math.hypot((across - 0.4) / 0.35, (along - 0.7) / 0.3) + 0.8 * (rough(across * 6, along * 6, 104) - 0.5)));
  },
};

/** Loose threads that hang down. How much covers is kept where others keep how rough it is. */
function threads(dab: Dab, across: number, along: number): void {
  const x = across * 40;
  let covers = 0;
  for (let i = Math.floor(x) - 2; i <= Math.floor(x) + 2; i++) {
    // Most of them are short, and they go their own ways.
    const long = 0.16 + 0.84 * noise(i * 7.3, 1, 105) ** 1.7;
    if (along > long) continue;
    const way = i + 0.5 + 2.6 * (noise(i * 3.1, along * 2.4, 106) - 0.5) * (0.2 + along);
    covers = Math.max(covers, step(0.44, 0.2, Math.abs(x - way) + 0.12 * noise(i * 5.1, 4, 119)));
  }
  // Those that hang highest are paler than the ones from the mud and from the bloody sleeve.
  base(dab, across < 0.5 ? color("#6f6a5a") : color("#1f1b16"));
  times(dab, 0.45 + 0.9 * noise(Math.round(x) * 1.7, 2, 107));
  dab.rough = covers;
}

export function paintSmall({ prints }: Grown): Sheet {
  const sheet = new Sheet(REGIONS.gownSmall);
  for (const name of Object.keys(SEWN) as (keyof typeof SEWN)[]) {
    const { region, below, metres } = SEWN[name];
    sheet.plain(region, (across, along, dab) => {
      const [s, t] = [clamp(across), clamp(along)];
      // The collar has its fold in the picture, too.
      const [u, v] = below(s, name === "collar" ? step(0, 1, clamp((t - 0.42) / 0.58)) : t);
      worn(dab, u, v, 0);
      sew[name](dab, across, along);
    });
    sheet.emboss(region, metres);
  }

  sheet.plain(SPOTS.cardFront, (along, up, dab) => cardFront(dab, 1 - up, along, prints["card"]!));
  sheet.plain(SPOTS.cardBack, (across, along, dab) => cardBack(dab, across, along));
  sheet.plain(SPOTS.button, (across, along, dab) => {
    const [x, y] = [(across - 0.5) * 2, (along - 0.5) * 2];
    const far = Math.hypot(x, y);
    base(dab, BUTTON);
    times(dab, 0.75 + 0.4 * rough(across * 5, along * 5, 108));
    const holes = Math.hypot(Math.abs(x) - 0.16, Math.abs(y) - 0.16);
    over(dab, DIRT, 0.55 * step(0.62, 0.78, far) * step(0.95, 0.8, far) + 0.5 * step(0.5, 0.2, far));
    over(dab, THREAD, 0.7 * line(Math.abs(Math.abs(x) - Math.abs(y)), 0.09) * step(0.24, 0.2, far));
    over(dab, GREASE, step(0.1, 0.06, holes));
    dab.rough = 0.35;
  });
  sheet.plain(SPOTS.ribbon, (along, across, dab) => {
    base(dab, RIBBON);
    times(dab, 0.7 + 0.5 * step(0.2, 0.8, Math.abs(((along * 60 + across * 2) % 1) - 0.5) * 2));
    over(dab, THREAD, 0.22 * line(Math.min(across, 1 - across) - 0.13, 0.05));
    over(dab, DIRT, 0.7 * step(0.4, 0.75, rough(along * 9, across * 2, 109)));
    dab.rough = 0.75;
  });
  sheet.plain(SPOTS.pen, (around, along, dab) => {
    base(dab, along < 0.1 || along > 0.62 ? CAP : PEN);
    times(dab, 0.7 + 0.5 * rough(around * 6, along * 14, 110));
    over(dab, DIRT, 0.5 * step(0.5, 0.8, rough(around * 4, along * 9, 111)));
    dab.rough = 0.32;
  });
  sheet.plain(SPOTS.driver, (around, along, dab) => {
    base(dab, along > 0.8 ? STEEL : HANDLE);
    // Flutes along the handle, with old grease in them.
    const flute = Math.abs(((around * 7) % 1) - 0.5) * 2;
    over(dab, GREASE, 0.75 * step(0.55, 0.95, flute) * step(0.06, 0.12, along) * step(0.8, 0.74, along) + 0.5 * step(0.5, 0.8, rough(around * 5, along * 8, 112)));
    dab.rough = 0.3;
  });
  sheet.plain(SPOTS.clip, (across, along, dab) => {
    base(dab, STEEL);
    stain(dab, RUST, 2.4 * step(0.42, 0.62, rough(across * 3, along * 3, 113)));
    dab.rough = 0.4;
  });
  sheet.plain(SPOTS.threads, (across, along, dab) => threads(dab, clamp(across), clamp(along)));
  sheet.plain(SPOTS.trousers, (around, along, dab) => {
    base(dab, TWILL);
    times(dab, 0.6 + 0.7 * rough(around * 7, along * 6, 114));
    over(dab, DIRT, 0.7 * step(0.45, 0.8, rough(around * 9, along * 7, 116)) + 0.4 * step(0.5, 1, along));
    over(dab, SOOT, 0.6 * step(0.5, 0.75, rough(around * 11, along * 5, 115)));
    dab.height += 0.004 * rough(around * 13, along * 4, 117);
    dab.rough = 0.55 + 0.3 * rough(around * 6, along * 9, 118);
  });
  sheet.emboss(SPOTS.trousers, [0.4, 0.6]);
  return sheet;
}
