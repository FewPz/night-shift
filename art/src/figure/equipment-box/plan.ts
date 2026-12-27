// The box for the rescue of the servers: the case that technicians roll around, with USB drives and LAN cables in it.
import type { Plan } from "../module";
import { skeleton } from "../bones";
import { AMBER, COIL, DRIVES, HINGE, LATCH } from "./size";

export default {
  bones: skeleton([
    ["base", "", [0, 0, 0]],
    // The lid turns around its hinges at the back, and the latches around their lower ends.
    ["lid", "base", [0, HINGE.y, HINGE.z]],
    ["latchR", "base", LATCH],
    ["latchL", "base", [-LATCH[0], LATCH[1], LATCH[2]]],
    ...DRIVES.map((at, i) => [`usb${i + 1}`, "base", at] as const),
    ["lan", "base", COIL],
    ["amber", "base", AMBER],
  ]),
  modules: ["shell", "handle", "wheels", "latches", "panel", "foam", "tools", "usb", "lan", "card"],
} satisfies Plan;
