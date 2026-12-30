import type { Material } from "@night-shift/shared/map";
import layers from "../../assets/textures/layers.json";

/** A texture of the stack that `bun run textures` makes. */
export type LayerName =
  | "wear" | "granite" | "blackGranite" | "cladding" | "tile" | "wallTile" | "stone" | "chevron" | "concrete"
  | "screed" | "paint" | "ceilingPanel" | "plank" | "wainscot" | "veneer" | "walnut" | "paintedMetal" | "steel"
  | "plastic" | "linen" | "leather" | "velvet" | "rubber" | "grating" | "poplin" | "twill" | "grass" | "asphalt" | "bark"
  | "peel" | "mould" | "moss" | "chips"
  | "signs1" | "signs2" | "signs3" | "signs4" | "signs5";

/** What a surface looks like: a texture brought to a colour. */
export interface Finish {
  layer: LayerName;
  /** Average colour of the surface. */
  color: string;
  /** Multiplies the texture's roughness: below 1 shines more. */
  rough?: number;
  metal?: boolean;
  /** How much wear shows on it, from 0 to 1. */
  wear?: number;
  /** Shines by itself, for lamps and screens. */
  glow?: number;
  /** Keeps glowing when the lamps of its room go out. */
  always?: boolean;
  /** Glows with the lamps of this zone instead of those of its room. */
  zone?: number;
}

/** The finish of every material in the map file, with colours taken from the real building. */
export const FINISHES: Record<Exclude<Material, "glass">, Finish> = {
  granite: { layer: "granite", color: "#968c82" },
  blackGranite: { layer: "blackGranite", color: "#2a2a2c" },
  blueGranite: { layer: "granite", color: "#6f7f8a" },
  creamTile: { layer: "tile", color: "#d6ccb8" },
  beigeTile: { layer: "tile", color: "#b8ac97" },
  washTile: { layer: "wallTile", color: "#c4cbca" },
  tealTile: { layer: "tile", color: "#4a87a0" },
  yellowTile: { layer: "tile", color: "#d9c28e" },
  orangeTile: { layer: "tile", color: "#d8964e" },
  brownTile: { layer: "tile", color: "#84736d" },
  skyTile: { layer: "tile", color: "#6fa3b8" },
  grating: { layer: "grating", color: "#5d5a4e" },
  greyPlank: { layer: "plank", color: "#b0b0ad" },
  palePlank: { layer: "plank", color: "#a5988a" },
  woodPlank: { layer: "plank", color: "#b07645" },
  redPlank: { layer: "plank", color: "#77392a" },
  chevron: { layer: "chevron", color: "#c3b8a2" },
  whiteStone: { layer: "stone", color: "#d8d3c9" },
  concrete: { layer: "screed", color: "#8b8c8b" },
  blackMat: { layer: "rubber", color: "#242528" },
  wall: { layer: "paint", color: "#d6d7d6" },
  mint: { layer: "paint", color: "#c9dbd2" },
  slate: { layer: "paint", color: "#6c7a8f" },
  parapet: { layer: "paint", color: "#56647b" },
  skyBlue: { layer: "paint", color: "#7fa4c5" },
  yellow: { layer: "paint", color: "#dcb044" },
  blue: { layer: "paint", color: "#2c6cc4" },
  brightBlue: { layer: "paint", color: "#5c90d8" },
  orangeRed: { layer: "paint", color: "#c74c2d" },
  brown: { layer: "paint", color: "#7c6754" },
  navy: { layer: "paint", color: "#3b5379" },
  steelBlue: { layer: "paint", color: "#6288aa" },
  brownWood: { layer: "veneer", color: "#6b3f28", rough: 0.95 },
  wainscot: { layer: "wainscot", color: "#86553b" },
  cladding: { layer: "cladding", color: "#8b8b89" },
  blackStone: { layer: "blackGranite", color: "#232325" },
  marble: { layer: "stone", color: "#a2a3a4", rough: 0.5 },
  orange: { layer: "paint", color: "#cb7b4c", rough: 0.8 },
  bareConcrete: { layer: "concrete", color: "#989896" },
  ceiling: { layer: "paint", color: "#e2e3e1", rough: 1.3, wear: 0.4 },
  gridCeiling: { layer: "ceilingPanel", color: "#dfe0dd", wear: 0.5 },
  darkCeiling: { layer: "paint", color: "#24221f", rough: 1.3 },
  coveBlue: { layer: "paint", color: "#2b4c86" },
  ledBlue: { layer: "plastic", color: "#5f8dff", glow: 1 },
};

/** What walls, doors and furniture are made of besides that. */
export const PARTS = {
  skirting: { layer: "paint", color: "#26272a", rough: 0.8 },
  whiteFrame: { layer: "paintedMetal", color: "#d9dad9" },
  aluminium: { layer: "paintedMetal", color: "#a3a7aa", metal: true, rough: 0.9 },
  steel: { layer: "steel", color: "#b4b8bc", metal: true },
  chrome: { layer: "steel", color: "#c8cbce", metal: true, rough: 0.5 },
  blackSteel: { layer: "paintedMetal", color: "#1d1e20" },
  greySteel: { layer: "paintedMetal", color: "#8d9398" },
  creamSteel: { layer: "paintedMetal", color: "#d8cfb8" },
  orangeWood: { layer: "veneer", color: "#b4713a", rough: 0.9 },
  beigePanel: { layer: "paint", color: "#cdbf9f" },
  blackPlastic: { layer: "plastic", color: "#1c1d1f" },
  greyPlastic: { layer: "plastic", color: "#8f9294" },
  whitePlastic: { layer: "plastic", color: "#dcdcd8" },
  rubber: { layer: "rubber", color: "#1b1c1d" },
  darkGlass: { layer: "plastic", color: "#0c0f12", rough: 0.15, wear: 0.6 },
  nosing: { layer: "blackGranite", color: "#1f1f22", rough: 2 },
  blind: { layer: "plastic", color: "#4d6b92", rough: 1.1 },
} satisfies Record<string, Finish>;

export interface LayerInfo {
  name: string;
  metres: number[];
  tiles?: number[];
  mean: number[];
  rough: number;
  relief: number;
}
export const LAYERS: readonly LayerInfo[] = layers;
export const layerIndex = new Map(LAYERS.map(({ name }, i) => [name, i]));
/** From here on the layers hold signs and pictures instead of materials. */
export const FIRST_SIGN = LAYERS.findIndex(({ name }) => name.startsWith("signs")) >>> 0;

export function hexToLinear(hex: string): [r: number, g: number, b: number] {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (byte: number) => {
    const c = byte / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(value >> 16), channel((value >> 8) & 255), channel(value & 255)];
}
