import { bloodSheet } from "./blood";
import { chippings, peeling, ruinSheet, stained } from "./decay";
import { brightness, hexToLinear, type Rgb } from "./image";
import { rough as bumpy, step } from "./noise";
import { signPage } from "./signs/page";
import { evened, grader, newTexel, randomFrom, readMask, readScan, SIZE, Surface, type Texel } from "./surface";

/** One texture of the building. All of them are kept in one stack, in the order of this list. */
export interface Layer {
  name: string;
  /** Width and height of the texture in the real world. */
  metres: readonly [w: number, h: number];
  /** Tiles in a row and in a column. The game shuffles whole tiles, so that floors never repeat. */
  tiles?: readonly [across: number, down: number];
  /** Shown in the colours that it was drawn in, instead of being brought to the colour of a finish. */
  drawn?: boolean;
  make: () => Promise<Surface>;
}

/** A part of a scan without joints: its middle, and how far a tile may be moved around in it. */
type Piece = readonly [x: number, y: number, slackX?: number, slackY?: number];

interface Tiling {
  tiles: readonly [across: number, down: number];
  /** Of one tile, in metres. */
  size: readonly [w: number, h: number];
  scan: Surface;
  scanSize: number;
  pieces: readonly Piece[];
  /** For scans whose tiles lie at an angle. */
  angle?: number;
  /** Below 1 shows the scan slightly larger than life, to fit a tile into a small piece. */
  zoom?: number;
  finish: (texel: Texel) => void;
  joint: { width: number; color: string; rough: number };
  /** Width of the rounded edge of a tile, and how steep it is. */
  edge?: { width: number; slope: number };
  /** How much whole tiles differ in brightness. */
  tone?: number;
  /** Dirt that spread from the joints, from 0 to 1. */
  grime?: number;
  relief: number;
  seed: number;
}

/** What dirt takes away of red, green and blue. */
const DIRT = [0.62, 0.7, 0.82];

function tiled(options: Tiling): Surface {
  const { tiles, size, scan, scanSize, pieces, angle = 0, zoom = 1, finish, joint, edge, tone = 0.03, grime = 0, relief } = options;
  const random = randomFrom(options.seed);
  const square = size[0] === size[1];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const looks = Array.from({ length: tiles[0] * tiles[1] }, (_, i) => {
    const [x, y, slackX = 0, slackY = 0] = pieces[(i * 7 + Math.floor(random() * pieces.length)) % pieces.length]!;
    return {
      x: x + (random() * 2 - 1) * slackX,
      y: y + (random() * 2 - 1) * slackY,
      turn: square ? Math.floor(random() * 4) : Math.floor(random() * 2) * 2,
      flip: random() < 0.5 ? -1 : 1,
      tone: 1 + (random() * 2 - 1) * tone,
    };
  });
  const jointColor = hexToLinear(joint.color);
  const spread = ((size[0] * tiles[0]) / scanSize) * zoom;
  const slope: [number, number] = [0, 0];

  return Surface.paint((u, v, texel) => {
    const column = Math.floor(u * tiles[0]);
    const row = Math.floor(v * tiles[1]);
    const look = looks[row * tiles[0] + column]!;
    // Position on the tile, from its middle.
    const x = (u * tiles[0] - column - 0.5) * size[0];
    const y = (v * tiles[1] - row - 0.5) * size[1];
    const rim = Math.min(size[0] / 2 - Math.abs(x), size[1] / 2 - Math.abs(y));

    // Turned and mirrored like a tile that a worker picks up any way round.
    const c = [1, 0, -1, 0][look.turn]!;
    const s = [0, 1, 0, -1][look.turn]!;
    const a = (x * c - y * s) * look.flip;
    const b = x * s + y * c;
    const sx = (a * cos - b * sin) * zoom + look.x;
    const sy = (a * sin + b * cos) * zoom + look.y;
    scan.sample(sx / scanSize, sy / scanSize, texel, spread);
    const p = texel[3]! * cos + texel[4]! * sin;
    const q = -texel[3]! * sin + texel[4]! * cos;
    slope[0] = (p * look.flip * c + q * s) * relief;
    slope[1] = (-p * look.flip * s + q * c) * relief;
    finish(texel);
    for (let k = 0; k < 3; k++) texel[k] = texel[k]! * look.tone;
    if (grime > 0) {
      // Every tile lets it in at other places.
      const reach = 0.012 + 0.06 * bumpy(x * 9 + column * 3.7, y * 9 + row * 5.3, options.seed, 2) ** 2;
      const dirt = grime * step(reach, 0, rim - joint.width / 2) * (0.35 + 0.65 * bumpy(x * 60 + column, y * 60 + row, options.seed + 1, 2));
      DIRT.forEach((share, k) => (texel[k] = texel[k]! * (1 - dirt * share)));
      texel[5] = texel[5]! + dirt * 0.3;
    }

    if (edge && rim < joint.width / 2 + edge.width) {
      const fall = (1 - Math.max(0, rim - joint.width / 2) / edge.width) * edge.slope;
      const sideways = size[0] / 2 - Math.abs(x) < size[1] / 2 - Math.abs(y);
      if (sideways) slope[0] += Math.sign(x) * fall;
      else slope[1] += Math.sign(y) * fall;
    }
    const pixel = (size[0] * tiles[0]) / SIZE;
    const covered = Math.min(1, Math.max(0, (joint.width / 2 - rim) / pixel + 0.5));
    if (covered > 0) {
      const grit = 0.8 + 0.4 * brightness(texel[0]!, texel[1]!, texel[2]!);
      for (let k = 0; k < 3; k++) texel[k] = texel[k]! + (jointColor[k]! * grit - texel[k]!) * covered;
      texel[5] = texel[5]! + (joint.rough - texel[5]!) * covered;
      slope[0] *= 1 - covered;
      slope[1] *= 1 - covered;
      texel[6] = texel[6]! * (1 - covered * 0.25);
    }
    texel[3] = slope[0];
    texel[4] = slope[1];
  });
}

/** A piece of a scan made to repeat without a visible edge, by fading its borders together. */
function seamless(scan: Surface, [x, y, w, h]: readonly [number, number, number, number], repeat = 1): Surface {
  const fade = 0.18;
  const parts = [newTexel(), newTexel(), newTexel(), newTexel()] as const;
  const spread = Math.max(w, h) * repeat;
  return Surface.paint((u, v, texel) => {
    const s = (u * repeat) % 1;
    const t = (v * repeat) % 1;
    // Near the left and top border the picture fades into what lies past its right and bottom.
    const a = s < fade ? 0.5 + (s / fade) * 0.5 : s > 1 - fade ? 0.5 + ((1 - s) / fade) * 0.5 : 1;
    const b = t < fade ? 0.5 + (t / fade) * 0.5 : t > 1 - fade ? 0.5 + ((1 - t) / fade) * 0.5 : 1;
    const otherS = s < 0.5 ? s + 1 : s - 1;
    const otherT = t < 0.5 ? t + 1 : t - 1;
    const inner = (value: number) => fade / 2 + value * (1 - fade);
    const read = (cs: number, ct: number, out: Texel) => scan.sample(x + inner(cs) * w, y + inner(ct) * h, out, spread);
    read(s, t, parts[0]);
    if (a < 1) read(otherS, t, parts[1]);
    if (b < 1) read(s, otherT, parts[2]);
    if (a < 1 && b < 1) read(otherS, otherT, parts[3]);
    for (let k = 0; k < texel.length; k++) {
      texel[k] =
        parts[0][k]! * a * b +
        (a < 1 ? parts[1][k]! * (1 - a) * b : 0) +
        (b < 1 ? parts[2][k]! * a * (1 - b) : 0) +
        (a < 1 && b < 1 ? parts[3][k]! * (1 - a) * (1 - b) : 0);
    }
  });
}

interface Plain {
  to: string;
  contrast?: number;
  saturation?: number;
  relief?: number;
  /** Average roughness of the result, and how much of the scan's variation is kept. */
  rough: number;
  roughRange?: number;
  /** How many times the scan fits across the texture. */
  repeat?: number;
}

/** A scan that already repeats, with its colour, relief and gloss brought to what the building has. */
async function plain(id: string, options: Plain): Promise<Surface> {
  const scan = await readScan(id);
  const { repeat = 1 } = options;
  const finish = finisher(scan, options);
  return Surface.paint((u, v, texel) => {
    scan.sample(u * repeat, v * repeat, texel, repeat);
    finish(texel);
  });
}

function finisher(scan: Surface, { to, contrast = 1, saturation = 1, relief = 1, rough, roughRange = 1 }: Plain) {
  const grade = grader(scan.mean(), { to: hexToLinear(to), contrast, saturation });
  const middle = scan.average(5);
  return (texel: Texel) => {
    grade(texel);
    texel[3] = texel[3]! * relief;
    texel[4] = texel[4]! * relief;
    texel[5] = Math.min(1, Math.max(0.06, rough + (texel[5]! - middle) * roughRange));
  };
}

/** Granite without any joint. */
const plainGranite = async () => seamless(await readScan("granite_tile_03"), [0.02, 0.05, 0.29, 0.29]);
/** Width of that piece in metres. The grain of this building's granite is finer than that of the scan. */
const GRANITE_SIZE = 0.522 / 1.7;
/** Middles of the diamonds in `interior_tiles`. */
const DIAMONDS: Piece[] = Array.from({ length: 36 }, (_, i) => [i % 6, Math.floor(i / 6)] as const)
  .filter(([a, b]) => (a + b) % 2 === 1)
  .map(([a, b]): Piece => [a * 0.31667, b * 0.31667]);

interface Granite {
  to: string;
  contrast: number;
  saturation: number;
  rough: number;
  size?: readonly [w: number, h: number];
  seed: number;
}

async function granite({ to, contrast, saturation, rough, size = [0.6, 0.6], seed }: Granite) {
  const scan = evened(await plainGranite(), 0.7);
  const finish = finisher(scan, { to, contrast, saturation, rough, roughRange: 0.18 });
  const tiles = [Math.round(1.8 / size[0]), Math.round(1.8 / size[1])] as const;
  return tiled({
    tiles, size, scan, scanSize: GRANITE_SIZE, pieces: [[0, 0, GRANITE_SIZE / 2, GRANITE_SIZE / 2]], finish, seed,
    joint: { width: 0.003, color: "#4b4540", rough: 0.75 },
    edge: { width: 0.002, slope: 0.25 },
    tone: 0.07, grime: 0.4, relief: 0.06,
  });
}

async function ceramic(options: { size: number; count: number; to: string; contrast: number; rough: number; joint: number; jointColor: string; edge: number; tone: number; grime: number; seed: number }) {
  const scan = await readScan("interior_tiles");
  const speckle = await plainGranite();
  const speck = newTexel();
  const middle = speckle.mean();
  const finish = finisher(scan, { to: options.to, contrast: options.contrast, saturation: 0.45, rough: options.rough, roughRange: 0.25 });
  const surface = tiled({
    tiles: [options.count, options.count], size: [options.size, options.size],
    scan, scanSize: 1.9, pieces: DIAMONDS, angle: Math.PI / 4, zoom: Math.min(1, 0.42 / options.size), finish,
    joint: { width: options.joint, color: options.jointColor, rough: 0.85 },
    edge: { width: options.edge, slope: 0.3 },
    tone: options.tone, grime: options.grime, relief: 0.12, seed: options.seed,
  });
  // Fine speckles in the clay, which the scan's glaze hides.
  const span = options.size * options.count;
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i += 7) {
      speckle.sample(((x / SIZE) * span) / 0.4, ((y / SIZE) * span) / 0.4, speck, span / 0.4);
      const amount = 1 + (brightness(speck[0]!, speck[1]!, speck[2]!) / brightness(...middle) - 1) * 0.09;
      for (let k = 0; k < 3; k++) surface.data[i + k] = surface.data[i + k]! * amount;
    }
  }
  return surface;
}

/** Suspended ceiling: mineral fibre panels with holes and cracks, in a white steel grid. */
async function ceilingPanels(): Promise<Surface> {
  const scan = await readScan("white_plaster_02");
  const finish = finisher(scan, { to: "#dfe0dd", contrast: 0.05, saturation: 0.3, relief: 0.5, rough: 0.92, roughRange: 0.2 });
  const random = randomFrom(71);
  const holes = new Float32Array(SIZE * SIZE);
  const pixel = 1.8 / SIZE;
  const dent = (x: number, y: number, radius: number, depth: number) => {
    const reach = Math.ceil(radius / pixel) + 1;
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const px = (((Math.round(x / pixel) + i) % SIZE) + SIZE) % SIZE;
        const py = (((Math.round(y / pixel) + j) % SIZE) + SIZE) % SIZE;
        const amount = Math.min(1, Math.max(0, (radius - Math.hypot(i, j) * pixel) / pixel + 0.5)) * depth;
        holes[py * SIZE + px] = Math.max(holes[py * SIZE + px]!, amount);
      }
    }
  };
  for (let i = 0; i < 9 * 420; i++) dent(random() * 1.8, random() * 1.8, 0.0008 + random() ** 2 * 0.0022, 0.35 + random() * 0.5);
  for (let i = 0; i < 9 * 46; i++) {
    let x = random() * 1.8;
    let y = random() * 1.8;
    let way = random() * Math.PI;
    for (let step = 0; step < 6 + random() * 16; step++) {
      dent(x, y, 0.0012 + random() * 0.001, 0.75);
      way += (random() - 0.5) * 0.9;
      x += Math.cos(way) * 0.0022;
      y += Math.sin(way) * 0.0022;
    }
  }
  const tones = Array.from({ length: 9 }, () => 1 - random() * 0.05);
  return Surface.paint((u, v, texel) => {
    scan.sample(u * 1.8, v * 1.8, texel, 1.8);
    finish(texel);
    // The hollows of the plaster are not those of the panels.
    texel[6] = 1;
    const at = Math.floor(v * SIZE) * SIZE + Math.floor(u * SIZE);
    const hole = holes[at]!;
    const right = holes[Math.floor(v * SIZE) * SIZE + ((Math.floor(u * SIZE) + 1) % SIZE)]!;
    const below = holes[((Math.floor(v * SIZE) + 1) % SIZE) * SIZE + Math.floor(u * SIZE)]!;
    texel[3] = texel[3]! + (right - hole) * 0.5;
    texel[4] = texel[4]! + (below - hole) * 0.5;
    texel[6] = texel[6]! * (1 - hole * 0.55);
    const x = (((u * 3) % 1) - 0.5) * 0.6;
    const y = (((v * 3) % 1) - 0.5) * 0.6;
    const tone = tones[Math.floor(v * 3) * 3 + Math.floor(u * 3)]!;
    for (let k = 0; k < 3; k++) texel[k] = texel[k]! * tone;
    const rim = 0.3 - Math.max(Math.abs(x), Math.abs(y));
    if (rim < 0.012) {
      const steel = hexToLinear("#e4e5e4");
      for (let k = 0; k < 3; k++) texel[k] = steel[k]!;
      texel[3] = texel[4] = 0;
      texel[5] = 0.42;
      texel[6] = 1;
    } else if (rim < 0.022) {
      // The panel lies in the grid, so its border is in shade.
      texel[6] = texel[6]! * (0.45 + ((rim - 0.012) / 0.01) * 0.55);
    }
  });
}

/** What covers the cables in the floor of a computer room: bars in a square grid over a channel that nobody has cleaned. */
async function gratings(): Promise<Surface> {
  const dust = await readScan("white_plaster_02");
  const cells = 12;
  const pitch = 0.72 / cells;
  const [bar, hole] = [hexToLinear("#b8b09a"), hexToLinear("#1b1a16")];
  const grain = newTexel();
  return Surface.paint((u, v, texel) => {
    dust.sample(u, v, grain);
    const grit = 0.72 + 0.4 * brightness(grain[0]!, grain[1]!, grain[2]!);
    // From the middle of the nearest bar on either axis.
    const [x, y] = [u, v].map((at) => (((at * cells + 0.5) % 1) - 0.5) * pitch) as [number, number];
    const [near, far] = [0.0042, 0.0062];
    const across = Math.min(Math.abs(x), Math.abs(y));
    const top = 1 - step(near, far, across);
    for (let k = 0; k < 3; k++) texel[k] = (hole[k]! + (bar[k]! - hole[k]!) * top) * grit;
    if (across > near && across < far + 0.001) {
      if (Math.abs(x) < Math.abs(y)) texel[3] = Math.sign(x) * 0.8;
      else texel[4] = Math.sign(y) * 0.8;
    }
    texel[5] = 0.62 + 0.3 * (1 - top);
    texel[6] = 0.45 + 0.55 * top;
  });
}

/** Sloping paving in rows that lean left and right in turn. */
async function chevronPaving(): Promise<Surface> {
  const scan = await plainGranite();
  const finish = finisher(scan, { to: "#c3b8a2", contrast: 0.45, saturation: 0.7, rough: 0.62, roughRange: 0.3, relief: 0.5 });
  const random = randomFrom(19);
  const tones = Array.from({ length: 64 }, () => 1 + (random() - 0.5) * 0.24);
  const offsets = Array.from({ length: 64 }, () => random());
  const joint = hexToLinear("#5d564c");
  const span = 1.2;
  const columnWidth = 0.3;
  const course = 0.1;
  return Surface.paint((u, v, texel) => {
    const x = u * span;
    const y = v * span;
    const column = Math.floor(x / columnWidth);
    const across = x - column * columnWidth;
    const lean = column % 2 === 0 ? across : columnWidth - across;
    const along = (y + lean) / course;
    const rows = Math.round(span / course);
    const row = ((Math.floor(along) % rows) + rows) % rows;
    const id = (row * 5 + column * 11) % 64;
    scan.sample(x / 0.6 + offsets[id]!, y / 0.6 + offsets[(id + 7) % 64]!, texel, 2);
    finish(texel);
    for (let k = 0; k < 3; k++) texel[k] = texel[k]! * tones[id]!;
    const inCourse = (along - Math.floor(along)) * course * Math.SQRT1_2;
    const rim = Math.min(inCourse, course * Math.SQRT1_2 - inCourse, across, columnWidth - across);
    if (rim < 0.0025) {
      for (let k = 0; k < 3; k++) texel[k] = joint[k]!;
      texel[3] = texel[4] = 0;
      texel[5] = 0.9;
    }
  });
}

/** Upright boards with a groove between them, each cut from another part of the veneer. */
async function boards(id: string, scanSize: number, to: string, width: number, count: number, seed: number): Promise<Surface> {
  const scan = await readScan(id);
  const finish = finisher(scan, { to, contrast: 0.75, saturation: 0.8, rough: 0.42, roughRange: 0.5, relief: 0.7 });
  const random = randomFrom(seed);
  const looks = Array.from({ length: count }, () => ({ x: random(), y: random(), tone: 1 + (random() - 0.5) * 0.18 }));
  const span = width * count;
  return Surface.paint((u, v, texel) => {
    const board = Math.floor(u * count);
    const look = looks[board]!;
    const x = (u * count - board) * width;
    scan.sample(look.x + x / scanSize, look.y + (v * Math.round(span / scanSize || 1)) , texel, span / scanSize);
    finish(texel);
    const rim = Math.min(x, width - x);
    const groove = Math.max(0, 1 - rim / 0.004);
    for (let k = 0; k < 3; k++) texel[k] = texel[k]! * look.tone;
    if (groove > 0) {
      texel[3] = texel[3]! + (x < width / 2 ? -1 : 1) * 0.9 * groove;
      texel[6] = texel[6]! * (1 - 0.75 * groove);
      texel[5] = 0.6;
    }
  });
}

/** Brushed stainless steel, with the smears of people who touched it. */
async function brushedSteel(): Promise<Surface> {
  const smears = await readMask("Smear002/Roughness.jpg");
  const random = randomFrom(5);
  const lines = Array.from({ length: 5 }, () => Float32Array.from({ length: SIZE }, () => random()));
  const smear = newTexel();
  const line = (set: number, v: number) => lines[set]![Math.floor(v * SIZE) % SIZE]!;
  return Surface.paint((u, v, texel) => {
    // Each brush stroke fades in and out along its length.
    const wave = 0.5 + 0.5 * Math.sin((u + line(3, v)) * Math.PI * 2);
    const other = 0.5 + 0.5 * Math.sin((u * 2 + line(4, v)) * Math.PI * 2);
    const stroke = line(0, v) * wave + line(1, v) * (1 - wave) * 0.8 + line(2, v) * other * 0.5;
    smears.sample(u, v, smear);
    const tone = 0.9 + stroke * 0.12;
    texel[0] = 0.47 * tone;
    texel[1] = 0.49 * tone;
    texel[2] = 0.51 * tone;
    texel[4] = (stroke - 0.8) * 0.016;
    texel[5] = 0.3 + stroke * 0.05 + smear[0]! * 0.14;
  });
}

/** Moulded plastic: a fine grain that only shows in the shine, and years of light scratches. */
async function plastic(): Promise<Surface> {
  const grain = await readScan("leather_white");
  const scratches = await readMask("SurfaceImperfections013/Opacity.jpg");
  const scratch = newTexel();
  return Surface.paint((u, v, texel) => {
    grain.sample(u * 2, v * 2, texel, 2);
    scratches.sample(u, v, scratch);
    texel.fill(0.62 + scratch[0]! * 0.06, 0, 3);
    texel[3] = texel[3]! * 0.22;
    texel[4] = texel[4]! * 0.22;
    texel[5] = 0.46 + scratch[0]! * 0.35;
    texel[6] = 1;
  });
}

/** Painted walls: the unevenness of a real wall below, and the pattern of a paint roller on top. */
async function paint(): Promise<Surface> {
  const wall = evened(await readScan("painted_plaster_wall"), 0.92);
  const roller = await readScan("leather_white");
  const finish = finisher(wall, { to: "#dcdcda", contrast: 0.3, saturation: 0.15, relief: 0.4, rough: 0.6, roughRange: 0.35 });
  const bumps = newTexel();
  return Surface.paint((u, v, texel) => {
    wall.sample(u, v, texel);
    finish(texel);
    roller.sample(u * 5, v * 5, bumps, 2);
    texel[3] = texel[3]! + bumps[3]! * 0.35;
    texel[4] = texel[4]! + bumps[4]! * 0.35;
  });
}

/**
 * Not a material but four kinds of wear, which the game lays over all the others: blotches in
 * the red channel, drips in the green, dirt in the blue and smears in the alpha.
 */
async function wear(): Promise<Surface> {
  const blotches = await readScan("white_plaster_02");
  const drips = await readMask("SurfaceImperfections009/Opacity.jpg");
  const dirt = await readMask("SurfaceImperfections017/Opacity.jpg");
  const smears = await readMask("Smear002/Roughness.jpg");
  const scratches = await readMask("SurfaceImperfections013/Opacity.jpg");
  const spots = await readMask("SurfaceImperfections012/Opacity.jpg");
  const middle = brightness(...blotches.mean());
  const out = newTexel();
  return Surface.paint((u, v, texel) => {
    blotches.sample(u, v, out);
    texel[0] = Math.min(1, Math.max(0, 0.5 + (1 - brightness(out[0]!, out[1]!, out[2]!) / middle) * 1.6));
    texel[1] = drips.sample(u, v, out)[0]!;
    texel[2] = Math.min(1, dirt.sample(u, v, out)[0]! * 1.4);
    texel[5] = smears.sample(u, v, out)[0]!;
    // The slope file of this layer holds scratches and water spots instead.
    texel[3] = scratches.sample(u, v, out)[0]! * 2 - 1;
    texel[4] = spots.sample(u, v, out)[0]! * 2 - 1;
  });
}

const square = (metres: number) => [metres, metres] as const;

export const LAYERS: readonly Layer[] = [
  { name: "wear", metres: square(2), make: wear },
  { name: "granite", metres: square(1.8), tiles: [3, 3], make: () => granite({ to: "#968c82", contrast: 0.95, saturation: 0.55, rough: 0.2, seed: 11 }) },
  { name: "blackGranite", metres: square(1.8), tiles: [3, 3], make: () => granite({ to: "#2c2c2e", contrast: 0.8, saturation: 0.15, rough: 0.16, seed: 12 }) },
  { name: "cladding", metres: square(1.8), tiles: [3, 2], make: () => granite({ to: "#8b8b89", contrast: 0.9, saturation: 0.15, rough: 0.34, size: [0.6, 0.9], seed: 13 }) },
  {
    name: "tile", metres: square(1.6), tiles: [4, 4],
    make: () => ceramic({ size: 0.4, count: 4, to: "#d6d4cf", contrast: 0.8, rough: 0.34, joint: 0.005, jointColor: "#4b463d", edge: 0.004, tone: 0.07, grime: 0.55, seed: 21 }),
  },
  {
    name: "wallTile", metres: square(1.2), tiles: [6, 6],
    make: () => ceramic({ size: 0.2, count: 6, to: "#d3d5cf", contrast: 0.5, rough: 0.24, joint: 0.004, jointColor: "#453f34", edge: 0.005, tone: 0.09, grime: 0.95, seed: 22 }),
  },
  {
    name: "stone", metres: square(1.2), tiles: [2, 4],
    make: async () => {
      const scan = await readScan("marble_01");
      return tiled({
        tiles: [2, 4], size: [0.6, 0.3], scan, scanSize: 1.5, seed: 31, zoom: 0.82, relief: 0.35, tone: 0.03,
        pieces: [[1.27, 0.155], [0.735, 0.488 - 0.33], [1.13, 0.845]],
        finish: finisher(scan, { to: "#d8d3c9", contrast: 0.7, saturation: 0.35, rough: 0.5, roughRange: 0.5 }),
        joint: { width: 0.002, color: "#8d877c", rough: 0.8 },
      });
    },
  },
  { name: "chevron", metres: square(1.2), make: chevronPaving },
  { name: "concrete", metres: square(2.71), make: () => plain("concrete_wall_008", { to: "#9b9a96", contrast: 0.9, saturation: 0.3, relief: 0.9, rough: 0.82, roughRange: 0.6 }) },
  { name: "screed", metres: square(2.5), make: () => plain("brushed_concrete", { to: "#8b8b88", contrast: 0.8, saturation: 0.35, relief: 0.8, rough: 0.72, roughRange: 0.8 }) },
  { name: "paint", metres: square(2), make: paint },
  { name: "ceilingPanel", metres: square(1.8), tiles: [3, 3], make: ceilingPanels },
  { name: "plank", metres: square(2.08), make: () => plain("laminate_floor_03", { to: "#b9b4ac", contrast: 0.85, saturation: 0.45, relief: 0.8, rough: 0.4, roughRange: 0.6 }) },
  { name: "wainscot", metres: square(1.92), make: () => boards("rosewood_veneer1", 2.43, "#86553b", 0.12, 16, 41) },
  { name: "veneer", metres: square(1.83), make: () => plain("oak_veneer_01", { to: "#c49f73", contrast: 0.9, relief: 0.8, rough: 0.45, roughRange: 0.6 }) },
  { name: "walnut", metres: square(1), make: () => plain("walnut_veneer_02", { to: "#6d4a37", contrast: 1.1, relief: 0.8, rough: 0.4, roughRange: 0.6 }) },
  {
    name: "paintedMetal", metres: square(1),
    make: async () => {
      const scan = evened(await readScan("blue_metal_plate"), 0.95, 24);
      const finish = finisher(scan, { to: "#cacbcb", contrast: 0.1, saturation: 0.1, relief: 0.25, rough: 0.4, roughRange: 0.35 });
      const surface = seamless(scan, [0.33, 0.12, 0.4, 0.4]);
      for (let i = 0; i < surface.data.length; i += 7) finish(surface.data.subarray(i, i + 7));
      return surface;
    },
  },
  { name: "steel", metres: square(1), make: brushedSteel },
  { name: "plastic", metres: square(0.6), make: plastic },
  { name: "linen", metres: square(0.54), make: () => plain("rough_linen", { to: "#b4b5b7", contrast: 1, saturation: 0.15, rough: 0.9, roughRange: 0.4, repeat: 2 }) },
  { name: "leather", metres: square(0.6), make: () => plain("leather_white", { to: "#b2b0ab", contrast: 1.1, saturation: 0.3, relief: 1.3, rough: 0.42, roughRange: 0.8, repeat: 2 }) },
  { name: "velvet", metres: square(0.56), make: () => plain("velour_velvet", { to: "#b0a9aa", contrast: 1, saturation: 0.1, rough: 0.95, roughRange: 0.2, repeat: 2 }) },
  { name: "rubber", metres: square(2), make: () => plain("rubber_tiles", { to: "#2a2b2d", contrast: 0.9, saturation: 0.3, rough: 0.7, roughRange: 0.8 }) },
  { name: "grating", metres: square(0.72), make: gratings },
  { name: "poplin", metres: square(0.58), make: () => plain("stretch_poplin", { to: "#e4e6e8", contrast: 1, saturation: 0.05, rough: 0.85, roughRange: 0.4, repeat: 2 }) },
  { name: "twill", metres: square(0.54), make: () => plain("denim_fabric_05", { to: "#8b8c90", contrast: 1, saturation: 0.1, rough: 0.85, roughRange: 0.4, repeat: 2 }) },
  { name: "grass", metres: square(2), make: () => plain("leafy_grass", { to: "#4f5a34", contrast: 0.9, saturation: 0.8, rough: 0.95 }) },
  { name: "asphalt", metres: square(3), make: () => plain("asphalt_02", { to: "#525252", contrast: 0.7, saturation: 0, rough: 0.88 }) },
  { name: "bark", metres: square(1), make: () => plain("bark_brown_02", { to: "#5d5044", contrast: 0.9, saturation: 0.5, rough: 0.95 }) },
  // Stains and what is written with them. `blood-sheet.ts` in the web app says where each of them lies.
  { name: "blood1", metres: square(1), drawn: true, make: async () => bloodSheet("blood1") },
  { name: "blood2", metres: square(1), drawn: true, make: async () => bloodSheet("blood2") },
  { name: "blood3", metres: square(1), drawn: true, make: async () => bloodSheet("blood3") },
  // What the years did, which the game lays over everything.
  { name: "peel", metres: square(1.8), drawn: true, make: peeling },
  { name: "mould", metres: square(3), drawn: true, make: () => stained("concrete_wall_003", 0.8, 1.25) },
  { name: "moss", metres: square(1.8), drawn: true, make: () => stained("worn_mossy_plasterwall", 0.85, 1.5) },
  { name: "chips", metres: square(2), drawn: true, make: chippings },
  { name: "ruin1", metres: square(1), drawn: true, make: () => ruinSheet("ruin1") },
  { name: "ruin2", metres: square(1), drawn: true, make: () => ruinSheet("ruin2") },
  // Everything printed, painted or shown on a screen. `signs.json` in the web app says where each of them lies.
  { name: "signs1", metres: square(1), drawn: true, make: () => signPage(0) },
  { name: "signs2", metres: square(1), drawn: true, make: () => signPage(1) },
  { name: "signs3", metres: square(1), drawn: true, make: () => signPage(2) },
  { name: "signs4", metres: square(1), drawn: true, make: () => signPage(3) },
  { name: "signs5", metres: square(1), drawn: true, make: () => signPage(4) },
];

export type { Rgb };
