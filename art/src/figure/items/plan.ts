// What comes out of the red boxes. Every item stands on a bone of its own at the same place, on y = 0 and with its front to -z, so
// that the game can show each of them by itself. The keyboard and the mouse are those from the trunk.
import type { Plan } from "../module";
import { skeleton } from "../bones";
import { BITE, GRIP, HINGE } from "./noodles";

export default {
  bones: skeleton([
    ["base", "", [0, 0, 0]],
    ["duster", "base", [0, 0, 0]],
    ["keycaps", "base", [0, 0, 0]],
    // The trap as somebody carries it, and as it waits on the floor.
    ["trap", "base", [0, 0, 0]],
    ["snare", "base", [0, 0, 0]],
    ["firewall", "base", [0, 0, 0]],
    ["noodles", "base", [0, 0, 0]],
    // Where fingers hold the fork, what hangs on its prongs, and where the lid folds back.
    ["fork", "noodles", GRIP],
    ["bite", "fork", BITE],
    ["lid", "noodles", HINGE],
    ["coffee", "base", [0, 0, 0]],
  ]),
  modules: ["duster", "keycaps", "trap", "firewall", "noodles", "coffee"],
} satisfies Plan;
