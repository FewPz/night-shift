// The papers that stand off the steel: the list inside the lid, and the loose edge of the label on the front.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { step } from "../../noise";
import { only } from "../bones";
import { over, color } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch } from "../patch";
import { Sheet } from "../sheet";
import { onto } from "./panels";
import { LIST, LIST_PRINT, listed, offLabel, tape, taped, TEAR, TEAR_OUT, TEAR_WAY, yellowed } from "./paper";
import { REGIONS } from "./regions";
import { BODY, body, LID } from "./trunk";

const BACK = color("#cbc2a6");
/** How far under the roof of the lid the list lies, and how far its loose corner hangs down. */
const UNDER = { flat: 0.0009, loose: 0.013 };
/** The loose edge of the label: how long it is along the tear, how wide, and how tightly it curls. */
const FLAP = { from: 0.012, to: 0.128, wide: 0.021, curl: 0.0115 };

function list(): Patch {
  const patch = newPatch("list", "paper");
  const roof = LID.top - 0.0105;
  grid(patch, 4, 4, (u, v) => {
    const [a, b] = [u * LIST.wide - LIST.wide / 2, v * LIST.high - LIST.high / 2];
    const loose = UNDER.loose * step(0.62, 1, Math.min(u, v)) ** 1.5;
    const [cos, sin] = [Math.cos(LIST.turn), Math.sin(LIST.turn)];
    return [LIST.x - a * cos + b * sin, roof - UNDER.flat - loose, LIST.z + b * cos + a * sin];
  }, { region: REGIONS.list, follow: only("lid"), metres: [LIST.wide, LIST.high] });
  return patch;
}

/** Its front shows the print, and its back is laid out below that. */
function flap(): Patch {
  const patch = newPatch("flap", "paper");
  const place = (u: number, v: number): Vec3 => {
    const along = FLAP.from + u * (FLAP.to - FLAP.from);
    // It gets narrower towards both ends of the tear.
    const wide = FLAP.wide * (0.35 + 0.65 * Math.sin(Math.PI * (0.12 + 0.76 * u))) * v;
    const turn = wide / FLAP.curl;
    const out = FLAP.curl * Math.sin(turn);
    const [x, y] = offLabel(TEAR.from[0] + along * TEAR_WAY[0] + out * TEAR_OUT[0], TEAR.from[1] + along * TEAR_WAY[1] + out * TEAR_OUT[1]);
    const [, , z] = onto(body, { at: [x, y, -BODY.z], out: [0, 0, -1] });
    return [x, y, z - 0.0008 - FLAP.curl * (1 - Math.cos(turn))];
  };
  /** The same a little behind it, on the side that was glued. */
  const behind = (u: number, v: number): Vec3 => {
    const [x, y, z] = place(u, v);
    const away = 0.0005 * Math.min(1, v * 4);
    return [x - away * TEAR_OUT[0], y - away * TEAR_OUT[1], z + away * 0.6];
  };
  for (const back of [false, true]) {
    grid(patch, 7, 3, back ? behind : place, { region: REGIONS.flap, follow: only("base"), metres: [FLAP.to - FLAP.from, FLAP.wide], flip: back, spot: (u, v) => [u, (back ? 0.54 : 0) + v * 0.46] });
  }
  return patch;
}

export default {
  files: [],
  uses: ["shell"],
  prints: { list: LIST_PRINT },
  patches: () => [list(), flap()],
  paint: {
    list: ({ prints }) => {
      const sheet = new Sheet(REGIONS.list);
      sheet.plain(REGIONS.list, (u, v, dab) => {
        const [right, down] = [u * LIST.wide, v * LIST.high];
        listed(dab, prints["list"]!, right, down);
        tape(dab, taped(right, down));
        dab.open = 0.9;
      });
      sheet.emboss(REGIONS.list, [LIST.wide, LIST.high]);
      return sheet;
    },
    flap: ({ prints }) => {
      const sheet = new Sheet(REGIONS.flap);
      sheet.plain(REGIONS.flap, (u, v, dab) => {
        const isBack = v > 0.5;
        const far = isBack ? (v - 0.54) / 0.46 : v / 0.46;
        const along = FLAP.from + u * (FLAP.to - FLAP.from);
        const [right, down] = [0, 1].map((k) => TEAR.from[k]! + along * TEAR_WAY[k]! + far * FLAP.wide * TEAR_OUT[k]!) as [number, number];
        yellowed(dab, prints["label"]!, right, down, 0.02);
        // Nobody printed anything on its back, and the torn edge shows its white fibres.
        if (isBack) over(dab, BACK, 0.96);
        over(dab, BACK, step(0.72, 0.9, far) * 0.8);
        dab.open = isBack ? 0.6 + 0.35 * far : 0.95;
      });
      return sheet;
    },
  },
} satisfies Module;
