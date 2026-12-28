import { placed } from "../places";

/** Where everything lies on the pictures of the items, by how many pixels it gets. */
export const REGIONS = placed({
  can: [620, 460], dome: [200, 80], nozzle: [96, 96], straw: [40, 120],
  caps: [440, 352], capSides: [96, 256],
  cable: [56, 420], plug: [150, 110], tie: [56, 96],
  front: [520, 130], back: [300, 80], top: [520, 340], side: [300, 110], lamps: [150, 40], paper: [220, 420], antenna: [40, 120],
  cup: [860, 300], cupLid: [280, 280], lidBelow: [120, 120], soup: [240, 240], fork: [80, 200],
  glass: [760, 330], cover: [420, 120], drinkStraw: [48, 180],
});
