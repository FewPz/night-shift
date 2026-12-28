// Turns a rendered picture into one that somebody could have drawn with a brush: only ink and paper, with rough edges,
// folds and hair as lines, and dirt from the printing press. Everything here runs in a browser.

/** One number for every pixel, in rows from the top. */
export interface Field {
  size: number;
  values: Float32Array;
}
export const newField = (size: number, value: (x: number, y: number) => number = () => 0): Field => {
  const values = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) values[y * size + x] = value(x, y);
  return { size, values };
};

const clamp = (value: number, least = 0, most = 1) => Math.max(least, Math.min(most, value));
export const step = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Looks random from 0 to 1, but is always the same for the same place. */
function chance(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
/** Soft clouds from 0 to 1. */
export function cloud(x: number, y: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [step(0, 1, x - i), step(0, 1, y - j)];
  const row = (k: number) => chance(i, k, seed) * (1 - u) + chance(i + 1, k, seed) * u;
  return row(j) * (1 - v) + row(j + 1) * v;
}
/** Clouds in several sizes. */
export const clouds = (x: number, y: number, seed: number): number =>
  0.5 * cloud(x, y, seed) + 0.27 * cloud(x * 2.1, y * 2.1, seed + 1) + 0.15 * cloud(x * 4.3, y * 4.3, seed + 2) + 0.08 * cloud(x * 8.9, y * 8.9, seed + 3);

/** Softened by a bell curve that is `radius` pixels wide. */
export function blurred({ size, values }: Field, radius: number): Field {
  const reach = Math.ceil(radius * 2.6);
  const bell = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * radius * radius)));
  const whole = bell.reduce((sum, share) => sum + share, 0);
  let from = values;
  for (const [along, across] of [[1, size], [size, 1]] as const) {
    const to = new Float32Array(from.length);
    for (let line = 0; line < size; line++) {
      for (let i = 0; i < size; i++) {
        let sum = 0;
        for (let k = -reach; k <= reach; k++) sum += bell[k + reach]! * from[line * across + clamp(i + k, 0, size - 1) * along]!;
        to[line * across + i * along] = sum / whole;
      }
    }
    from = to;
  }
  return { size, values: from };
}

export interface Ink {
  /** How wide lines are, in pixels. */
  line: number;
  /** How bright something has to be to stay white. Less of it makes a lighter picture. */
  dark: number;
  /** How much every place is judged by what is around it, from 0 to 1, so that dark cloth and hair keep their folds. */
  local: number;
  /** How much brighter the screen of the ghost is printed, so that the face on it can be seen. */
  blue?: number;
}

/** What stays white, from 0 to 1, of a picture whose `mask` says where there is something. */
export function inked(light: Field, mask: Field, { line, dark, local }: Ink): Field {
  const { size } = light;
  const [around, there] = [blurred(light, size * 0.05), blurred(mask, size * 0.05)];
  const even = newField(size);
  for (let i = 0; i < even.values.length; i++) {
    const level = around.values[i]! / Math.max(0.05, there.values[i]!);
    const near = clamp((light.values[i]! / (level + 0.06)) * 0.55);
    // Around it there is nothing, which must not draw a line along its edge.
    even.values[i] = mask.values[i]! > 0.5 ? light.values[i]! * (1 - local) + near * local : level * 0.6;
  }
  const [fine, wide] = [blurred(even, line), blurred(even, line * 1.6)];
  return newField(size, (x, y) => {
    const i = y * size + x;
    const sharp = fine.values[i]! + 16 * (fine.values[i]! - wide.values[i]!);
    // The brush runs dry here and there, and the paper is not even.
    const rough = (clouds(x / 9, y / 9, 3) - 0.5) * 0.24 + (chance(x, y, 5) - 0.5) * 0.1;
    let white = step(dark - 0.1, dark + 0.1, sharp + rough);
    const speck = step(0.76, 0.84, cloud(x / 2.4, y / 2.4, 11) * (0.5 + 0.66 * clouds(x / 60, y / 60, 13)));
    white *= 1 - 0.9 * speck;
    return clamp(white);
  });
}

/**
 * Light and shape of a picture that has nothing behind it. What is blue is the screen of the ghost: it counts `blue` times,
 * and loses the lines that run across it, so that only the face on it is left.
 */
export function plateOf(picture: CanvasImageSource, size: number, blue: number): { light: Field; mask: Field } {
  const [, brush] = newCanvas(size);
  brush.imageSmoothingQuality = "high";
  brush.drawImage(picture, 0, 0, size, size);
  const { data } = brush.getImageData(0, 0, size, size);
  const at = (x: number, y: number) => (y * size + x) * 4;
  const light = newField(size, (x, y) => (0.3 * data[at(x, y)]! + 0.5 * data[at(x, y) + 1]! + 0.2 * data[at(x, y) + 2]!) / 255);
  if (blue > 1) {
    const screen = newField(size, (x, y) => step(1.15, 1.5, data[at(x, y) + 2]! / (data[at(x, y)]! + 1)));
    const [soft, share] = [newField(size, (x, y) => light.values[y * size + x]! * screen.values[y * size + x]!), screen].map((field) => blurred(field, size * 0.009)) as [Field, Field];
    light.values.forEach((value, i) => {
      const own = screen.values[i]!;
      light.values[i] = value * (1 - own) + clamp((soft.values[i]! / Math.max(0.05, share.values[i]!)) * blue) * own;
    });
  }
  return { light, mask: newField(size, (x, y) => data[at(x, y) + 3]! / 255) };
}

export type Color = readonly [red: number, green: number, blue: number];
export const PAPER: Color = [236, 233, 226];
export const INK: Color = [12, 10, 11];
export const BLOOD: Color = [196, 22, 34];

/** Paints a picture of ink on paper, and leaves everything outside of `mask` free. */
export function printed(white: Field, mask: Field, paper: Color = PAPER): HTMLCanvasElement {
  const { size } = white;
  const [canvas, brush] = newCanvas(size);
  const image = brush.createImageData(size, size);
  for (let i = 0; i < white.values.length; i++) {
    const [x, y] = [i % size, Math.floor(i / size)];
    const stained = 0.86 + 0.14 * step(0.24, 0.66, clouds(x / 46, y / 46, 21));
    const t = white.values[i]!;
    for (let k = 0; k < 3; k++) image.data[i * 4 + k] = INK[k]! * (1 - t) + paper[k]! * stained * t;
    image.data[i * 4 + 3] = 255 * mask.values[i]!;
  }
  brush.putImageData(image, 0, 0);
  return canvas;
}

/** Makes something that was drawn with clean edges look as if it came off a worn plate. `eaten` is how much of it is gone, from 0 to 1. */
export function worn(clean: HTMLCanvasElement, { eaten = 0.3, shift = 2.4, seed = 31, stains = 0.35 } = {}): HTMLCanvasElement {
  const { width, height } = clean;
  const from = clean.getContext("2d")!.getImageData(0, 0, width, height).data;
  const [canvas, brush] = newCanvas(width, height);
  const image = brush.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (clouds(x / 11, y / 11, seed) - 0.5) * shift * 4;
      const dy = (clouds(x / 11, y / 11, seed + 9) - 0.5) * shift * 4;
      const [u, v] = [clamp(Math.round(x + dx), 0, width - 1), clamp(Math.round(y + dy), 0, height - 1)];
      const [i, j] = [(y * width + x) * 4, (v * width + u) * 4];
      const gone = step(1 - eaten * 0.62, 1 - eaten * 0.62 + 0.08, clouds(x / 7, y / 7, seed + 17) * 0.75 + cloud(x / 2.2, y / 2.2, seed + 23) * 0.4);
      const stained = 1 - stains * 1.3 * step(0.3, 0.85, clouds(x / 34, y / 15, seed + 29)) - stains * 0.5 * chance(x, y, seed);
      for (let k = 0; k < 3; k++) image.data[i + k] = from[j + k]! * stained;
      image.data[i + 3] = from[j + 3]! * (1 - gone);
    }
  }
  brush.putImageData(image, 0, 0);
  return canvas;
}

/** How far a pixel is from the middle of the next dot of a printing screen, from 0 to 1. The dots stand like honeycombs, `pitch` pixels apart. */
function fromDot(x: number, y: number, pitch: number): number {
  const v = y / (pitch * 0.866);
  const row = Math.round(v);
  const u = x / pitch - (row % 2) / 2;
  return Math.min(1, 1.75 * Math.hypot(u - Math.round(u), (v - row) * 0.866));
}

/** What stands behind the people of a comic: few colours from dark to light, dots, and dirt. What is painted keeps its own colours. */
export function comicGround(room: CanvasImageSource | undefined, side: number, [dark, middle, light]: readonly [Color, Color, Color], paint?: (brush: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const [canvas, brush] = newCanvas(side);
  brush.imageSmoothingQuality = "high";
  if (room) {
    brush.drawImage(room, 0, 0, side, side);
    const image = brush.getImageData(0, 0, side, side);
    const { data } = image;
    const level = blurred(newField(side, (x, y) => {
      const i = (y * side + x) * 4;
      return step(0.02, 0.86, (0.3 * data[i]! + 0.55 * data[i + 1]! + 0.15 * data[i + 2]!) / 255);
    }), 1.2);
    level.values.forEach((value, i) => {
      const [from, to, t] = value < 0.5 ? [dark, middle, value * 2] as const : [middle, light, value * 2 - 1] as const;
      for (let k = 0; k < 3; k++) data[i * 4 + k] = from[k]! + (to[k]! - from[k]!) * t;
    });
    brush.putImageData(image, 0, 0);
  } else {
    brush.fillStyle = css(middle);
    brush.fillRect(0, 0, side, side);
  }
  paint?.(brush);
  const image = brush.getImageData(0, 0, side, side);
  const { data } = image;
  for (let i = 0; i < side * side; i++) {
    const [x, y] = [i % side, Math.floor(i / side)];
    const bright = (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 765;
    // Dots grow where it gets darker.
    const size = 0.72 - 0.4 * bright;
    const dot = 1 - step(size - 0.12, size + 0.12, fromDot(x, y, 12));
    const dirt = 0.7 + 0.42 * clouds(x / 120, y / 120, 7);
    const corner = 1 - 0.5 * step(0.3, 0.75, Math.hypot(x / side - 0.5, y / side - 0.5));
    const worn = (1 - 0.34 * dot) * dirt * corner;
    // Light is too bright for dirt.
    const share = worn + (1 - 0.12 * dot - worn) * step(0.72, 0.95, bright);
    for (let k = 0; k < 3; k++) data[i * 4 + k]! *= share;
  }
  brush.putImageData(image, 0, 0);
  return canvas;
}

/** People as somebody would have inked them: black around them and along their folds, and light in few steps. */
export function comicPeople(photo: CanvasImageSource, side: number): HTMLCanvasElement {
  const [canvas, brush] = newCanvas(side);
  brush.imageSmoothingQuality = "high";
  brush.drawImage(photo, 0, 0, side, side);
  const image = brush.getImageData(0, 0, side, side);
  const { data } = image;
  const light = newField(side, (x, y) => {
    const i = (y * side + x) * 4;
    return data[i + 3]! > 0 ? (0.3 * data[i]! + 0.55 * data[i + 1]! + 0.15 * data[i + 2]!) / 255 : 0;
  });
  const [fine, wide] = [blurred(light, 1.1), blurred(light, 2.8)];
  const STEPS = 5;
  light.values.forEach((value, i) => {
    const [x, y] = [i % side, Math.floor(i / side)];
    const even = step(0.02, 0.8, value) * STEPS;
    const whole = Math.floor(even);
    const tone = (0.35 * even + 0.65 * (whole + step(0.3, 0.7, even - whole))) / STEPS;
    const line = step(0.012, 0.05, wide.values[i]! - fine.values[i]!);
    const dot = 1 - step(0.4, 0.62, fromDot(x, y, 7) + 1.1 * Math.abs(tone - 0.3));
    const share = (tone / Math.max(0.02, value)) * (1 - 0.85 * line) * (1 - 0.3 * dot);
    for (let k = 0; k < 3; k++) {
      const color = value * 255 + (data[i * 4 + k]! - value * 255) * 1.2;
      data[i * 4 + k] = color * share;
    }
  });
  brush.putImageData(image, 0, 0);

  const [black, ink] = newCanvas(side);
  ink.drawImage(photo, 0, 0, side, side);
  ink.globalCompositeOperation = "source-in";
  ink.fillStyle = css(INK);
  ink.fillRect(0, 0, side, side);
  const [whole, pen] = newCanvas(side);
  for (let i = 0; i < 40; i++) {
    const wide = side * (i % 2 ? 0.0066 : 0.0036);
    pen.drawImage(black, Math.cos(i * 0.157) * wide, Math.sin(i * 0.157) * wide);
  }
  pen.drawImage(canvas, 0, 0);
  return whole;
}

export function newCanvas(width: number, height = width): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!];
}
export const css = ([red, green, blue]: Color, alpha = 1): string => `rgb(${red} ${green} ${blue} / ${alpha})`;
