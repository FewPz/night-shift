/** Width and height of a sheet, in pixels. */
export const SHEET_SIZE = 1024;

/** Where a stain lies on its sheet, in pixels, and how large it is in the building, in metres. */
export interface StainArt {
  sheet: "blood1" | "blood2" | "blood3";
  x: number;
  y: number;
  w: number;
  h: number;
  metres: readonly [w: number, h: number];
}

/** Everything that `art/src/blood.ts` draws. */
export const STAIN_ART = {
  pool: { sheet: "blood1", x: 0, y: 0, w: 512, h: 512, metres: [1.5, 1.5] },
  splat: { sheet: "blood1", x: 512, y: 0, w: 512, h: 512, metres: [1.1, 1.1] },
  drips: { sheet: "blood1", x: 0, y: 512, w: 512, h: 512, metres: [1.2, 1.6] },
  spray: { sheet: "blood1", x: 512, y: 512, w: 512, h: 512, metres: [1.5, 1.2] },
  drag: { sheet: "blood2", x: 0, y: 0, w: 1024, h: 256, metres: [3.2, 0.8] },
  fingers: { sheet: "blood2", x: 0, y: 256, w: 500, h: 256, metres: [1, 0.51] },
  hand: { sheet: "blood2", x: 500, y: 256, w: 213, h: 256, metres: [0.2, 0.24] },
  handSpread: { sheet: "blood2", x: 713, y: 256, w: 213, h: 256, metres: [0.2, 0.24] },
  foot: { sheet: "blood2", x: 926, y: 256, w: 98, h: 256, metres: [0.108, 0.282] },
  drops: { sheet: "blood2", x: 0, y: 512, w: 512, h: 212, metres: [1.6, 0.66] },
  slide: { sheet: "blood2", x: 512, y: 512, w: 512, h: 212, metres: [0.62, 0.257] },
  writing: { sheet: "blood2", x: 0, y: 724, w: 1024, h: 300, metres: [4, 1.17] },
  grudge: { sheet: "blood3", x: 0, y: 0, w: 1024, h: 424, metres: [4.4, 1.82] },
  curtain: { sheet: "blood3", x: 0, y: 424, w: 1024, h: 600, metres: [2.6, 1.52] },
} as const satisfies Record<string, StainArt>;

export type StainName = keyof typeof STAIN_ART;
