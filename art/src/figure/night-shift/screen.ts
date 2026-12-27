// The broken flat screen in place of the face: how all of its parts are painted. The picture on it comes from
// `signal.ts`, what the blow did to it from `cracks.ts`, and its shape from `panel.ts`.
import type { Vec2 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { base, type Color, color, drops, line, over, peak, times } from "../brushes";
import type { Module } from "../module";
import type { Region } from "../patch";
import { type Dab, Sheet } from "../sheet";
import { broken, inHole } from "./cracks";
import { ACROSS, BOARD, CHIPS, FRAME, GLASS, panel, PARTS, SECTION } from "./panel";
import { PIXELS, received } from "./signal";

const STEEL = color("#a3a5a6");
const DULL = color("#6f7274");
const RUST = color("#5d3a22");
const GRIME = color("#2f2b24");
const OLD_BLOOD = color("#2c0e0a");
const MASK = color("#17332d");
const COPPER = color("#7d8a5c");
const SOLDER = color("#b9bcbc");
const CHIP = color("#17181a");
const PLUG = color("#b8b09a");
const KAPTON = color("#3b2614");
/** Light of the lamps below the picture where nothing holds it back, and glass that shows nothing. */
const LAMP: Color = [0.3, 0.6, 0.86];
const DARK: Color = [0.0012, 0.0018, 0.0026];

/** Metres of a region together with its edges, when `size` is what lies inside of them. */
const whole = ({ w, h }: Region, [wide, high]: Vec2): Vec2 => [(wide * w) / (w - 16), (high * h) / (h - 16)];
const TEXEL = GLASS.wide / (PARTS.glass.w - 16);

/** Texels of one pixel: rows are parted by a dark wire, columns by a finer one, and every other row is weaker. */
function cell(x: number, y: number): number {
  const [i, j] = [((x % 4) + 4) % 4, ((y % 4) + 4) % 4];
  return (j === 3 ? 0.42 : 1.09) * (i === 3 ? 0.74 : 1.06) * (Math.floor(y / 4) % 2 ? 0.76 : 1.08);
}

/** The lamps stand below the lower edge. Where the frame was pulled open, or never closed well, their light gets in from the side. */
function leaking(x: number, y: number): number {
  const [left, low] = [x + GLASS.wide / 2, y + GLASS.high / 2];
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const strong = noise(i, 3, 91) ** 2;
    sum += strong * Math.exp(-low / 0.0045) * peak(x, -0.068 + i * 0.017, 0.0022 + low * 0.7);
  }
  return sum + 0.7 * Math.exp(-left / 0.0022) * step(0.5, 0.85, noise(y * 42, 5, 93));
}

/** The liquid ran out from where the glass broke, and stays black for good. */
function blot(x: number, y: number, hole: number, far: number): number {
  const lobes = 0.003 + 0.019 * rough(x * 78 + 4, y * 78, 95, 3) ** 1.6 * step(0.075, 0.02, far);
  return step(-0.0011, 0.0009, lobes - Math.min(-hole, far * 0.8));
}

function paintGlass(): Sheet {
  const { glass } = PARTS;
  const colors = received(GLASS.wide, GLASS.high);
  const sheet = new Sheet(glass);
  sheet.plain(glass, (u, v, dab) => {
    const [x, y] = [(u - 0.5) * GLASS.wide, (0.5 - v) * GLASS.high];
    const hole = inHole(x, y);
    if (hole > 0) return behindGlass(dab, x, y, hole);
    const { crack, gap, catches, piece, moved, far } = broken(x, y);
    const other = (piece * 7.31) % 1;
    // Every piece lies a little askew and shows the picture beside its place.
    const push = 7 * moved;
    const [px, py] = [Math.floor(u * (glass.w - 16)) + Math.round((piece - 0.5) * push), Math.floor(v * (glass.h - 16)) + Math.round((other - 0.5) * push)];
    const [column, row] = [Math.floor(px / 4), Math.floor(py / 4)];
    const beside = column < 0 || row < 0 || column >= PIXELS.columns || row >= PIXELS.rows;
    const at = (Math.min(PIXELS.rows - 1, Math.max(0, row)) * PIXELS.columns + Math.min(PIXELS.columns - 1, Math.max(0, column))) * 3;
    const shine = beside ? 0 : cell(px, py) * (1 - 0.3 * moved * (other - 0.3));
    base(dab, [colors[at]! * shine, colors[at + 1]! * shine, colors[at + 2]! * shine]);
    const leak = leaking(x, y);
    over(dab, LAMP, beside ? 0 : 0.3 * leak);

    const ink = blot(x, y, hole, far);
    // At its rim the colours turn, before they go out.
    const rim = blot(x, y, hole + 0.0012, far - 0.0014) * (1 - ink);
    times(dab, 1 - 0.55 * rim, 1 - 0.72 * rim, 1 - 0.42 * rim);
    over(dab, DARK, ink);

    // Cracks catch the light on one side and throw a shadow to the other.
    const on = clamp((gap - Math.abs(crack)) / TEXEL + 0.5);
    const shaded = crack < 0 ? clamp((gap - Math.abs(crack)) / TEXEL + 1.7) : 0;
    times(dab, 1 - 0.45 * shaded * (1 - on));
    times(dab, 1 - 0.55 * on);
    // Most of what shines in them comes from the picture behind, so they stay dim in front of its black eyes.
    const behind = beside ? 0 : step(0.02, 0.2, colors[at + 1]!);
    over(dab, LAMP, on * catches * (0.12 + 0.5 * step(0.07, 0.008, far)) * (1 - 0.7 * ink) * (0.42 + 0.58 * behind));
    // Where it was hit the glass is powder.
    const powder = step(0.0062, 0.0018, far * (0.7 + 0.6 * noise(x * 900, y * 900, 99)));
    over(dab, LAMP, powder * (0.05 + 0.3 * noise(x * 2300, y * 2300, 101) ** 2));

    dab.rough = 0.16 + 0.6 * powder;
    dab.height = moved * 0.02 * ((piece - 0.5) * x + (other - 0.5) * y) - on * 0.00012 + powder * 0.0003 * noise(x * 1500, y * 1500, 103);
    const inside = Math.min(GLASS.wide / 2 - Math.abs(x), GLASS.high / 2 - Math.abs(y));
    dirt(dab, x, y, inside);
    // The glass is black below its frame, and dirt has gathered along it.
    times(dab, step(0.0002, 0.0011, inside) * (0.62 + 0.38 * step(0.0008, 0.0025 + 0.006 * rough(x * 60, y * 60, 105, 3), inside)));
  });
  sheet.emboss(glass, whole(glass, [GLASS.wide, GLASS.high]));
  return sheet;
}

/**
 * Dust, prints of fingers that searched for the face, and water that dried. They only take light away.
 * In the middle hardly any of it is left, or a torch would light up the dust instead of the face.
 */
function dirt(dab: Dab, x: number, y: number, inside: number): void {
  const cloudy = rough(x * 26 + 3, y * 26, 107, 4);
  const wiped = noise((x + y * 0.6) * 260, (y - x * 0.6) * 24, 109);
  const film = step(0.42, 0.75, cloudy - 0.24 + 0.34 * step(0.045, 0.006, inside)) * (0.45 + 0.55 * wiped);
  times(dab, 1 - 0.3 * film);
  dab.rough += 0.5 * film;
  for (const [cx, cy, turn] of [[-0.058, -0.047, 0.5], [-0.0495, -0.0665, 0.7], [0.052, -0.078, -0.6]] as const) {
    const [a, b] = [(x - cx) * Math.cos(turn) + (y - cy) * Math.sin(turn), (y - cy) * Math.cos(turn) - (x - cx) * Math.sin(turn)];
    const far = Math.hypot(a / 0.0075, b / 0.0105);
    if (far > 1) continue;
    const lines = 0.5 + 0.5 * Math.sin(Math.hypot(a, (b + 0.003) * 0.8) * 9500 + 3 * noise(a * 300, b * 300, 111));
    const print = step(1, 0.75, far) * (0.35 + 0.65 * lines);
    times(dab, 1 - 0.3 * print);
    dab.rough += 0.25 * print;
  }
  // A few drops of old blood that came from outside.
  const spot = drops(x + 0.4, y, 0.0058, 113, 0.3 * peak(x, 0.055, 0.025) * peak(y, -0.05, 0.03));
  over(dab, [0.02, 0.0012, 0.001], spot * 0.94);
  dab.rough += 0.2 * spot;
  dab.height += spot * 0.0002;
}

/** The dull sheet behind the hole. A little light still reaches it from the glass beside it. */
function behindGlass(dab: Dab, x: number, y: number, hole: number): void {
  const wrinkled = rough(x * 90, y * 90 + x * 40, 115, 4);
  const lit = Math.exp(-hole / 0.003) * (0.1 + 0.9 * wrinkled ** 2);
  base(dab, [0.004 + 0.05 * lit, 0.006 + 0.12 * lit, 0.008 + 0.18 * lit]);
  dab.rough = 0.6;
  dab.height = 0.0009 * wrinkled;
}

/** Thin sheet steel that was held in wet hands and then lay in the damp. `u` runs across it, from the glass to the back. */
const paintFrame = (name: keyof typeof FRAME) => (): Sheet => {
  const region = PARTS[name];
  const { long, whole: ends } = FRAME[name];
  const { lip, wall } = SECTION;
  const seed = name.length * 7;
  const sheet = new Sheet(region);
  sheet.plain(region, (u, v, dab) => {
    const [across, along] = [u * ACROSS, v * long];
    base(dab, STEEL);
    const brushed = noise(across * 5200, along * 60, seed) * 0.6 + noise(across * 1500, along * 24, seed + 1) * 0.4;
    times(dab, 0.72 + 0.36 * brushed);
    dab.rough = 0.34 + 0.16 * brushed;
    const cloudy = rough(along * 38, across * 90, seed + 2, 4);
    over(dab, DULL, step(0.4, 0.7, cloudy) * 0.7);
    dab.rough += 0.25 * step(0.4, 0.7, cloudy);
    // Water stood where two sides meet, and where the steel was torn.
    const [fromStart, fromEnd] = [along, long - along];
    const wet = Math.max(ends[0] ? peak(fromStart, 0, 0.02) : peak(fromStart, 0, 0.013), ends[1] ? peak(fromEnd, 0, 0.022) : peak(fromEnd, 0, 0.012), 0.45 * step(lip * 0.35, 0, across));
    const rust = step(0.5, 0.78, rough(along * 120, across * 160, seed + 3, 4) + 0.36 * wet - 0.1);
    over(dab, RUST, rust * (0.55 + 0.45 * noise(along * 900, across * 900, seed + 4)));
    dab.rough += 0.35 * rust;
    dab.height += rust * 0.00005 * noise(along * 1700, across * 1700, seed + 5);
    over(dab, GRIME, step(0.46, 0.8, rough(along * 60 + 9, across * 70, seed + 6, 4) + 0.25 * step(0.0016, 0, across)) * 0.72);
    // Skin held on to it here, and was pulled off again.
    const scab = step(0.62, 0.72, rough(along * 75 + 31, across * 60, seed + 7, 4)) * step(lip + wall, lip * 0.5, across);
    over(dab, OLD_BLOOD, scab * 0.8);
    dab.height += scab * 0.00012;
    // Rounded where it goes around the edge, with a groove that makes it stiff.
    dab.height -= 0.0006 * (peak(across, lip, 0.0006) + peak(across, lip + wall, 0.0006)) + 0.00018 * line(across - lip * 0.55, 0.0006);
    dab.open = 1 - 0.5 * step(0.0007, 0, across);
  });
  sheet.emboss(region, whole(region, [ACROSS, long]));
  return sheet;
};

function paintBoard(): Sheet {
  const sheet = new Sheet(PARTS.board);
  const { wide, high } = BOARD;
  sheet.plain(PARTS.board, (u, v, dab) => {
    const [x, y] = [(u - 0.5) * wide, (0.5 - v) * high];
    base(dab, MASK);
    dab.rough = 0.42;
    times(dab, 0.8 + 0.4 * rough(x * 60, y * 60, 121, 3));
    // Wires run along it, and step aside together where something stood in their way.
    const lane = y / 0.00092 + 2.6 * clamp(3.2 * Math.abs((((x * 31) % 1) + 1) % 1 - 0.5) - 0.3);
    const wire = line(lane - Math.round(lane), 0.34) * step(0.35, 0.45, noise(Math.round(lane) * 3.1, Math.floor(x * 95), 123));
    over(dab, COPPER, wire * 0.45);
    dab.height += wire * 0.00004;
    // Pads of the ribbons above, and small parts between them.
    const pads = y > 0.0052 && Math.abs(((x + 0.041) % 0.0011) - 0.00055) < 0.0003 && noise(Math.floor(x * 50), 3, 125) > 0.3 ? 1 : 0;
    over(dab, SOLDER, pads * 0.8);
    const [cx, cy] = [Math.floor(x / 0.0034), Math.floor(y / 0.0031)];
    if (y < 0.0045 && noise(cx, cy, 127) > 0.62) {
      const [a, b] = [Math.abs(x - (cx + 0.5) * 0.0034), Math.abs(y - (cy + 0.5) * 0.0031)];
      const part = a < 0.0011 && b < 0.0006 ? 1 : 0;
      over(dab, a > 0.00072 ? SOLDER : noise(cx, cy, 129) > 0.5 ? CHIP : KAPTON, part);
      dab.height += part * 0.0005;
    }
    CHIPS.forEach(([mx, my, w, h], i) => {
      const [a, b] = [Math.abs(x - mx) / (w / 2), Math.abs(y - my) / (h / 2)];
      if (a < 1.16 && b < 0.9 && a > 0.97 && i === 0) over(dab, SOLDER, Math.abs(((y * 1100) % 1) + (y < 0 ? 1 : 0) - 0.5) < 0.28 ? 0.9 : 0);
      if (a > 1 || b > 1) return;
      base(dab, i === 0 ? CHIP : PLUG);
      dab.rough = 0.5;
      // The plug has a row of holes from which the wires were torn.
      if (i === 1 && b < 0.45 && a < 0.92 && Math.abs(((x + 1) / 0.0012) % 1 - 0.5) < 0.3) times(dab, 0.12);
    });
    const green = step(0.55, 0.75, rough(x * 130 + 5, y * 130, 131, 4) + 0.2 * step(0.003, 0.007, Math.abs(y)));
    over(dab, color("#4f7f6a"), green * 0.5);
    over(dab, GRIME, step(0.4, 0.75, rough(x * 45, y * 80, 133, 4)) * 0.68);
    dab.rough += 0.3 * step(0.4, 0.75, rough(x * 45, y * 80, 133, 4));
  });
  sheet.emboss(PARTS.board, whole(PARTS.board, [wide, high]));
  return sheet;
}

function paintSmall(): Sheet {
  const { flex, layers, leak, film, back, boardBack } = PARTS;
  const sheet = new Sheet({ x: flex.x, y: flex.y, w: boardBack.x + boardBack.w - flex.x, h: boardBack.y + boardBack.h - flex.y });
  sheet.plain(flex, (u, v, dab) => {
    base(dab, KAPTON);
    dab.rough = 0.35;
    times(dab, 0.65 + 0.5 * rough(u * 4, v * 9, 135, 3));
    // Fine wires that gather below the black chip in its middle.
    const wire = Math.abs((((u - 0.5) * (1 - 0.35 * peak(v, 0.42, 0.18)) * 17 + 40) % 1) - 0.5) * 2;
    times(dab, 1 - 0.35 * step(0.5, 0.7, wire));
    const chip = step(0.42, 0.38, Math.abs(u - 0.5)) * step(0.055, 0.045, Math.abs(v - 0.42));
    over(dab, CHIP, chip);
    dab.height += chip * 0.0004;
    over(dab, GRIME, step(0.45, 0.8, rough(u * 5, v * 12, 137, 4)) * 0.6);
    const crease = line(v - 0.66 - 0.05 * u, 0.012);
    dab.height -= crease * 0.0003;
    times(dab, 1 + 0.5 * crease);
  });
  sheet.emboss(flex, whole(flex, [0.0165, 0.04]));
  // Light runs along inside the glass and comes out where it broke.
  sheet.plain(layers, (u, v, dab) => {
    base(dab, [0.2, 0.36, 0.46]);
    times(dab, (0.35 + 0.9 * noise(u * 26, 3, 139) ** 1.5) * (0.55 + 0.45 * noise(u * 90, v * 4, 141)) * (1 - 0.5 * v));
    dab.rough = 0.2;
  });
  sheet.plain(leak, (u, v, dab) => {
    base(dab, [0.07, 0.19, 0.33]);
    times(dab, step(0, 0.45, v) * step(1, 0.55, v) * (0.5 + 0.5 * noise(v * 9, u * 2, 143)));
    dab.rough = 0.5;
  });
  // Seen from the side it shimmers, and where it was creased it is dull.
  sheet.plain(film, (u, v, dab) => {
    base(dab, [0.011, 0.012, 0.016]);
    dab.rough = 0.17 + 0.3 * step(0.5, 0.8, rough(u * 5, v * 9, 145, 3));
    const torn = line(1 - v - 0.05 * noise(u * 6, 3, 147), 0.03);
    over(dab, DULL, 0.35 * Math.max(torn, line(Math.abs(u - 0.5) - 0.5, 0.05)));
    dab.height = 0.0007 * noise(u * 4, v * 9, 149);
  });
  sheet.emboss(film, whole(film, [0.021, 0.037]));
  for (const [region, size] of [[back, [0.17, 0.205]], [boardBack, [BOARD.wide, BOARD.high]]] as const) {
    sheet.plain(region, (u, v, dab) => {
      const [x, y] = [u * size[0], v * size[1]];
      base(dab, region === back ? DULL : MASK);
      dab.rough = 0.55;
      over(dab, RUST, step(0.5, 0.75, rough(x * 40, y * 40, 151, 4)) * 0.7);
      over(dab, GRIME, step(0.42, 0.75, rough(x * 28 + 5, y * 28, 153, 4)) * 0.75);
    });
  }
  return sheet;
}

export default {
  files: ["screen.ts", "panel.ts", "cracks.ts", "signal.ts", "face.ts", "body.ts", "regions.ts"],
  patches: panel,
  paint: { glass: paintGlass, top: paintFrame("top"), bottom: paintFrame("bottom"), left: paintFrame("left"), right: paintFrame("right"), board: paintBoard, small: paintSmall },
} satisfies Module;
