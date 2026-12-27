import layout from "../../assets/textures/signs.json";
import type { Finish, LayerName } from "./finishes";
import type { MeshWriter, Vec2 } from "./mesh";
import { box } from "./shapes";

interface Spot {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
const SPOTS = layout as Record<string, Spot | undefined>;
const PAGES: readonly LayerName[] = ["signs1", "signs2", "signs3", "signs4"];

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

/** Shows a drawing from the sign sheets, facing the front. Says whether there is one. */
export function sign(mesh: MeshWriter, name: string, [w, h]: Vec2, options: SignOptions = {}): boolean {
  const spot = SPOTS[name];
  if (!spot) return false;
  const { x = 0, y = 0, out = 0.004, thick = 0, edge, look, part = [0, 1] } = options;
  const key = `${spot.page} ${JSON.stringify(look ?? {})}`;
  let finish = finishes.get(key);
  if (!finish) {
    finish = { layer: PAGES[spot.page]!, color: "#ffffff", rough: 1, wear: 0.4, ...look };
    finishes.set(key, finish);
  }
  if (thick > 0 && edge) {
    box(mesh, edge, [x - w / 2, y - h / 2, out], [x + w / 2, y + h / 2, out + thick], { soft: Math.min(0.004, thick / 3), skip: ["back"] });
  }
  const z = out + thick + 0.0008;
  const corner = (cx: number, cy: number): { at: [number, number, number]; normal: [number, number, number]; uv: Vec2 } => ({
    at: [x + (cx - 0.5) * w, y + (0.5 - cy) * h, z],
    normal: [0, 0, 1],
    uv: [spot.x + (part[0] + cx * (part[1] - part[0])) * spot.w, spot.y + cy * spot.h],
  });
  mesh.shape(finish, [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)], [0, 1, 2, 0, 2, 3]);
  return true;
}
