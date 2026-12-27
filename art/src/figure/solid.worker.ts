// Shapes the parts of a student that are not cloth, one part per worker.
import { head, hand, shoe } from "./anatomy";
import { cutOut, type Recipe } from "./solid";

declare const self: Worker;

export type Part = "head" | "hand" | "shoe";
const RECIPES: Record<Part, Recipe> = {
  head: {
    shape: head, low: [-0.105, 1.39, -0.12], high: [0.105, 1.722, 0.115], cell: 0.0018, triangles: 4600,
    // Eyes, nose and mouth need more triangles than the back of the head, which is under the hair.
    keep: (x, y, z) => (z < -0.05 && y > 1.51 && y < 1.63 && Math.abs(x) < 0.055 ? 14 : y > 1.65 || z > 0.03 ? 0.4 : 1),
  },
  hand: { shape: hand, low: [0.2, 0.62, -0.19], high: [0.4, 0.93, 0.02], cell: 0.0017, triangles: 1300 },
  shoe: { shape: shoe, low: [0.03, -0.006, -0.235], high: [0.18, 0.112, 0.085], cell: 0.0021, triangles: 1300 },
};

self.onmessage = ({ data: { name, quick } }: MessageEvent<{ name: Part; quick: boolean }>) => {
  postMessage(cutOut(RECIPES[name], quick));
};
