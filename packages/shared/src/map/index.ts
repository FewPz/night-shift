import { compileMap } from "./compile";
import data from "./it-building.json" with { type: "json" };
import type { MapData } from "./types";

export * from "./compile";
export * from "./fixtures";
export * from "./types";

// TypeScript reads JSON arrays as number[] and names as string. The map tests check the rest.
export const IT_BUILDING = compileMap(data as unknown as MapData);
