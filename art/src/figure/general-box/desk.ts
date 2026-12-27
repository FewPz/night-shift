// What was found on the desk of the night shift: a keyboard and a mouse. They lie on top of the heap on bones of
// their own, so that somebody can take them out.
import type { Vec2, Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, peak, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch } from "../patch";
import { type Print, readPrint } from "../print";
import { type Dab, Sheet } from "../sheet";
import { through } from "../sweep";
import { DUST, scratches, soiled } from "./coat";
import { rod, toWorld, tube } from "./parts";
import { REGIONS } from "./regions";
import { KEYBOARD, laid, MOUSE } from "./things";

const SEED = 411;
const SHELL = color("#a39b83");
const KEY = color("#b3ab95");
const DARK_KEY = color("#8f8875");
const YELLOWED = color("#97804c");
const GRIME = color("#3d3424");
const DECK = color("#1b1916");
const RUBBER = color("#242424");

/** Distance between two keys, and the size of the whole thing. It looks at whoever types: right is -x, and away is +z. */
const UNIT = 0.01905;
const SIZE = { wide: 0.444, deep: 0.152, low: -0.0145 };
/** Its side view, from the lower edge in front to the lower edge behind. */
const PROFILE = [[-0.0762, SIZE.low], [-0.0762, -0.0048], [-0.0742, -0.0024], [-0.0665, -0.0018], [0.0595, 0.0078], [0.073, 0.0088], [0.076, 0.0062], [0.076, SIZE.low]] as const;
const deckAt = (z: number) => -0.0018 + ((z + 0.0665) / 0.126) * 0.0096;

interface Key {
  /** Its middle on the keyboard, and its size in units. */
  x: number;
  z: number;
  wide: number;
  tall: number;
  latin: string;
  thai: string;
  /** Darker, as the keys around the letters are. */
  dark: boolean;
}
const ROWS = [0.0475, 0.0205, 0.0205 - UNIT, 0.0205 - 2 * UNIT, 0.0205 - 3 * UNIT, 0.0205 - 4 * UNIT] as const;
/** Every key is a word, with its width behind a colon and its Thai letter behind a stroke. Numbers in brackets are gaps. */
const MAIN = [
  "Esc (1) F1 F2 F3 F4 (.5) F5 F6 F7 F8 (.5) F9 F10 F11 F12",
  "`|_ 1|ๅ 2|/ 3|- 4|ภ 5|ถ 6|\u00a0ุ 7|\u00a0ึ 8|ค 9|ต 0|จ -|ข =|ช ลบ:2",
  "Tab:1.5 Q|ๆ W|ไ E|ำ R|พ T|ะ Y|\u00a0ั U|\u00a0ี I|ร O|น P|ย [|บ ]|ล \\|ฃ:1.5",
  "Caps:1.75 A|ฟ S|ห D|ก F|ด G|เ H|\u00a0้ J|\u00a0่ K|า L|ส ;|ว '|ง Enter:2.25",
  "Shift:2.25 Z|ผ X|ป C|แ V|อ B|\u00a0ิ N|\u00a0ื M|ท ,|ม .|ใ /|ฝ Shift:2.75",
  "Ctrl:1.25 _:1.25 Alt:1.25 _:6.25 Alt:1.25 _:1.25 _:1.25 Ctrl:1.25",
];
const NAVIGATION = ["PrtSc ScrLk Pause", "Ins Home PgUp", "Del End PgDn", "", "(1) ↑", "← ↓ →"];
const NUMBERS = ["", "Num / * -", "7 8 9 +::2", "4 5 6", "1 2 3 Ent::2", "0:2 ."];
const LEFT = SIZE.wide / 2 - 0.0105;
const GONE = "F9";

const KEYS: readonly Key[] = [MAIN, NAVIGATION, NUMBERS].flatMap((block, part) => block.flatMap((row, i) => {
  let from = [0, 15.32, 18.64][part]!;
  return row.split(" ").filter(Boolean).flatMap((word): Key[] => {
    const gap = /^\(([\d.]+)\)$/.exec(word);
    if (gap) {
      from += Number(gap[1]);
      return [];
    }
    const [label, wide = "", tall = ""] = word.length === 1 ? [word] : (word.split(":") as [string, string?, string?]);
    const [latin, thai = ""] = label.length === 1 ? [label] : (label.split("|") as [string, string?]);
    const size = Number(wide || 1);
    const high = Number(tall || 1);
    const key = { x: LEFT - (from + size / 2) * UNIT, z: ROWS[i]! - ((high - 1) / 2) * UNIT, wide: size, tall: high, latin: latin === "_" ? "" : latin, thai, dark: latin.length > 1 && !/^F\d/.test(latin) };
    from += size;
    return [key];
  });
}));

/** Half of the size of a cap at its foot. */
const FOOT = 0.0091;
const halfOf = ({ wide, tall }: Key): Vec2 => [((wide - 1) * UNIT) / 2 + FOOT, ((tall - 1) * UNIT) / 2 + FOOT];
/** No two keys stand equally high after so many years. */
const heightOf = ({ x, z }: Key) => 0.0084 + 0.0011 * (noise(x * 170, z * 170, SEED) - 0.5) - (Math.abs(x - 0.0275) < 0.004 && z < 0 && z > -0.02 ? 0.0032 : 0);
const inKeys = (x: number, z: number): Vec2 => [(SIZE.wide / 2 - x) / SIZE.wide, (SIZE.deep / 2 - z) / SIZE.deep];

function keyboard(): Patch {
  const patch = newPatch("keyboard", "plastic");
  const follow = only("keyboard");
  const place = ([x, y, z]: Vec3) => toWorld(KEYBOARD, [x, y, z]);
  const { wide } = SIZE;
  const last = PROFILE.length - 1;
  // Seen from above, its sides are only lines. They take their colour from close to the edge.
  grid(patch, 1, last, (u, v) => {
    const [z, y] = PROFILE[last - Math.round(v * last)]!;
    return place([wide / 2 - u * wide, y, z]);
  }, { region: REGIONS.keys, follow, metres: [wide, SIZE.deep], spot: (u, v) => { const [z] = PROFILE[last - Math.round(v * last)]!; return [u, inKeys(0, z * 0.985)[1]]; } });
  for (const side of [1, -1]) {
    grid(patch, last, 1, (u, v) => {
      const [z, y] = PROFILE[Math.round(u * last)]!;
      return place([(side * wide) / 2, v < 0.5 ? y : SIZE.low, z]);
    }, { region: REGIONS.keySides, follow, metres: [SIZE.deep, 0.03], flip: side > 0, spot: (u, v) => [u, 0.62 + v * 0.34] });
  }
  grid(patch, 1, 1, (u, v) => place([wide / 2 - u * wide, SIZE.low, (v - 0.5) * SIZE.deep]), { region: REGIONS.keySides, follow, metres: [wide, SIZE.deep], spot: (u, v) => [u, 0.66 + v * 0.28] });

  for (const key of KEYS) {
    const [a, b] = halfOf(key);
    const isGone = key.latin === GONE;
    // Where a cap is gone, the post on which it sat looks out.
    const [half, high] = isGone ? [[0.0026, 0.0026] as const, 0.0042] : [[a, b] as const, heightOf(key)];
    const lean = isGone ? 0 : 0.0016 * (noise(key.x * 210, key.z * 210, SEED + 1) - 0.5);
    const top = (u: number, v: number): Vec3 => {
      const z = key.z + half[1] * (1 - v * 1.86);
      return [key.x + half[0] * (1 - 2 * u), deckAt(key.z) + high + (0.5 - v) * 0.0018 + (u - 0.5) * lean, z];
    };
    grid(patch, 1, 1, (u, v) => place(top(u, v)), { region: REGIONS.keys, follow, metres: [half[0] * 2, half[1] * 2], spot: (u, v) => { const [x, , z] = top(u, v); return isGone ? [0.004 + u * 0.004, 0.02 + v * 0.02] : inKeys(x, z); } });
    grid(patch, 1, 1, (u, v) => {
      const [x, y, z] = top(u, 1);
      return place(v < 0.5 ? [x, y, z] : [x, deckAt(key.z - half[1]), key.z - half[1]]);
    }, { region: REGIONS.keySides, follow, metres: [half[0] * 2, 0.008], spot: (u, v) => [inKeys(top(u, 0)[0], 0)[0], (key.dark ? 0.3 : 0.02) + v * 0.24] });
  }
  return patch;
}
/** Its cable was wound around it when it was carried away. The second turn crosses the first one. */
const WOUND: readonly (readonly Vec3[])[] = [
  [[0.1, -0.004, 0.072], [0.104, -0.002, 0.083], [0.112, 0.006, 0.0865], [0.122, 0.0135, 0.078], [0.131, 0.0178, 0.052], [0.142, 0.015, 0.004], [0.155, 0.011, -0.046], [0.163, 0.0062, -0.0735], [0.167, -0.002, -0.0815], [0.169, -0.012, -0.078], [0.17, -0.0175, -0.06]],
  [[0.168, -0.0175, 0.06], [0.169, -0.012, 0.08], [0.168, -0.001, 0.0865], [0.165, 0.01, 0.082], [0.159, 0.0178, 0.054], [0.1455, 0.0198, 0.004], [0.133, 0.0125, -0.046], [0.126, 0.0068, -0.0735], [0.123, -0.002, -0.0815], [0.121, -0.012, -0.078], [0.12, -0.0175, -0.06]],
];
/** How close a place on the keys is to the cable above it. */
function toCable(x: number, z: number): number {
  let near = 1;
  for (const points of WOUND) {
    for (let i = 3; i < 8; i++) {
      const [[ax, , az], [bx, , bz]] = [points[i - 1]!, points[i]!];
      const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
      near = Math.min(near, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
    }
  }
  return near;
}

/** The outline of the mouse seen from above, and how high it rises towards its middle. */
const outline = (turn: number) => 1 / ((Math.abs(Math.cos(turn)) / 0.0305) ** 3.6 + (Math.abs(Math.sin(turn)) / 0.0565) ** 3.6) ** (1 / 3.6);
const HUMP = [[0, 1], [0.5, 0.985], [0.76, 0.9], [0.92, 0.7], [0.985, 0.45], [1, 0.2], [0.975, 0]] as const;
/** How far it is along the surface to every ring, from 0 to 1. */
const HUMP_WAY = [0, 0.27, 0.46, 0.64, 0.79, 0.9, 1] as const;
const tallAt = (z: number) => 0.037 - (z > -0.012 ? 0.0165 : 0.011) * ((z + 0.012) / 0.0685) ** 2;
function mouseAt(turn: number, way: number): Vec3 {
  let i = 1;
  while (i < HUMP.length - 1 && HUMP_WAY[i]! < way) i++;
  const t = clamp((way - HUMP_WAY[i - 1]!) / (HUMP_WAY[i]! - HUMP_WAY[i - 1]!));
  const [far, high] = [0, 1].map((k) => HUMP[i - 1]![k]! + (HUMP[i]![k]! - HUMP[i - 1]![k]!) * t) as [number, number];
  const r = outline(turn) * far;
  const z = r * Math.sin(turn);
  return [r * Math.cos(turn), -0.0185 + tallAt(z) * high, z];
}
function mouse(): Patch[] {
  const patch = newPatch("mouse", "plastic");
  const follow = only("mouse");
  const last = HUMP_WAY.length - 1;
  grid(patch, 14, last, (u, v) => toWorld(MOUSE, mouseAt(u * 2 * Math.PI, HUMP_WAY[Math.round(v * last)]!)), {
    region: REGIONS.mouse, follow, closed: true, flip: true, metres: [0.17, 0.05],
    // It lies on its side on the picture, because that is longer than it is high.
    spot: (u, v) => { const way = HUMP_WAY[Math.round(v * last)]!; return [0.5 - 0.5 * way * Math.sin(u * 2 * Math.PI), 0.5 - 0.5 * way * Math.cos(u * 2 * Math.PI)]; },
  });
  const wheel = newPatch("wheel", "plastic");
  const middle = -0.0185 + tallAt(0.031) * 0.94 - 0.0062;
  tube(wheel, rod([toWorld(MOUSE, [-0.0034, middle, 0.031]), toWorld(MOUSE, [0.0034, middle, 0.031])], 0.0088), { region: REGIONS.cable, follow, sides: 10, up: MOUSE.y, spot: (around, s) => [0.02 + s * 0.02, 0.04 + around * 0.4] });
  return [patch, wheel];
}
function cords(): Patch {
  const patch = newPatch("tails", "cable");
  const grey = (around: number, s: number): Vec2 => [0.05 + s * 0.8, 0.54 + around * 0.42];
  for (const points of WOUND) {
    const turn = through(points);
    tube(patch, rod(Array.from({ length: 16 }, (_, i) => toWorld(KEYBOARD, turn(i / 15))), 0.0024), { region: REGIONS.cable, follow: only("keyboard"), sides: 4, up: KEYBOARD.x, spot: grey });
  }
  // From the mouse it runs under the keyboard, where it once came from.
  const nose = toWorld(MOUSE, [0, -0.008, 0.055]);
  const start = toWorld(MOUSE, [0, -0.009, 0.066]);
  const rest = laid([[start[0], start[2]], [0.102, -0.004], [0.088, 0.03], [0.036, 0.046], [-0.02, 0.03], [-0.052, 0.048]], 0.0018, 11);
  const path = through([nose, start, ...rest.slice(1)]);
  tube(patch, rod(Array.from({ length: 14 }, (_, i) => path(i / 13)), 0.0021), { region: REGIONS.cable, follow: only("mouse"), sides: 5, up: MOUSE.x, spot: grey });
  return patch;
}

/** The letters were printed onto the caps. Fingers have rubbed at some of them for years. */
const LEGENDS: Print = {
  size: [SIZE.wide, SIZE.deep],
  html: `<style>.item{background:none} .key{position:absolute;color:#26241f;line-height:1;white-space:nowrap} .key b{position:absolute;font-weight:700}</style>
    ${KEYS.map((key) => {
      const [a, b] = halfOf(key);
      const [left, top] = [(SIZE.wide / 2 - key.x - a) * 100, (SIZE.deep / 2 - key.z - b) * 100];
      const small = key.latin.length > 1;
      return `<div class="key" style="left:${left.toFixed(3)}em;top:${top.toFixed(3)}em"><b style="left:.${small ? 34 : 38}em;top:.3em"><span style="font-size:${small ? 0.4 : 0.66}em">${key.latin}</span></b>${key.thai ? `<b style="left:.98em;top:.72em"><span style="font-size:.7em">${key.thai}</span></b>` : ""}</div>`;
    }).join("")}`,
};

/** The keyboard as it is seen from above. */
function keyPicture(u: number, v: number, dab: Dab, legends: Parameters<typeof readPrint>[0]): void {
  const [x, z] = [SIZE.wide / 2 - u * SIZE.wide, SIZE.deep / 2 - v * SIZE.deep];
  // Old plastic turns yellow where the sun came through the window, and never evenly.
  const sun = step(0.3, 0.72, rough(x * 5 + 3, z * 6, SEED + 10, 3) + 0.18 * u);
  let [near, inside] = [1, 0];
  let on: Key | undefined;
  for (const key of KEYS) {
    const [a, b] = halfOf(key);
    const far = Math.max(Math.abs(x - key.x) - a, Math.abs(z - key.z) - b);
    if (far < near) [near, on] = [far, key];
  }
  if (near < 0 && on) {
    inside = -near;
    const [a, b] = halfOf(on);
    base(dab, on.dark ? DARK_KEY : KEY);
    over(dab, YELLOWED, sun * (on.wide > 5 ? 0.75 : 0.42));
    times(dab, 0.88 + 0.2 * noise(on.x * 97, on.z * 97, SEED + 11));
    dab.rough = 0.62;
    // The top of a cap is a shallow bowl, and its sides fall away from it.
    const [p, q] = [(x - on.x) / (a - 0.0028), (z - on.z - 0.0004) / (b - 0.0026)];
    const flat = Math.max(Math.abs(p), Math.abs(q));
    dab.height = -0.0011 * step(0.96, 1.5, flat) * 2 - 0.0005 * (1 - Math.min(1, p * p));
    times(dab, 1 - 0.34 * step(0.94, 1.06, flat));
    const [r, g, blue, covers] = readPrint(legends, u, v);
    const rubbed = "ASEOR 01245".includes(on.latin || " ") ? 0.45 : 0.86;
    over(dab, [r, g, blue], covers * rubbed);
    // What fingers leave gathers at the edges, and in the middle they have polished it.
    const greasy = step(0.45, 0.7, rough(x * 60, z * 60, SEED + 12, 3) + 0.2 * flat - 0.05);
    over(dab, GRIME, 0.34 * greasy + 0.5 * step(0.0012, 0.0001, inside));
    dab.rough -= 0.16 * step(0.9, 0.3, flat);
    // Dust came afterwards, but not everywhere.
    const touched = "0214".includes(on.latin || " ") && on.x < -0.13;
    if (!touched) soiled(dab, DUST, 0.36 * step(0.3, 0.7, rough(x * 13, z * 13, SEED + 13, 4)) * (0.65 + 0.35 * noise(x * 200, z * 200, SEED + 14)));
    return;
  }
  const well = near < 0.0052 && Math.abs(z) < 0.067;
  if (well && near < 0.0026) {
    base(dab, DECK);
    dab.rough = 0.9;
    // Crumbs and hair of all the nights.
    over(dab, DUST, 0.6 * step(0.62, 0.74, noise(x * 210, z * 210, SEED + 15)));
    dab.open = 0.5;
    return;
  }
  base(dab, SHELL);
  dab.rough = 0.7;
  over(dab, YELLOWED, 0.55 * sun);
  dab.height = 0.0006 * step(0.0026, 0.004, near);
  times(dab, 0.85 + 0.2 * rough(x * 22, z * 22, SEED + 17, 3));
  over(dab, GRIME, 0.6 * step(0.0052, 0.0026, near) + 0.4 * step(0.55, 0.72, rough(x * 28, z * 40, SEED + 18, 4)));
  over(dab, GRIME, 0.4 * scratches(x, z, SEED + 19, 0.2));
  // Three little windows for lamps that will not burn any more.
  const lamp = [0, 1, 2].reduce((far, i) => Math.min(far, Math.max(Math.abs(x + 0.153 + i * 0.022) - 0.0036, Math.abs(z - 0.05) - 0.0014)), 1);
  over(dab, DECK, step(0.0004, -0.0002, lamp) * 0.8);
  soiled(dab, DUST, 0.34 * step(0.35, 0.7, rough(x * 11, z * 11, SEED + 20, 4)));
}

export default {
  files: [],
  prints: { legends: LEGENDS },
  patches: () => [keyboard(), ...mouse(), cords()],
  paint: {
    keys: ({ prints }) => {
      const sheet = new Sheet(REGIONS.keys);
      sheet.plain(REGIONS.keys, (u, v, dab) => {
        keyPicture(u, v, dab, prints["legends"]!);
        dab.open *= 1 - 0.5 * peak(toCable(SIZE.wide * (0.5 - u), SIZE.deep * (0.5 - v)), 0, 0.0048);
      });
      sheet.emboss(REGIONS.keys, [SIZE.wide, SIZE.deep]);
      return sheet;
    },
    // The fronts of the light keys, those of the dark ones, and the sides of the case.
    sides: () => {
      const sheet = new Sheet(REGIONS.keySides);
      sheet.plain(REGIONS.keySides, (u, v, dab) => {
        const part = v < 0.28 ? 0 : v < 0.58 ? 1 : 2;
        const down = part === 2 ? 0 : clamp(part === 0 ? v / 0.26 : (v - 0.3) / 0.24);
        base(dab, [KEY, DARK_KEY, SHELL][part]!);
        dab.rough = 0.66;
        over(dab, YELLOWED, 0.4 * step(0.3, 0.7, rough(u * 3, part * 7, SEED + 30, 3)));
        times(dab, (0.8 + 0.25 * noise(u * 160, v * 9, SEED + 31)) * (1 - 0.72 * down));
        over(dab, GRIME, 0.45 * step(0.45, 0.72, rough(u * 26, v * 5, SEED + 32, 4)) + 0.4 * down);
        dab.open = 0.92;
      });
      return sheet;
    },
    mouse: () => {
      const sheet = new Sheet(REGIONS.mouse);
      sheet.plain(REGIONS.mouse, (u, v, dab) => {
        const [a, b] = [0.5 - v, 0.5 - u];
        const [turn, way] = [Math.atan2(b, a), Math.min(1, Math.hypot(a, b) * 2)];
        const [x, y, z] = mouseAt(turn, way);
        base(dab, SHELL);
        dab.rough = 0.6;
        over(dab, YELLOWED, 0.5 * step(0.35, 0.7, rough(x * 24, z * 24, SEED + 40, 3)));
        times(dab, 0.86 + 0.2 * rough(x * 60, z * 60, SEED + 41, 3));
        // Two buttons in front, and below them the shell is made of an upper and a lower half.
        const isFront = z > 0.004 - 0.35 * Math.abs(x);
        const joints = Math.max(line(z - 0.004 + 0.35 * Math.abs(x), 0.0016), isFront ? line(x, 0.0014) : 0, line(y + 0.009 - 0.05 * (z + 0.02), 0.0013));
        const slot = Math.max(Math.abs(x) - 0.0046, Math.abs(z - 0.031) - 0.0115);
        dab.height = -0.0013 * joints - 0.002 * step(0.0006, -0.0006, slot);
        over(dab, GRIME, 0.85 * joints + 0.4 * peak(slot, 0, 0.002));
        over(dab, RUBBER, step(0.0005, -0.0003, slot));
        // The palm and two fingers lay here for years.
        const held = Math.max(peak(Math.abs(x), 0.014, 0.008) * peak(z, 0.03, 0.018), 0.9 * peak(x, 0, 0.02) * peak(z, -0.028, 0.02));
        over(dab, GRIME, 0.34 * held * step(0.3, 0.6, rough(x * 90, z * 90, SEED + 42, 3)));
        dab.rough -= 0.2 * held;
        over(dab, GRIME, 0.5 * step(0.75, 1, way) * step(0.35, 0.65, rough(turn * 5, way * 4, SEED + 43, 3)));
        soiled(dab, DUST, 0.34 * step(0.6, 0.2, way) * step(0.35, 0.68, rough(x * 40, z * 40, SEED + 44, 4)) * (1 - 0.6 * held));
        dab.open = 1 - 0.55 * step(0.7, 1, way);
      });
      sheet.emboss(REGIONS.mouse, [0.17, 0.112]);
      return sheet;
    },
  },
} satisfies Module;
