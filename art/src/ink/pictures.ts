// Every picture of the HUD in a frame: how a model stands for it and where the lamp is, and what is painted behind and over it.
import type { Item } from "@night-shift/shared";
import { BLOOD, type Color, css, type Ink, PAPER } from "./plate";
import { fill, hair, type Point, random, stroke } from "./strokes";

/** Metres to the right for somebody in front of the model, up, and forward. */
type Place = readonly [aside: number, up: number, ahead: number];

export interface Pose {
  model: "student" | "night-shift" | Item;
  /** What the studio lets it do, and for how many seconds. */
  state: Record<string, number>;
  camera: Place;
  to: Place;
  /** Of the lens, in degrees. */
  wide: number;
  lamp: Place;
  /** Without its own hair. */
  bald?: boolean;
}

export type Paint = (brush: CanvasRenderingContext2D) => void;
export interface Picture {
  pose: Pose;
  ink: Ink;
  /** Part of the model, so it gets inked as well. */
  behind?: Paint;
  over?: Paint;
  /** Paint behind the frame, and in front of everything. */
  ground?: Paint;
  front?: Paint;
  /** How thick its frame is, and how large the picture that is saved. */
  heavy: number;
  size: number;
}

const [BLACK, WHITE] = ["#060606", "#f4f4f4"];
const student = (camera: Place, lamp: Place, more: Partial<Pose> = {}): Pose => ({ model: "student", state: { seconds: 2 }, camera, to: [0, 1.553, 0], wide: 18, lamp, ...more });
/** Like the second student, whose head goes with every hair and mask that is drawn on it. */
const second = { state: { seconds: 2, look: 1 } } satisfies Partial<Pose>;
const FACE: Ink = { line: 1.9, dark: 0.45, local: 0.5 };
const PORTRAIT = { heavy: 1, size: 384 } as const;
const SKILL = { heavy: 1.25, size: 288 } as const;

/** A slash of blood: many thin strokes that run dry on their way, and drops that flew ahead of it. */
const slash = (points: readonly Point[], wide: number, color: Color = BLOOD): Paint => (brush) => {
  for (let i = 0; i < 70; i++) {
    const r = (k: number) => random(i * 7 + k);
    const off = (r(0) + r(1) - 1) * wide * 0.62;
    const middle = 1 - Math.abs(off) / (wide * 0.62);
    const shade = 0.72 + 0.4 * r(2);
    stroke(brush, points.map(([x, y], k) => [x, y + off * (0.35 + (0.65 * k) / (points.length - 1))] as Point), 2 + 9 * middle * r(3), css([color[0] * shade, color[1] * shade, color[2] * shade]), 0.3 * r(4) * (1.3 - middle), 1 - 0.5 * r(5) * (1.25 - middle));
  }
  const [x, y] = points.at(-1)!;
  brush.fillStyle = css(color);
  for (let i = 0; i < 34; i++) {
    brush.beginPath();
    brush.arc(x + (random(i + 200) - 0.75) * 190, y + (random(i + 300) - 0.5) * wide * 1.9, 1 + 6 * random(i + 400) ** 4, 0, 7);
    brush.fill();
  }
};

/** Dark hair shines in lines, and light hair is drawn with dark ones. */
const DARK = { base: BLACK, line: WHITE } as const;
const LIGHT = { base: WHITE, line: BLACK } as const;
/** The same on the other side of a face that looks straight ahead. */
const mirrored = (points: readonly Point[], middle: number): Point[] => points.map(([x, y]) => [2 * middle - x, y]);

/** Long and straight, with a fringe over the brows. */
const long = {
  behind: ((brush) => {
    const left: Point[] = [[316, 124], [218, 176], [196, 300], [186, 430], [196, 600]];
    hair(brush, left, mirrored(left, 320), { ...LIGHT, count: 34, wide: 5, from: 0.35, seed: 3 });
  }) satisfies Paint,
  over: ((brush) => {
    const [outer, inner]: Point[][] = [[[318, 126], [226, 178], [204, 300], [196, 430], [204, 590]], [[320, 132], [256, 190], [244, 290], [250, 410], [240, 560]]];
    hair(brush, outer!, inner!, { ...LIGHT, count: 13, wide: 4.5, from: 0.05, loose: 14, seed: 5 });
    hair(brush, mirrored(inner!, 322), mirrored(outer!, 322), { ...LIGHT, count: 13, wide: 4.5, from: 0.05, loose: 14, seed: 8 });
    hair(brush, [[308, 122], [252, 160], [236, 256]], [[336, 122], [392, 160], [408, 256]], { ...LIGHT, count: 26, wide: 4.5, from: 0.15, loose: 12, seed: 11 });
  }) satisfies Paint,
};
/** The broken screen in place of a face, with the skull on it that looks out of the noise, and wet hair on both sides. */
const signal = {
  behind: ((brush) => {
    const left: Point[] = [[300, 112], [200, 180], [150, 330], [146, 580]];
    const right = mirrored(left, 322);
    hair(brush, left, [[320, 120], [262, 220], [236, 380], [240, 600]], { ...DARK, count: 6, wide: 4, from: 0.1, loose: 26, seed: 41 });
    hair(brush, [[324, 120], [384, 220], [410, 380], [400, 600]], right, { ...DARK, count: 6, wide: 4, from: 0.1, loose: 26, seed: 44 });
  }) satisfies Paint,
  over: ((brush) => {
    // Seen a little from the side, and nobody put it there with a spirit level.
    const panel: Point[] = [[238, 138], [330, 128], [410, 158], [406, 300], [396, 432], [304, 446], [228, 424], [232, 280]];
    fill(brush, panel, BLACK);
    fill(brush, [[214, 412], [300, 440], [352, 436], [400, 420], [420, 640], [190, 640]], BLACK);
    brush.save();
    brush.translate(319, 286);
    brush.rotate(0.07);
    const half: Point[] = [[0, -132], [44, -122], [72, -90], [79, -44], [71, -6], [64, 22], [50, 46], [46, 88], [34, 122], [0, 134]];
    fill(brush, [...half, ...mirrored(half, 0).reverse()], WHITE);
    for (const side of [-1, 1]) {
      const at = (points: readonly Point[]): Point[] => points.map(([x, y]) => [x * side, y]);
      // Deep sockets that hang down on the outside, with a spark left in them.
      fill(brush, at([[9, -20], [19, -37], [40, -44], [60, -34], [70, -10], [66, 14], [50, 26], [30, 18], [14, 2]]), BLACK);
      stroke(brush, at([[70, -84], [62, -64], [70, -48]]), 7, BLACK);
      stroke(brush, at([[64, 26], [45, 50], [40, 82], [34, 104]]), 10, BLACK);
      fill(brush, at([[33, -9], [37, -13], [41, -8], [37, -3]]), WHITE);
      fill(brush, at([[2, 14], [11, 36], [3, 40]]), BLACK);
    }
    // It screams without a sound.
    fill(brush, [[-20, 62], [0, 54], [20, 62], [25, 90], [16, 118], [0, 124], [-16, 118], [-25, 90]], BLACK);
    for (const x of [-12, -4, 4, 12]) stroke(brush, [[x, 58], [x, 64], [x, 71]], 5.5, WHITE);
    // Cracks in the glass.
    for (const crack of [[[52, -128], [30, -96], [34, -70], [6, -40]], [[30, -96], [-10, -104], [-40, -88], [-76, -96]], [[34, -70], [58, -62], [84, -70]]] as Point[][]) stroke(brush, crack, 5, BLACK);
    brush.restore();
    // Two lines of the picture are out of place.
    for (const [y, high, off] of [[214, 13, 13], [338, 9, -11]] as const) brush.drawImage(brush.canvas, 236, y, 168, high, 236 + off, y, 168, high);
    // The torn edge around the glass.
    panel.forEach((from, i) => {
      const to = panel[(i + 1) % panel.length]!;
      stroke(brush, [from, [(from[0] + to[0]) / 2 + 3 * (random(i) - 0.5), (from[1] + to[1]) / 2 + 3 * (random(i + 9) - 0.5)], to], 9, WHITE, -0.04, 1.04);
    });
    hair(brush, [[318, 92], [210, 154], [178, 300], [176, 440], [190, 610]], [[320, 104], [258, 138], [234, 262], [226, 400], [226, 590]], { ...DARK, count: 6, wide: 3.6, from: 0.04, loose: 22, seed: 5 });
    hair(brush, [[322, 104], [392, 142], [412, 270], [410, 410], [414, 590]], [[324, 92], [434, 158], [464, 300], [464, 440], [450, 610]], { ...DARK, count: 6, wide: 3.6, from: 0.04, loose: 22, seed: 8 });
  }) satisfies Paint,
};
/** Pulled back into a knot, with a strand that got loose. */
const knot: Paint = (brush) => {
  hair(brush, [[214, 214], [168, 190], [164, 130], [214, 104]], [[246, 188], [262, 150], [250, 112], [210, 108]], { ...DARK, count: 11, wide: 5, loose: 8, seed: 2 });
  hair(brush, [[214, 212], [176, 178], [184, 140], [218, 120]], [[240, 196], [240, 168], [232, 142], [216, 124]], { ...DARK, count: 9, wide: 5, loose: 6, seed: 9 });
  hair(brush, [[440, 206], [400, 146], [318, 124], [226, 172]], [[296, 292], [262, 268], [238, 236], [222, 192]], { ...DARK, count: 22, wide: 5.5, from: 0.02, loose: 6, seed: 4 });
  hair(brush, [[262, 268], [246, 300], [250, 344], [264, 384]], [[292, 250], [272, 262], [262, 320], [272, 372]], { ...DARK, count: 5, wide: 4, loose: 4, seed: 6 });
  for (const [i, wide] of [7, 5, 4].entries()) stroke(brush, [[424 - i * 7, 184], [398 - i * 9, 236], [380 - i * 4, 306], [392 - i * 8, 384 - i * 14]], wide, BLACK);
  stroke(brush, [[421, 190], [393, 240], [377, 306], [386, 366]], 2.4, WHITE);
};
/** A mask, and hair that nobody has combed for days. */
const masked: Paint = (brush) => {
  for (const line of [[[312, 324], [280, 306], [244, 282]], [[292, 372], [262, 352], [244, 326]]] as Point[][]) {
    stroke(brush, line, 9, BLACK);
    stroke(brush, line, 4.5, WHITE);
  }
  const mask: Point[] = [[308, 318], [352, 314], [398, 300], [432, 316], [438, 350], [430, 392], [404, 424], [366, 430], [318, 408], [290, 366]];
  fill(brush, mask.map(([x, y]) => [364 + (x - 364) * 1.05, 366 + (y - 366) * 1.06] as Point), BLACK);
  fill(brush, mask, WHITE);
  for (const fold of [[[306, 352], [366, 350], [434, 338]], [[312, 376], [370, 378], [430, 362]], [[330, 402], [374, 406], [420, 390]]] as Point[][]) stroke(brush, fold, 5, BLACK);
  hair(brush, [[348, 118], [236, 140], [212, 236], [226, 330]], [[352, 128], [290, 170], [262, 240], [258, 318]], { ...DARK, count: 13, wide: 5, from: 0.05, loose: 30, seed: 12 });
  hair(brush, [[330, 116], [268, 150], [268, 262]], [[366, 116], [456, 168], [452, 262]], { ...DARK, count: 22, wide: 5.5, from: 0.05, loose: 46, seed: 15 });
};
/** Round glasses in front of both eyes. */
const glasses = (...eyes: readonly [x: number, y: number, wide: number][]): Paint => (brush) => {
  const ring = (color: string, wide: number) => {
    brush.strokeStyle = color;
    brush.lineWidth = wide;
    for (const [x, y, w] of eyes) {
      brush.beginPath();
      brush.ellipse(x, y, w, 37, 0, 0, 7);
      brush.stroke();
    }
  };
  ring(WHITE, 15);
  ring(BLACK, 8);
  const [[ax, ay, aw], [bx, by, bw]] = eyes as [(typeof eyes)[0], (typeof eyes)[0]];
  stroke(brush, [[ax + aw, ay - 6], [(ax + aw + bx - bw) / 2, ay - 14], [bx - bw, by - 6]], 9, BLACK);
};

/** Cables that fly out of a hand, the last of them around the frame. */
const thrown = (hand: Point, ways: readonly (readonly [wide: number, ...points: Point[]])[]): Paint => (brush) => {
  for (const [wide, ...points] of ways) {
    const all = [hand, ...points];
    stroke(brush, all, wide + 11, css([12, 10, 11]));
    stroke(brush, all, wide, css(PAPER));
    // A plug at its end.
    const [[bx, by], [x, y]] = [all.at(-2)!, all.at(-1)!];
    brush.save();
    brush.translate(x, y);
    brush.rotate(Math.atan2(y - by, x - bx));
    for (const [color, by] of [[css([12, 10, 11]), 5], [css(BLOOD), 0]] as const) {
      brush.fillStyle = color;
      brush.fillRect(-10 - by, -wide * 0.75 - by, 30 + 2 * by, wide * 1.5 + 2 * by);
      brush.fillRect(18, -wide * 0.4 - by, 14 + by, wide * 0.8 + 2 * by);
    }
    brush.restore();
  }
};

export const PICTURES: Record<string, Picture> = {
  "night-shift": {
    pose: { model: "night-shift", state: { seconds: 2 }, camera: [-0.12, 1.5, 1.5], to: [0.03, 1.44, 0], wide: 23, lamp: [-1.5, 2.2, 1.6], bald: true },
    ink: { line: 2.6, dark: 0.38, local: 0.15, blue: 2.4 },
    ...signal,
    ...PORTRAIT,
  },
  // The five students. Everybody in a room has another face.
  "student-1": { pose: student([-0.8, 1.65, 1.5], [-1.6, 2.3, 1.2]), ink: FACE, ...PORTRAIT },
  "student-2": { pose: student([0.62, 1.63, 1.55], [1.8, 2.2, 1], second), ink: FACE, over: glasses([277, 283, 41], [360, 283, 39]), ...PORTRAIT },
  "student-3": { pose: student([0.55, 1.6, 1.6], [1.5, 2.4, 1.4], { ...second, bald: true }), ink: FACE, ...long, ...PORTRAIT },
  "student-4": { pose: student([-0.95, 1.65, 1.35], [-1, 2.3, 1.7], { ...second, bald: true }), ink: FACE, over: knot, ...PORTRAIT },
  "student-5": { pose: student([-0.4, 1.58, 1.65], [-1.9, 2, 0.9], { ...second, bald: true }), ink: FACE, over: masked, ...PORTRAIT },
  run: {
    pose: { model: "night-shift", state: { seconds: 3.1, speed: 5.5 }, camera: [1.9, 0.9, 1.9], to: [-0.05, 0.96, -0.05], wide: 44, lamp: [2.2, 2.6, 2] },
    ink: { line: 2.6, dark: 0.33, local: 0.35, blue: 2.4 },
    ground: slash([[560, 372], [420, 350], [240, 344], [80, 318]], 96),
    ...SKILL,
  },
  cables: {
    pose: { model: "night-shift", state: { seconds: 3, thrown: 0.3 }, camera: [-0.55, 1.35, 1.4], to: [0.14, 1.47, 0.1], wide: 47, lamp: [-1.4, 2.4, 1.8] },
    ink: { line: 2.6, dark: 0.36, local: 0.35, blue: 2.4 },
    front: thrown([498, 214], [
      [13, [420, 250], [300, 180], [120, 230]],
      [12, [470, 330], [350, 400], [190, 380]],
      [13, [560, 300], [520, 440], [390, 520]],
      [10, [560, 150], [610, 210], [596, 300]],
    ]),
    ...SKILL,
  },
  screen: {
    pose: { model: "night-shift", state: { seconds: 2, strike: 0.6 }, camera: [0.35, 1.1, 1.5], to: [-0.16, 1.1, 0], wide: 46, lamp: [1.8, 2.4, 1.6] },
    ink: { line: 2.6, dark: 0.36, local: 0.35, blue: 2.4 },
    ground: (brush) => fill(brush, [[232, 128], [566, 190], [506, 470], [186, 420]], css(BLOOD)),
    heavy: 1, size: 320,
  },
};
