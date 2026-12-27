// What has happened to the blade of the weapon: scratches, and blood that ran over it, some of it long ago. All of it
// is drawn stroke by stroke, the way it came there, and is then read by the painter.
import type { Vec2 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { bow, DOWNHILL, edgeAt, endAt } from "./blade";

const CELL = 0.0005;
/** Where its cells begin, along the blade and down to its edge, and how many there are. */
const FROM: Vec2 = [0.07, -0.014];
const COUNT = [1012, 172] as const;

/** A picture in metres that strokes are drawn into. */
export class Film {
  private readonly cells = new Float32Array(COUNT[0] * COUNT[1]);

  /** A round spot that is thickest in its middle. */
  spot(along: number, down: number, radius: number, thick: number): void {
    const [x, y, r] = [(along - FROM[0]) / CELL, (down - FROM[1]) / CELL, radius / CELL];
    for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(COUNT[1] - 1, y + r); j++) {
      for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(COUNT[0] - 1, x + r); i++) {
        const near = 1 - ((i - x) ** 2 + (j - y) ** 2) / (r * r);
        const at = j * COUNT[0] + i;
        this.cells[at] = Math.max(this.cells[at]!, thick * near);
      }
    }
  }

  /** How thick it is there, between the cells. */
  at(along: number, down: number): number {
    const [x, y] = [(along - FROM[0]) / CELL, (down - FROM[1]) / CELL];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    if (i < 0 || j < 0 || i > COUNT[0] - 2 || j > COUNT[1] - 2) return 0;
    const [s, t, at] = [x - i, y - j, j * COUNT[0] + i];
    const [a, b, c, d] = [this.cells[at]!, this.cells[at + 1]!, this.cells[at + COUNT[0]]!, this.cells[at + COUNT[0] + 1]!];
    return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
  }
}

/** A drop runs down, stops, gathers and runs on. Where the blade ends it follows the edge to the tip. */
function run(film: Film, along: number, down: number, size: number, reach: number, seed: number): void {
  let left = size;
  for (let far = 0; far < reach && along < endAt(1) - 0.001; far += CELL) {
    const way = DOWNHILL + 1.1 * (noise(far * 75, seed, 301) - 0.5);
    const onEdge = down >= edgeAt(along) - 0.001;
    along += CELL * (onEdge ? 1 : Math.sin(way));
    down = onEdge ? edgeAt(along) - 0.001 : down + CELL * Math.cos(way);
    left = size * Math.sqrt(1 - far / reach);
    const gathers = noise(far * 190, seed, 303);
    film.spot(along, down, left * (0.7 + 0.6 * gathers), 0.25 + 0.6 * gathers * Math.min(1, left / 0.0011));
  }
  film.spot(along, down, left + 0.0007, 1);
}

const some = (count: number, seed: number) => Array.from({ length: count }, (_, i) => [noise(i, 1, seed), noise(i, 2, seed), noise(i, 3, seed), noise(i, 4, seed)] as const);

/** How thick blood lies somewhere, and how thick at the most a millimetre around it. */
export type Blood = (along: number, down: number) => readonly [thick: number, around: number];
const HALO = 0.0011;
const around = (film: Film, along: number, down: number) => Math.max(film.at(along - HALO, down), film.at(along + HALO, down), film.at(along, down - HALO), film.at(along, down + HALO));

/** Blood that is still wet. It came where the last third of the edge cut, and gathers at the tip. */
export function freshBlood(seed: number): Blood {
  const film = new Film();
  some(11, seed).forEach(([a, b, c, d], i) => {
    const along = 0.32 + 0.2 * a;
    run(film, along, edgeAt(along) - 0.003 - 0.027 * b * b, 0.0006 + 0.0011 * c * c, 0.02 + 0.2 * d * d, seed + i);
  });
  const tip = endAt(1);
  film.spot(tip - 0.003, edgeAt(tip) - 0.002, 0.0036, 1);
  return (along, down) => {
    // Where it cut, a thin film is left: streaks aslant to the edge, gaps where it drew itself together, and a thicker rim.
    const below = edgeAt(along) - down;
    const slant = along - 0.75 * below;
    const high = 0.027 * rough(slant * 22, 3, seed + 40, 4) * step(0.32, 0.47, along) * (1 + 0.35 * step(0.47, 0.56, along));
    const [ran, near] = [film.at(along, down), around(film, along, down)];
    if (below > high) return [ran, Math.max(near, 0.2 * step(HALO, 0, below - high))];
    const inside = 1 - below / high;
    const streaks = step(0.36, 0.74, rough(slant * 130, below * 22, seed + 41, 3) + 0.3 * inside);
    const gaps = step(0.27, 0.4, rough(along * 120, down * 120, seed + 42, 3) + 0.42 * inside);
    return [Math.max(ran, (0.07 + 0.5 * streaks + 0.28 * step(0.0016, 0.0003, high - below)) * gaps), 1];
  };
}

/** Blood from long ago: a crust from the back of the blade down to `corner`, where the arm lies on it, and what ran out of it. */
export function driedBlood(corner: number, seed: number): Blood {
  const film = new Film();
  some(9, seed).forEach(([a, b, c, d], i) => run(film, 0.12 + 0.4 * a, bow(0.12 + 0.4 * a) + corner, 0.0007 + 0.0017 * b * c, 0.006 + 0.05 * d ** 1.5, seed + i));
  return (along, down) => {
    const low = down - bow(along);
    const crept = corner + 0.016 * rough(along * 24, 5, seed + 40, 5) ** 2 - low;
    const crust = step(0.095, 0.125, along);
    return [
      Math.max(film.at(along, down), crust * step(-0.0006, 0.0008, crept) * (0.45 + 0.55 * step(0.003, 0.0004, crept))),
      Math.max(around(film, along, down), crust * step(-0.0006 - HALO, 0, crept)),
    ];
  };
}

/** Grit drew long thin lines when it cut, and the floor drew its own near the tip. */
export function scratches(seed: number): Film {
  const film = new Film();
  const draw = (along: number, down: number, way: number, long: number, deep: number) => {
    for (let far = 0; far < long; far += CELL) film.spot(along + far * Math.cos(way), down + far * Math.sin(way), 0.0006, deep * Math.sin((Math.PI * far) / long) ** 0.4);
  };
  for (const [a, b, c, d] of some(44, seed)) draw(0.08 + 0.42 * a, -0.002 + 0.052 * b, 0.09 * (c - 0.5) + 0.03, 0.012 + 0.1 * d * d, 0.25 + 0.6 * c * d);
  for (const [a, b, c, d] of some(16, seed + 9)) draw(0.4 + 0.12 * a, edgeAt(0.4 + 0.12 * a) - 0.002 - 0.017 * b, 0.25 * (c - 0.35), 0.012 + 0.045 * d, 0.4 + 0.6 * c);
  return film;
}
