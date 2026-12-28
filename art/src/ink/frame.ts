// The frames of the pictures: a square that stands on its corner, with a thorn on each of them.
import { clouds, css, INK, newCanvas, PAPER, step, worn } from "./plate";

/** Side of every picture while it is drawn, and in it the middle of the frame and how far its corners are from there. */
export const SIZE = 640;
export const MIDDLE = [320, 344] as const;
export const REACH = 226;

const CORNERS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Goes around the frame, `by` pixels further out. */
export function path(brush: CanvasRenderingContext2D, by = 0): void {
  brush.beginPath();
  CORNERS.forEach(([x, y], i) => brush[i ? "lineTo" : "moveTo"](MIDDLE[0] + x * (REACH + by), MIDDLE[1] + y * (REACH + by)));
  brush.closePath();
}

/** What lies behind the picture: darkness, or paint. */
export function ground(brush: CanvasRenderingContext2D): void {
  const [canvas, own] = newCanvas(SIZE);
  const image = own.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const cloudy = 0.4 + 1.7 * step(0.45, 0.75, clouds(x / 70, y / 70, 41));
      for (let k = 0; k < 3; k++) image.data[i + k] = INK[k]! * cloudy;
      image.data[i + 3] = 244;
    }
  }
  own.putImageData(image, 0, 0);
  brush.save();
  path(brush);
  brush.clip();
  brush.drawImage(canvas, 0, 0);
  brush.restore();
}

/** `heavy` is how thick it is, with 1 for the large ones. */
export function frame(heavy = 1): HTMLCanvasElement {
  const [canvas, brush] = newCanvas(SIZE);
  const [cx, cy] = MIDDLE;
  brush.lineJoin = "miter";
  // A dark rim, so that it can be read in front of anything.
  for (const [color, wide] of [[css(INK, 0.85), 27], [css(PAPER), 14]] as const) {
    brush.strokeStyle = color;
    brush.lineWidth = wide * heavy;
    path(brush, 2);
    brush.stroke();
  }
  brush.strokeStyle = css(PAPER, 0.8);
  brush.lineWidth = 2.6;
  path(brush, -21 * heavy);
  brush.stroke();
  // Notches where the plate was hit.
  brush.strokeStyle = css(INK, 0.75);
  for (let i = 0; i < 26; i++) {
    const t = 0.1 + 0.8 * ((i * 0.618) % 1);
    const [[ax, ay], [bx, by]] = [CORNERS[i % 4]!, CORNERS[(i + 1) % 4]!];
    const [x, y] = [cx + (ax * (1 - t) + bx * t) * REACH, cy + (ay * (1 - t) + by * t) * REACH];
    const long = (2.5 + ((i * 7) % 5)) * heavy;
    brush.lineWidth = 1 + (i % 3);
    brush.beginPath();
    brush.moveTo(x - long * (i % 2 ? 1 : 0.3), y - long);
    brush.lineTo(x + long, y + long * (i % 2 ? 0.4 : 1));
    brush.stroke();
  }
  for (const [color, more] of [[css(INK, 0.85), 1.2], [css(PAPER), 1]] as const) {
    brush.fillStyle = color;
    for (const [x, y] of CORNERS) {
      brush.save();
      brush.translate(cx + x * REACH, cy + y * REACH);
      brush.rotate(Math.atan2(x, -y));
      brush.scale(heavy * more, heavy * more);
      thorn(brush);
      brush.restore();
    }
  }
  return worn(canvas);
}

/** Points up, with its middle on the corner. */
function thorn(brush: CanvasRenderingContext2D): void {
  brush.beginPath();
  brush.moveTo(0, -46);
  brush.quadraticCurveTo(3, -23, 9, -17);
  brush.quadraticCurveTo(15, -13, 29, 5);
  brush.quadraticCurveTo(15, 0, 10, 5);
  brush.quadraticCurveTo(6, 12, 0, 32);
  brush.quadraticCurveTo(-6, 12, -10, 5);
  brush.quadraticCurveTo(-15, 0, -29, 5);
  brush.quadraticCurveTo(-15, -13, -9, -17);
  brush.quadraticCurveTo(-3, -23, 0, -46);
  brush.fill();
}
