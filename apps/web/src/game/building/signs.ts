import layout from "../../assets/textures/signs.json";
import { type Finish, type LayerName, layerIndex } from "./finishes";
import { type MeshWriter, steps, type Vec2 } from "./mesh";
import { box } from "./shapes";

interface Spot {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
const SPOTS = layout as Record<string, Spot | undefined>;
const PAGES: readonly LayerName[] = ["signs1", "signs2", "signs3", "signs4", "signs5"];

interface SignOptions {
  /** Height of its middle, distance from the wall behind it and thickness of the plate. */
  y?: number;
  x?: number;
  out?: number;
  thick?: number;
  edge?: Finish;
  look?: Partial<Finish>;
  /** Shows only a strip of it, from left to right between 0 and 1. */
  part?: readonly [from: number, to: number];
}

const finishes = new Map<string, Finish>();
/** Signs that nobody has drawn yet are blank, so that the building keeps its shape and its light. */
const BLANK: Spot = { page: -1, x: 0, y: 0, w: 1, h: 1 };

function find(name: string, look?: Partial<Finish>): { spot: Spot; finish: Finish } {
  const drawn = SPOTS[name];
  const spot = drawn && layerIndex.has(PAGES[drawn.page]!) ? drawn : BLANK;
  const key = `${spot.page} ${JSON.stringify(look ?? {})}`;
  let finish = finishes.get(key);
  if (!finish) {
    finish = { layer: PAGES[spot.page] ?? "plastic", color: spot === BLANK ? "#c9c8c2" : "#ffffff", rough: 1, wear: 0.4, ...look };
    finishes.set(key, finish);
  }
  return { spot, finish };
}

/** Shows only the circle in the middle of a square drawing. */
export function disc(mesh: MeshWriter, name: string, radius: number, out: number): void {
  const { spot, finish } = find(name);
  const sides = 36;
  const corner = (x: number, y: number) => ({
    at: [x * radius, y * radius, out] as const, normal: [0, 0, 1] as const, uv: [spot.x + (0.5 + x / 2) * spot.w, spot.y + (0.5 - y / 2) * spot.h] as Vec2,
  });
  const rim = Array.from({ length: sides }, (_, i) => corner(Math.cos((i / sides) * Math.PI * 2), Math.sin((i / sides) * Math.PI * 2)));
  mesh.shape(finish, [corner(0, 0), ...rim], rim.flatMap((_, i) => [0, i + 1, ((i + 1) % sides) + 1]));
}

/** A drawing for whoever makes a shape of their own: its finish, and where a point of it lies, both from 0 to 1. */
export function drawing(name: string, look?: Partial<Finish>): { finish: Finish; on: (right: number, down: number) => Vec2 } {
  const { spot, finish } = find(name, look);
  return { finish, on: (right, down) => [spot.x + right * spot.w, spot.y + down * spot.h] };
}

/** Shows a drawing from the sign sheets, facing the front. */
export function sign(mesh: MeshWriter, name: string, [w, h]: Vec2, options: SignOptions = {}): void {
  const { x = 0, y = 0, out = 0.004, thick = 0, edge, look, part = [0, 1] } = options;
  const { spot, finish } = find(name, look);
  if (thick > 0 && edge) {
    box(mesh, edge, [x - w / 2, y - h / 2, out], [x + w / 2, y + h / 2, out + thick], { soft: Math.min(0.004, thick / 3), skip: ["back"] });
  }
  const z = out + thick + 0.0008;
  // Light is stored at the corners, so that large ones need some in between.
  const [across, down] = [steps(w, 0.7), steps(h, 0.7)];
  const corners = down.flatMap((b) =>
    across.map((a) => ({
      at: [x + a - w / 2, y + h / 2 - b, z] as const, normal: [0, 0, 1] as const,
      uv: [spot.x + (part[0] + (a / w) * (part[1] - part[0])) * spot.w, spot.y + (b / h) * spot.h] as Vec2,
    })),
  );
  const row = across.length;
  const triangles = corners.flatMap((_, i) => (i % row === 0 || i < row ? [] : [i - row - 1, i - row, i, i - row - 1, i, i - 1]));
  mesh.shape(finish, corners, triangles);
}
