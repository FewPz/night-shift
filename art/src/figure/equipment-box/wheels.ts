// The two wheels: a tyre of hard rubber on a hub with spokes.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch } from "../patch";
import { Sheet } from "../sheet";
import { REGIONS } from "./atlas";
import { seenOnly } from "./faces";
import { WHEEL } from "./size";
import { chipped, film, oldMetal, scratches } from "./wear";

const RUBBER = color("#1d1e20");
const HUB = color("#5b6165");
const PALE = color("#a3a8a8");
const DUST = color("#857d6c");
const GRIME = color("#241f18");
const SIDES = 22;

/** The profile of the tyre, from the hub outside over the tread to the inside: how far from the axle and how far out. */
const TREAD: readonly (readonly [radius: number, out: number])[] = [[0.0425, 0.0135], [0.0555, 0.0155], [0.0603, 0.0115], [WHEEL.radius, 0], [0.0603, -0.0115], [0.0555, -0.0155], [0.034, -0.0155]];
const ROUND = 2 * Math.PI * WHEEL.radius;
const WIDE = TREAD.slice(1).reduce((sum, [radius, out], i) => sum + Math.hypot(radius - TREAD[i]![0], out - TREAD[i]![1]), 0);
/** The hub: a cap over the axle, and a plate that lies a little deeper than the tyre. */
const RIM = 0.0425;
const CAP = 0.0135;
const HUB_WIDE = 0.09;

const onWheel = (turn: number, radius: number, out: number): Vec3 =>
  [WHEEL.x + out, WHEEL.y + radius * Math.cos(turn * 2 * Math.PI), WHEEL.z + radius * Math.sin(turn * 2 * Math.PI)];

export default {
  files: [],
  patches: () => {
    const rows = TREAD.length - 1;
    const tyre = newPatch("tyre", "foam", true);
    grid(tyre, SIDES, rows, (u, v) => onWheel(u, ...TREAD[Math.round(v * rows)]!), { region: REGIONS.tyre, follow: only("base"), metres: [ROUND, WIDE], closed: true, flip: true });
    const hub = newPatch("hub", "plastic", true);
    const radii = [0, CAP, RIM];
    grid(hub, SIDES, 2, (u, v) => onWheel(u, radii[Math.round(v * 2)]!, v < 1 ? 0.0165 : 0.0125), {
      region: REGIONS.hub, follow: only("base"), metres: [HUB_WIDE, HUB_WIDE], closed: true, flip: true,
      spot: (u, v) => {
        const radius = radii[Math.round(v * 2)]! / HUB_WIDE;
        return [0.5 + radius * Math.cos(u * 2 * Math.PI), 0.5 + radius * Math.sin(u * 2 * Math.PI)];
      },
    });
    const axle = newPatch("axle", "foam", true);
    grid(axle, 8, 1, (u, v) => onWheel(u, 0.015, v < 0.5 ? -0.0155 : -0.036), { region: REGIONS.tyre, follow: only("base"), metres: [0.094, 0.02], closed: true, flip: true, spot: (u, v) => [u * 0.27, 0.62 + v * 0.3] });
    return [tyre, seenOnly(hub), axle];
  },
  paint: {
    tyre: () => {
      const sheet = new Sheet(REGIONS.tyre);
      sheet.plain(REGIONS.tyre, (u, v, dab) => {
        const [around, across] = [u * ROUND, (v - 0.44) * WIDE];
        const onGround = step(0.0155, 0.0125, Math.abs(across));
        base(dab, RUBBER);
        times(dab, 0.8 + 0.4 * rough(around * 40, across * 40, 121));
        const groove = onGround * line(Math.abs(((around / 0.0128 + Math.sign(across) * 0.25) % 1) - 0.5) * 0.0128, 0.0017) * step(0.002, 0.0035, Math.abs(across));
        // It is worn smooth on one side, because the case never ran straight.
        const left = 1 - 0.7 * step(-0.004, 0.01, across);
        dab.height -= 0.0008 * groove * left;
        dab.open *= 1 - 0.55 * groove * left;
        over(dab, DUST, 0.62 * film(around, across * 2, 123) * (0.55 + 0.45 * onGround) + 0.4 * groove * rough(around * 50, across * 50, 125));
        dab.rough = 0.9;
      });
      sheet.emboss(REGIONS.tyre, [ROUND, WIDE]);
      return sheet;
    },
    hub: () => {
      const sheet = new Sheet(REGIONS.hub);
      sheet.plain(REGIONS.hub, (u, v, dab) => {
        const [x, y] = [(u - 0.5) * HUB_WIDE, (v - 0.5) * HUB_WIDE];
        const [far, angle] = [Math.hypot(x, y), Math.atan2(y, x)];
        base(dab, HUB);
        times(dab, 0.85 + 0.3 * rough(x * 60, y * 60, 131));
        dab.rough = 0.7;
        // Five spokes. Between them it is open, and nothing can be seen there but dirt.
        const spoke = Math.abs(((((angle / (2 * Math.PI)) * 5) % 1) + 1) % 1 - 0.5) * 2;
        const wall = Math.min(far - CAP - 0.0035, 0.0368 - far, (spoke - 0.36) * far * 0.62);
        const hole = step(-0.0004, 0.0004, wall);
        over(dab, PALE, 0.55 * line(wall + 0.0005, 0.0009) * step(0.35, 0.7, noise(x * 130, y * 130, 133)));
        over(dab, GRIME, hole);
        dab.open *= 1 - 0.75 * hole;
        dab.height += 0.0015 * step(0.0015, -0.001, wall);
        if (far < CAP) {
          oldMetal(dab, x, y, 135, 0.55);
          dab.height += 0.0012 * step(CAP, CAP - 0.004, far);
          times(dab, 1 - 0.6 * line(far - 0.0062, 0.0007));
        }
        over(dab, GRIME, 0.75 * line(far - CAP, 0.0011) + 0.6 * step(0.0392, 0.0425, far));
        const scuffed = scratches(x, y, 0.016, 137, 0.5, 20, 90) * step(0.3, 0.04, hole);
        over(dab, PALE, 0.7 * scuffed + 0.7 * chipped(x, y, 0.72 * step(0.034, 0.0405, far), 139));
        over(dab, DUST, 0.5 * film(x, y, 141) * (1 - 0.6 * hole));
      });
      sheet.emboss(REGIONS.hub, [HUB_WIDE, HUB_WIDE]);
      return sheet;
    },
  },
} satisfies Module;
