// The USB drives that bring a server back: a metal sleeve between two caps, with a paper tag on a string.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, edge, line, over, times } from "../brushes";
import { dice } from "../dice";
import type { Module } from "../module";
import { grid, newPatch, type Patch } from "../patch";
import { type Print, type Printed, readPrint } from "../print";
import { type Dab, type Painter, Sheet } from "../sheet";
import { blend, brick, carve, type Distance } from "../solid";
import { layFlat } from "../solids";
import { sweep, through } from "../sweep";
import { REGIONS } from "./atlas";
import { laid, NO_GROUND, paintPatch } from "./faces";
import { DRIVES, type Outline } from "./size";
import { lyingDown, type Ring, Skin } from "./skin";
import { chipped, film, scratches } from "./wear";

const ALUMINIUM = color("#92979b");
const STEEL = color("#d2d4d3");
const BLACK = color("#1b1d20");
const WORN = color("#74787b");
const TONGUE = color("#1f5fb4");
const GOLD = color("#d0a243");
const DUST = color("#857d6c");
const GRIME = color("#2a261f");

const PICTURE = dice(REGIONS.drive, [-0.0108, -0.0055, -0.0428], [0.0108, 0.0055, 0.0355], 0.002);
/** Where the sleeve is between its caps, and how large it is: from side to side, and along the drive. */
const SLEEVE = { middle: -0.0065, wide: 0.0212, long: 0.033 };

/** Outlines of the case of a drive, of its plug and of what is hollow in it, for somebody who looks along it. */
const CASE: Outline = { wide: 0.0106, front: -0.0053, back: 0.0053, corner: 0.0032 };
const PLUG: Outline = { wide: 0.0079, front: -0.0034, back: 0.0034, corner: 0.0005 };
const HOLLOW: Outline = { wide: 0.0071, front: -0.0026, back: 0.0026, corner: 0.0003 };
const lugOf = (wide: number): Outline => ({ wide, front: -0.0017, back: 0.0017, corner: 0.0008 });
/** A drive lies around the origin with its plug to +z, seven centimetres long. Only the plug is of steel: its silver sleeve has to be seen in the dark as well. */
function stick(): Patch[] {
  const ring = (outline: Outline, y: number, out = 0, bevel = false): Ring => ({ outline, out, y, bevel });
  const [low, high, eye, bottom] = [ring(CASE, -0.035, -0.0024), ring(CASE, 0.018, -0.0024, true), ring(lugOf(0.0028), -0.0412), ring(HOLLOW, 0.0337)];
  const handle = new Skin()
    .cover([eye], -1, [1]).loft([eye, ring(lugOf(0.0052), -0.0374), ring(lugOf(0.0052), -0.0345)], 1)
    .cover([low], -1, [2]).loft([low, ring(CASE, -0.0326, 0, true), ring(CASE, 0.0156), high], 2, [[0, -1, 0], [0, 1, 0]]).cover([high], 1, [2]);
  const plug = new Skin().loft([ring(PLUG, 0.0178), ring(PLUG, 0.0352), ring(HOLLOW, 0.0352), bottom], 1).cover([bottom], 1, [1]);
  return ([["handle", "plastic", handle], ["plug", "steel", plug]] as const).map(([name, material, skin]) => layFlat(lyingDown(skin.shaped), {
    name, material, mirrored: false, region: REGIONS.drive, follow: only("base"), metres: PICTURE.metres, around: false, chart: PICTURE.chart, spot: PICTURE.spot,
  }));
}

/** What is painted on it: the sleeve lies deeper than the caps, the plug has its two square holes, and the lug one for the string. */
const body: Distance = (x, y, z) => brick(x, y, z, [0, 0, -0.0085], [0.0106, 0.0053, 0.0265], 0.0032);
const plug: Distance = (x, y, z) => brick(x, y, z, [0, 0, 0.026], [0.0079, 0.0034, 0.0092], 0.0007);
const lug: Distance = (x, y, z) => Math.max(Math.sqrt(x * x + (z + 0.036) ** 2) - 0.0052, Math.abs(y) - 0.0017);
const drive: Distance = (x, y, z) => {
  const sunk = Math.abs(z - SLEEVE.middle) < SLEEVE.long / 2 ? 0.0005 : 0;
  const pits = brick(Math.abs(x), Math.abs(y), z, [0.0035, 0.0036, 0.0275], [0.0014, 0.0014, 0.0014], 0.0002);
  const end = carve(blend(body(x, y, z) + sunk, lug(x, y, z), 0.0015), Math.sqrt(x * x + (z + 0.0377) ** 2) - 0.0021, 0.0004);
  return Math.min(end, carve(plug(x, y, z), pits, 0.0002));
};
const engraved = (html: string): Print => ({
  size: [SLEEVE.wide, SLEEVE.long], density: 2500,
  html: `${NO_GROUND}<div style="position:absolute;inset:0;color:#0d0e10;font-weight:700;text-align:center;line-height:1">${html}</div>`,
});
const ENGRAVED = {
  // An arrow to the plug, because everybody tries it the wrong way first.
  above: engraved(`<svg style="position:absolute;left:.66em;top:.32em;width:.8em;height:.8em" viewBox="0 0 10 10"><path d="M5 .4 9.2 5H6.6V9.6H3.4V5H.8Z" fill="#0d0e10"/></svg><div style="font-size:.56em;margin-top:2.55em">กู้ระบบ</div><div style="font-size:.3em;margin-top:.55em">SERVER</div>`),
  below: engraved(`<div style="font-size:.4em;margin-top:2.9em">ห้าม</div><div style="font-size:.4em;margin-top:.45em">ฟอร์แมต</div>`),
};

const TAG = [0.022, 0.038] as const;
/** How far every tag has turned around its hole. */
const TURNS = [0.1, -0.06, -0.2];
/** A paper tag with a ring of cardboard around its hole, on which somebody wrote. */
const tagPrint = (lines: readonly string[], size: number, lean: number): Print => ({
  size: TAG, density: 2500,
  html: `<div class="full" style="background:#a69369"></div>
    <svg class="full" viewBox="0 0 2.2 3.8"><circle cx="1.1" cy=".5" r=".3" fill="#8f3b26"/><circle cx="1.1" cy=".5" r=".12" fill="#1a1512"/></svg>
    <div class="pen" style="color:#12236b;-webkit-text-stroke:.025em #12236b;left:0;top:${1.02 / size}em;width:${2.2 / size}em;font-size:${size}em;text-align:center;line-height:1.24;transform:rotate(${lean}deg)">${lines.join("<br>")}</div>`,
});

/** The string from the eye of a drive over the edge of the foam, and the tag that lies there. */
function tagged(number: number): Patch[] {
  const [string, tag] = [newPatch("string", "paper"), newPatch("tag", "paper")];
  const lean = TURNS[number]!;
  const hole: Vec3 = [0.004 * lean, 0.0053, -0.0525];
  const follow = only(`usb${number + 1}`);
  sweep(string, through([[0.0002, -0.0005, -0.0377], [0.0006, 0.0021, -0.0392], [0.0009, 0.0048, -0.0425], [-0.0012, 0.0062, -0.046], [0.0015, 0.0061, -0.0495], hole]), {
    region: REGIONS.string, follow, radius: 0.0007, sides: 3, step: 0.0022,
  });
  const [wide, long] = TAG;
  // The end with the hole is cut off at its corners.
  const rows = [0, 0.09, 0.4, 0.7, 1];
  grid(tag, 2, rows.length - 1, (u, v): Vec3 => {
    const down = rows[Math.round(v * (rows.length - 1))]!;
    const [a, b] = [(u - 0.5) * wide * (down === 0 ? 0.62 : 1), 0.005 - down * long];
    const bent = 0.0016 * down * down * (1 + (u - 0.5) * lean * 4);
    return [hole[0] - a * Math.cos(lean) + b * Math.sin(lean), hole[1] - 0.0002 + bent, hole[2] + a * Math.sin(lean) + b * Math.cos(lean)];
  }, {
    region: [REGIONS.tag1, REGIONS.tag2, REGIONS.tag3][number]!, follow, metres: TAG,
    spot: (u, v) => {
      const down = rows[Math.round(v * (rows.length - 1))]!;
      return [0.5 + (u - 0.5) * (down === 0 ? 0.62 : 1), down];
    },
  });
  return [string, tag];
}

const paint = (above: Printed, below: Printed): Painter => (place, dab) => {
  const { at, facing, u, v } = place;
  const [x, y, z] = at;
  if (z > 0.0178) plugOf(dab, x, y, z, PICTURE.read(u, v)?.side === "back");
  else if (Math.abs(z - SLEEVE.middle) < SLEEVE.long / 2 + 0.0002) {
    // Brushed across, and scratched along by keys and pockets.
    base(dab, ALUMINIUM);
    times(dab, 0.8 + 0.26 * noise(x * 90, z * 2600, 701) + 0.12 * noise(x * 40, z * 5200, 702));
    dab.rough = 0.34;
    if (Math.abs(facing[1]) > 0.8) {
      const [r, g, b, covers] = readPrint(y > 0 ? above : below, 0.5 - (Math.sign(y) * x) / SLEEVE.wide, 0.5 - (z - SLEEVE.middle) / SLEEVE.long);
      over(dab, [r, g, b], covers * (1 - 0.4 * step(0.55, 0.8, rough(x * 260, z * 260, 703))));
      dab.rough += 0.3 * covers;
      dab.height -= 0.00008 * covers;
    }
    over(dab, STEEL, 0.65 * scratches(x, z, 0.008, 705, 0.5, 80, 50));
    over(dab, GRIME, 0.8 * step(SLEEVE.long / 2 - 0.0013, SLEEVE.long / 2, Math.abs(z - SLEEVE.middle)) + 0.25 * film(x * 2, z * 2, 707));
  } else {
    base(dab, BLACK);
    times(dab, 0.8 + 0.4 * rough(x * 200, z * 200, 709));
    dab.rough = 0.64;
    over(dab, WORN, 0.7 * step(-0.0355, -0.034, z) * chipped(x * 2 + y, z * 2, 0.85 * edge(drive, at, facing, 0.0013), 711) + 0.4 * scratches(x, z, 0.006, 713, 0.4, 40, 80));
    over(dab, DUST, 0.3 * film(x * 2, z * 2, 715));
    // Its lamp has not been lit for a year.
    const lamp = Math.hypot(x, z + 0.0288) - 0.0013;
    if (facing[1] > 0.8 && lamp < 0.0006) over(dab, color("#31566b"), step(0.0003, -0.0002, lamp));
  }
};
/** The plug. From its front one looks into it, onto a blue tongue with four gilded contacts. */
function plugOf(dab: Dab, x: number, y: number, z: number, fromFront: boolean): void {
  base(dab, STEEL);
  times(dab, 0.86 + 0.2 * noise(x * 1400, z * 60, 721));
  dab.rough = 0.24;
  const pit = Math.max(Math.abs(Math.abs(x) - 0.0035), Math.abs(z - 0.0275)) - 0.0014;
  if (!fromFront && Math.abs(x) < 0.0077) times(dab, 1 - 0.92 * step(0.0002, -0.0002, pit));
  over(dab, GRIME, 0.5 * step(0.0195, 0.0178, z) + 0.35 * step(0.55, 0.85, rough(x * 190, z * 120, 723)));
  over(dab, color("#6e4a2c"), 0.6 * step(0.66, 0.8, rough(x * 240 + 3, z * 240 + y * 200, 725)));
  if (!fromFront) return;
  const opening = Math.min(0.0068 - Math.abs(x), 0.0024 - Math.abs(y));
  const tongue = Math.min(0.0062 - Math.abs(x), 0.0012 - Math.abs(y - 0.0009));
  over(dab, color("#08090a"), step(-0.0002, 0.0002, opening));
  over(dab, TONGUE, step(-0.0002, 0.0002, tongue));
  over(dab, GOLD, step(-0.0002, 0.0002, tongue) * step(0.0006, 0.0002, y) * line(Math.abs(((x / 0.0026) % 1) + 0.5) % 1 - 0.5, 0.34));
  dab.rough = 0.5;
}

export default {
  files: [],
  prints: {
    ...ENGRAVED,
    tag1: tagPrint(["เครื่อง", "ละ 1 อัน"], 0.56, -3), tag2: tagPrint(["ห้ามถอด", "ก่อนเสร็จ"], 0.5, 2), tag3: tagPrint(["อันนี้ช้า", "ใจเย็นๆ"], 0.57, -5),
  },
  patches: () => DRIVES.flatMap((at, i) => [
    ...[...stick(), ...tagged(i)].map((patch) => laid(patch, `${patch.name} ${i}`, `usb${i + 1}`, at)),
  ]),
  paint: {
    drive: ({ prints }) => {
      const sheet = new Sheet(REGIONS.drive);
      const painter = paint(prints["above"]!, prints["below"]!);
      for (const patch of stick()) paintPatch(sheet, patch, REGIONS.drive, drive, painter);
      sheet.emboss(REGIONS.drive, PICTURE.metres);
      return sheet;
    },
    tags: ({ prints }) => {
      const sheet = new Sheet();
      for (const [i, region] of [REGIONS.tag1, REGIONS.tag2, REGIONS.tag3].entries()) sheet.plain(region, (u, v, dab) => {
        const [x, y] = [u * TAG[0] + i, v * TAG[1]];
        const [r, g, b] = readPrint(prints[`tag${i + 1}`]!, u, v);
        base(dab, [r, g, b]);
        times(dab, 0.86 + 0.24 * rough(x * 130, y * 130, 731));
        const rim = Math.min(u, 1 - u, 1 - v) * TAG[0];
        over(dab, color("#6b5a38"), 0.55 * step(0.002, 0, rim) * rough(x * 400, y * 400, 733) + 0.35 * step(0.55, 0.8, rough(x * 70, y * 70, 735, 5)));
        dab.rough = 0.9;
      });
      sheet.plain(REGIONS.string, (u, v, dab) => {
        base(dab, color("#b9ae93"));
        times(dab, 0.7 + 0.45 * step(0.2, 0.6, Math.abs((((v * 9 + u) % 1) + 1) % 1 - 0.5) * 2));
        dab.rough = 0.95;
      });
      return sheet;
    },
  },
} satisfies Module;
