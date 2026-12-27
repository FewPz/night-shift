// The arm of an office paper guillotine, torn off at its hinge and wound with network cable so that it can be held.
// Its shape is described in `blade.ts`, and what has happened to the blade in `trickles.ts`.
import { add, dot, scale, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { type Follow, only } from "../bones";
import { base, color, drops, edge, over, peak, times, truth } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, onSheet, type Patch, type Region } from "../patch";
import { type Dab, type Painter, Sheet } from "../sheet";
import type { Shaped } from "../solid";
import { layFlat } from "../solids";
import { sweep, through } from "../sweep";
import { arm, ARM_BOX, backAt, BLADE, BOLTS, bow, DOWNHILL, edgeAt, endAt, flatAt, held, lean, middleAt, nearNick, onWeapon, outsideAt, STATIONS, thicknessAt, turned } from "./blade";
import { FIST, GRIP, RIGHT } from "./body";
import { fist } from "./hands";
import { REGIONS } from "./regions";
import { driedBlood, freshBlood, scratches } from "./trickles";

const { x: X, y: Y } = REGIONS.weapon;
const PARTS = {
  outside: { x: X, y: Y, w: 112, h: 512 }, inside: { x: X + 112, y: Y, w: 88, h: 512 },
  armOutside: { x: X + 200, y: Y, w: 80, h: 448 }, armInside: { x: X + 280, y: Y, w: 40, h: 448 },
  armAbove: { x: X + 320, y: Y, w: 36, h: 448 }, armBelow: { x: X + 356, y: Y, w: 28, h: 448 },
  grip: { x: X + 200, y: Y + 448, w: 104, h: 64 }, tail: { x: X + 304, y: Y + 448, w: 32, h: 64 }, bolt: { x: X + 336, y: Y + 448, w: 48, h: 64 },
} satisfies Record<string, Region>;

/** What the pictures show, from and to, in metres. They are straight, although the blade and its arm bow and lean. */
const VIEW = { along: [0.074, 0.572], down: [-0.0095, 0.0575] } as const;
const ARM_VIEW = { along: [0.045, 0.582], down: [-0.0305, 0.0185], aside: [-0.011, 0.007] } as const;
const share = ([from, to]: readonly [number, number], at: number) => (at - from) / (to - from);
const long = ([from, to]: readonly [number, number]) => to - from;
const whole = ({ w, h }: Region, [wide, high]: Vec2): Vec2 => [(wide * w) / (w - 16), (high * h) / (h - 16)];
const weapon = only("weapon");

/** What is bright and neutral shines as metal in `coat`: chipped paint and worn bolts. */
function blade(): Patch {
  const patch = newPatch("blade", "coat");
  const last = STATIONS.length;
  /** So far along a row that lies between the back of the blade and its edge. */
  const at = (station: number, row: 0 | 1 | 2): Vec2 => {
    const ends = station === last;
    const along = ends ? endAt([0, 0.82, 1][row]!) : STATIONS[station]!;
    const [back, sharp] = [backAt(along), edgeAt(along)];
    return [along, row === 0 ? back : row === 1 ? Math.min(edgeAt(along) - 0.001, bow(along) + 0.0455 - (along < 0.09 ? 0.012 : 0)) : sharp];
  };
  const side = (outside: boolean, first: 0 | 1, second: 1 | 2) => grid(patch, 1, last, (u, v) => {
    const [along, down] = at(Math.round(v * last), u === 0 ? first : second);
    return held([along, down, outside ? flatAt(along) - thicknessAt(along, down) : flatAt(along)]);
  }, {
    region: outside ? PARTS.outside : PARTS.inside, follow: weapon, metres: [long(VIEW.down), long(VIEW.along)], flip: outside,
    spot: (u, v) => {
      const [along, down] = at(Math.round(v * last), u === 0 ? first : second);
      return [share(VIEW.down, down - bow(along)), share(VIEW.along, along)];
    },
  });
  side(true, 0, 1);
  side(true, 1, 2);
  side(false, 0, 1);
  side(false, 1, 2);
  // Its back, and the end where it broke. Both borrow a narrow strip from the picture of the outer side.
  const strip = (points: readonly Vec2[], flip: boolean) => grid(patch, 1, points.length - 1, (u, v) => {
    const [along, down] = points[Math.round(v * (points.length - 1))]!;
    return held([along, down, flatAt(along) - u * thicknessAt(along, down)]);
  }, {
    region: PARTS.outside, follow: weapon, metres: [0.003, 0.4], flip,
    spot: (u, v) => {
      const [along, down] = points[Math.round(v * (points.length - 1))]!;
      return [share(VIEW.down, down - bow(along) + (flip ? 0 : 0.0008 + 0.002 * u)), share(VIEW.along, along - (flip ? 0.0006 + 0.002 * u : 0))];
    },
  });
  strip([0, 9, 20, 32, last].map((station) => at(station, 0)), false);
  strip([at(last, 0), at(last, 1), at(last, 2)], true);
  return patch;
}

/** Outside, inside, above and below. */
const ARM_SIDES = [PARTS.armOutside, PARTS.armInside, PARTS.armAbove, PARTS.armBelow] as const;
function armPatch(shape: Shaped): Patch {
  return layFlat(shape, {
    name: "arm", material: "coat", mirrored: false, region: REGIONS.weapon, follow: weapon, metres: [0.3, 0.5], around: false,
    chart: (facing, middle) => {
      const [down, aside] = [dot(facing, turned([0, 1, 0])), dot(facing, turned([0, 0, 1]))];
      const [along, low, out] = onWeapon(middle);
      // What lies inside of its hollow is only seen from the outside.
      const hollow = Math.abs(low - middleAt(along)) < 0.0085 && out < lean(along) - 0.002;
      if (hollow || Math.abs(aside) > Math.hypot(...facing) * 0.68) return aside < 0 ? 0 : 1;
      return down < 0 ? 2 : 3;
    },
    spot: (at, _, chart) => {
      const [along, down, aside] = onWeapon(at);
      const region = ARM_SIDES[chart]!;
      // The front of the hinge is pulled apart a little, or it would only be a line.
      const further = along + 0.5 * step(0.532, 0.55, along) * (chart === 2 ? Math.max(0, down + 0.024) : chart === 3 ? Math.max(0, 0.02 - down) : 0);
      const across = chart < 2 ? share(ARM_VIEW.down, down - bow(along)) : share(ARM_VIEW.aside, aside - lean(along));
      const [px, py] = onSheet(region, across, share(ARM_VIEW.along, further));
      const [x0, y0] = onSheet(REGIONS.weapon, 0, 0);
      const [x1, y1] = onSheet(REGIONS.weapon, 1, 1);
      return [(px - x0) / (x1 - x0), (py - y0) / (y1 - y0)];
    },
  });
}
/** From the weapon's own directions into the world. */
function inWorld({ position, normal, index }: Shaped): Shaped {
  const [at, facing] = [new Float32Array(position.length), new Float32Array(normal.length)];
  for (let i = 0; i < position.length; i += 3) {
    at.set(held([position[i]!, position[i + 1]!, position[i + 2]!]), i);
    facing.set(turned([normal[i]!, normal[i + 1]!, normal[i + 2]!]), i);
  }
  return { position: at, normal: facing, index };
}

/** Rings of a bolt from its washer to the top of its head: how wide they are, how far they stand out, and where they lie on the picture. */
const WASHER = [[0.0079, 0, 1], [0.0077, 0.0011, 0.9], [0.0058, 0.0012, 0.64]] as const;
const HEAD = [[0.0064, 0.001, 0.62], [0.0064, 0.0046, 0.44], [0.0056, 0.0053, 0.38]] as const;
function bolts(): Patch {
  const patch = newPatch("bolts", "coat");
  for (const { along, gone } of BOLTS) {
    if (gone) continue;
    const turn = along * 37;
    const part = (rings: readonly (readonly [wide: number, out: number, shown: number])[], columns: number, from: number, to: number, closed: boolean) => {
      const angle = (u: number) => turn + (from + u * (to - from)) * 2 * Math.PI;
      grid(patch, columns, rings.length - 1, (u, v) => {
        const [wide, out] = rings[Math.round(v * (rings.length - 1))]!;
        return held([along + wide * Math.cos(angle(u)), middleAt(along) + wide * Math.sin(angle(u)), outsideAt(along) - out]);
      }, {
        region: PARTS.bolt, follow: weapon, metres: [0.05, 0.01], closed,
        spot: (u, v) => {
          const shown = rings[Math.round(v * (rings.length - 1))]![2] / 2;
          return [0.5 + shown * Math.cos(angle(u) - turn), 0.5 + shown * Math.sin(angle(u) - turn)];
        },
      });
    };
    part(WASHER, 10, 0, 1, true);
    // The six sides of its head do not share corners, or they would look round.
    for (let i = 0; i < 6; i++) part(HEAD, 1, i / 6, (i + 1) / 6, false);
    part([HEAD[2], [0, HEAD[2][1], 0]], 6, 0, 1, true);
  }
  return patch;
}

/** The cable, how far apart its turns lie on the grip, and how much of the grip one picture shows. */
const CABLE = { radius: 0.003, pitch: 0.0061 };
const SHOWN = 4 * CABLE.pitch;
/** Out from the middle of the grip to the outside of the winding, `turn` from 0 to 1 around it. */
function winding(along: number, turn: number): number {
  const at = along / CABLE.pitch - turn;
  const off = (at - Math.round(at)) * CABLE.pitch;
  return GRIP.radius - CABLE.radius + Math.sqrt(Math.max(0, CABLE.radius ** 2 - off * off));
}
function grip(): Patch[] {
  const patch = newPatch("grip", "cable");
  // Fine where it looks out of the fist, coarse inside of it.
  const front = 0.0735;
  const rows = [...Array.from({ length: 7 }, (_, i) => GRIP.from + (i * CABLE.pitch) / 2), -0.02, 0.02, ...Array.from({ length: 11 }, (_, i) => 0.0415 + (i * CABLE.pitch) / 2), front];
  const last = rows.length - 1;
  for (const [first, end] of [[0, 6], [6, 9], [9, last]] as const) {
    grid(patch, 10, end - first, (u, v) => {
      const along = rows[first + Math.round(v * (end - first))]!;
      // The last turn at both ends lies lower, and at the front it closes around the iron.
      const r = along === front ? 0.0105 : winding(along, u) - 0.0022 * Math.max(step(GRIP.from + 0.004, GRIP.from, along), step(0.0665, 0.0715, along));
      return held([along, r * Math.sin(u * 2 * Math.PI), r * Math.cos(u * 2 * Math.PI)]);
    }, {
      region: PARTS.grip, follow: weapon, metres: [2 * Math.PI * GRIP.radius, SHOWN], closed: true,
      spot: (u, v) => {
        const along = rows[first + Math.round(v * (end - first))]!;
        const start = rows[first]!;
        return [u, clamp((along - start) / SHOWN)];
      },
    });
  }
  // Behind the little finger the winding is closed by the end of the iron bar.
  const cap = newPatch("cap", "coat");
  grid(cap, 8, 2, (u, v) => {
    const [r, along] = [[0.0165, 0.0105, 0][Math.round(v * 2)]!, GRIP.from - [0, 0.0045, 0.0052][Math.round(v * 2)]!];
    return held([along, r * Math.sin(u * 2 * Math.PI), r * Math.cos(u * 2 * Math.PI)]);
  }, { region: PARTS.armOutside, follow: weapon, metres: [0.03, 0.03], closed: true, flip: true, spot: (u, v) => [0.3 + 0.3 * u, 0.06 + 0.02 * v] });
  return [patch, cap];
}

/** How the end of the cable runs up the forearm: metres above the wrist, turns from the thumb over the back of the hand, and how loose it lies. */
const WINDS: readonly (readonly [up: number, turn: number, loose: number])[] = [
  [0.001, 0.43, 0.0012], [0.012, 0.2, 0], [0.018, 0, 0.0004], [0.022, -0.23, 0], [0.027, -0.47, 0.0026], [0.03, -0.72, 0], [0.035, -0.97, 0], [0.045, -1.2, 0.0008], [0.058, -1.38, 0], [0.083, -1.5, 0.0016], [0.13, -1.57, 0.002],
];
/** The end of the cable ties the weapon to the hand: over the wrist, twice around it, and up into the sleeve. */
function tail(): Patch {
  const patch = newPatch("tail", "cable");
  const { wrist, down, thumb, palm } = FIST;
  const { fore } = RIGHT;
  const [ahead, side] = [unit(add(thumb, fore, -dot(thumb, fore))), unit(add(palm, fore, -dot(palm, fore)))];
  /** It lies on the skin, and presses into it a little. */
  const onSkin = (up: number, turn: number, loose: number): Vec3 => {
    const [middle, angle] = [add(wrist, fore, -up), turn * 2 * Math.PI];
    const out = add(scale(ahead, Math.cos(angle)), side, -Math.sin(angle));
    let far = 0.008;
    while (far < 0.05 && fist(...add(middle, out, far)) < 0) far += 0.0004;
    return add(middle, out, far + 0.7 * CABLE.radius + loose);
  };
  const winds = WINDS.slice(1).flatMap((next, i) => [0, 1 / 3, 2 / 3].map((t) => {
    const [up, turn, loose] = WINDS[i]!.map((value, k) => value + (next[k]! - value) * t) as [number, number, number];
    return onSkin(up, turn, loose);
  }));
  const overHand = add(add(add(wrist, down, 0.03), thumb, -0.036), palm, -0.02);
  const line = through([held([GRIP.from + 0.006, 0.004, -0.0145]), held([GRIP.from - 0.006, -0.012, -0.0175]), overHand, ...winds, onSkin(...WINDS.at(-1)!)]);
  const follow: Follow = (at) => {
    const up = dot(add(at, wrist, -1), scale(fore, -1));
    const own = step(0.012, -0.03, up);
    const loose = step(0.03, 0, Math.hypot(...add(at, held([GRIP.from, 0, -0.015]), -1)));
    return [["weapon", loose], ["handR", own * (1 - loose)], ["elbowR", (1 - own) * (1 - loose)]];
  };
  sweep(patch, line, { region: PARTS.tail, follow, radius: CABLE.radius, sides: 6, step: 0.0095, picture: 0.055 });
  return patch;
}

// Steel that is painted a little cold does not count as bare metal: that would only mirror the dark building, and nobody would see an edge.
const STEEL = color("#78828b");
const GROUND = color("#adbdd0");
const SHINE = color("#cbe0f8");
const GRIME = color("#4e473a");
const RUST = color("#6b3f22");
const DARK_RUST = color("#2c1c15");
const OLD_BLOOD = color("#2a130d");
const BLOOD = color("#5a0806");
const THICK_BLOOD = color("#1d0302");
const PAINT = color("#5d6d68");
const IRON = color("#8a8a87");
const DIRT = color("#26231d");
/** The same blue as the cables around the body. It is that dark because a torch turns everything white that is not. */
const JACKET = color("#0a3074");
const FADED = color("#1c4376");

const paintSteel = (outside: boolean) => (): Sheet => {
  const region = outside ? PARTS.outside : PARTS.inside;
  const seed = outside ? 0 : 40;
  const [wet, dried, scratched] = [freshBlood(401 + seed), driedBlood(outside ? 0.0105 : -0.006, 501 + seed), scratches(601 + seed)];
  const sheet = new Sheet(region);
  sheet.plain(region, (u, v, dab) => {
    const [along, low] = [VIEW.along[0] + v * long(VIEW.along), VIEW.down[0] + u * long(VIEW.down)];
    // What lies beside the blade on the picture is like its edge, because from afar it is mixed into it.
    const down = Math.min(low + bow(along), edgeAt(along) - 0.0003);
    const below = edgeAt(along) - down;
    base(dab, STEEL);
    // Rolled lengthwise, and all the paper polished it lengthwise as well, most of all close to the edge.
    const rolled = noise(down * 640, along * 14, seed + 1) * 0.6 + noise(down * 260, along * 5, seed + 2) * 0.4;
    times(dab, 0.6 + 0.4 * rolled + 0.45 * step(0.034, 0.01, below) * rolled);
    dab.rough = 0.46 - 0.1 * step(0.03, 0.011, below) + 0.12 * rolled;
    // Glue, fingers and damp lie on it as a dull film.
    const film = step(0.36, 0.8, rough(along * 13, low * 32, seed + 3, 5) + 0.16 * step(0.034, 0.012, low));
    over(dab, GRIME, 0.55 * film);
    dab.rough += 0.18 * film;

    // The bevel was ground across, again and again. Only its last millimetre shines, and what is freshly scratched.
    const bevel = outside ? step(BLADE.bevel + 0.0004, BLADE.bevel - 0.0004, below) : step(0.0024, 0.0014, below);
    const ground = noise(along * 460 + down * 200, down * 50, seed + 5) * 0.6 + noise(along * 190, down * 30, seed + 6) * 0.4;
    over(dab, GROUND, bevel * (0.66 + 0.34 * ground));
    dab.rough += (0.24 + 0.2 * ground - dab.rough) * bevel;
    const scratch = scratched.at(along, down);
    over(dab, SHINE, Math.max(0.75 * scratch, 0.85 * step(0.0021, 0.0009, below), 0.9 * nearNick(along, down)));
    dab.rough -= 0.1 * scratch;
    dab.height -= 0.00004 * scratch;

    // Rust eats small holes into it, in swarms that stand in a brown stain: below the arm, around the bolts, and where it broke.
    const bolt = BOLTS.reduce((most, { along: at }) => Math.max(most, peak(Math.hypot(along - at, (low + 0.0015) * 0.8), 0, 0.014)), 0);
    const damp = clamp(0.5 * step(0.03, 0.009, low) + 0.55 * bolt + 0.5 * step(0.5, 0.555, along));
    const swarm = step(0.42, 0.8, rough(along * 34, down * 34, seed + 12, 4) + 0.34 * damp - 0.06) * (1 - 0.85 * bevel);
    if (swarm > 0.01) {
      times(dab, 1 - 0.42 * swarm, 1 - 0.56 * swarm, 1 - 0.68 * swarm);
      const holes = Math.max(drops(along, down, 0.0052, seed + 11, 0.7 * swarm), drops(along + 1, down, 0.0031, seed + 14, 0.8 * swarm));
      times(dab, 1 - 0.5 * holes);
      over(dab, noise(along * 90, down * 90, seed + 13) > 0.55 ? RUST : DARK_RUST, 0.62 * holes);
      dab.rough += 0.3 * swarm;
      dab.height -= 0.00011 * holes;
    }

    const [old, nearOld] = dried(along, down);
    times(dab, 1 - 0.5 * step(0, 0.2, nearOld));
    over(dab, OLD_BLOOD, step(0.04, 0.4, old) * (0.6 + 0.4 * rough(along * 130, down * 130, seed + 17, 2)));
    over(dab, THICK_BLOOD, step(0.6, 1, old) * 0.5);
    dab.rough += (0.5 + 0.2 * noise(along * 180, down * 180, seed + 18) - dab.rough) * step(0.05, 0.3, old);
    dab.height += 0.00008 * old * noise(along * 240, down * 240, seed + 19);

    bleed(dab, ...wet(along, down));
    const speck = drops(along + (outside ? 0 : 3), down * 1.3, 0.0075, seed + 21, 0.2 * step(0.2, 0.45, along) * step(0.045, 0.012, below));
    bleed(dab, 0.75 * speck, speck);
    // The arm keeps the light away from what lies below it.
    dab.open = 1 - (outside ? 0.5 * step(0.0155, 0.0105, low) : 0);
  });
  sheet.emboss(region, whole(region, [long(VIEW.down), long(VIEW.along)]));
  return sheet;
};

/**
 * Wet blood: a thin film only stains, and where it gathers it is nearly black and shines. Bright steel gets dark all
 * `around` it first: half red and half steel would be drawn as pale paint, not as metal.
 */
function bleed(dab: Dab, thick: number, around: number): void {
  if (around <= 0) return;
  times(dab, 1 - 0.62 * step(0, 0.2, around));
  over(dab, BLOOD, 0.95 * step(0.05, 0.42, thick));
  over(dab, THICK_BLOOD, 0.88 * step(0.3, 0.95, thick));
  dab.rough += (0.15 - dab.rough) * step(0.1, 0.5, thick);
  dab.height += 0.00013 * step(0.1, 1, thick);
}

const lookAt = truth(arm);
/** Hammered paint on cast iron: it chips at every edge, and there the iron rusts. */
const paintArm: Painter = ({ at }, dab) => {
  const place = onWeapon(at);
  const [along, down, aside] = place;
  const { facing } = lookAt(place);
  base(dab, PAINT);
  dab.rough = 0.42;
  // The paint drew itself together into little dimples when it dried.
  const flat = Math.abs(facing[2]) > 0.6 ? [along, down] : [along, aside];
  const dimple = noise(flat[0]! * 330 + 5, flat[1]! * 330, 251) * 0.6 + noise(flat[0]! * 520, flat[1]! * 520 + 7, 252) * 0.4;
  dab.height = 0.00022 * dimple;
  times(dab, 0.72 + 0.5 * dimple);
  const cloudy = rough(along * 40 + 7, (down + aside) * 60, 253, 4);

  const sharp = edge(arm, place, facing, 0.0018);
  const torn = step(0.522, 0.536, along) * (0.4 + 0.6 * step(0.5, 0.58, rough(along * 90, down * 90 + aside * 50, 254, 3)));
  const chipped = Math.max(step(0.55, 0.78, sharp * 0.62 + rough(along * 130, down * 130 + aside * 110, 255, 4) * 0.62), step(0.66, 0.72, rough(along * 48, down * 60 + aside * 60 + 3, 256, 5)), torn);
  over(dab, IRON, chipped);
  dab.height -= chipped * 0.0002;
  dab.rough += 0.08 * chipped;
  const rust = chipped * step(0.4, 0.68, rough(along * 160, down * 160 + aside * 120, 257, 4) + 0.1);
  over(dab, RUST, rust * 0.8);
  over(dab, DARK_RUST, rust * 0.7 * step(0.5, 0.8, noise(along * 700, down * 700 + aside * 500, 258)));
  dab.rough += 0.35 * rust;

  // One bolt is gone. Below its washer the paint is still as it was, and rust ran out of the hole.
  for (const { along: mine, gone } of BOLTS) {
    if (!gone || aside > lean(along)) continue;
    const far = Math.hypot(along - mine, down - middleAt(mine));
    over(dab, PAINT, 0.8 * step(0.0082, 0.0076, far));
    over(dab, IRON, 0.8 * peak(far, 0.0078, 0.0007));
    over(dab, RUST, 0.75 * step(0.0026, 0.001, Math.abs(along - mine - Math.tan(DOWNHILL) * (down - middleAt(mine)))) * step(0.001, 0.004, down - middleAt(mine)));
    over(dab, DARK_RUST, step(0.0047, 0.0038, far));
    times(dab, 1 - 0.96 * step(0.0039, 0.0032, far));
  }

  // Black grease and old blood stay where no rag gets to.
  const deep = clamp(1.15 - dab.open);
  over(dab, DIRT, step(0.2, 0.7, deep) * 0.75 + 0.45 * step(0.5, 0.78, cloudy));
  over(dab, OLD_BLOOD, step(0.35, 0.75, deep * 0.8 + 0.6 * rough(along * 60, down * 90, 262, 3) - 0.12) * step(0.15, 0.3, along) * 0.85);
  dab.rough += 0.2 * step(0.2, 0.7, deep);
  const speck = drops(along + 5, (down + aside) * 1.2, 0.0075, 263, 0.22 * step(0.22, 0.45, along));
  bleed(dab, 0.75 * speck, speck);
};

function paintArms(shape: Shaped): Sheet {
  const sheet = new Sheet(REGIONS.weapon);
  sheet.patch(armPatch(inWorld(shape)), REGIONS.weapon, paintArm, (at) => {
    const { facing, open } = lookAt(onWeapon(at));
    return { facing: turned(facing), open };
  }, () => 0);
  ARM_SIDES.forEach((region, i) => sheet.emboss(region, whole(region, [long(i < 2 ? ARM_VIEW.down : ARM_VIEW.aside), long(ARM_VIEW.along)])));
  return sheet;
}

/** Blue network cable that hands have made black. */
function jacket(dab: Dab, along: number, around: number, seed: number): void {
  base(dab, JACKET);
  dab.rough = 0.42;
  times(dab, 0.8 + 0.35 * rough(along * 60, around * 60, seed, 3));
  over(dab, FADED, 0.5 * step(0.3, 0.75, rough(along * 34 + 5, around * 160, seed + 4, 3)));
  over(dab, DIRT, step(0.36, 0.72, rough(along * 75 + 3, around * 110, seed + 1, 4)) * 0.72);
  const scuffed = step(0.6, 0.75, noise(along * 420, around * 900, seed + 2)) * step(0.5, 0.7, noise(along * 50, around * 90, seed + 3));
  over(dab, FADED, 0.85 * scuffed);
  dab.rough += 0.2 * scuffed;
}
function paintCable(): Sheet {
  const { grip: wound, tail: loose } = PARTS;
  const sheet = new Sheet({ x: wound.x, y: wound.y, w: wound.w + loose.w, h: wound.h });
  const around = 2 * Math.PI * GRIP.radius;
  sheet.plain(wound, (u, v, dab) => {
    const along = v * SHOWN;
    const at = along / CABLE.pitch - u;
    const off = at - Math.round(at);
    jacket(dab, u * around + Math.round(at) * 0.11, off * 0.008, 271);
    dab.height = winding(along, u);
    const between = step(0.3, 0.5, Math.abs(off));
    over(dab, DIRT, between * 0.8);
    dab.open = 1 - 0.8 * between;
    // Blood from the hand soaked into the gaps.
    over(dab, OLD_BLOOD, step(0.3, 0.62, Math.abs(off) + 0.5 * noise(u * 9, v * 7, 273) - 0.1) * 0.7);
  });
  sheet.emboss(wound, whole(wound, [around, SHOWN]));
  sheet.plain(loose, (u, v, dab) => {
    jacket(dab, v * 0.055, u * 0.019, 275);
    over(dab, OLD_BLOOD, step(0.55, 0.7, rough(v * 6, u * 3, 277, 3)) * 0.7);
  });
  return sheet;
}

/** Seen from above, with its sides folded out around it. Nobody painted it, and somebody took a spanner to it. */
function paintBolt(): Sheet {
  const sheet = new Sheet(PARTS.bolt);
  sheet.plain(PARTS.bolt, (u, v, dab) => {
    const [x, y] = [2 * u - 1, 2 * v - 1];
    const far = Math.hypot(x, y);
    base(dab, IRON);
    times(dab, 0.7 + 0.5 * noise(x * 5 + y * 3, y * 9, 281));
    dab.rough = 0.4;
    const rust = step(0.42, 0.66, rough(x * 4 + 7, y * 4, 283, 3) + 0.34 * peak(far, 0.64, 0.1) + 0.12 * step(0.6, 0.7, far));
    over(dab, RUST, 0.8 * rust);
    over(dab, DARK_RUST, 0.85 * Math.max(peak(far, 0.63, 0.05), rust * noise(x * 9, y * 9, 285)));
    dab.rough += 0.35 * rust;
    over(dab, SHINE, 0.7 * peak(far, 0.4, 0.035) * step(0.35, 0.6, noise(Math.atan2(y, x) * 2, 3, 287)));
  });
  return sheet;
}

export default {
  files: ["blade.ts", "body.ts"],
  shapes: { arm: { shape: arm, ...ARM_BOX, cell: 0.0019, triangles: 900 } },
  patches: ({ shapes }) => [blade(), armPatch(inWorld(shapes["arm"]!)), bolts(), ...grip(), tail()],
  paint: { outside: paintSteel(true), inside: paintSteel(false), arm: ({ shapes }) => paintArms(shapes["arm"]!), cable: paintCable, bolt: paintBolt },
} satisfies Module;
