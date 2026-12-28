// The eight things out of the red boxes, as the HUD shows them: one after the other in front of nothing, without a frame.
import type { Pose } from "./pictures";
import type { Ink } from "./plate";

export interface ItemPicture {
  model: Pose["model"];
  camera: Pose["camera"];
  to: Pose["to"];
  wide: number;
  lamp?: Pose["lamp"];
  ink?: Partial<Ink>;
  /** How far it leans to the right, in degrees. */
  leans?: number;
}

/** Dark things need thin lines and a low limit for what is black, or nothing but a blot is left of them. */
export const ITEM_INK: Ink = { line: 2.2, dark: 0.36, local: 0.55 };
export const ITEM_LAMP: Pose["lamp"] = [-0.7, 1.1, 1];

export const ITEM_PICTURES: Record<string, ItemPicture> = {
  "item-duster": { model: "duster", camera: [0.12, 0.2, 0.62], to: [0, 0.1, 0], wide: 21.5, leans: 12 },
  "item-keycaps": { model: "keycaps", camera: [0.06, 0.3, 0.26], to: [-0.003, 0.012, 0], wide: 23 },
  "item-keyboard": { model: "keyboard", camera: [0.12, 0.62, 0.42], to: [0, 0, 0.01], wide: 38, leans: -24 },
  "item-mouse": { model: "mouse", camera: [0.05, 0.42, 0.3], to: [0.045, 0, -0.025], wide: 25, leans: 8 },
  "item-trap": { model: "trap", camera: [0.05, 0.34, 0.3], to: [0, 0.01, 0], wide: 26 },
  "item-firewall": { model: "firewall", camera: [0.12, 0.26, 0.42], to: [0.008, 0.062, 0], wide: 32 },
  "item-noodles": { model: "noodles", camera: [0.05, 0.27, 0.42], to: [0, 0.062, 0], wide: 22, leans: 5 },
  "item-coffee": { model: "coffee", camera: [0.05, 0.2, 0.56], to: [0, 0.103, 0], wide: 24, leans: 9 },
};
