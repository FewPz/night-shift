// How network cables and their ends look after years on the floor between the racks: plastic that has faded and
// cracked where it was bent, dust, grime where they lie on something, and what came out of the body.
import { clamp, noise, rough, step } from "../../noise";
import { base, type Color, color, line, over, peak, times } from "../brushes";
import { type Dab, Sheet } from "../sheet";
import { SIZE, SPOTS } from "./plugs";
import { REGIONS } from "./regions";
import type { Kind } from "./routes";

const KINDS: readonly Kind[] = ["blue", "worn", "bloody", "grey", "black"];
/** Metres that the picture is long, and that it goes around a cable. */
export const LONG = 0.32;
const AROUND = 0.0188;
/** Which part of the region a kind of cable has. */
export const bandOf = (kind: Kind): readonly [number, number] => {
  const from = KINDS.indexOf(kind) / KINDS.length;
  return [from + 0.012, from + 1 / KINDS.length - 0.012];
};

// The torch of a player is strong, and turns everything white that is not dark. A pure blue stays blue in it, and in the dark.
const SHEATH: Record<Kind, Color> = { blue: color("#0a3074"), worn: color("#1b3f6b"), bloody: color("#0f2b57"), grey: color("#3a3d3e"), black: color("#101112") };
const FADED: Record<Kind, Color> = { blue: color("#1c4376"), worn: color("#36536f"), bloody: color("#20395a"), grey: color("#565957"), black: color("#262728") };
const GRIME = color("#191713");
const DUST = color("#45433a");
const OLD_BLOOD = color("#2b0c08");
const INSIDE = color("#8d8879");
const COPPER = color("#9a4f2c");
const GOLD = color("#b08a42");
const CLEAR = color("#3b3a33");
const NYLON = color("#6d6753");
const AMBER: Color = [1, 0.36, 0.035];
/** The eight wires in their order in the plug. The pale one of every pair has a stripe of its colour. */
const WIRES: readonly (readonly [color: Color, pale: boolean])[] = (["#b5561c", "#2e6b3c", "#22509a", "#22509a", "#2e6b3c", "#5c3a24"] as const).map((hex, i) => [color(hex), i % 2 === 0]);
const PAIRS: readonly Color[] = ["#b5561c", "#2e6b3c", "#22509a", "#5c3a24"].map(color);

/** Places on the picture where a cable was bent too far, and where something cut into it. */
const BENT: Record<Kind, readonly number[]> = { blue: [0.071, 0.236], worn: [0.044, 0.158, 0.27], bloody: [0.12], grey: [0.19], black: [0.09, 0.25] };
const CUT: Record<Kind, readonly (readonly [along: number, around: number])[]> = { blue: [[0.128, 0.0012]], worn: [[0.095, -0.002], [0.214, 0.0022]], bloody: [[0.21, -0.001]], grey: [[0.06, 0.001]], black: [] };

function paintSheath(kind: Kind, x: number, around: number, dab: Dab): void {
  const seed = 211 + KINDS.indexOf(kind) * 17;
  const outside = 1 - Math.abs(around) / (AROUND / 2);
  base(dab, SHEATH[kind]);
  times(dab, 0.8 + 0.4 * rough(x * 21, around * 90, seed, 3));
  dab.rough = 0.7;
  // The wires inside are twisted and press through a little.
  dab.height = 0.00009 * Math.sin((around / AROUND) * 8 * Math.PI + (x / LONG) * 12 * Math.PI);
  const faded = step(0.25, 0.85, outside) * step(0.3, 0.75, rough(x * 34 + 5, around * 160, seed + 1, 3));
  over(dab, FADED[kind], faded * (kind === "worn" ? 0.85 : 0.5));
  dab.rough += 0.08 * faded;
  // It was pulled over edges.
  const scuffed = step(0.72, 0.86, noise(x * 55, around * 5200, seed + 2)) * step(0.45, 0.7, noise(x * 26, around * 300, seed + 3)) * step(0.3, 0.6, outside);
  over(dab, FADED[kind], scuffed * 0.7);
  dab.rough += 0.12 * scuffed;
  for (const at of BENT[kind]) {
    // Bent plastic turns white, and then it breaks.
    const near = peak(x, at, 0.0055) * step(0.15, 0.8, outside + 0.4 * (noise(x * 700, around * 700, seed + 4) - 0.5));
    over(dab, INSIDE, near * 0.3);
    const crack = Math.max(...[-0.0021, 0.0004, 0.0017].map((beside, k) => line(x - at - beside - 0.0024 * (noise(around * 420, k * 5, seed + 5) - 0.5), 0.0004) * (0.4 + 0.6 * noise(k * 3, at * 90, seed)))) * near;
    times(dab, 1 - 0.55 * crack);
    dab.height -= crack * 0.00018 + near * 0.00012;
  }
  for (const [along, side] of CUT[kind]) {
    const [far, wide] = [(x - along) / 0.0065, 0.0011];
    if (Math.abs(far) > 1.3) continue;
    const gape = (around - side - 0.0012 * far) / (wide * Math.max(0.05, 1 - far * far));
    const open = step(1.1, 0.75, Math.abs(gape)) * step(1.05, 0.9, Math.abs(far));
    over(dab, FADED[kind], step(2, 1.2, Math.abs(gape)) * step(1.2, 1, Math.abs(far)) * 0.5);
    over(dab, GRIME, open);
    over(dab, PAIRS[Math.floor((x * 1000) / 2.2) % 2 ? 0 : 1]!, open * step(0.6, 0.2, Math.abs(gape)) * 0.55);
    dab.height -= open * 0.0004;
  }
  // Dust stays on the outside, and grime gathers where it lies on something.
  const dusty = step(0.35, 0.8, rough(x * 48, around * 240, seed + 6, 4)) * step(0.2, 0.7, outside);
  over(dab, DUST, dusty * 0.4);
  dab.rough += 0.14 * dusty;
  const grimy = step(0.62, 0.2, outside + 0.5 * (rough(x * 40 + 9, around * 260, seed + 7, 3) - 0.5));
  over(dab, GRIME, grimy * 0.8);
  dab.rough += 0.06 * grimy;
  dab.open = 0.5 + 0.5 * step(0, 0.5, outside);
  const amount = { blue: 0.12, worn: 0.16, bloody: 0.62, grey: 0.2, black: 0.1 }[kind];
  const level = rough(x * 19 + 2, around * 130, seed + 8, 4);
  const stained = step(1 - amount, 1 - amount + 0.07, level + 0.18);
  over(dab, OLD_BLOOD, stained * (0.72 + 0.25 * noise(x * 260, around * 500, seed + 9)));
  dab.rough += (0.4 - dab.rough) * stained * 0.7;
  dab.height += stained * 0.00006;
}

export function paintSheaths(): Sheet {
  const region = REGIONS.cables;
  const sheet = new Sheet(region);
  sheet.plain(region, (u, v, dab) => {
    const at = clamp(v, 0, 0.9999) * KINDS.length;
    paintSheath(KINDS[Math.floor(at)]!, u * LONG, ((at % 1) - 0.5) * AROUND, dab);
  });
  sheet.emboss(region, [(LONG * region.w) / (region.w - 16), (AROUND * KINDS.length * region.h) / (region.h - 16)]);
  return sheet;
}

type Paint = (u: number, v: number, dab: Dab) => void;
const wire = (dab: Dab, number: number, across: number): void => {
  const [own, pale] = WIRES[number % WIRES.length]!;
  base(dab, pale ? INSIDE : own);
  if (pale) over(dab, own, line(across - 0.5, 0.3));
  times(dab, 0.55 + 0.45 * Math.sin(Math.PI * clamp(across)));
};

/** Clear plastic that has turned yellow, with the wires in it. */
const clear = (contacts: boolean): Paint => (u, v, dab) => {
  const at = clamp((u - 0.12) / 0.76, 0, 0.999) * 8;
  const between = Math.abs((at % 1) - 0.5) * 2;
  if (u > 0.12 && u < 0.88) wire(dab, Math.floor(at), at % 1);
  over(dab, CLEAR, u > 0.12 && u < 0.88 ? 0.42 + 0.4 * step(0.55, 0.9, between) : 1);
  dab.rough = 0.3;
  if (contacts) {
    const gold = step(0.55, 0.4, between) * step(0.64, 0.67, v) * step(0.99, 0.96, v) * (u > 0.12 && u < 0.88 ? 1 : 0);
    over(dab, GOLD, gold);
    times(dab, 1 - 0.7 * step(0.6, 0.64, v) * (1 - gold));
    dab.height -= 0.0004 * step(0.62, 0.66, v) * (1 - gold);
  }
  // Light gathers in the edges of clear plastic, and dirt beside them.
  const rim = Math.min(u, 1 - u, (1 - v) * 1.9, v * 1.9);
  over(dab, INSIDE, step(0.045, 0.02, rim) * 0.5);
  over(dab, GRIME, step(0.16, 0.05, rim) * step(0.03, 0.05, rim) * 0.6 + 0.5 * step(0.5, 0.75, rough(u * 5, v * 9, 251, 3)));
  over(dab, OLD_BLOOD, 0.8 * step(0.6, 0.68, rough(u * 4 + 3, v * 7, 253, 3)));
  dab.rough += 0.3 * step(0.45, 0.7, rough(u * 5, v * 9, 251, 3));
};
/** Rubber that is cut into rings, so that it bends. */
const boot = (own: Color): Paint => (u, v, dab) => {
  base(dab, own);
  const groove = line((((v * 4.6) % 1) - 0.5) * 0.004, 0.0007) * step(0.86, 0.8, v);
  times(dab, (0.7 + 0.5 * rough(u * 6, v * 9, 255, 3)) * (1 - 0.7 * groove));
  over(dab, DUST, 0.35 * step(0.45, 0.7, rough(u * 9, v * 12, 257, 3)));
  dab.rough = 0.72;
  dab.height = -0.0004 * groove;
};
/** The lamp in it shines through the black rubber. */
const litBoot: Paint = (u, v, dab) => {
  const beside = Math.min(Math.abs(u - 0.125), Math.abs(u - 1.125));
  const near = Math.exp(-((beside / 0.17) ** 2) - ((v - 0.66) / 0.2) ** 2);
  const groove = line((((v * 4.6) % 1) - 0.5) * 0.004, 0.0007);
  base(dab, [0.004 + AMBER[0] * near * 0.2, 0.004 + AMBER[1] * near * 0.17, 0.004 + AMBER[2] * near * 0.12]);
  times(dab, 1 - 0.6 * groove);
  dab.rough = 0.7;
};
const PAINTS: Record<keyof typeof SPOTS, Paint> = {
  top: clear(false),
  low: clear(true),
  side: (u, v, dab) => {
    base(dab, CLEAR);
    const rim = Math.min(u, 1 - u, (1 - v) * 2.4);
    times(dab, 0.6 + 0.7 * noise(u * 3, v * 5, 259));
    over(dab, INSIDE, step(0.09, 0.03, rim) * 0.45);
    over(dab, GRIME, 0.6 * step(0.45, 0.7, rough(u * 4, v * 7, 261, 3)));
    dab.rough = 0.35;
  },
  front: (u, v, dab) => {
    const at = clamp((u - 0.1) / 0.8, 0, 0.999) * 8;
    base(dab, CLEAR);
    const slot = step(0.6, 0.45, Math.abs((at % 1) - 0.5) * 2) * step(0.3, 0.4, v) * (u > 0.1 && u < 0.9 ? 1 : 0);
    over(dab, GRIME, slot);
    over(dab, GOLD, slot * step(0.55, 0.65, v));
    dab.rough = 0.35;
  },
  bootBlue: boot(color("#0e3266")),
  bootGrey: boot(color("#3c3f40")),
  bootLit: litBoot,
  latch: (u, v, dab) => {
    base(dab, CLEAR);
    times(dab, 1.1 + 0.5 * noise(u * 3, v * 6, 263));
    over(dab, INSIDE, step(0.2, 0.08, Math.min(u, 1 - u, v)) * 0.6);
    dab.rough = 0.28;
  },
  pairs: (u, v, dab) => {
    const pair = Math.min(3, Math.floor(u * 4));
    const twist = (((v * 3.6 + ((u * 4) % 1)) % 1) + 1) % 1;
    base(dab, twist < 0.5 ? PAIRS[pair]! : INSIDE);
    if (twist > 0.68 && twist < 0.8) base(dab, PAIRS[pair]!);
    times(dab, 0.45 + 0.65 * Math.abs(Math.sin(twist * 2 * Math.PI)));
    over(dab, GRIME, 0.45 * step(0.4, 0.75, rough(u * 9, v * 6, 265, 3)));
    dab.rough = 0.5;
  },
  wires: (u, v, dab) => {
    const number = Math.min(7, Math.floor(u * 8));
    base(dab, number % 2 ? INSIDE : PAIRS[number >> 1]!);
    times(dab, 0.8);
    // Bare copper that is not new any more.
    if (v > 0.5 + 0.12 * noise(number * 3, 1, 267)) {
      base(dab, COPPER);
      times(dab, 0.75 + 0.7 * noise(number * 5, v * 9, 269));
    }
    dab.rough = v > 0.55 ? 0.32 : 0.5;
  },
  cut: (u, v, dab) => {
    const [x, y] = [u * 2 - 1, v * 2 - 1];
    const far = Math.hypot(x, y);
    base(dab, far > 0.8 ? SHEATH.grey : GRIME);
    times(dab, 0.8);
    for (let k = 0; k < 8; k++) {
      const angle = (Math.floor(k / 2) / 4) * 2 * Math.PI + (k % 2 ? 0.42 : -0.42) + 0.5;
      const near = Math.hypot(x - 0.46 * Math.cos(angle), y - 0.46 * Math.sin(angle));
      if (near < 0.21) base(dab, k % 2 ? INSIDE : PAIRS[k >> 1]!);
      if (near < 0.11) base(dab, COPPER);
    }
    dab.rough = 0.5;
  },
  tie: (u, v, dab) => {
    base(dab, NYLON);
    const tooth = Math.abs((((u * 46) / 2) % 1) - 0.5) * 2;
    times(dab, 0.7 + 0.4 * tooth * step(0.5, 0.35, Math.abs(v - 0.5)));
    over(dab, GRIME, 0.55 * step(0.4, 0.7, rough(u * 14, v * 3, 271, 3)) + 0.4 * step(0.32, 0.48, Math.abs(v - 0.5)));
    dab.rough = 0.45;
  },
  head: (u, v, dab) => {
    base(dab, NYLON);
    const slot = step(0.3, 0.22, Math.abs(u - 0.5)) * step(0.22, 0.15, Math.abs(v - 0.5));
    times(dab, 1 - 0.8 * slot);
    over(dab, GRIME, 0.5 * step(0.4, 0.7, rough(u * 4, v * 4, 273, 3)));
    dab.rough = 0.45;
  },
  lens: (u, v, dab) => {
    const near = Math.exp(-(((u - 0.5) / 0.42) ** 2) - ((v - 0.5) / 0.42) ** 2);
    base(dab, [AMBER[0] * (0.35 + 0.65 * near), AMBER[1] * (0.25 + 0.95 * near), AMBER[2] + 0.12 * near ** 3]);
    dab.rough = 0.25;
  },
  // From the bruised skin around it over the swollen edge into the wound.
  lip: (u, v, dab) => {
    const uneven = v + 0.12 * (rough(u * 3.2, v * 3, 275, 3) - 0.5);
    base(dab, color("#6f6d69"));
    over(dab, color("#4a2c37"), step(0, 0.3, uneven) * 0.85);
    over(dab, color("#7b5f5c"), peak(uneven, 0.42, 0.13) * 0.7);
    over(dab, color("#471410"), step(0.5, 0.68, uneven));
    over(dab, color("#130504"), step(0.7, 0.9, uneven));
    times(dab, 0.8 + 0.4 * noise(u * 9, v * 9, 277));
    dab.rough = 0.62 - 0.3 * step(0.45, 0.7, uneven);
    dab.height = 0.0003 * noise(u * 14, v * 12, 279);
  },
};

export function paintPlugs(): Sheet {
  const region = REGIONS.plugs;
  const sheet = new Sheet(region);
  sheet.plain(region, (u, v, dab) => {
    const [x, y] = [u * SIZE, v * SIZE];
    base(dab, GRIME);
    // The spots grow by a pixel, so that nothing of their neighbours shows at their edges.
    for (const [name, [left, top, w, h]] of Object.entries(SPOTS) as [keyof typeof SPOTS, (typeof SPOTS)[keyof typeof SPOTS]][]) {
      if (x < left - 1 || y < top - 1 || x > left + w + 1 || y > top + h + 1) continue;
      PAINTS[name](clamp((x - left) / w), clamp((y - top) / h), dab);
      return;
    }
  });
  sheet.emboss(region, [0.0117 * (region.w / SPOTS.top[2]), 0.0215 * (region.h / SPOTS.top[3])]);
  return sheet;
}
