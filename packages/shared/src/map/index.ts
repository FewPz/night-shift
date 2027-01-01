import { compileMap } from "./compile";
import data from "./it-building.json" with { type: "json" };
import { gatesOf } from "./gates";
import { screensOf } from "./screens";
import type { MapData } from "./types";

export * from "./compile";
export * from "./doors";
export * from "./fixtures";
export * from "./footprints";
export * from "./gates";
export * from "./screens";
export * from "./types";

// TypeScript reads JSON arrays as number[] and names as string. The map tests check the rest.
export const IT_BUILDING = compileMap(data as unknown as MapData);
export const SCREENS = screensOf(IT_BUILDING.data);
export const GATES = gatesOf(IT_BUILDING.data);
