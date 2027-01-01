import type { FixtureKind } from "./fixtures";
import data from "./footprints.json" with { type: "json" };
import type { Point2 } from "./types";

/** One piece of a model, such as a table or one of its chairs: its outline on the floor, and how high it is in the way. */
export interface Footprint {
  top: number;
  /** To the right of the middle of the model and to its front. The outline has no dents. */
  corners: readonly Point2[];
}

export interface Shape {
  variants: readonly (readonly Footprint[])[];
  /** Single ones that met another fate, by where they stand on the map. */
  odd?: readonly { at: Point2; parts: readonly Footprint[] }[];
}

/**
 * What players collide with where that is less than the whole box of a fixture. It is made from
 * the models of the web app by `bun run footprints`.
 */
export const FOOTPRINTS = data as unknown as Partial<Record<FixtureKind, Shape>>;
