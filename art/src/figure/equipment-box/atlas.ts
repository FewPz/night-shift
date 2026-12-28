import { placed } from "../places";

/** How many pixels everything gets on the pictures of the case. */
const SIZES = {
  front: [467, 581], lidFront: [467, 173], top: [467, 429],
  right: [305, 411], left: [305, 411], lidRight: [305, 126], lidLeft: [305, 126],
  back: [159, 195], lidBack: [148, 58], bottom: [114, 106], rim: [1076, 53], lidRim: [877, 46],
  foam: [453, 392], foamWall: [256, 40], lidFoam: [203, 177], card: [451, 323],
  tube: [64, 312], frame: [56, 560], grip: [110, 236], clamp: [160, 110], carry: [60, 130], tie: [30, 110],
  tyre: [226, 60], hub: [146, 146],
  clasp: [70, 184], claspInside: [70, 184], seat: [150, 87], hook: [101, 74],
  panel: [246, 106], lampOff: [30, 24], green: [30, 24], amber: [30, 24], pocket: [216, 160],
  drive: [330, 246], tag1: [71, 111], tag2: [71, 111], tag3: [71, 111], string: [24, 60],
  cable: [48, 300], plug: [184, 136], strap: [40, 60],
  tester: [237, 136], driver: [64, 220], pin: [28, 28],
} as const;

/** Where everything lies on the pictures of the case. */
export const REGIONS = placed(SIZES);
