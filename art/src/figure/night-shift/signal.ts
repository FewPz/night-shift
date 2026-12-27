// The picture on the broken screen, pixel by pixel: a face that is received badly. Rows slip sideways, get lost or drag
// their light behind them, and beside the face stands the same one at another moment. Whatever happens to the picture
// stays away from both eyes and the mouth, or nobody would see a face any more.
import { clamp, noise, step } from "../../noise";
import { type Moment, type Raster, seen } from "./face";

/** Large pixels, as those of an old console that is shown on a much newer screen. */
export const PIXELS = { columns: 91, rows: 111 } as const;

/** Forehead, nose and chin against the glass, with the head tilted, and further to the right how it turned away a moment later. */
const NOW: Moment = { yaw: 0.05, pitch: 0.09, roll: -0.09, at: [-0.0072, 0.0315, -0.002], size: 0.83, hand: true };
const LATER: Moment = { yaw: 0.34, pitch: -0.05, roll: 0.05, at: [0.046, 0.0285, -0.002], size: 0.85, hand: false };

/** Rows that have slipped: the first and the last one, by how many pixels, and how fast they find back. */
const SLIPPED = [[5, 6, 9, 0], [17, 18, -13, 0], [65, 110, 5, 0.03], [65, 67, 9, 0], [89, 90, 4, 0], [104, 106, 7, 0]] as const;
/** Rows that never arrived. What is left of the one above is shown again. */
const LOST = new Set([19, 68, 91, 108]);
/** Rows of the eyes, the nostrils and the mouth, which stay clean. */
const CALM = [[28, 46], [57, 62], [70, 101]] as const;
/** Columns whose wires are cut: where they are, from which row on, and what they show instead. */
const DEAD = [
  { column: 78, from: 34, color: [0.085, 0.23, 0.33] }, { column: 79, from: 34, color: [0.004, 0.006, 0.01] }, { column: 85, from: 41, color: [0.12, 0.026, 0.11] },
] as const;

/** The clock of the server. It stopped at that minute. */
const CLOCK = [
  "### ###    #  # #",
  "# #   # # ##  # #",
  "# # ###    #  ###",
  "# # #   #  #    #",
  "### ###   ###   #",
];
/** Below on the right, as on every computer, but above the skin that has grown onto the glass. */
const CLOCK_AT = { column: 60, row: 94 };

/** The brightest and the darkest that the screen gets are far apart, but it never gets white, and its black still shines. */
function tinted(light: number): [r: number, g: number, b: number] {
  const l = clamp(light);
  return [0.005 + 0.37 * l ** 1.9, 0.012 + 0.585 * l ** 1.42, 0.024 + 0.765 * l ** 1.14];
}

/** Looked at with twice as many pixels, so that edges are not jagged. */
function smooth(moment: Moment, wide: number, high: number, fall: number): Raster {
  const { columns, rows } = PIXELS;
  const { values } = seen(moment, wide, high, columns * 2, rows * 2, fall);
  return {
    columns, rows,
    values: Float32Array.from({ length: columns * rows }, (_, i) => {
      const at = Math.floor(i / columns) * 4 * columns + (i % columns) * 2;
      return (values[at]! + values[at + 1]! + values[at + 2 * columns]! + values[at + 2 * columns + 1]!) / 4;
    }),
  };
}
/** Between two pixels of a row. Beside the picture there is nothing. */
function read({ columns, values }: Raster, column: number, row: number): number {
  const left = Math.floor(column);
  const t = column - left;
  const one = (at: number) => (at < 0 || at >= columns ? 0 : values[row * columns + at]!);
  return one(left) * (1 - t) + one(left + 1) * t;
}

/** Colours of all pixels in linear light, three numbers each, row by row from the top. The glass is `wide` by `high` metres. */
export function received(wide: number, high: number): Float32Array {
  const { columns, rows } = PIXELS;
  const now = smooth(NOW, wide, high, 0.046);
  const later = seen(LATER, wide, high, columns, rows, 0.018);
  const colors = new Float32Array(columns * rows * 3);
  for (let row = 0; row < rows; row++) {
    let slip = (noise(row * 0.9, 3, 5) - 0.5) * 1.1 + (noise(row * 0.13, 7, 6) - 0.5) * 2;
    for (const [first, last, by, back] of SLIPPED) if (row >= first && row <= last) slip += by * Math.exp((first - row) * back);
    const lost = LOST.has(row);
    const from = lost ? row - 1 : row;
    // Light runs on to the right: beside what makes a face in a few rows only, and everywhere else nearly as far as the edge.
    const calm = CALM.some(([first, last]) => row >= first && row <= last);
    const drag = 0.5 + 0.47 * step(calm ? 0.78 : 0.22, calm ? 0.96 : 0.42, noise(row * 0.8, 17, 13));
    const dragged = calm ? 0.3 : 0.55;
    const gain = (0.82 + 0.18 * noise(row, 5, 23)) * (lost ? 0.35 : 1);
    let tail = 0;
    for (let column = 0; column < columns; column++) {
      // Only every other row of the later moment is bright, and only where the face itself ends.
      const aside = step(61, 73, column - slip) * (row % 2 ? 0.44 : 0.24);
      const light = Math.max(read(now, column - slip, from), read(later, column - slip * 0.4, from) * aside);
      tail = Math.max(light, tail * drag);
      const grain = (noise(column, row, 21) - 0.5) * 0.03;
      colors.set(tinted((light + (tail - light) * dragged) * gain + grain), (row * columns + column) * 3);
    }
  }
  for (const { column, from, color } of DEAD) for (let row = from; row < rows; row++) colors.set(color, (row * columns + column) * 3);
  // The digits stand on a dark field, or they would get lost in whatever is behind them.
  for (let j = -1; j <= CLOCK.length; j++) {
    for (let i = -1; i <= CLOCK[0]!.length; i++) {
      const at = ((CLOCK_AT.row + j) * columns + CLOCK_AT.column + i) * 3;
      if (CLOCK[j]?.[i] === "#") colors.set(tinted(0.46), at);
      else for (let k = at; k < at + 3; k++) colors[k]! *= 0.3;
    }
  }
  return colors;
}
