// How a figure is stored. The tool in `art` writes these files and the game reads them.
import type { Look } from "@night-shift/shared";
import type { Vec3 } from "../building/mesh";

/** Size of the two pictures that every figure has: colour with roughness, and slopes. */
export const ATLAS = [2048, 1024] as const;

/** What a part is made of. The shader knows what to do with each of them. */
export const MATERIALS = [
  "shirt", "trousers", "tie", "leather", "skin", "eye", "metal", "hair",
  // `steel` and `coat`, which is paint on steel, only shine like metal where they are painted in a bright grey.
  "gown", "cable", "steel", "coat", "plastic", "foam", "paper",
  // Shines by itself.
  "glow",
] as const;
export type MaterialName = (typeof MATERIALS)[number];

export interface Bone {
  name: string;
  /** Number of the bone that it hangs on, or -1. */
  parent: number;
  at: Vec3;
  /** Only somebody who looks like this has it. These come after all others. */
  look?: Look;
}

/** Vertices and triangles that follow each other. */
export interface Part {
  material: MaterialName;
  /** The game adds its mirror image for the other side of the body. */
  mirrored: boolean;
  vertices: readonly [first: number, count: number];
  corners: readonly [first: number, count: number];
  /** What changes in it when a joint is bent by an angle, in radians. It is stored behind the corners, from this byte on. */
  bend?: { joint: string; angle: number; first: number };
  /** Only somebody who looks like this has it. */
  look?: Look;
}

export interface FigureInfo {
  bones: Bone[];
  parts: Part[];
  /** Positions are stored as whole numbers. This is the largest one, in metres. */
  reach: number;
  /** The same for the places on the cloth. */
  cloth: number;
  /** Turns the numbers in the slope picture back into slopes. */
  relief: number;
}

/**
 * Bytes of a vertex: position and material (4 x 16 bits), normal (4 x 8), place on the pictures
 * (2 x 16), place on the cloth (2 x 16), bones (4 x 8) and their shares (4 x 8).
 */
export const VERTEX_BYTES = 28;
/** Bytes of a vertex that changes: how far it moves (3 x 16 bits), and what is added to its normal (3 x 8), where 127 is 2. */
export const BEND_BYTES = 9;
