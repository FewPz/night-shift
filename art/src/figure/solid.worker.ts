// Shapes the parts of a student that are not cloth, one part per worker.
import { shoe } from "./anatomy";
import { FIRST } from "./first-head";
import { SECOND } from "./second-head";
import { cutOut, type Distance, type Recipe } from "./solid";

declare const self: Worker;

export type Part = "firstHead" | "secondHead" | "shoe";
const skull = (shape: Distance): Recipe => ({
  shape, low: [-0.105, 1.39, -0.12], high: [0.105, 1.722, 0.115], cell: 0.0018, triangles: 6200,
  // Eyes, nose and mouth need more triangles than the back of the head, which is under the hair. Ears are seen from everywhere.
  keep: (x, y, z) => (z < -0.05 && y > 1.51 && y < 1.63 && Math.abs(x) < 0.055 ? 14 : Math.abs(x) > 0.069 && y > 1.54 && y < 1.63 && z < 0.04 ? 5 : y > 1.65 || z > 0.03 ? 0.3 : 1),
});
const RECIPES: Record<Part, Recipe> = {
  firstHead: skull(FIRST.shape),
  secondHead: skull(SECOND.shape),
  shoe: { shape: shoe, low: [0.03, -0.006, -0.235], high: [0.18, 0.112, 0.085], cell: 0.0021, triangles: 1300 },
};

self.onmessage = ({ data: { name, quick } }: MessageEvent<{ name: Part; quick: boolean }>) => {
  postMessage(cutOut(RECIPES[name], quick));
};
