// A cup of noodles, three minutes old. Whoever works at night knows that it heals nearly everything.
import { add, cross, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, peak, times } from "../brushes";
import { NO_GROUND } from "../equipment-box/faces";
import type { Module } from "../module";
import { grid, newPatch, type Region } from "../patch";
import { readPrint } from "../print";
import { Sheet } from "../sheet";
import { sweep, through } from "../sweep";
import { REGIONS } from "./atlas";
import { sheetOf, turned } from "./turned";

const HIGH = 0.1;
const ROUND = 0.262;
export const HINGE: Vec3 = [0, 0.1048, 0.0496];
/** The fork leans on the rim. It is so long up to its prongs, and beyond the fingers that hold it. */
const [PRONGS, RIM, REACH, HANDLE] = [[0.008, 0.045, 0.012] as Vec3, [-0.0241, 0.1065, -0.0417] as Vec3, 0.1, 0.04];
const BACK = unit(subtract(RIM, PRONGS));
export const GRIP = add(PRONGS, BACK, REACH);
export const BITE = add(PRONGS, BACK, 0.016);
/** Its sides are level, and its hollow side looks up. */
const ACROSS = unit(cross([0, 1, 0], BACK));
const [FORK, NOODLE] = [0, 1].map((half): Region => ({ ...REGIONS.fork, x: REGIONS.fork.x + (half * REGIONS.fork.w) / 2, w: REGIONS.fork.w / 2 })) as [Region, Region];
/** From a fork that lies in front of somebody, with its prongs to -z, to the one in the cup. */
const inCup = ([x, y, z]: Vec3) => add(add(add(GRIP, ACROSS, x), cross(BACK, ACROSS), y), BACK, z);
const BOWL = `<svg style="position:absolute;left:3.6em;top:5.05em;width:5.9em;height:3.6em" viewBox="0 0 59 36"><path d="M4 14h51c0 11-8 19-17 20H21C12 33 4 25 4 14Z" fill="#7c1410"/><ellipse cx="29.500" cy="14" rx="25.500" ry="6.500" fill="#f6a21d"/><path d="M9 14c4-5 7 4 11 0s7 4 11 0 7 4 11 0 5 2 8-1" fill="none" stroke="#fff0b8" stroke-width="2.200"/><path d="M36 13c-1-5 6-8 9-4-3 0-5 2-5 5Z" fill="#ee5a2a"/><path d="M18 9c0-3-3-3-2-7M29 7c0-3-3-3-2-6M40 6c0-3-3-3-2-5" fill="none" stroke="#fff" stroke-width="1.400" stroke-linecap="round" opacity=".85"/></svg>`;
const half = (left: number) => `<div style="position:absolute;left:${left}em;top:0;width:13.1em;height:10em;text-align:center;line-height:1">
  <div style="position:absolute;left:0;right:0;top:.95em;font-weight:700;color:#fff3c9;font-size:.7em;letter-spacing:.2em">รสต้มยำกะดึก</div>
  <div style="position:absolute;left:0;right:0;top:1.05em;font-weight:700;color:#ffd21f;-webkit-text-stroke:.09em #6f0d0a;paint-order:stroke;font-size:2.15em">บะหมี่ถ้วย</div>${BOWL}
  <div style="position:absolute;left:0;right:0;top:12.2em;font-weight:700;color:#6f0d0a;font-size:.72em">3 นาที · ถ้ายังไม่โดนเจอ</div></div>`;

export default {
  files: [],
  prints: {
    cup: { size: [ROUND, HIGH], density: 3000, html: `${NO_GROUND}<div class="full" style="background:linear-gradient(#c81f16 0,#c81f16 82%,#ffcf33 82.500%,#ffcf33 100%)"></div>${half(0)}${half(13.1)}` },
    lid: { size: [0.1, 0.1], density: 2600, html: `${NO_GROUND}<div class="full" style="background:#f3ead2"></div><div style="position:absolute;left:0;right:0;top:3.1em;text-align:center;font-weight:700;color:#b51c14;line-height:1.1;font-size:1.05em">เปิดถึงเส้นนี้</div><div style="position:absolute;left:1em;right:1em;top:4.9em;border-top:.12em dashed #b51c14"></div><div style="position:absolute;left:0;right:0;top:5.6em;text-align:center;color:#6f5a34;line-height:1.3;font-size:.72em">เติมน้ำร้อน ปิดฝา<br>แล้วฟังเสียงรอบตัว</div>` },
  },
  patches: () => {
    const follow = only("noodles");
    const [cup, inside, soup, lid] = [newPatch("cup", "paper"), newPatch("inside", "paper"), newPatch("soup", "skin"), newPatch("lid", "paper")];
    const [fork, bite] = [newPatch("fork", "plastic"), newPatch("bite", "skin")];
    turned(cup, [[0.1035, 0.0465], [0.1045, 0.0482], [0.1035, 0.0497], [0.1012, 0.0495], [0.1002, 0.0472], [0.004, 0.0348], [0, 0.0335], [0, 0]], { region: REGIONS.cup, follow, sides: 24, shows: [0.1002, 0] });
    // Seen from above, one looks at the wall behind, and down onto the noodles.
    turned(inside, [[0.085, 0.0447], [0.1035, 0.0466]], { region: REGIONS.lidBelow, follow, sides: 24, shows: [0.104, 0.085] });
    sheetOf(soup, 0.0865, 0.045, REGIONS.soup, follow, 20, (x, z) => [x, 0.0035 * noise(x * 150, z * 150, 1003) + 0.004 * peak(Math.hypot(x, z), 0, 0.03), z]);
    // The lid is torn open to the line, and its front rolls back.
    sheetOf(lid, HINGE[1], HINGE[2], REGIONS.cupLid, only("lid"), 24, (x, z) => {
      const past = Math.max(0, 0.008 - z);
      const turn = past / 0.017;
      return [x * (1 - 0.1 * step(0, 0.05, past)), past > 0 ? 0.017 * (1 - Math.cos(turn)) : 0, past > 0 ? 0.008 - 0.017 * Math.sin(turn) : z];
    });
    /** Rings around a part of the fork, by where they are along it, their middle, and half their width and height. It is hollow in front. */
    const flat = (rings: readonly (readonly [z: number, x: number, y: number, wide: number, high: number])[], sides: number) => grid(fork, sides, rings.length - 1, (u, v) => {
      const [z, middle, y, wide, high] = rings[Math.round(v * (rings.length - 1))]!;
      const x = middle + wide * Math.cos(u * 2 * Math.PI);
      return inCup([x, y + high * Math.sin(u * 2 * Math.PI) + 0.003 * step(-0.052, -0.07, z) * (x / 0.012) ** 2, z]);
    }, { region: FORK, follow: only("fork"), closed: true, metres: [0.02, 0.14], spot: (u, v) => [u, (HANDLE - rings[Math.round(v * (rings.length - 1))]![0]) / (HANDLE + REACH)] });
    flat([
      [HANDLE, 0, 0, 0.0005, 0.0003], [0.0385, 0, 0, 0.0042, 0.0011], [0.034, 0, 0.0002, 0.0056, 0.0014], [0.012, 0, 0.0012, 0.0052, 0.0015], [-0.015, 0, 0.001, 0.0042, 0.0015],
      [-0.038, 0, -0.0005, 0.003, 0.0015], [-0.05, 0, -0.0016, 0.0031, 0.0013], [-0.057, 0, -0.0022, 0.0062, 0.0011], [-0.063, 0, -0.0024, 0.0102, 0.001], [-0.068, 0, -0.0022, 0.0118, 0.0009], [-0.0735, 0, -0.0019, 0.0116, 0.0004],
    ], 8);
    for (const x of [-0.0096, -0.0032, 0.0032, 0.0096]) {
      flat([[-0.071, x, -0.002, 0.0019, 0.0009], [-0.08, x, -0.0014, 0.0017, 0.0009], [-0.089, x * 0.97, 0.0004, 0.0013, 0.0008], [-0.097, x * 0.94, 0.0034, 0.0009, 0.0006], [-REACH, x * 0.93, 0.0048, 0.0002, 0.0002]], 6);
    }
    // Noodles that hang over the prongs, longer on one side than on the other. They stay as wavy as they were when they were dry.
    [[0.03, 0.058, -0.006, 0.0075], [0.046, 0.036, -0.0035, 0.0095], [0.062, 0.043, -0.001, 0.005], [0.027, 0.066, 0.001, 0.0085], [0.052, 0.03, 0.003, 0.0105], [0.039, 0.05, 0.0055, 0.006], [0.056, 0.024, 0.0075, 0.009]].forEach(([left, right, z, wide], i) => {
      const count = Math.round((left! + right! + 0.02) / 0.0032);
      const strand = Array.from({ length: count + 1 }, (_, k): Vec3 => {
        const way = -left! - 0.01 + k * 0.0032;
        const [side, down, wave] = [clamp(way / 0.01, -1, 1), Math.max(0, Math.abs(way) - 0.01), way * (430 + 61 * ((i * 3) % 5)) + i * 2.1];
        const x = side * wide! * (1 - 0.35 * step(0, 0.05, down)) + 0.0021 * Math.sin(wave) + 0.0025 * Math.sin(way * 70 + i * 1.7) * step(0, 0.02, down);
        const deep = z! * (1 + 9 * down) + 0.0021 * Math.cos(wave * 0.83) * step(0, 0.006, down);
        return add(add(add(BITE, ACROSS, x), [0, 1, 0], 0.0032 * (1 - side * side) - down), cross(ACROSS, [0, 1, 0]), deep);
      });
      const thin = (t: number) => Math.min(1, 40 * t * (1 - t) + 0.1);
      sweep(bite, through(strand), { region: NOODLE, follow: only("bite"), radius: (t) => [0.0017 * thin(t), 0.0015 * thin(t)], sides: 4, step: 0.0032 });
    });
    return [cup, inside, soup, lid, fork, bite];
  },
  paint: {
    cup: ({ prints }) => {
      const sheet = new Sheet();
      sheet.plain(REGIONS.cup, (u, v, dab) => {
        const [x, y] = [u * ROUND, v * HIGH];
        const [r, g, b] = readPrint(prints["cup"]!, Math.min(0.999, Math.max(0, u)), Math.min(0.999, Math.max(0, v)));
        base(dab, [r, g, b]);
        over(dab, color("#e9e3d2"), step(0.004, 0, v));
        times(dab, 0.9 + 0.16 * rough(x * 50, y * 50, 1005));
        dab.rough = 0.42;
        // Soup ran over its rim once.
        const ran = step(0.62, 0.8, noise(x * 42, 3, 1007)) * step(0.055 * noise(x * 90, 5, 1009) + 0.012, 0, y);
        over(dab, color("#7a2c0c"), 0.55 * ran);
        over(dab, color("#4a4030"), 0.35 * step(0.5, 0.85, rough(x * 34, y * 34, 1011, 5)) + 0.4 * step(0.97, 1, v));
      });
      sheet.plain(REGIONS.lidBelow, (u, v, dab) => {
        base(dab, color("#efe9da"));
        over(dab, color("#c9691b"), 0.75 * step(0.25, 0.9, v + 0.25 * (noise(u * 30, 1, 1013) - 0.5)));
        times(dab, 0.95 - 0.35 * v);
        dab.rough = 0.4;
      });
      sheet.plain(REGIONS.soup, (u, v, dab) => {
        // Noodles lie in waves over and under each other, in oil that shines.
        base(dab, color("#a8420f"));
        for (let layer = 0; layer < 3; layer++) {
          const angle = [0.4, 1.7, 2.6][layer]!;
          const [a, b] = [u * Math.cos(angle) + v * Math.sin(angle), v * Math.cos(angle) - u * Math.sin(angle)];
          const strand = line((((b * 11 + 0.42 * Math.sin(a * 24 + layer * 2) + layer * 0.3) % 1) + 1) % 1 - 0.5, 0.42) * step(0.35, 0.5, noise(a * 4, b * 4, 1015 + layer));
          over(dab, color("#f2c868"), strand * 0.92);
          times(dab, 1 - 0.35 * (1 - strand) * 0.4);
          dab.height = Math.max(dab.height, strand * 0.0014);
        }
        over(dab, color("#3f8a2c"), step(0.76, 0.8, noise(u * 17, v * 17, 1021)));
        over(dab, color("#c52417"), step(0.8, 0.84, noise(u * 13 + 5, v * 13, 1023)));
        dab.rough = 0.16;
      });
      sheet.emboss(REGIONS.soup, [0.09, 0.09]);
      sheet.plain(REGIONS.cupLid, (u, v, dab) => {
        const [r, g, b] = readPrint(prints["lid"]!, Math.min(0.999, Math.max(0, u)), Math.min(0.999, Math.max(0, v)));
        base(dab, [r, g, b]);
        times(dab, 0.88 + 0.2 * rough(u * 9, v * 9, 1025));
        over(dab, color("#b9bbbb"), step(0.96, 0.99, Math.hypot(u - 0.5, v - 0.5) * 2));
        over(dab, color("#a8551c"), 0.4 * step(0.6, 0.8, rough(u * 7, v * 7, 1027)));
        dab.rough = 0.4;
      });
      sheet.plain(FORK, (u, v, dab) => {
        base(dab, color("#e8e6de"));
        times(dab, 0.9 + 0.14 * noise(u * 4, v * 14, 1029));
        // It has been in the soup.
        const wet = step(0.62, 0.8, v + 0.08 * noise(u * 9, v * 30, 1035));
        over(dab, color("#cf7a2a"), 0.42 * wet);
        dab.rough = 0.3 - 0.1 * wet;
      });
      sheet.plain(NOODLE, (u, v, dab) => {
        base(dab, color("#f0c25e"));
        times(dab, 0.8 + 0.34 * noise(u * 4, v * 26, 1031));
        over(dab, color("#c25a16"), 0.55 * step(0.45, 0.8, rough(u * 5, v * 15, 1033)));
        dab.rough = 0.14;
      });
      return sheet;
    },
  },
} satisfies Module;
