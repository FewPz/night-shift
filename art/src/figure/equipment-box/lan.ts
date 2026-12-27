// The network cable: six turns of blue cable held by a strap, with a clear plug at both ends.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, edge, line, over, times } from "../brushes";
import { dice } from "../dice";
import type { Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { type Dab, type Painter, Sheet } from "../sheet";
import { brick, carve, type Distance } from "../solid";
import { layFlat } from "../solids";
import { sweep, through } from "../sweep";
import { REGIONS } from "./atlas";
import { laid, paintShape } from "./faces";
import { COIL, type Outline } from "./size";
import { lyingDown, type Ring, Skin } from "./skin";
import { film, scratches } from "./wear";

const THICK = 0.0032;
/** How far the wires in a plug are apart. */
const PITCH = 0.00135;
/** Metres of the cable that its picture shows. */
const LAID = 0.48;
/** Radius and height of every turn, from the one that was laid first. The upper ones lie in the gaps of those below. */
const TURNS = [[0.058, 0], [0.0655, 0], [0.073, 0.0002], [0.0693, 0.0057], [0.0618, 0.0058], [0.0656, 0.0113]] as const;
const TOP = 0.0155 + 0.0055;

/** The way of the cable around the origin, from one plug to the other. */
function way(): Vec3[] {
  const on = (degrees: number, radius: number, y: number): Vec3 => [radius * Math.cos((degrees * Math.PI) / 180), y, radius * Math.sin((degrees * Math.PI) / 180)];
  const points: Vec3[] = [[0.0265, TOP, -0.0125], [0.039, TOP - 0.0005, -0.0108], [0.0485, 0.0175, -0.003], on(14, 0.0545, 0.0105), on(38, 0.0575, 0.0025)];
  const [from, to] = [62, 6 * 360 - 52];
  for (let degrees = from; degrees <= to; degrees += 28) {
    // One turn passes into the next one a little further on every time.
    const place = degrees / 360;
    const turn = Math.min(5, Math.floor(place));
    const over = Math.min(1, Math.max(0, (place - turn - 0.72) / 0.28));
    const [now, next] = [TURNS[turn]!, TURNS[Math.min(5, turn + 1)]!];
    const loose = (seed: number) => (noise(degrees / 40, seed, 7) - 0.5) * 0.0016;
    points.push(on(degrees, now[0] + (next[0] - now[0]) * over + loose(1), Math.max(0, now[1] + (next[1] - now[1]) * over + loose(2) * 0.6)));
  }
  return [...points, on(330, 0.0615, 0.0165), on(348, 0.0558, 0.0228), [0.0475, 0.0245, 0.0065], [0.038, TOP + 0.0014, 0.0115], [0.0265, TOP, 0.0122]];
}

/** A plug lies around the origin: its contacts are in front at +z and below, and its tongue rises from there to the back. */
const BODY: Outline = { wide: 0.0076, front: -0.0053, back: 0.0053, corner: 0.0008 };
const [ROOT, TIP] = [{ z: 0.0125, high: 0.0054, wide: 0.0034 }, { z: -0.0085, high: 0.0102, wide: 0.0026 }];
function end(): Patch {
  const ring = (outline: Outline, y: number): Ring => ({ outline, out: 0, y });
  const tongue = ({ z, high, wide }: typeof ROOT) => ring({ wide, front: -high - 0.0008, back: -high + 0.0008, corner: 0.0003 }, z);
  const [low, high] = [ring(BODY, -0.014), ring(BODY, 0.014)];
  const skin = new Skin().cover([low], -1, [1]).loft([low, high], 1).cover([high], 1, [1]).cover([tongue(TIP)], -1, [1]).loft([tongue(TIP), tongue(ROOT)], 1);
  return layFlat(lyingDown(skin.shaped), {
    name: "plug", material: "plastic", mirrored: false, region: REGIONS.plug, follow: only("lan"), metres: PICTURE.metres, around: false, chart: PICTURE.chart, spot: PICTURE.spot,
  });
}
/** What is painted on it is round at its edges, and has the window through which the wires are clamped. */
const plug: Distance = (x, y, z) => {
  const t = Math.min(1, Math.max(0, (ROOT.z - z) / (ROOT.z - TIP.z)));
  const tongue = Math.max(Math.abs(x) - ROOT.wide - t * (TIP.wide - ROOT.wide), Math.abs(y - ROOT.high - t * (TIP.high - ROOT.high)) - 0.0008, z - ROOT.z, TIP.z - z);
  const block = brick(x, y, z, [0, 0, 0], [0.0076, 0.0053, 0.014], 0.0008);
  return Math.min(tongue, carve(block, brick(x, y, z, [0, 0.0056, -0.0065], [0.0045, 0.0014, 0.0028], 0.0004), 0.0003));
};
const PICTURE = dice(REGIONS.plug, [-0.0078, -0.0055, -0.0142], [0.0078, 0.0112, 0.0142], 0.0015);

function patches(): Patch[] {
  const follow = only("lan");
  const [cable, boots, strap] = [newPatch("cable", "cable"), newPatch("boots", "cable"), newPatch("strap", "gown")];
  const line = through(way());
  sweep(cable, line, { region: REGIONS.cable, follow, radius: THICK, sides: 5, step: 0.0235, picture: LAID });
  for (const [from, to] of [[0, 0.0055], [1, 0.9945]] as const) {
    sweep(boots, (t) => line(from + (to - from) * t), { region: REGIONS.cable, follow, radius: (t) => (t > 0.9 ? [0.0036, 0.0036] : [0.0056, 0.0046]), sides: 6, step: 0.007 });
  }
  const turn = (100 * Math.PI) / 180;
  sweep(strap, (t): Vec3 => {
    const a = t * 2 * Math.PI;
    const radius = 0.0655 + 0.0125 * Math.sin(a);
    return [radius * Math.cos(turn), 0.0052 + 0.0098 * Math.cos(a), radius * Math.sin(turn)];
  }, { region: REGIONS.strap, follow, radius: () => [0.0075, 0.0008], sides: 4, step: 0.0072 });
  const one = end();
  return [cable, boots, strap].map((patch) => laid(patch, patch.name, "lan", COIL)).concat([
    laid(one, "plug 1", "lan", [COIL[0] + 0.0125, COIL[1] + TOP, COIL[2] - 0.0128], -Math.PI / 2 - 0.04, Math.PI),
    laid(one, "plug 2", "lan", [COIL[0] + 0.0125, COIL[1] + TOP, COIL[2] + 0.0124], -Math.PI / 2 + 0.03),
  ]);
}

/** Eight wires in the order that every technician knows by heart. */
const WIRES = [["#c9793a", true], ["#c4641f", false], ["#4f9a63", true], ["#2c63b0", false], ["#4f7fb8", true], ["#2f7a45", false], ["#8a6242", true], ["#5f3a22", false]] as const;
/** Clear plastic, through which one sees the wires run into their contacts. */
const clear: Painter = ({ at, facing }, dab) => {
  const [x, y, z] = at;
  base(dab, color("#63737b"));
  dab.rough = 0.1;
  const body = y < 0.0056;
  const fromSide = Math.abs(facing[0]) > 0.7;
  const place = fromSide ? (x > 0 ? 7.5 : 0.5) : x / PITCH + 4;
  const inRow = body && place > 0 && place < 8;
  const across = fromSide ? y / PITCH : (place % 1) - 0.5;
  if (inRow) {
    const [tone, striped] = WIRES[Math.floor(place)]!;
    const wire = line(across, 0.52) * step(-0.0105, -0.0085, z) * step(0.0095, 0.0085, z);
    over(dab, color(tone), 0.9 * wire);
    // Every other one is white with a stripe.
    if (striped) over(dab, color("#b9b7ac"), 0.8 * wire * step(0.35, 0.6, Math.abs((((z * 330 + place * 0.5) % 1) + 1) % 1 - 0.5) * 2));
    times(dab, 1 - 0.55 * line(Math.abs(across) - 0.5, 0.12) * step(-0.0105, -0.0085, z));
  }
  // The end of the blue jacket is clamped at the back.
  if (body) over(dab, color("#2a5f9f"), 0.75 * step(-0.0088, -0.0104, z) * step(0.0055, 0.0045, Math.abs(x)));
  over(dab, color("#c3ccd0"), 0.6 * edge(plug, at, facing, 0.0009) + 0.5 * scratches(x, z, 0.006, 801, 0.5, 60, 90));
  over(dab, color("#5c5748"), 0.5 * step(0.35, 0.85, 1 - dab.open) + 0.2 * film(x * 2, z * 2, 803));
  // Seen from below, the gilded contacts lie bare in their slots. From above they shimmer through.
  if (inRow) over(dab, color("#c4932f"), line(across, 0.42) * step(0.0045, 0.0053, z) * step(0.0132, 0.0124, z) * (y < 0 ? 0.95 : 0.4));
};

/** The jacket of the cable, by the turn around it and the metres along it. */
function jacket(dab: Dab, turn: number, along: number): void {
  const around = turn * 0.02;
  base(dab, color("#2263ab"));
  times(dab, 0.84 + 0.3 * rough(around * 90, along * 24, 811));
  dab.rough = 0.5 + 0.15 * rough(around * 60, along * 60, 813);
  // Its name is printed on it again and again, too small for anybody to read.
  const word = step(0.012, 0.014, along % 0.12) * step(0.078, 0.076, along % 0.12);
  over(dab, color("#c9d2d8"), 0.32 * word * line(turn - 0.24, 0.042) * step(0.42, 0.58, noise(along * 780, turn * 30, 815)));
  over(dab, color("#9db4c8"), 0.6 * scratches(around, along, 0.013, 817, 0.4, 80, 40));
  over(dab, color("#39362e"), 0.5 * step(0.48, 0.8, rough(around * 70, along * 16, 819, 5)));
}

export default {
  files: [],
  patches,
  paint: {
    // Seen from above, the tongue lies before the body, and seen from below, the body lies before the tongue.
    plug: () => paintShape(new Sheet(REGIONS.plug), end(), REGIONS.plug, PICTURE.metres, plug, clear, ([, y]) => (y < 0 ? 1 : y)),
    cable: () => {
      const sheet = new Sheet();
      sheet.plain(REGIONS.cable, (u, v, dab) => jacket(dab, u, v * LAID));
      sheet.plain(REGIONS.strap, (u, v, dab) => {
        base(dab, color("#141517"));
        // Velcro: small loops full of lint.
        times(dab, 0.6 + 0.9 * noise(u * 34, v * 60, 821));
        over(dab, color("#857d6c"), 0.35 * step(0.6, 0.85, rough(u * 14, v * 24, 823)));
        dab.rough = 0.98;
      });
      return sheet;
    },
  },
} satisfies Module;
